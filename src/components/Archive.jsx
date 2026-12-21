import { useState } from 'react'
import { daysBetween, fmtDate, hexToRgb } from '../lib/util'

const spanLabel = d => (d === 0 ? 'el mismo día' : d === 1 ? 'en 1 día' : `en ${d} días`)

export default function Archive({ thoughts, categories, onRestore, onPurge, onEmpty }) {
  const [tab, setTab] = useState('cumplido')
  const list = thoughts
    .filter(t => t.estado === tab)
    .sort((a, b) => new Date(b.cerradoEn || b.fecha) - new Date(a.cerradoEn || a.fecha))
  const catById = Object.fromEntries(categories.map(c => [c.id, c]))
  const count = estado => thoughts.filter(t => t.estado === estado).length

  return (
    <div className="page">
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={tab === 'cumplido'} className={tab === 'cumplido' ? 'on' : ''} onClick={() => setTab('cumplido')}>
          ✓ Cumplidas · {count('cumplido')}
        </button>
        <button role="tab" aria-selected={tab === 'eliminado'} className={tab === 'eliminado' ? 'on' : ''} onClick={() => setTab('eliminado')}>
          🗑 Papelera · {count('eliminado')}
        </button>
      </div>

      {!list.length && (
        <p className="empty-line">{tab === 'cumplido' ? 'Aún no has cumplido ninguna burbuja.' : 'La papelera está vacía.'}</p>
      )}

      <ul className="archive-list">
        {list.map(t => {
          const c = catById[t.categoria]
          return (
            <li key={t.id} className="archive-item" style={{ '--rgb': hexToRgb(c?.color) }}>
              <span className="archive-emoji" aria-hidden="true">{c?.emoji}</span>
              <div className="archive-body">
                <p className="archive-text">{t.texto}</p>
                <p className="muted small">
                  {fmtDate(t.fecha)} → {fmtDate(t.cerradoEn || t.fecha)}
                  {tab === 'cumplido' && ` · ${spanLabel(daysBetween(t.fecha, t.cerradoEn || t.fecha))}`}
                  {t.nodos.length > 0 && ` · ${t.nodos.length} pasos`}
                </p>
              </div>
              <div className="archive-actions">
                <button className="btn soft small" onClick={() => onRestore(t.id)}>↩ Restaurar</button>
                {tab === 'eliminado' && <button className="icon-btn small" onClick={() => onPurge(t.id)} aria-label="Borrar para siempre">×</button>}
              </div>
            </li>
          )
        })}
      </ul>

      {tab === 'eliminado' && list.length > 0 && (
        <button className="btn danger-ghost full" onClick={onEmpty}>Vaciar papelera</button>
      )}
    </div>
  )
}
