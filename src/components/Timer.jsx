import { useEffect, useRef, useState } from 'react'
import Sheet from './Sheet'
import { fmtClock, hexToRgb } from '../lib/util'
import { MAX_SLOTS, SLOT_MS, current, isFinished, remainingOf } from '../lib/timer'

const SIZE = 340
const C = SIZE / 2
const R = 128
const SLOT_DEG = 360 / MAX_SLOTS

const pt = (deg, r) => {
  const a = (deg * Math.PI) / 180
  return [C + r * Math.sin(a), C - r * Math.cos(a)]
}
const arc = (r, a0, a1) => {
  const [x0, y0] = pt(a0, r)
  const [x1, y1] = pt(a1, r)
  return `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`
}

export function resolveItem(data, q) {
  const t = data.thoughts.find(x => x.id === q.tid)
  const n = t?.nodos.find(x => x.id === q.nid)
  const m = n?.micro.find(x => x.id === q.mid)
  const c = data.categories.find(x => x.id === t?.categoria)
  return { thought: t, nodo: n, micro: m, category: c }
}

const STATUS_ICON = { done: '✓', skipped: '⏭', timeout: '⌛' }
const STATUS_LABEL = { pending: 'pendiente', done: 'hecha', skipped: 'saltada', timeout: 'sin terminar' }

export default function Timer({ timer, data, onToggleRun, onDone, onSkip, onRemove, onClear, onRetry, onClose }) {
  const [, force] = useState(0)
  const prev = useRef(new Map(timer.queue.map(q => [q.mid, q.status])))
  const [bursts, setBursts] = useState([])

  useEffect(() => {
    if (!timer.running) return
    const id = setInterval(() => force(x => x + 1), 250)
    return () => clearInterval(id)
  }, [timer.running])

  // Burst only for items that have just been completed, not on opening.
  useEffect(() => {
    const fresh = []
    timer.queue.forEach((q, i) => {
      if (q.status !== 'pending' && prev.current.get(q.mid) === 'pending') fresh.push({ key: `${q.mid}-${Date.now()}`, i, status: q.status })
    })
    prev.current = new Map(timer.queue.map(q => [q.mid, q.status]))
    if (!fresh.length) return
    setBursts(b => [...b, ...fresh])
    const t = setTimeout(() => setBursts(b => b.filter(x => !fresh.includes(x))), 900)
    return () => clearTimeout(t)
  }, [timer.queue])

  const remaining = remainingOf(timer)
  const finished = isFinished(timer)
  const cur = current(timer)
  const curInfo = cur ? resolveItem(data, cur) : null
  const used = timer.queue.length
  const handDeg = finished
    ? used * SLOT_DEG
    : (timer.index + (SLOT_MS - remaining) / SLOT_MS) * SLOT_DEG
  const done = timer.queue.filter(q => q.status === 'done').length
  const unfinished = timer.queue.filter(q => q.status !== 'done').length

  return (
    <Sheet title="Minutero" onClose={onClose} className="timer-sheet">
      <p className="muted small center">
        Tareas de 2 minutos, de una en una · {used}/{MAX_SLOTS} · {used * 2} de 20 min
      </p>

      <div className={`clock ${timer.running ? 'running' : ''}`}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Reloj: ${used} tareas, quedan ${fmtClock(remaining)} de la actual`}>
          <defs>
            <radialGradient id="face" cx="50%" cy="45%" r="60%">
              <stop offset="0%" stopColor="rgba(120,150,255,0.16)" />
              <stop offset="100%" stopColor="rgba(10,16,40,0.0)" />
            </radialGradient>
          </defs>
          <circle cx={C} cy={C} r={R + 30} fill="url(#face)" />
          <circle cx={C} cy={C} r={R} className="clock-track" />

          {Array.from({ length: 20 }, (_, k) => {
            const long = k % 2 === 0
            const [x0, y0] = pt(k * 18, R + 14)
            const [x1, y1] = pt(k * 18, R + (long ? 24 : 19))
            return <line key={k} x1={x0} y1={y0} x2={x1} y2={y1} className={long ? 'tick long' : 'tick'} />
          })}
          {[0, 5, 10, 15].map(min => {
            const [x, y] = pt(min * 18, R + 36)
            return <text key={min} x={x} y={y} className="clock-num">{min}</text>
          })}

          {timer.queue.map((q, i) => {
            const { category } = resolveItem(data, q)
            return (
              <path key={q.mid} d={arc(R, i * SLOT_DEG + 3, (i + 1) * SLOT_DEG - 3)}
                className={`seg ${q.status} ${i === timer.index && !finished ? 'current' : ''}`}
                style={{ '--rgb': hexToRgb(category?.color) }} />
            )
          })}

          {!finished && used > 0 && (
            <path d={arc(R - 22, 0, Math.max(0.01, Math.min(359.9, handDeg)))} className="elapsed" />
          )}

          <g className="hand" style={{ transform: `rotate(${handDeg}deg)`, transformOrigin: `${C}px ${C}px` }}>
            <line x1={C} y1={C - 62} x2={C} y2={C - R + 30} />
            <circle cx={C} cy={C - R + 30} r="4" />
          </g>

          {timer.queue.map((q, i) => {
            const { category } = resolveItem(data, q)
            const [x, y] = pt((i + 0.5) * SLOT_DEG, R)
            const isCur = i === timer.index && !finished
            return (
              <g key={q.mid} className={`slot-bubble ${q.status} ${isCur ? 'current' : ''}`} style={{ '--rgb': hexToRgb(category?.color), transformOrigin: `${x}px ${y}px` }}>
                <circle cx={x} cy={y} r={isCur ? 22 : 17} />
                <text x={x} y={y}>{STATUS_ICON[q.status] || i + 1}</text>
              </g>
            )
          })}

          {bursts.map(b => {
            const [x, y] = pt((b.i + 0.5) * SLOT_DEG, R)
            const q = timer.queue[b.i]
            const color = hexToRgb(q ? resolveItem(data, q).category?.color : null)
            return (
              <g key={b.key} className="svg-burst" style={{ '--rgb': color }}>
                {Array.from({ length: 12 }, (_, k) => (
                  <circle key={k} cx={x} cy={y} r="3.5" style={{ '--dx': `${Math.cos((k / 12) * 6.283) * 34}px`, '--dy': `${Math.sin((k / 12) * 6.283) * 34}px` }} />
                ))}
              </g>
            )
          })}

          <circle cx={C} cy={C} r="56" className="clock-center" />
          <text x={C} y={C - 4} className="clock-time">{used ? fmtClock(finished ? 0 : remaining) : '2:00'}</text>
          <text x={C} y={C + 20} className="clock-sub">
            {!used ? 'vacío' : finished ? 'terminado' : timer.running ? `tarea ${timer.index + 1}` : 'en pausa'}
          </text>
        </svg>
      </div>

      {!used && (
        <div className="note">
          Abre una burbuja, despliega un paso y pulsa <b>⚡ Trocear en 2 min</b>. Después, <b>⏱ Al minutero</b>.
          Caben hasta 10 tareas: 20 minutos como máximo.
        </div>
      )}

      {cur && !finished && (
        <div className="now-card" style={{ '--rgb': hexToRgb(curInfo?.category?.color) }}>
          <span className="eyebrow">{curInfo?.category?.emoji} {curInfo?.nodo?.texto || 'Paso eliminado'}</span>
          <p className="now-text">{curInfo?.micro?.texto || 'Esta subtarea ya no existe'}</p>
          <div className="row-actions">
            <button className="btn ghost" onClick={onSkip}>⏭ Saltar</button>
            <button className="btn primary grow" onClick={onToggleRun}>{timer.running ? '⏸ Pausa' : remaining < SLOT_MS ? '▶ Seguir' : '▶ Empezar'}</button>
            <button className="btn success" onClick={onDone}>✓ Hecha</button>
          </div>
        </div>
      )}

      {finished && (
        <div className="now-card done-card">
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: 16 }, (_, k) => (
              <i key={k} style={{ left: `${(k * 37) % 100}%`, '--s': `${6 + (k % 5) * 3}px`, '--d': `${1.6 + (k % 4) * 0.35}s`, '--delay': `${(k % 6) * 0.12}s`, '--h': `${(k * 47) % 360}` }} />
            ))}
          </div>
          <p className="now-text">🎉 Sesión terminada</p>
          <p className="muted small">{done} {done === 1 ? 'hecha' : 'hechas'}{unfinished ? ` · ${unfinished} sin terminar` : ''}</p>
          <div className="row-actions">
            <button className="btn ghost grow" onClick={onClear}>Vaciar minutero</button>
            {unfinished > 0 && <button className="btn primary grow" onClick={onRetry}>Repetir pendientes</button>}
          </div>
        </div>
      )}

      {used > 0 && (
        <>
          <div className="label-row">
            <span className="eyebrow">Cola</span>
            {!finished && <button className="link-btn" onClick={onClear}>Vaciar</button>}
          </div>
          <ol className="queue">
            {timer.queue.map((q, i) => {
              const { micro, category } = resolveItem(data, q)
              return (
                <li key={q.mid} className={`queue-item ${q.status} ${i === timer.index && !finished ? 'current' : ''}`} style={{ '--rgb': hexToRgb(category?.color) }}>
                  <span className="queue-dot">{STATUS_ICON[q.status] || i + 1}</span>
                  <span className="queue-text">{micro?.texto || '(eliminada)'}</span>
                  <span className="sr-only">{STATUS_LABEL[q.status]}</span>
                  <button className="icon-btn small" onClick={() => onRemove(i)} aria-label="Quitar del minutero">×</button>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </Sheet>
  )
}
