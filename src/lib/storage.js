import { uid, nowISO } from './util'

const DATA_KEY = 'bubbulu_v3'
const LEGACY_KEY = 'bubbulu_v2'
const SETTINGS_KEY = 'bubbulu_settings'
const TIMER_KEY = 'bubbulu_timer'

export const PALETTE = [
  '#63b3ed', '#34d399', '#fbbf24', '#f87171',
  '#a78bfa', '#f472b6', '#2dd4bf', '#fb923c',
  '#a3e635', '#38bdf8', '#e879f9', '#cbd5e1',
]

export const COLOR_NAMES = {
  '#63b3ed': 'Azul', '#34d399': 'Verde', '#fbbf24': 'Ámbar', '#f87171': 'Rojo',
  '#a78bfa': 'Violeta', '#f472b6': 'Rosa', '#2dd4bf': 'Turquesa', '#fb923c': 'Naranja',
  '#a3e635': 'Lima', '#38bdf8': 'Cielo', '#e879f9': 'Fucsia', '#cbd5e1': 'Plata',
}

export const DEFAULT_CATEGORIES = [
  { id: 'calma',      nombre: 'Calmado',           emoji: '🪴', color: '#34d399' },
  { id: 'futuro',     nombre: 'Mirando al futuro', emoji: '🌳', color: '#63b3ed' },
  { id: 'presente',   nombre: 'Presente',          emoji: '🪨', color: '#fbbf24' },
  { id: 'preocupado', nombre: 'Algo preocupado',   emoji: '🌤️', color: '#f87171' },
]

export const MAX_TEXT = 500

// v2 stored a mood per thought; in v3 the mood becomes the category.
const LEGACY_MOOD_TO_CATEGORY = { calm: 'calma', future: 'futuro', present: 'presente', worried: 'preocupado' }

const str = (v, max = MAX_TEXT) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const iso = v => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null)
const bool = v => v === true

function cleanMicro(m) {
  const texto = str(m?.texto, 200)
  if (!texto) return null
  return { id: str(m.id, 40) || uid(), texto, completado: bool(m.completado) }
}

function cleanNodo(n) {
  const texto = str(n?.texto, 200)
  if (!texto) return null
  return {
    id: str(n.id, 40) || uid(),
    texto,
    completado: bool(n.completado),
    micro: Array.isArray(n.micro) ? n.micro.map(cleanMicro).filter(Boolean).slice(0, 10) : [],
  }
}

function cleanThought(t, categoryIds, fallbackCategory) {
  const texto = str(t?.texto)
  if (!texto) return null
  const estado = ['activo', 'cumplido', 'eliminado'].includes(t.estado) ? t.estado : 'activo'
  return {
    id: str(t.id, 40) || uid(),
    texto,
    fecha: iso(t.fecha) || nowISO(),
    categoria: categoryIds.has(t.categoria) ? t.categoria : fallbackCategory,
    estado,
    cerradoEn: estado === 'activo' ? null : iso(t.cerradoEn) || nowISO(),
    nodos: Array.isArray(t.nodos) ? t.nodos.map(cleanNodo).filter(Boolean) : [],
    dormantMsg: str(t.dormantMsg, 300) || undefined,
  }
}

function cleanCategory(c) {
  const nombre = str(c?.nombre, 40)
  if (!nombre) return null
  return {
    id: str(c.id, 40) || uid(),
    nombre,
    emoji: str(c.emoji, 16) || '🫧',
    color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : PALETTE[0],
  }
}

/** Validates any data shape (stored or imported) into a safe v3 object. */
export function sanitizeData(raw) {
  let categories = Array.isArray(raw?.categories) ? raw.categories.map(cleanCategory).filter(Boolean) : []
  const seen = new Set()
  categories = categories.filter(c => (seen.has(c.id) ? false : seen.add(c.id)))
  if (!categories.length) categories = DEFAULT_CATEGORIES.map(c => ({ ...c }))
  const ids = new Set(categories.map(c => c.id))
  const thoughts = Array.isArray(raw?.thoughts)
    ? raw.thoughts.map(t => cleanThought(t, ids, categories[0].id)).filter(Boolean)
    : []
  return { thoughts, categories }
}

export function migrateV2(list) {
  return {
    categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
    thoughts: list.map(t => ({
      ...t,
      categoria: LEGACY_MOOD_TO_CATEGORY[t.mood] || 'calma',
      estado: t.eliminado ? 'eliminado' : t.completado ? 'cumplido' : 'activo',
      cerradoEn: t.eliminadoEn || t.completadoEn || null,
      nodos: (t.nodos || []).map(n => ({ ...n, micro: [] })),
    })),
  }
}

const readJSON = key => {
  try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null }
}
const writeJSON = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}

export function loadData() {
  const current = readJSON(DATA_KEY)
  if (current) return sanitizeData(current)
  // The v2 key is left in place: if anything goes wrong the old data is still there.
  const legacy = readJSON(LEGACY_KEY)
  if (Array.isArray(legacy)) return sanitizeData(migrateV2(legacy))
  return sanitizeData({})
}

export const saveData = data => writeJSON(DATA_KEY, { version: 3, ...data })

/** Parses a backup file. Accepts v3 backups and the old v2 array. */
export function parseBackup(text) {
  let raw
  try { raw = JSON.parse(text) } catch { throw new Error('El archivo no es un JSON válido.') }
  if (Array.isArray(raw)) return sanitizeData(migrateV2(raw))
  if (raw && typeof raw === 'object' && Array.isArray(raw.thoughts)) return sanitizeData(raw)
  throw new Error('El archivo no parece una copia de Bubbulú.')
}

// ─── Settings (API keys live here, never in backups) ─────────────────────────
export const DEFAULT_SETTINGS = {
  provider: 'groq',
  keys: { groq: '', gemini: '' },
  models: { groq: 'llama-3.3-70b-versatile', gemini: 'gemini-2.5-flash' },
  sound: true,
  haptics: true,
}

export function loadSettings() {
  const s = readJSON(SETTINGS_KEY) || {}
  return {
    provider: s.provider === 'gemini' ? 'gemini' : 'groq',
    keys: { ...DEFAULT_SETTINGS.keys, ...(s.keys || {}) },
    models: { ...DEFAULT_SETTINGS.models, ...(s.models || {}) },
    sound: s.sound !== false,
    haptics: s.haptics !== false,
  }
}
export const saveSettings = s => writeJSON(SETTINGS_KEY, s)

// ─── Timer ───────────────────────────────────────────────────────────────────
export const loadTimer = () => readJSON(TIMER_KEY)
export const saveTimer = t => writeJSON(TIMER_KEY, t)
