// Calls go straight from the browser to the provider with the user's own key.
// The key is never part of the code or of backups.

export const PROVIDERS = {
  groq: {
    name: 'Groq',
    keyUrl: 'https://console.groq.com/keys',
    keyHint: 'gsk_…',
    defaultModel: 'llama-3.3-70b-versatile',
  },
  gemini: {
    name: 'Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'AIza…',
    defaultModel: 'gemini-2.5-flash',
  },
}

const TIMEOUT_MS = 25000
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const GROQ_BASE = 'https://api.groq.com/openai/v1'

export class AIError extends Error {
  constructor(code, detail = '') {
    super(code)
    this.code = code
    this.detail = detail
  }
}

async function request(url, options) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  let res
  try {
    res = await fetch(url, { ...options, signal: ctrl.signal })
  } catch (e) {
    throw new AIError(e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK')
  } finally {
    clearTimeout(timer)
  }
  const text = await res.text()
  if (!res.ok) throw statusError(res.status, text)
  try { return JSON.parse(text) } catch { throw new AIError('PARSE') }
}

function statusError(status, body) {
  const b = (body || '').toLowerCase()
  if (status === 401 || status === 403 || b.includes('api_key_invalid') || b.includes('api key not valid'))
    return new AIError('BAD_KEY')
  if (status === 429) return new AIError('RATE_LIMIT')
  if (status === 400 && (b.includes('response_format') || b.includes('json_validate') || b.includes('json mode')))
    return new AIError('JSON_MODE')
  if (status === 404 || b.includes('decommissioned') || b.includes('model_not_found') || (status === 400 && b.includes('model')))
    return new AIError('MODEL')
  return new AIError('API', `${status}`)
}

const geminiModelPath = model => (model.startsWith('models/') ? model : `models/${model}`)

/** Lists chat models available for this key. Also works as a key check. */
export async function listModels(provider, key) {
  if (!key) throw new AIError('NO_KEY')
  if (provider === 'gemini') {
    const data = await request(`${GEMINI_BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } })
    return (data.models || [])
      .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
      .map(m => m.name.replace(/^models\//, ''))
      .filter(id => id.startsWith('gemini') && !/embedding|image|tts|audio|live|vision/i.test(id))
      .sort()
  }
  const data = await request(`${GROQ_BASE}/models`, { headers: { Authorization: `Bearer ${key}` } })
  return (data.data || [])
    .filter(m => m.active !== false)
    .map(m => m.id)
    .filter(id => !/whisper|tts|guard|orpheus|playai|distil/i.test(id))
    .sort()
}

function parseJSON(raw) {
  const clean = String(raw || '').replace(/```(?:json)?/gi, '').trim()
  try { return JSON.parse(clean) } catch { /* try the first {...} block */ }
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch { /* fall through */ }
  }
  throw new AIError('PARSE')
}

async function groqChat(key, model, system, user, jsonMode = true) {
  try {
    const data = await request(`${GROQ_BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.5,
        max_tokens: 1024,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    })
    return data.choices?.[0]?.message?.content
  } catch (e) {
    // Some models refuse JSON mode: retry once with plain text.
    if (jsonMode && e.code === 'JSON_MODE') return groqChat(key, model, system, user, false)
    throw e
  }
}

async function geminiChat(key, model, system, user) {
  const data = await request(`${GEMINI_BASE}/${geminiModelPath(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0.5, maxOutputTokens: 4096, responseMimeType: 'application/json' },
    }),
  })
  return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('')
}

export const hasKey = settings => Boolean(settings.keys[settings.provider])

export async function askJSON(settings, system, user) {
  const { provider } = settings
  const key = settings.keys[provider]
  if (!key) throw new AIError('NO_KEY')
  const model = settings.models[provider] || PROVIDERS[provider].defaultModel
  const raw = provider === 'gemini'
    ? await geminiChat(key, model, system, user)
    : await groqChat(key, model, system, user)
  return parseJSON(raw)
}

export function errorMessage(e) {
  switch (e?.code) {
    case 'NO_KEY': return 'Conecta la IA en Ajustes para usar esta función.'
    case 'BAD_KEY': return 'La API key no es válida o no tiene permiso. Revísala en Ajustes.'
    case 'RATE_LIMIT': return 'Has llegado al límite de uso. Espera un momento e inténtalo de nuevo.'
    case 'TIMEOUT': return 'La IA tardó demasiado en responder. Inténtalo de nuevo.'
    case 'NETWORK': return 'No hay conexión con el proveedor de IA. Revisa tu internet.'
    case 'MODEL': return 'El modelo elegido no está disponible. Elige otro en Ajustes.'
    case 'PARSE': return 'La IA respondió en un formato inesperado. Inténtalo de nuevo.'
    case 'EMPTY': return 'La IA no devolvió nada útil. Inténtalo de nuevo.'
    default: return 'Error al conectar con la IA. Inténtalo de nuevo.'
  }
}

/** Errors that the user fixes in Settings. */
export const needsSettings = e => ['NO_KEY', 'BAD_KEY', 'MODEL'].includes(e?.code)

// ─── Prompts ─────────────────────────────────────────────────────────────────
const SYSTEM = 'Eres un asistente de productividad amable y concreto. Respondes siempre en español y solo con JSON válido, sin texto adicional.'

const strings = (v, max, len) =>
  (Array.isArray(v) ? v : [])
    .filter(s => typeof s === 'string')
    .map(s => s.trim().replace(/^(?:[-•*]\s+|\d+[.)]\s+)/, '').slice(0, len))
    .filter(Boolean)
    .slice(0, max)

export async function aiDecompose(settings, thought, category) {
  const res = await askJSON(settings, SYSTEM,
    `Pensamiento: "${thought.texto}"\nCategoría: ${category?.nombre || '—'}\n` +
    'Divídelo en pasos accionables. Devuelve {"pasos":["..."]} con entre 2 y 6 pasos, ' +
    'cada uno empieza por un verbo y tiene menos de 90 caracteres.')
  const pasos = strings(res.pasos, 6, 120)
  if (!pasos.length) throw new AIError('EMPTY')
  return pasos
}

export async function aiMicro(settings, thought, step) {
  const res = await askJSON(settings, SYSTEM,
    `Pensamiento: "${thought.texto}"\nPaso: "${step.texto}"\n` +
    'Aplica la regla de los 2 minutos: divide este paso en subtareas que se puedan hacer en 2 minutos o menos cada una. ' +
    'Devuelve {"subtareas":["..."]} con como máximo 10 subtareas, en orden, muy concretas, ' +
    'que empiecen por un verbo y tengan menos de 80 caracteres. Si el paso ya cabe en 2 minutos, devuelve solo una.')
  const micro = strings(res.subtareas, 10, 100)
  if (!micro.length) throw new AIError('EMPTY')
  return micro
}

export async function aiReview(settings, thought, days) {
  const res = await askJSON(settings, SYSTEM,
    `Este pensamiento lleva ${days} días flotando: "${thought.texto}"\n` +
    'Devuelve {"mensaje":"una frase breve y empática que pregunte si sigue siendo relevante y sugiera un primer paso pequeño"}.')
  return typeof res.mensaje === 'string' && res.mensaje.trim()
    ? res.mensaje.trim().slice(0, 300)
    : '¿Sigue siendo relevante este pensamiento?'
}

export async function aiThemes(settings, list) {
  const res = await askJSON(settings, SYSTEM,
    `Pensamientos cumplidos: ${JSON.stringify(list)}\n` +
    'Agrúpalos por temas. Devuelve {"temas":[{"nombre":"...","emoji":"🎯","ids":["..."],"resumen":"una frase"}]} con como máximo 5 temas. ' +
    'Usa solo los ids que te he dado.')
  return (Array.isArray(res.temas) ? res.temas : []).slice(0, 5).map(t => ({
    nombre: String(t.nombre || 'Tema').slice(0, 40),
    emoji: String(t.emoji || '✨').slice(0, 8),
    resumen: String(t.resumen || '').slice(0, 200),
    ids: Array.isArray(t.ids) ? t.ids.map(String) : [],
  }))
}
