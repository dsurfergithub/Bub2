// "Minutero": a 20-minute dial split into 2-minute slots, one sub-task per slot.
// Pure functions: the timer state is plain data so it can be persisted.

export const SLOT_MS = 2 * 60 * 1000
export const MAX_SLOTS = 10 // 10 × 2 min = 20 min

export const emptyTimer = () => ({ queue: [], index: 0, running: false, endsAt: null, remaining: SLOT_MS })

export function sanitizeTimer(t) {
  if (!t || !Array.isArray(t.queue)) return emptyTimer()
  const queue = t.queue
    .filter(q => q && q.tid && q.nid && q.mid)
    .slice(0, MAX_SLOTS)
    .map(q => ({ tid: q.tid, nid: q.nid, mid: q.mid, status: ['pending', 'done', 'skipped', 'timeout'].includes(q.status) ? q.status : 'pending' }))
  const index = Math.min(Math.max(0, Number(t.index) || 0), queue.length)
  const running = Boolean(t.running && t.endsAt && index < queue.length)
  return {
    queue,
    index,
    running,
    endsAt: running ? Number(t.endsAt) : null,
    remaining: Math.min(SLOT_MS, Math.max(0, Number(t.remaining) || SLOT_MS)),
  }
}

export const freeSlots = t => MAX_SLOTS - t.queue.length
export const isFinished = t => t.queue.length > 0 && t.index >= t.queue.length
export const current = t => t.queue[t.index] || null

export function remainingOf(t, now = Date.now()) {
  if (t.running && t.endsAt) return Math.max(0, t.endsAt - now)
  return t.remaining
}

/** Adds sub-tasks without duplicates, up to the 20-minute limit. */
export function enqueue(t, items) {
  const inQueue = new Set(t.queue.map(q => q.mid))
  const fresh = items.filter(i => !inQueue.has(i.mid))
  const room = freeSlots(t)
  const added = fresh.slice(0, room).map(i => ({ ...i, status: 'pending' }))
  const finished = isFinished(t)
  return {
    timer: {
      ...t,
      queue: [...t.queue, ...added],
      // A finished session picks up again at the first new item.
      index: finished ? t.queue.length : t.index,
      remaining: finished ? SLOT_MS : t.remaining,
    },
    added: added.length,
    duplicated: items.length - fresh.length,
    overflow: Math.max(0, fresh.length - room),
  }
}

function nextPending(queue, from) {
  for (let i = from; i < queue.length; i++) if (queue[i].status === 'pending') return i
  return queue.length
}

/** Closes the current slot with a status and moves to the next pending one. */
export function advance(t, status, now = Date.now()) {
  if (!current(t)) return t
  const queue = t.queue.map((q, i) => (i === t.index ? { ...q, status } : q))
  const index = nextPending(queue, t.index + 1)
  const more = index < queue.length
  return {
    ...t,
    queue,
    index,
    running: t.running && more,
    endsAt: t.running && more ? now + SLOT_MS : null,
    remaining: SLOT_MS,
  }
}

export function toggleRun(t, now = Date.now()) {
  if (t.running) return { ...t, running: false, endsAt: null, remaining: remainingOf(t, now) }
  const index = current(t)?.status === 'pending' ? t.index : nextPending(t.queue, 0)
  if (index >= t.queue.length) return t
  const remaining = index === t.index ? t.remaining : SLOT_MS
  return { ...t, index, running: true, endsAt: now + remaining, remaining }
}

export function removeAt(t, i) {
  const queue = t.queue.filter((_, j) => j !== i)
  let index = t.index
  let reset = false
  if (i < t.index) index -= 1
  else if (i === t.index) { reset = true; index = nextPending(queue, i) }
  const running = t.running && index < queue.length
  return {
    ...t,
    queue,
    index: Math.min(index, queue.length),
    running,
    endsAt: running ? (reset ? Date.now() + SLOT_MS : t.endsAt) : null,
    remaining: reset ? SLOT_MS : t.remaining,
  }
}

/** Puts the unfinished items of a finished session back in the queue. */
export function retryUnfinished(t) {
  const queue = t.queue.map(q => (q.status === 'done' ? q : { ...q, status: 'pending' }))
  return { ...t, queue, index: nextPending(queue, 0), running: false, endsAt: null, remaining: SLOT_MS }
}
