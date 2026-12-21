import { useState } from 'react'
import { daysBetween, hexToRgb } from '../lib/util'

export default function Stats({ thoughts, categories, analyze, onOpenSettings }) {
  const [themes, setThemes] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const active = thoughts.filter(t => t.estado === 'activo')
  const done = thoughts.filter(t => t.estado === 'cumplido')
  const removed = thoughts.filter(t => t.estado === 'eliminado')
  const avg = done.length
    ? Math.round(done.reduce((s, t) => s + daysBetween(t.fecha, t.cerradoEn || t.fecha), 0) / done.length)
    : null
  const micro = thoughts.flatMap(t => t.nodos.flatMap(n => n.micro))
  const microDone = micro.filter(m => m.completado).length
  const max = Math.max(1, ...categories.map(c => thoughts.filter(t => t.categoria === c.id && t.estado !== 'eliminado').length))
  const byId = Object.fromEntries(thoughts.map(t => [t.id, t]))

  const run = async () => {
    setLoading(true)
    setError(null)
    try { setThemes(await analyze(done)) } catch (e) { setError(e) }
    setLoading(false)
  }

  return (
    <div className="page">
      <div className="kpis">
        {[
          { label: 'Flotando', val: active.length, rgb: '99,179,237' },
          { label: 'Cumplidas', val: done.length, rgb: '52,211,153' },
          { label: 'Eliminadas', val: removed.length, rgb: '248,113,113' },
        ].map(k => (
          <div key={k.label} className="kpi" style={{ '--rgb': k.rgb }}>
            <span className="kpi-val">{k.val}</span>
            <span className="kpi-label">{k.label}</span>
          </div>
        ))}
      </div>

      <div className="kpis two">
        <div className="kpi" style={{ '--rgb': '167,139,250' }}>
          <span className="kpi-val">{avg ?? '—'}</span>
          <span className="kpi-label">días de media hasta cumplir</span>
        </div>
        <div className="kpi" style={{ '--rgb': '251,191,36' }}>
          <span className="kpi-val">{microDone}<small>/{micro.length}</small></span>
          <span className="kpi-label">tareas de 2 min hechas</span>
        </div>
      </div>

      <h3 className="eyebrow">Por categoría</h3>
      <ul className="bars">
        {categories.map(c => {
          const a = thoughts.filter(t => t.categoria === c.id && t.estado === 'activo').length
          const d = thoughts.filter(t => t.categoria === c.id && t.estado === 'cumplido').length
          return (
            <li key={c.id} className="bar-row" style={{ '--rgb': hexToRgb(c.color) }}>
              <span className="bar-label"><span aria-hidden="true">{c.emoji}</span> {c.nombre}</span>
              <span className="bar-track" aria-hidden="true">
                <span className="bar done" style={{ width: `${(d / max) * 100}%` }} />
                <span className="bar active" style={{ width: `${(a / max) * 100}%` }} />
              </span>
              <span className="bar-num">{d} ✓ · {a}</span>
            </li>
          )
        })}
      </ul>
      <p className="muted small legend"><span className="key done" /> cumplidas <span className="key active" /> flotando</p>

      <h3 className="eyebrow">Temas con IA</h3>
      {!done.length && <p className="empty-line">Cumple alguna burbuja para analizar tus temas.</p>}
      {done.length > 0 && !themes && (
        <button className="btn ai full" onClick={run} disabled={loading}>{loading ? '✨ Analizando…' : '✨ Analizar lo que he cumplido'}</button>
      )}
      {error && (
        <div className="note error" role="alert">
          ⚠️ {error.msg}
          {error.settings && <button className="link-btn" onClick={onOpenSettings}>Abrir ajustes</button>}
        </div>
      )}
      {themes?.map((th, i) => (
        <div key={i} className="theme-card" style={{ animationDelay: `${i * 60}ms` }}>
          <div className="theme-head"><span>{th.emoji}</span><b>{th.nombre}</b><span className="muted small">{th.ids.length}</span></div>
          {th.resumen && <p className="muted small">{th.resumen}</p>}
          <ul>
            {th.ids.map(id => byId[id]).filter(Boolean).map(t => <li key={t.id}>{t.texto}</li>)}
          </ul>
        </div>
      ))}
      {themes && <button className="btn ghost full" onClick={() => setThemes(null)}>↺ Volver a analizar</button>}
    </div>
  )
}
