import { useMemo, useRef, useState } from 'react'
import Sheet from './Sheet'
import { buildTextExport, copyText, downloadBackup } from '../lib/export'
import { parseBackup } from '../lib/storage'
import { sfx } from '../lib/feedback'

export default function ExportSheet({ data, onImport, notify, onClose }) {
  const [includeDone, setIncludeDone] = useState(false)
  const [importError, setImportError] = useState(null)
  const areaRef = useRef(null)
  const fileRef = useRef(null)
  const text = useMemo(() => buildTextExport(data, { includeDone }), [data, includeDone])
  const canShare = typeof navigator !== 'undefined' && !!navigator.share

  const copy = async () => {
    const ok = await copyText(text, areaRef.current)
    sfx(ok ? 'copy' : 'error')
    notify(ok ? 'Lista copiada. Ya puedes pegarla donde quieras.' : 'No se pudo copiar. Selecciona el texto y cópialo a mano.')
  }

  const onFile = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImportError(null)
    try {
      const parsed = parseBackup(await file.text())
      const n = parsed.thoughts.length
      if (!window.confirm(`Se reemplazarán tus datos actuales por la copia (${n} burbujas). ¿Continuar?`)) return
      onImport(parsed)
    } catch (err) {
      setImportError(err.message)
    }
  }

  return (
    <Sheet title="Exportar" onClose={onClose}>
      <section className="settings-section">
        <h3 className="section-title">Copiar lista</h3>
        <p className="muted small">Todas tus burbujas, con pasos y subtareas, en texto para pegar en notas, chats o correo.</p>
        <label className="toggle">
          <input type="checkbox" checked={includeDone} onChange={e => setIncludeDone(e.target.checked)} />
          <span>Incluir cumplidas</span>
        </label>
        <textarea ref={areaRef} className="export-preview" readOnly value={text} rows={9} aria-label="Vista previa del texto" />
        <div className="row-actions">
          <button className="btn primary grow" onClick={copy}>📋 Copiar</button>
          {canShare && <button className="btn soft" onClick={() => navigator.share({ title: 'Bubbulú', text }).catch(() => {})}>Compartir</button>}
        </div>
      </section>

      <section className="settings-section">
        <h3 className="section-title">Copia de seguridad</h3>
        <p className="muted small">Guarda un archivo con todo (sin tu API key) para pasarlo a otro móvil o navegador.</p>
        <div className="row-actions">
          <button className="btn soft grow" onClick={() => { downloadBackup(data); sfx('copy'); notify('Copia descargada.') }}>⬇ Descargar copia</button>
          <button className="btn soft grow" onClick={() => fileRef.current?.click()}>⬆ Importar copia</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
        {importError && <div className="note error" role="alert">⚠️ {importError}</div>}
      </section>
    </Sheet>
  )
}
