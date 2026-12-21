import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BubbleCanvas from './components/BubbleCanvas'
import Composer from './components/Composer'
import Detail from './components/Detail'
import Timer from './components/Timer'
import Settings from './components/Settings'
import ExportSheet from './components/ExportSheet'
import Archive from './components/Archive'
import Stats from './components/Stats'
import Toast from './components/Toast'
import Logo from './components/Logo'
import {
  DEFAULT_CATEGORIES, loadData, loadSettings, loadTimer, saveData, saveSettings, saveTimer,
} from './lib/storage'
import { configureFeedback, sfx, unlockAudio } from './lib/feedback'
import { aiDecompose, aiMicro, aiReview, aiThemes, errorMessage, hasKey, needsSettings } from './lib/ai'
import {
  advance, current, emptyTimer, enqueue, freeSlots, isFinished, remainingOf, removeAt, retryUnfinished, sanitizeTimer, toggleRun,
} from './lib/timer'
import { daysBetween, daysSince, fmtClock, nowISO, uid } from './lib/util'

function useReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

function initialTimer() {
  const t = sanitizeTimer(loadTimer())
  // If the app was closed while a slot was running out, close that slot and pause.
  if (t.running && t.endsAt <= Date.now()) return { ...advance(t, 'timeout'), running: false, endsAt: null }
  return t
}

function TimerPill({ timer, onClick }) {
  const [, force] = useState(0)
  useEffect(() => {
    if (!timer.running) return
    const id = setInterval(() => force(x => x + 1), 1000)
    return () => clearInterval(id)
  }, [timer.running])
  const n = timer.queue.filter(q => q.status === 'pending').length
  const label = timer.running ? fmtClock(remainingOf(timer)) : n ? `${n}` : ''
  return (
    <button className={`icon-btn pill-btn ${timer.running ? 'live' : ''}`} onClick={onClick} aria-label={`Minutero${label ? `: ${label}` : ''}`}>
      <span aria-hidden="true">⏱</span>{label && <span className="pill-label">{label}</span>}
    </button>
  )
}

// Tiny bubbles rising in the background (decoration only).
const FIZZ = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 53 + 7) % 100}%`,
  size: 4 + ((i * 7) % 9),
  dur: 14 + ((i * 5) % 12),
  delay: -((i * 3.7) % 20),
  sway: 10 + ((i * 11) % 24),
}))

function Splash({ onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 1500)
    return () => clearTimeout(t)
  }, [onDone])
  return (
    <div className="splash" onClick={onDone} aria-hidden="true">
      <Logo size={132} className="splash-logo" />
      <div className="splash-title">Bubbulú</div>
    </div>
  )
}

export default function App() {
  const [data, setData] = useState(loadData)
  const [settings, setSettings] = useState(loadSettings)
  const [timer, setTimer] = useState(initialTimer)
  const [view, setView] = useState('canvas')
  const [sheet, setSheet] = useState(null) // composer | detail | timer | export
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsNotice, setSettingsNotice] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [busy, setBusy] = useState(null)
  const [aiError, setAiError] = useState(null)
  const [popRequest, setPopRequest] = useState(null)
  const [toast, setToast] = useState(null)
  const reducedMotion = useReducedMotion()
  const [splash, setSplash] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const endSplash = useCallback(() => setSplash(false), [])

  useEffect(() => { saveData(data) }, [data])
  useEffect(() => { saveSettings(settings) }, [settings])
  useEffect(() => { saveTimer(timer) }, [timer])
  useEffect(() => { configureFeedback(settings) }, [settings])

  // Browsers only allow sound after the first tap.
  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  const active = useMemo(() => data.thoughts.filter(t => t.estado === 'activo'), [data.thoughts])
  const doneCount = useMemo(() => data.thoughts.filter(t => t.estado === 'cumplido').length, [data.thoughts])
  const selected = data.thoughts.find(t => t.id === selectedId)
  const inQueue = useMemo(() => new Set(timer.queue.map(q => q.mid)), [timer.queue])

  // ─── Feedback ──────────────────────────────────────────────────────────────
  const notify = useCallback((msg, action) => setToast({ msg, action, key: Date.now() }), [])
  const closeToast = useCallback(() => setToast(null), [])

  /** Data change that the user can undo from the toast. */
  const commit = (fn, msg) => {
    const before = data
    setData(fn)
    if (msg) notify(msg, { label: 'Deshacer', run: () => { sfx('undo'); setData(before) } })
  }

  const updateThought = (id, fn) => setData(d => ({ ...d, thoughts: d.thoughts.map(t => (t.id === id ? fn(t) : t)) }))
  const updateNodo = (tid, nid, fn) => updateThought(tid, t => ({ ...t, nodos: t.nodos.map(n => (n.id === nid ? fn(n) : n)) }))

  // ─── Sheets ────────────────────────────────────────────────────────────────
  const closeSheet = useCallback(() => setSheet(null), [])
  const openDetail = id => { sfx('open'); setSelectedId(id); setAiError(null); setSheet('detail') }
  const openSettings = (notice = null) => { setSettingsNotice(notice); setSettingsOpen(true) }
  const closeSettings = useCallback(() => { setSettingsOpen(false); setSettingsNotice(null) }, [])
  const openTimer = () => setSheet('timer')

  // ─── Thoughts ──────────────────────────────────────────────────────────────
  const addThought = (texto, categoria) => {
    setData(d => ({ ...d, thoughts: [...d.thoughts, { id: uid(), texto, fecha: nowISO(), categoria, estado: 'activo', cerradoEn: null, nodos: [] }] }))
    setSheet(null)
    setView('canvas')
    sfx('create')
  }
  const setEstado = (id, estado) => t => (t.id === id ? { ...t, estado, cerradoEn: estado === 'activo' ? null : nowISO() } : t)

  const completeThought = id => commit(d => ({ ...d, thoughts: d.thoughts.map(setEstado(id, 'cumplido')) }), '✨ Burbuja cumplida')
  const requestComplete = id => { setSheet(null); setView('canvas'); setPopRequest(id) }
  const deleteThought = id => {
    sfx('trash')
    setSheet(null)
    commit(d => ({ ...d, thoughts: d.thoughts.map(setEstado(id, 'eliminado')) }), 'Burbuja enviada a la papelera')
  }
  const restoreThought = id => {
    sfx('create')
    commit(d => ({ ...d, thoughts: d.thoughts.map(setEstado(id, 'activo')) }), '↩ Burbuja restaurada')
  }
  const purgeThought = id => {
    sfx('trash')
    commit(d => ({ ...d, thoughts: d.thoughts.filter(t => t.id !== id) }), 'Borrada para siempre')
  }
  const emptyTrash = () => {
    if (!window.confirm('¿Borrar para siempre todo lo que hay en la papelera?')) return
    sfx('trash')
    commit(d => ({ ...d, thoughts: d.thoughts.filter(t => t.estado !== 'eliminado') }), 'Papelera vaciada')
  }

  // ─── Sub-tasks and timer ───────────────────────────────────────────────────
  const markTimerItem = (mid, done) => setTimer(tm => {
    const i = tm.queue.findIndex(q => q.mid === mid)
    if (i < 0) return tm
    if (done && tm.queue[i].status === 'pending') {
      return i === tm.index ? advance(tm, 'done') : { ...tm, queue: tm.queue.map((q, j) => (j === i ? { ...q, status: 'done' } : q)) }
    }
    return tm
  })

  const setMicroDone = (tid, nid, mid, done) => updateNodo(tid, nid, n => {
    const micro = n.micro.map(m => (m.id === mid ? { ...m, completado: done } : m))
    const all = micro.length > 0 && micro.every(m => m.completado)
    return { ...n, micro, completado: all ? true : n.completado }
  })

  const toggleMicro = (tid, nid, mid) => {
    const m = data.thoughts.find(t => t.id === tid)?.nodos.find(n => n.id === nid)?.micro.find(x => x.id === mid)
    if (!m) return
    setMicroDone(tid, nid, mid, !m.completado)
    markTimerItem(mid, !m.completado)
  }

  const sendToTimer = (tid, nid) => {
    const n = data.thoughts.find(t => t.id === tid)?.nodos.find(x => x.id === nid)
    if (!n) return
    const items = n.micro.filter(m => !m.completado).map(m => ({ tid, nid, mid: m.id }))
    const res = enqueue(timer, items)
    setTimer(res.timer)
    if (!res.added) {
      sfx('error')
      notify(res.overflow ? '⏱ El minutero está lleno: máximo 20 minutos.' : 'Esas subtareas ya están en el minutero.')
      return
    }
    const mins = res.timer.queue.length * 2
    sfx('whoosh')
    notify(`⏱ ${res.added} al minutero · ${mins} de 20 min${res.overflow ? ` · ${res.overflow} no caben` : ''}`, { label: 'Abrir', run: openTimer })
  }

  const timerDone = () => {
    const q = current(timer)
    if (!q) return
    setMicroDone(q.tid, q.nid, q.mid, true)
    setTimer(t => advance(t, 'done'))
    sfx('pop')
  }

  // A running slot that runs out pops and the next one starts.
  useEffect(() => {
    if (!timer.running || !timer.endsAt) return
    const id = setTimeout(() => {
      setTimer(t => (t.running && t.endsAt <= Date.now() + 50 ? advance(t, 'timeout') : t))
      sfx('timeUp')
      notify('⌛ Se acabaron los 2 minutos · siguiente tarea')
    }, Math.max(0, timer.endsAt - Date.now()))
    return () => clearTimeout(id)
  }, [timer.running, timer.endsAt, notify])

  // Soft tick in the last 5 seconds of each slot.
  useEffect(() => {
    if (!timer.running) return
    const id = setInterval(() => {
      const left = remainingOf(timer)
      if (left > 0 && left <= 5200) sfx('tick')
    }, 1000)
    return () => clearInterval(id)
  }, [timer])

  // Celebrate when the whole session is over.
  const wasFinished = useRef(isFinished(timer))
  useEffect(() => {
    const fin = isFinished(timer)
    if (fin && !wasFinished.current) setTimeout(() => sfx('fanfare'), 350)
    wasFinished.current = fin
  }, [timer])

  // Drop timer items whose sub-task no longer exists (step regenerated, bubble purged…).
  useEffect(() => {
    const exists = q => data.thoughts.some(t => t.id === q.tid && t.nodos.some(n => n.id === q.nid && n.micro.some(m => m.id === q.mid)))
    const orphans = timer.queue.map((q, i) => (exists(q) ? -1 : i)).filter(i => i >= 0).reverse()
    if (orphans.length) setTimer(t => orphans.reduce((acc, i) => removeAt(acc, i), t))
  }, [data.thoughts, timer.queue])

  // ─── AI ────────────────────────────────────────────────────────────────────
  const runAI = async (key, fn) => {
    if (!hasKey(settings)) {
      openSettings(`Para usar la IA, pega tu API key de ${settings.provider === 'gemini' ? 'Gemini' : 'Groq'} (o elige el otro proveedor).`)
      return
    }
    setBusy(key)
    setAiError(null)
    try {
      await fn()
      sfx('magic')
    } catch (e) {
      sfx('error')
      setAiError({ msg: errorMessage(e), settings: needsSettings(e) })
    }
    setBusy(null)
  }

  const decompose = () => {
    const t = selected
    if (!t) return
    const cat = data.categories.find(c => c.id === t.categoria)
    runAI('decompose', async () => {
      const pasos = await aiDecompose(settings, t, cat)
      const nodos = pasos.map(texto => ({ id: uid(), texto, completado: false, micro: [] }))
      if (t.nodos.length) commit(d => ({ ...d, thoughts: d.thoughts.map(x => (x.id === t.id ? { ...x, nodos } : x)) }), 'Pasos regenerados')
      else updateThought(t.id, x => ({ ...x, nodos }))
    })
  }

  const slice = nid => {
    const t = selected
    const n = t?.nodos.find(x => x.id === nid)
    if (!n) return
    runAI(`micro:${nid}`, async () => {
      const list = await aiMicro(settings, t, n)
      const micro = list.map(texto => ({ id: uid(), texto, completado: false }))
      const apply = d => ({ ...d, thoughts: d.thoughts.map(x => (x.id !== t.id ? x : { ...x, nodos: x.nodos.map(y => (y.id === nid ? { ...y, micro, completado: false } : y)) })) })
      if (n.micro.length) commit(apply, 'Subtareas regeneradas')
      else setData(apply)
    })
  }

  const review = () => {
    const t = selected
    if (!t) return
    runAI('review', async () => {
      const msg = await aiReview(settings, t, daysSince(t.fecha))
      updateThought(t.id, x => ({ ...x, dormantMsg: msg }))
    })
  }

  const analyzeThemes = async done => {
    if (!hasKey(settings)) {
      openSettings('Para analizar tus temas, conecta la IA con tu API key.')
      return null
    }
    try {
      const list = done.slice(-60).map(t => ({ id: t.id, texto: t.texto, dias: daysBetween(t.fecha, t.cerradoEn || t.fecha) }))
      return await aiThemes(settings, list)
    } catch (e) {
      throw { msg: errorMessage(e), settings: needsSettings(e) }
    }
  }

  // ─── Categories and backup ─────────────────────────────────────────────────
  const setCategories = fn => setData(d => ({ ...d, categories: fn(d.categories) }))

  const deleteCategory = id => {
    const others = data.categories.filter(c => c.id !== id)
    if (!others.length) return
    const target = others[0]
    const used = data.thoughts.filter(t => t.categoria === id).length
    commit(d => ({
      categories: d.categories.filter(c => c.id !== id),
      thoughts: d.thoughts.map(t => (t.categoria === id ? { ...t, categoria: target.id } : t)),
    }), used ? `Categoría borrada · ${used} burbuja${used > 1 ? 's' : ''} pasa${used > 1 ? 'n' : ''} a ${target.emoji} ${target.nombre}` : 'Categoría borrada')
  }

  const resetCategories = () => {
    if (!window.confirm('¿Volver a las 4 categorías por defecto? Las burbujas de categorías que desaparezcan pasarán a la primera.')) return
    commit(d => {
      const ids = new Set(DEFAULT_CATEGORIES.map(c => c.id))
      return {
        categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
        thoughts: d.thoughts.map(t => (ids.has(t.categoria) ? t : { ...t, categoria: DEFAULT_CATEGORIES[0].id })),
      }
    }, 'Categorías restauradas')
  }

  const importBackup = parsed => {
    setSheet(null)
    setTimer(emptyTimer())
    commit(() => parsed, `Copia importada · ${parsed.thoughts.length} burbujas`)
  }

  // ─── Render ────────────────────────────────────────────────────────────────
  const tabs = [
    { id: 'canvas', label: 'Burbujas' },
    { id: 'stats', label: 'Estadísticas' },
    { id: 'archive', label: 'Archivo' },
  ]

  return (
    <div className="app">
      <div className="sky" aria-hidden="true">
        {!reducedMotion && FIZZ.map((f, i) => (
          <span key={i} className="fizz" style={{ left: f.left, width: f.size, height: f.size, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, '--sway': `${f.sway}px` }} />
        ))}
      </div>

      <header className="top">
        <div className="brand">
          <h1><Logo size={30} className="brand-logo" />Bubbulú</h1>
          <p>{active.length} flotando · {doneCount} cumplidas</p>
        </div>
        <div className="top-actions">
          <TimerPill timer={timer} onClick={openTimer} />
          <button className="icon-btn" onClick={() => setSheet('export')} aria-label="Exportar y copia de seguridad">⤴</button>
          <button className={`icon-btn ${hasKey(settings) ? '' : 'dot'}`} onClick={() => openSettings()} aria-label="Ajustes">⚙</button>
        </div>
      </header>

      <nav className="tabs" role="tablist" aria-label="Vistas">
        {tabs.map(t => (
          <button key={t.id} role="tab" aria-selected={view === t.id} className={view === t.id ? 'on' : ''} onClick={() => setView(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main className="main">
        {view === 'canvas' && (
          <BubbleCanvas
            thoughts={active}
            categories={data.categories}
            onOpen={openDetail}
            onComplete={completeThought}
            popRequest={popRequest}
            onPopHandled={() => setPopRequest(null)}
            reducedMotion={reducedMotion}
          />
        )}
        {view === 'stats' && (
          <Stats thoughts={data.thoughts} categories={data.categories} analyze={analyzeThemes} onOpenSettings={() => openSettings()} />
        )}
        {view === 'archive' && (
          <Archive thoughts={data.thoughts} categories={data.categories} onRestore={restoreThought} onPurge={purgeThought} onEmpty={emptyTrash} />
        )}
      </main>

      {view === 'canvas' && !sheet && (
        <button className="fab" onClick={() => setSheet('composer')} aria-label="Nuevo pensamiento">+</button>
      )}

      {sheet === 'composer' && (
        <Composer categories={data.categories} onAdd={addThought} onClose={closeSheet} onEditCategories={() => openSettings()} />
      )}

      {sheet === 'detail' && selected && (
        <Detail
          thought={selected}
          categories={data.categories}
          busy={busy}
          aiError={aiError}
          inQueue={inQueue}
          freeSlots={freeSlots(timer)}
          onUpdate={fn => updateThought(selected.id, fn)}
          onClose={closeSheet}
          onComplete={() => requestComplete(selected.id)}
          onDelete={() => deleteThought(selected.id)}
          onDecompose={decompose}
          onMicro={slice}
          onReview={review}
          onEnqueue={nid => sendToTimer(selected.id, nid)}
          onToggleMicro={(nid, mid) => toggleMicro(selected.id, nid, mid)}
          onClearError={() => setAiError(null)}
          onOpenSettings={() => openSettings()}
        />
      )}

      {sheet === 'timer' && (
        <Timer
          timer={timer}
          data={data}
          onToggleRun={() => { sfx(timer.running ? 'pause' : 'start'); setTimer(t => toggleRun(t)) }}
          onDone={timerDone}
          onSkip={() => { sfx('whoosh'); setTimer(t => advance(t, 'skipped')) }}
          onRemove={i => setTimer(t => removeAt(t, i))}
          onClear={() => setTimer(emptyTimer())}
          onRetry={() => setTimer(t => retryUnfinished(t))}
          onClose={closeSheet}
        />
      )}

      {sheet === 'export' && <ExportSheet data={data} onImport={importBackup} notify={notify} onClose={closeSheet} />}

      {settingsOpen && (
        <Settings
          settings={settings}
          setSettings={setSettings}
          categories={data.categories}
          onCategories={setCategories}
          onDeleteCategory={deleteCategory}
          onResetCategories={resetCategories}
          notice={settingsNotice}
          onClose={closeSettings}
        />
      )}

      <Toast toast={toast} onClose={closeToast} />
      {splash && <Splash onDone={endSplash} />}
    </div>
  )
}

