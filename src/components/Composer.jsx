import { useEffect, useRef, useState } from 'react'
import Sheet from './Sheet'
import { hexToRgb } from '../lib/util'
import { MAX_TEXT } from '../lib/storage'

export default function Composer({ categories, onAdd, onClose, onEditCategories }) {
  const [text, setText] = useState('')
  const [cat, setCat] = useState(categories[0]?.id)
  const [listening, setListening] = useState(false)
  const inputRef = useRef(null)
  const recog = useRef(null)

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 80)
    return () => { clearTimeout(t); recog.current?.stop() }
  }, [])

  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

  const toggleVoice = () => {
    if (listening) { recog.current?.stop(); return }
    const r = new SR()
    r.lang = 'es-ES'
    r.continuous = false
    r.interimResults = false
    r.onresult = e => setText(p => `${p} ${e.results[0][0].transcript}`.trim())
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    recog.current = r
    r.start()
    setListening(true)
  }

  const submit = () => {
    if (!text.trim()) return
    onAdd(text.trim(), cat)
  }

  return (
    <Sheet title="Nuevo pensamiento" onClose={onClose}>
      <div className="composer-field">
        <textarea
          ref={inputRef}
          value={text}
          maxLength={MAX_TEXT}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() } }}
          placeholder="¿Qué está flotando en tu mente?"
          rows={3}
          aria-label="Texto del pensamiento"
        />
        {SR && (
          <button
            className={`mic ${listening ? 'on' : ''}`}
            onClick={toggleVoice}
            aria-pressed={listening}
            aria-label={listening ? 'Parar dictado' : 'Dictar por voz'}
          >🎙</button>
        )}
      </div>

      <div className="label-row">
        <span className="eyebrow">Categoría</span>
        <button className="link-btn" onClick={onEditCategories}>Editar categorías</button>
      </div>
      <div className="chips" role="radiogroup" aria-label="Categoría">
        {categories.map(c => (
          <button
            key={c.id}
            role="radio"
            aria-checked={cat === c.id}
            className={`chip ${cat === c.id ? 'on' : ''}`}
            style={{ '--rgb': hexToRgb(c.color) }}
            onClick={() => setCat(c.id)}
          >
            <span aria-hidden="true">{c.emoji}</span> {c.nombre}
          </button>
        ))}
      </div>

      <div className="row-actions">
        <button className="btn ghost" onClick={onClose}>Cancelar</button>
        <button className="btn primary grow" onClick={submit} disabled={!text.trim()}>Soltar burbuja 🫧</button>
      </div>
    </Sheet>
  )
}
