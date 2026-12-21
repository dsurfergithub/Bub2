import { fmtDate, fmtLongDate } from './util'

const box = done => (done ? '☑' : '☐')

function thoughtLines(t) {
  const lines = [`• ${t.texto} (${fmtDate(t.fecha)})`]
  for (const n of t.nodos) {
    lines.push(`   ${box(n.completado)} ${n.texto}`)
    for (const m of n.micro || []) lines.push(`      ${box(m.completado)} ${m.texto}`)
  }
  return lines
}

/** Plain text, grouped by category, ready to paste anywhere. */
export function buildTextExport(data, { includeDone = false } = {}) {
  const { thoughts, categories } = data
  const active = thoughts.filter(t => t.estado === 'activo')
  const out = [`🫧 Bubbulú · ${fmtLongDate()}`, '']

  for (const c of categories) {
    const items = active.filter(t => t.categoria === c.id)
    if (!items.length) continue
    out.push(`${c.emoji} ${c.nombre.toUpperCase()} (${items.length})`)
    items.forEach(t => out.push(...thoughtLines(t)))
    out.push('')
  }
  if (!active.length) out.push('(No hay burbujas flotando)', '')

  if (includeDone) {
    const done = thoughts.filter(t => t.estado === 'cumplido')
    if (done.length) {
      out.push(`✅ CUMPLIDAS (${done.length})`)
      done.forEach(t => out.push(`• ${t.texto}`))
      out.push('')
    }
  }
  return out.join('\n').trimEnd() + '\n'
}

export function downloadBackup(data) {
  const payload = { app: 'bubbulu', version: 3, exportedAt: new Date().toISOString(), ...data }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `bubbulu-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyText(text, fallbackEl) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    if (!fallbackEl) return false
    fallbackEl.focus()
    fallbackEl.select()
    try { return document.execCommand('copy') } catch { return false }
  }
}
