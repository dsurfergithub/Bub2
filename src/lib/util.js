export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))
    .replace(/-/g, '')
    .slice(0, 12)

export const nowISO = () => new Date().toISOString()

export const fmtDate = iso =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

export const fmtLongDate = (d = new Date()) =>
  d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

export const daysSince = iso => Math.floor((Date.now() - new Date(iso)) / 86400000)

export const daysBetween = (a, b) => Math.max(0, Math.floor((new Date(b) - new Date(a)) / 86400000))

export const fmtClock = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

export const isDormant = t => t.estado === 'activo' && daysSince(t.fecha) >= 7

export const isReady = t => t.nodos?.length > 0 && t.nodos.every(n => n.completado)

/**
 * Progress from 0 to 1. A step counts as 1 when done; otherwise its 2-minute
 * sub-tasks count as the fraction of them that are done.
 */
export const progressOf = t => {
  if (!t.nodos?.length) return 0
  const sum = t.nodos.reduce((acc, n) => {
    if (n.completado) return acc + 1
    if (!n.micro?.length) return acc
    return acc + n.micro.filter(m => m.completado).length / n.micro.length
  }, 0)
  return sum / t.nodos.length
}

export const isInProgress = t => {
  const p = progressOf(t)
  return p > 0 && p < 1
}

/** Hex (#rrggbb) → "r,g,b" so CSS can build rgba() from one value. */
export const hexToRgb = hex => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '')
  if (!m) return '99,179,237'
  const n = parseInt(m[1], 16)
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
}
