import { useEffect, useRef, useState } from 'react'

/** Text that turns into an input when tapped. Enter saves, Esc cancels. */
export default function EditableText({ value, onSave, className = '', multiline = false, label = 'Editar texto', maxLength = 200 }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const ref = useRef(null)

  useEffect(() => { if (!editing) setDraft(value) }, [value, editing])
  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus()
      const len = ref.current.value.length
      ref.current.setSelectionRange(len, len)
    }
  }, [editing])

  const commit = () => {
    const v = draft.trim()
    if (v && v !== value) onSave(v)
    setEditing(false)
  }
  const onKeyDown = e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit() }
    if (e.key === 'Escape') { e.stopPropagation(); setDraft(value); setEditing(false) }
  }

  if (editing) {
    const Tag = multiline ? 'textarea' : 'input'
    return (
      <Tag
        ref={ref}
        className={`edit-input ${className}`}
        value={draft}
        maxLength={maxLength}
        rows={multiline ? 3 : undefined}
        aria-label={label}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
    )
  }
  return (
    <button type="button" className={`edit-text ${className}`} onClick={() => setEditing(true)} aria-label={`${label}: ${value}`}>
      {value}
    </button>
  )
}
