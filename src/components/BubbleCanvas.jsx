import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { fmtDate, hexToRgb, isDormant, isReady, progressOf } from '../lib/util'
import { sfx } from '../lib/feedback'

const PRESS_MS = 1500
const TAP_MS = 300
const MOVE_TOLERANCE = 10
const MAX_SPEED = 0.55

const bubbleSize = text => {
  const l = text.length
  if (l < 30) return 96
  if (l < 70) return 120
  if (l < 120) return 142
  return 162
}

function spawn(t, W, H) {
  const size = bubbleSize(t.texto)
  const m = size / 2 + 12
  return {
    x: m + Math.random() * Math.max(20, W - m * 2),
    y: m + Math.random() * Math.max(20, H - m * 2),
    vx: (Math.random() - 0.5) * 0.5,
    vy: (Math.random() - 0.5) * 0.5,
    phase: Math.random() * Math.PI * 2,
    spd: 0.003 + Math.random() * 0.003,
    size,
  }
}

/**
 * Floating bubbles. Physics runs in a requestAnimationFrame loop that writes
 * transforms straight to the DOM, so React does not re-render every frame.
 */
export default function BubbleCanvas({ thoughts, categories, onOpen, onComplete, popRequest, onPopHandled, reducedMotion }) {
  const scrollRef = useRef(null)
  const sim = useRef(new Map())
  const nodes = useRef(new Map())
  const press = useRef(null)
  const initialIds = useRef(null)
  if (!initialIds.current) initialIds.current = new Set(thoughts.map(t => t.id))
  const [box, setBox] = useState({ w: 390, h: 640 })
  const [pressing, setPressing] = useState(null)
  const [popping, setPopping] = useState(null)
  const [bursts, setBursts] = useState([])

  const cols = box.w < 480 ? 3 : box.w < 900 ? 4 : 6
  const height = Math.max(box.h, Math.ceil(thoughts.length / cols) * 190 + 140)
  const catById = Object.fromEntries(categories.map(c => [c.id, c]))

  // Bubble physics state, created lazily so a new bubble renders in place at once.
  const stateOf = t => {
    let s = sim.current.get(t.id)
    if (!s) { s = spawn(t, box.w, height); sim.current.set(t.id, s) }
    s.size = bubbleSize(t.texto)
    return s
  }

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const measure = () => setBox({ w: el.clientWidth || 390, h: el.clientHeight || 640 })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Forget bubbles that are gone.
  useEffect(() => {
    const ids = new Set(thoughts.map(t => t.id))
    for (const id of sim.current.keys()) if (!ids.has(id)) sim.current.delete(id)
  }, [thoughts])

  // Keep every bubble inside the area when it resizes.
  useEffect(() => {
    for (const [id, s] of sim.current) {
      const r = s.size / 2
      s.x = Math.min(Math.max(r, s.x), Math.max(r, box.w - r))
      s.y = Math.min(Math.max(r, s.y), Math.max(r, height - r))
      const el = nodes.current.get(id)
      if (el) el.style.transform = `translate3d(${s.x - r}px,${s.y - r}px,0)`
    }
  }, [box.w, height])

  useEffect(() => {
    if (reducedMotion) return
    let raf
    const tick = () => {
      const W = box.w
      const list = [...sim.current.entries()]
      // Gentle push between bubbles so they do not pile up.
      for (let i = 0; i < list.length; i++) {
        const a = list[i][1]
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j][1]
          const dx = b.x - a.x, dy = b.y - a.y
          const dist = Math.hypot(dx, dy) || 0.01
          const min = (a.size + b.size) / 2 + 6
          if (dist < min) {
            const f = ((min - dist) / min) * 0.06
            const ux = dx / dist, uy = dy / dist
            a.vx -= ux * f; a.vy -= uy * f
            b.vx += ux * f; b.vy += uy * f
          }
        }
      }
      for (const [id, s] of list) {
        if (id === press.current?.id) continue
        s.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, s.vx * 0.995))
        s.vy = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, s.vy * 0.995))
        s.phase += s.spd
        s.x += s.vx + Math.cos(s.phase * 0.7) * 0.18
        s.y += s.vy + Math.sin(s.phase) * 0.32
        const r = s.size / 2
        if (s.x - r < 0) { s.x = r; s.vx = Math.abs(s.vx) }
        if (s.x + r > W) { s.x = W - r; s.vx = -Math.abs(s.vx) }
        if (s.y - r < 0) { s.y = r; s.vy = Math.abs(s.vy) }
        if (s.y + r > height) { s.y = height - r; s.vy = -Math.abs(s.vy) }
        const el = nodes.current.get(id)
        if (el) el.style.transform = `translate3d(${s.x - r}px,${s.y - r}px,0)`
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [box.w, height, reducedMotion])

  const pop = id => {
    const s = sim.current.get(id)
    const t = thoughts.find(t => t.id === id)
    if (!s || !t) { onComplete(id); return }
    const color = catById[t.categoria]?.color || '#63b3ed'
    const key = `${id}-${Date.now()}`
    setPopping(id)
    setBursts(b => [...b, { key, x: s.x, y: s.y, color }])
    sfx('pop')
    setTimeout(() => { setPopping(null); onComplete(id) }, reducedMotion ? 150 : 420)
    setTimeout(() => setBursts(b => b.filter(x => x.key !== key)), 900)
  }

  useEffect(() => {
    if (!popRequest) return
    pop(popRequest)
    onPopHandled()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popRequest])

  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
    setPressing(null)
  }

  const onPointerDown = (id, e) => {
    if (e.button !== 0 || popping) return
    const timer = setTimeout(() => { cancelPress(); pop(id) }, PRESS_MS)
    press.current = { id, x: e.clientX, y: e.clientY, t: Date.now(), timer }
    setPressing(id)
  }
  const onPointerMove = e => {
    const p = press.current
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_TOLERANCE) cancelPress()
  }
  const onPointerUp = id => {
    const p = press.current
    if (p && p.id === id && Date.now() - p.t < TAP_MS) onOpen(id)
    cancelPress()
  }

  return (
    <div ref={scrollRef} className="canvas-scroll">
      <div className="canvas" style={{ height }}>
        {thoughts.length === 0 && (
          <div className="empty">
            <div className="empty-bubble" aria-hidden="true" />
            <p className="empty-title">Tu cielo está despejado</p>
            <p className="empty-sub">Pulsa + para soltar un pensamiento</p>
          </div>
        )}

        {thoughts.map(t => {
          const s = stateOf(t)
          const c = catById[t.categoria]
          const dormant = isDormant(t)
          const ready = isReady(t)
          const done = t.nodos.filter(n => n.completado).length
          const p = progressOf(t)
          const working = p > 0 && p < 1
          const cls = [
            'bubble',
            dormant && 'is-dormant',
            ready && 'is-ready',
            working && 'is-working',
            pressing === t.id && 'is-pressing',
            popping === t.id && 'is-popping',
          ].filter(Boolean).join(' ')
          return (
            <div
              key={t.id}
              ref={el => (el ? nodes.current.set(t.id, el) : nodes.current.delete(t.id))}
              className={`bubble-pos ${initialIds.current.has(t.id) ? '' : 'is-new'} ${working && popping !== t.id ? 'is-working' : ''}`}
              style={{
                width: s.size, height: s.size,
                transform: `translate3d(${s.x - s.size / 2}px,${s.y - s.size / 2}px,0)`,
                '--rgb': hexToRgb(c?.color),
                // The closer to done, the faster and brighter it glows.
                '--p': p.toFixed(3),
                '--pulse': `${(3.4 - p * 1.9).toFixed(2)}s`,
              }}
            >
              {working && popping !== t.id && (
                <>
                  <span className="aura" aria-hidden="true" />
                  <span className="aura late" aria-hidden="true" />
                  <span className="orbit" aria-hidden="true">
                    {Array.from({ length: 1 + Math.floor(p * 3) }, (_, k) => <i key={k} style={{ '--k': k }} />)}
                  </span>
                </>
              )}
              <div
                className={cls}
                role="button"
                tabIndex={0}
                aria-label={`${c?.nombre || ''}: ${t.texto}.${working ? ` ${Math.round(p * 100)}% hecho.` : ''} Toca para abrir, mantén para marcar como cumplida.`}
                onPointerDown={e => onPointerDown(t.id, e)}
                onPointerMove={onPointerMove}
                onPointerUp={() => onPointerUp(t.id)}
                onPointerCancel={cancelPress}
                onPointerLeave={cancelPress}
                onContextMenu={e => e.preventDefault()}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(t.id) } }}
              >
                <svg className="press-ring" viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="48" pathLength="100" />
                </svg>
                {working && (
                  <svg className="progress-ring" viewBox="0 0 100 100" aria-hidden="true">
                    <circle className="track" cx="50" cy="50" r="47" pathLength="100" />
                    <circle className="fill" cx="50" cy="50" r="47" pathLength="100" style={{ strokeDashoffset: 100 - p * 100 }} />
                  </svg>
                )}
                <span className="bubble-emoji" aria-hidden="true">{c?.emoji}</span>
                {dormant && <span className="bubble-badge" title="Dormida">💤</span>}
                {ready && !dormant && <span className="bubble-badge" title="Todos los pasos hechos">✨</span>}
                <span className={`bubble-text ${s.size > 130 ? 'lg' : ''}`}>{t.texto}</span>
                <span className="bubble-meta">
                  {fmtDate(t.fecha)}
                  {t.nodos.length > 0 && <b> · {working ? `${Math.round(p * 100)}%` : `${done}/${t.nodos.length}`}</b>}
                </span>
              </div>
            </div>
          )
        })}

        {bursts.map(b => (
          <div key={b.key} className="burst" style={{ left: b.x, top: b.y, '--rgb': hexToRgb(b.color) }} aria-hidden="true">
            {Array.from({ length: 18 }, (_, i) => (
              <i key={i} style={{ '--a': `${(i / 18) * 360 + Math.random() * 12}deg`, '--d': `${40 + Math.random() * 60}px`, '--s': `${4 + Math.random() * 7}px` }} />
            ))}
          </div>
        ))}
      </div>
      {thoughts.length > 0 && <p className="canvas-hint">Toca para abrir · Mantén para cumplir</p>}
    </div>
  )
}
