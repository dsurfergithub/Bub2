import { useEffect, useRef } from 'react'

/** Bottom sheet dialog: closes with Esc or by tapping the backdrop. */
export default function Sheet({ title, onClose, children, className = '', labelledBy }) {
  const panelRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const onKey = e => {
      if (e.key !== 'Escape') return
      // With stacked sheets, only the top one closes.
      const all = document.querySelectorAll('.backdrop')
      if (all[all.length - 1] === panelRef.current?.parentElement) closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.activeElement
    panelRef.current?.focus({ preventScroll: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.({ preventScroll: true })
    }
  }, [])

  return (
    <div className="backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        className={`sheet ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : title}
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        <div className="sheet-grip" aria-hidden="true" />
        {title && (
          <div className="sheet-head">
            <h2 className="sheet-title">{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Cerrar">×</button>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
