import { useEffect, useState } from 'react'
import Sheet from './Sheet'
import EditableText from './EditableText'
import { daysSince, fmtDate, hexToRgb, isDormant, progressOf, uid } from '../lib/util'
import { MAX_SLOTS } from '../lib/timer'
import { sfx } from '../lib/feedback'

function Check({ done, onToggle, label }) {
  const [pop, setPop] = useState(false)
  useEffect(() => {
    if (!pop) return
    const t = setTimeout(() => setPop(false), 900)
    return () => clearTimeout(t)
  }, [pop])
  const click = () => {
    if (!done) { sfx('check'); setPop(true) }
    onToggle()
  }
  return (
    <button className={`check ${done ? 'on' : ''} ${pop ? 'pop' : ''}`} onClick={click} role="checkbox" aria-checked={done} aria-label={label}>
      {done && '✓'}
    </button>
  )
}

function AddLine({ placeholder, onAdd, small }) {
  const [v, setV] = useState('')
  const add = () => { if (v.trim()) { onAdd(v.trim()); setV('') } }
  return (
    <div className={`add-line ${small ? 'small' : ''}`}>
      <input
        value={v}
        maxLength={200}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={e => setV(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
      />
      <button className="btn tiny" onClick={add} disabled={!v.trim()} aria-label="Añadir">+</button>
    </div>
  )
}

function Step({ nodo, index, busy, inQueue, freeSlots, onUpdateNodo, onRemove, onToggleMicro, onMicro, onEnqueue }) {
  const [open, setOpen] = useState(nodo.micro.length > 0)
  const hasMicro = nodo.micro.length > 0
  useEffect(() => { if (hasMicro) setOpen(true) }, [hasMicro])
  const microDone = nodo.micro.filter(m => m.completado).length
  const pendingMicro = nodo.micro.filter(m => !m.completado && !inQueue.has(m.id)).length
  const slicing = busy === `micro:${nodo.id}`

  const setMicro = fn => onUpdateNodo(n => ({ ...n, micro: fn(n.micro) }))

  return (
    <li className={`step ${nodo.completado ? 'done' : ''}`} style={{ '--i': index }}>
      <div className="step-row">
        <Check done={nodo.completado} label={`Paso ${index + 1} hecho`} onToggle={() => onUpdateNodo(n => ({ ...n, completado: !n.completado }))} />
        <EditableText className="step-text" value={nodo.texto} label="Editar paso" onSave={texto => onUpdateNodo(n => ({ ...n, texto }))} />
        {nodo.micro.length > 0 && <span className="pill" title="Subtareas de 2 min">⚡ {microDone}/{nodo.micro.length}</span>}
        <button className={`icon-btn chevron ${open ? 'open' : ''}`} onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="Más opciones del paso">⌄</button>
      </div>

      {open && (
        <div className="step-body">
          {nodo.micro.length > 0 && (
            <ul className="micro-list">
              {nodo.micro.map((m, j) => (
                <li key={m.id} className={`micro ${m.completado ? 'done' : ''}`} style={{ '--i': j }}>
                  <Check done={m.completado} label="Subtarea hecha" onToggle={() => onToggleMicro(m.id)} />
                  <EditableText className="micro-text" value={m.texto} label="Editar subtarea" onSave={texto => setMicro(list => list.map(x => (x.id === m.id ? { ...x, texto } : x)))} />
                  {inQueue.has(m.id) && <span className="pill subtle" title="En el minutero">⏱</span>}
                  <button className="icon-btn small" onClick={() => setMicro(list => list.filter(x => x.id !== m.id))} aria-label="Borrar subtarea">×</button>
                </li>
              ))}
            </ul>
          )}
          {nodo.micro.length < MAX_SLOTS && (
            <AddLine small placeholder="Añadir subtarea de 2 min" onAdd={texto => setMicro(list => [...list, { id: uid(), texto, completado: false }])} />
          )}
          <div className="step-actions">
            <button className="btn soft small" onClick={onMicro} disabled={!!busy}>
              {slicing ? 'Troceando…' : nodo.micro.length ? '⚡ Volver a trocear' : '⚡ Trocear en 2 min'}
            </button>
            {nodo.micro.length > 0 && (
              <button className="btn soft small" onClick={onEnqueue} disabled={!pendingMicro || !freeSlots}
                title={!freeSlots ? 'El minutero está lleno (20 min)' : ''}>
                ⏱ Al minutero{pendingMicro ? ` (${pendingMicro})` : ''}
              </button>
            )}
            <button className="btn danger-ghost small" onClick={onRemove}>Borrar paso</button>
          </div>
        </div>
      )}
    </li>
  )
}

export default function Detail({
  thought, categories, busy, aiError, inQueue, freeSlots,
  onUpdate, onClose, onComplete, onDelete, onDecompose, onMicro, onReview, onEnqueue, onToggleMicro, onClearError, onOpenSettings,
}) {
  const [picking, setPicking] = useState(false)
  const cat = categories.find(c => c.id === thought.categoria)
  const dormant = isDormant(thought)
  const done = thought.nodos.filter(n => n.completado).length

  const updateNodo = id => fn => onUpdate(t => {
    const nodos = t.nodos.map(n => {
      if (n.id !== id) return n
      const next = fn(n)
      // A step whose 2-minute sub-tasks are all done is done too.
      const allMicro = next.micro.length > 0 && next.micro.every(m => m.completado)
      const microChanged = next.micro !== n.micro
      return microChanged && allMicro ? { ...next, completado: true } : next
    })
    return { ...t, nodos }
  })

  return (
    <Sheet onClose={onClose} labelledBy="detail-title" className="detail">
      <div className="detail-head">
        <button className="cat-tag" style={{ '--rgb': hexToRgb(cat?.color) }} onClick={() => setPicking(p => !p)} aria-expanded={picking}>
          <span aria-hidden="true">{cat?.emoji}</span> {cat?.nombre} <span className="caret" aria-hidden="true">⌄</span>
        </button>
        <span className="muted small">{fmtDate(thought.fecha)}{dormant && ' · 💤 dormida'}</span>
        <button className="icon-btn" onClick={onClose} aria-label="Cerrar">×</button>
      </div>

      {picking && (
        <div className="chips compact">
          {categories.map(c => (
            <button key={c.id} className={`chip ${c.id === thought.categoria ? 'on' : ''}`} style={{ '--rgb': hexToRgb(c.color) }}
              onClick={() => { onUpdate(t => ({ ...t, categoria: c.id })); setPicking(false) }}>
              <span aria-hidden="true">{c.emoji}</span> {c.nombre}
            </button>
          ))}
        </div>
      )}

      <h2 id="detail-title" className="detail-title">
        <EditableText multiline maxLength={500} value={thought.texto} label="Editar pensamiento" onSave={texto => onUpdate(t => ({ ...t, texto }))} />
      </h2>

      {thought.nodos.length > 0 && (() => {
        const p = progressOf(thought)
        return (
          <div className={`progress ${p >= 1 ? 'full' : ''}`} style={{ '--rgb': hexToRgb(cat?.color), '--p': p }}
            role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} aria-label="Avance">
            <span className="progress-bar" />
            <span className="progress-label">{p >= 1 ? '✨ Todo hecho · ¡ya puedes explotarla!' : `${Math.round(p * 100)}% hecho`}</span>
          </div>
        )
      })()}

      {dormant && (
        thought.dormantMsg
          ? <div className="note warn">💡 {thought.dormantMsg}</div>
          : <button className="btn warn-soft full" onClick={onReview} disabled={!!busy}>
              {busy === 'review' ? 'Revisando…' : `💤 Lleva ${daysSince(thought.fecha)} días flotando · Revisar con IA`}
            </button>
      )}

      {aiError && (
        <div className="note error" role="alert">
          <span>⚠️ {aiError.msg}</span>
          <span className="note-actions">
            {aiError.settings && <button className="link-btn" onClick={onOpenSettings}>Abrir ajustes</button>}
            <button className="icon-btn small" onClick={onClearError} aria-label="Cerrar aviso">×</button>
          </span>
        </div>
      )}

      <div className="label-row">
        <span className="eyebrow">Pasos {thought.nodos.length > 0 && `· ${done}/${thought.nodos.length}`}</span>
        <button className="link-btn" onClick={onDecompose} disabled={!!busy}>
          {busy === 'decompose' ? '✨ Pensando…' : thought.nodos.length ? '↺ Regenerar con IA' : ''}
        </button>
      </div>

      {thought.nodos.length === 0 && (
        <button className="btn ai full" onClick={onDecompose} disabled={!!busy}>
          {busy === 'decompose' ? '✨ Pensando…' : '✨ Descomponer con IA'}
        </button>
      )}

      {thought.nodos.length > 0 && (
        <ol className="steps">
          {thought.nodos.map((n, i) => (
            <Step
              key={n.id}
              nodo={n}
              index={i}
              busy={busy}
              inQueue={inQueue}
              freeSlots={freeSlots}
              onUpdateNodo={updateNodo(n.id)}
              onRemove={() => onUpdate(t => ({ ...t, nodos: t.nodos.filter(x => x.id !== n.id) }))}
              onToggleMicro={mid => onToggleMicro(n.id, mid)}
              onMicro={() => onMicro(n.id)}
              onEnqueue={() => onEnqueue(n.id)}
            />
          ))}
        </ol>
      )}
      <AddLine placeholder="Añadir un paso a mano" onAdd={texto => onUpdate(t => ({ ...t, nodos: [...t.nodos, { id: uid(), texto, completado: false, micro: [] }] }))} />

      <div className="row-actions detail-actions">
        <button className="btn danger-ghost" onClick={onDelete}>🗑 Eliminar</button>
        <button className="btn success grow" onClick={onComplete}>✓ Marcar cumplida</button>
      </div>
    </Sheet>
  )
}
