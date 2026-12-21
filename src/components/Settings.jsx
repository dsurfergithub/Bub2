import { useState } from 'react'
import Sheet from './Sheet'
import { PROVIDERS, errorMessage, listModels } from '../lib/ai'
import { COLOR_NAMES, PALETTE } from '../lib/storage'
import { hexToRgb, uid } from '../lib/util'
import { sfx } from '../lib/feedback'

const EMOJI_IDEAS = ['💼', '🏠', '❤️', '💡', '🎯', '📚', '💪', '🧘', '💸', '🛒', '✈️', '🎨', '🔥', '🌱', '🫧', '⭐']

function AISection({ settings, setSettings, notice }) {
  const p = settings.provider
  const info = PROVIDERS[p]
  const key = settings.keys[p]
  const [show, setShow] = useState(false)
  const [status, setStatus] = useState(null) // { tone, msg }
  const [testing, setTesting] = useState(false)
  const [models, setModels] = useState({})

  const set = fn => setSettings(s => fn(structuredClone(s)))
  const setKey = v => { set(s => { s.keys[p] = v.trim(); return s }); setStatus(null) }

  const test = async () => {
    setTesting(true)
    setStatus(null)
    try {
      const list = await listModels(p, key)
      setModels(m => ({ ...m, [p]: list }))
      const model = settings.models[p]
      const ok = list.includes(model)
      if (!ok && list.length) {
        const pick = list.includes(info.defaultModel) ? info.defaultModel : list[0]
        set(s => { s.models[p] = pick; return s })
      }
      setStatus({ tone: 'ok', msg: `Conectado a ${info.name}. ${list.length} modelos disponibles.${!ok && list.length ? ' He elegido uno que funciona.' : ''}` })
    } catch (e) {
      setStatus({ tone: 'error', msg: errorMessage(e) })
    }
    setTesting(false)
  }

  const modelList = models[p]

  return (
    <section className="settings-section" aria-labelledby="ai-h">
      <h3 id="ai-h" className="section-title">Inteligencia artificial</h3>
      {notice && <div className="note warn">{notice}</div>}

      <div className="segmented" role="radiogroup" aria-label="Proveedor">
        {Object.entries(PROVIDERS).map(([id, prov]) => (
          <button key={id} role="radio" aria-checked={p === id} className={p === id ? 'on' : ''}
            onClick={() => { set(s => { s.provider = id; return s }); setStatus(null) }}>
            {prov.name}{settings.keys[id] ? ' ●' : ''}
          </button>
        ))}
      </div>

      <label className="field">
        <span className="field-label">API key de {info.name}</span>
        <span className="key-input">
          <input
            type={show ? 'text' : 'password'}
            value={key}
            placeholder={info.keyHint}
            autoComplete="off"
            spellCheck={false}
            onChange={e => setKey(e.target.value)}
          />
          <button type="button" className="icon-btn small" onClick={() => setShow(v => !v)} aria-label={show ? 'Ocultar clave' : 'Mostrar clave'}>
            {show ? '🙈' : '👁'}
          </button>
        </span>
      </label>
      <p className="muted small">
        ¿No tienes? Consíguela gratis en <a href={info.keyUrl} target="_blank" rel="noreferrer">{new URL(info.keyUrl).host}</a>.
        Se guarda solo en este navegador y no va en las copias de seguridad. No la pongas en un ordenador compartido.
      </p>

      <div className="row-actions">
        <button className="btn soft grow" onClick={test} disabled={!key || testing}>{testing ? 'Probando…' : 'Probar conexión'}</button>
        {key && <button className="btn danger-ghost" onClick={() => { setKey(''); setModels(m => ({ ...m, [p]: undefined })) }}>Borrar clave</button>}
      </div>
      {status && <div className={`note ${status.tone}`} role="status">{status.msg}</div>}

      <label className="field">
        <span className="field-label">Modelo</span>
        {modelList?.length ? (
          <select value={settings.models[p]} onChange={e => set(s => { s.models[p] = e.target.value; return s })}>
            {!modelList.includes(settings.models[p]) && <option value={settings.models[p]}>{settings.models[p]}</option>}
            {modelList.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        ) : (
          <input value={settings.models[p]} spellCheck={false} onChange={e => set(s => { s.models[p] = e.target.value.trim(); return s })} />
        )}
      </label>
      {!modelList && <p className="muted small">Pulsa «Probar conexión» para ver la lista de modelos.</p>}
    </section>
  )
}

function CategoryRow({ c, canDelete, onChange, onDelete }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="cat-row" style={{ '--rgb': hexToRgb(c.color) }}>
      <div className="cat-line">
        <button className="cat-emoji" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={`Cambiar símbolo y color de ${c.nombre}`}>{c.emoji}</button>
        <input className="cat-name" value={c.nombre} maxLength={40} aria-label="Nombre de la categoría"
          onChange={e => onChange({ nombre: e.target.value })}
          onBlur={e => { if (!e.target.value.trim()) onChange({ nombre: 'Sin nombre' }) }} />
        <button className="cat-color" onClick={() => setOpen(o => !o)} aria-label={`Color de ${c.nombre}: ${COLOR_NAMES[c.color] || c.color}. Cambiar`} />
        <button className="icon-btn small" onClick={onDelete} disabled={!canDelete} aria-label={`Borrar ${c.nombre}`}>🗑</button>
      </div>
      {open && (
        <div className="cat-edit">
          <label className="field inline">
            <span className="field-label">Símbolo</span>
            <input className="emoji-input" value={c.emoji} maxLength={8} aria-label="Símbolo"
              onChange={e => onChange({ emoji: e.target.value })}
              onBlur={e => { if (!e.target.value.trim()) onChange({ emoji: '🫧' }) }} />
          </label>
          <div className="emoji-ideas">
            {EMOJI_IDEAS.map(em => <button key={em} onClick={() => onChange({ emoji: em })} aria-label={`Usar ${em}`}>{em}</button>)}
          </div>
          <span className="field-label">Color · {COLOR_NAMES[c.color] || 'Personalizado'}</span>
          <div className="swatches" role="radiogroup" aria-label="Color">
            {PALETTE.map(col => (
              <button key={col} role="radio" aria-checked={c.color === col} aria-label={COLOR_NAMES[col]} title={COLOR_NAMES[col]}
                className={`swatch ${c.color === col ? 'on' : ''}`} style={{ '--rgb': hexToRgb(col) }}
                onClick={() => onChange({ color: col })} />
            ))}
            <label className={`swatch custom ${PALETTE.includes(c.color) ? '' : 'on'}`} title="Elegir otro color" style={{ '--rgb': hexToRgb(c.color) }}>
              <input type="color" value={c.color} onChange={e => onChange({ color: e.target.value })} aria-label="Elegir cualquier color" />
            </label>
          </div>
          <div className="cat-preview" aria-hidden="true">
            <span className="cat-preview-bubble"><span>{c.emoji}</span></span>
            <span className="muted small">Así se verán sus burbujas</span>
          </div>
        </div>
      )}
    </li>
  )
}

export default function Settings({ settings, setSettings, categories, onCategories, onDeleteCategory, onResetCategories, notice, onClose }) {
  const change = id => patch => onCategories(list => list.map(c => (c.id === id ? { ...c, ...patch } : c)))
  const add = () => onCategories(list => {
    const used = new Set(list.map(c => c.color))
    const color = PALETTE.find(p => !used.has(p)) || PALETTE[list.length % PALETTE.length]
    return [...list, { id: uid(), nombre: 'Nueva categoría', emoji: '🫧', color }]
  })

  return (
    <Sheet title="Ajustes" onClose={onClose} className="settings">
      <AISection settings={settings} setSettings={setSettings} notice={notice} />

      <section className="settings-section" aria-labelledby="fx-h">
        <h3 id="fx-h" className="section-title">Sonido y vibración</h3>
        <label className="toggle">
          <input type="checkbox" checked={settings.sound} onChange={e => setSettings(s => ({ ...s, sound: e.target.checked }))} />
          <span>Sonidos (burbujas, pasos, minutero)</span>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={settings.haptics} onChange={e => setSettings(s => ({ ...s, haptics: e.target.checked }))} />
          <span>Vibración en el móvil</span>
        </label>
        <button className="btn soft" onClick={() => { sfx('pop'); setTimeout(() => sfx('magic'), 250) }} disabled={!settings.sound && !settings.haptics}>
          🔊 Probar
        </button>
      </section>

      <section className="settings-section" aria-labelledby="cat-h">
        <h3 id="cat-h" className="section-title">Categorías</h3>
        <p className="muted small">Toca el símbolo o el círculo de color para cambiarlos.</p>
        <ul className="cat-list">
          {categories.map(c => (
            <CategoryRow key={c.id} c={c} canDelete={categories.length > 1} onChange={change(c.id)} onDelete={() => onDeleteCategory(c.id)} />
          ))}
        </ul>
        <div className="row-actions">
          <button className="btn soft grow" onClick={add}>+ Añadir categoría</button>
          <button className="btn ghost" onClick={onResetCategories}>Restaurar</button>
        </div>
      </section>
    </Sheet>
  )
}
