import { useEffect } from 'react'

export default function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(onClose, toast.action ? 6000 : 3500)
    return () => clearTimeout(t)
  }, [toast, onClose])

  return (
    <div className="toast-wrap" aria-live="polite">
      {toast && (
        <div className={`toast ${toast.tone || ''}`} key={toast.key}>
          <span>{toast.msg}</span>
          {toast.action && (
            <button className="toast-action" onClick={() => { toast.action.run(); onClose() }}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
