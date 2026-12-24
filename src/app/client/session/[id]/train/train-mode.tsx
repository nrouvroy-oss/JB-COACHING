'use client'

// Mode entraînement : plein écran, un exercice à la fois, vidéo en boucle, chrono intégré
import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toggleSession, saveExercisePerformance, saveExerciseNote } from '@/app/client/actions'
import { SessionFeedbackModal } from '@/components/client/session-feedback-modal'

interface TrainExercise {
  id: string
  coach_notes: string
  sets?: string
  reps?: string
  exercise: { id: string; name: string; video_url: string; description: string }
  // Suivi de performance (facultatif)
  target_weight_kg?: number | null
  saved?: { weight_kg: number; reps: number | null } | null
  last?: { weight_kg: number; reps: number | null; performed_at: string } | null
  // Meilleure charge déjà réalisée avant cette séance (record à battre)
  best?: number | null
  note?: string
}

// Affiche une charge à la française : 72,5 plutôt que 72.5
function formatKg(value: number): string {
  return String(value).replace('.', ',')
}

// « aujourd'hui », « hier », « il y a 4 jours », « il y a 2 semaines »
function formatAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return "aujourd'hui"
  if (days === 1) return 'hier'
  if (days < 14) return `il y a ${days} jours`
  if (days < 60) return `il y a ${Math.floor(days / 7)} semaines`
  return `il y a ${Math.floor(days / 30)} mois`
}

// Convertit la saisie (« 72,5 » ou « 72.5 ») en nombre, ou null si vide / invalide
function parseKg(value: string | undefined): number | null {
  const n = parseFloat((value ?? '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : null
}

// Ligne du bilan de fin de séance pour un exercice
interface RecapLine {
  id: string
  name: string
  weight: number
  // record = dépasse la meilleure charge connue ; first = toute première charge notée
  kind: 'record' | 'up' | 'same' | 'down' | 'first'
  // Écart en kg : par rapport à l'ancien record (record) ou à la dernière fois (up / down)
  delta: number
}

// Bilan affiché après « Terminer la séance » : records battus et évolution par exercice
function SessionRecap({ lines, onContinue }: { lines: RecapLine[]; onContinue: () => void }) {
  const records = lines.filter(l => l.kind === 'record')
  return (
    <div className="fixed inset-0 bg-[#0a0a0a] z-[55] flex flex-col overflow-y-auto">
      <div className="flex-1 w-full max-w-md mx-auto px-4 pt-10 pb-6">
        <p className="text-sm text-[#888]">Séance terminée</p>
        <h2 className="text-2xl font-extrabold text-white mb-5" style={{ fontFamily: 'Bricolage Grotesque' }}>
          {records.length > 0 ? 'Bravo, record battu' : 'Ton bilan'}
        </h2>

        {/* Un encart par record battu */}
        {records.map(r => (
          <div key={r.id} className="rounded-2xl border border-[#d4ff00]/40 bg-gradient-to-br from-[#d4ff00]/20 to-[#d4ff00]/5 p-5 text-center mb-3">
            <p className="text-xs font-bold text-[#d4ff00] uppercase tracking-wider">Nouveau record</p>
            <p className="text-5xl font-extrabold text-[#d4ff00] leading-none my-2 tabular-nums" style={{ fontFamily: 'Bricolage Grotesque' }}>
              {formatKg(r.weight)} kg
            </p>
            <p className="text-sm font-medium text-white mb-2">{r.name}</p>
            <span className="inline-block bg-[#d4ff00] text-black text-xs font-extrabold px-2.5 py-1 rounded-full">
              +{formatKg(r.delta)} kg sur ton ancien record
            </span>
          </div>
        ))}

        {/* Évolution exercice par exercice */}
        <div className="bg-[#1c1c1c] border border-[#2a2a2a] rounded-2xl px-4 py-2 mt-1">
          <p className="text-xs text-[#888] pt-2 pb-1">Dans cette séance</p>
          {lines.map(l => (
            <div key={l.id} className="flex items-center justify-between gap-3 py-3 border-t border-[#2a2a2a] first:border-t-0">
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">{l.name}</p>
                <p className="text-xs text-[#888] tabular-nums">{formatKg(l.weight)} kg</p>
              </div>
              {l.kind === 'record' && <span className="text-xs font-bold text-[#d4ff00] whitespace-nowrap">Record</span>}
              {l.kind === 'up' && <span className="text-xs font-bold text-[#d4ff00] whitespace-nowrap">+{formatKg(l.delta)} kg</span>}
              {l.kind === 'same' && <span className="text-xs text-[#777] whitespace-nowrap">Stable</span>}
              {l.kind === 'down' && <span className="text-xs text-[#777] whitespace-nowrap">−{formatKg(l.delta)} kg</span>}
              {l.kind === 'first' && <span className="text-xs text-[#888] whitespace-nowrap">Première charge</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="shrink-0 w-full max-w-md mx-auto px-4 pb-8">
        <button
          onClick={onContinue}
          className="w-full py-3.5 min-h-[48px] rounded-xl text-sm font-bold bg-[#d4ff00] text-black hover:bg-[#c2ee00] transition-all active:scale-[0.97]"
        >
          Continuer
        </button>
      </div>
    </div>
  )
}

// Valeurs de départ des champs : déjà saisi > consigne du coach > dernière fois > vide
function initialEntry(e: TrainExercise): { weight: string; reps: string } {
  const weight = e.saved?.weight_kg ?? e.target_weight_kg ?? e.last?.weight_kg ?? null
  const coachReps = e.reps && /^\d+$/.test(e.reps.trim()) ? Number(e.reps.trim()) : null
  const reps = e.saved ? e.saved.reps : (coachReps ?? e.last?.reps ?? null)
  return { weight: weight != null ? formatKg(weight) : '', reps: reps != null ? String(reps) : '' }
}

interface TrainModeProps {
  sessionId: string
  sessionName: string
  workoutName: string
  details: string
  recovery: string
  exercises: TrainExercise[]
}

const TIMER_PRESETS = [
  { label: '30s', seconds: 30 },
  { label: '1\'', seconds: 60 },
  { label: '2\'', seconds: 120 },
  { label: '3\'', seconds: 180 },
]

function TimerPicker({ onStart, onClose }: { onStart: (seconds: number) => void; onClose: () => void }) {
  const [minutes, setMinutes] = useState(5)
  const [seconds, setSeconds] = useState(0)
  const minutesRef = useRef<HTMLDivElement>(null)
  const secondsRef = useRef<HTMLDivElement>(null)
  const ITEM_H = 44

  useEffect(() => {
    minutesRef.current?.scrollTo({ top: minutes * ITEM_H, behavior: 'auto' })
    secondsRef.current?.scrollTo({ top: seconds * ITEM_H, behavior: 'auto' })
  }, [])

  function handleScroll(ref: React.RefObject<HTMLDivElement | null>, setter: (v: number) => void) {
    if (!ref.current) return
    const idx = Math.round(ref.current.scrollTop / ITEM_H)
    setter(idx)
  }

  return (
    <div className="fixed inset-0 bg-black/80 z-[60] flex items-end justify-center" onClick={onClose}>
      <div className="bg-[#1a1a1a] rounded-t-2xl w-full max-w-md p-6 pb-8" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-white font-bold text-lg">Compte à rebours</h3>
          <button onClick={onClose} className="text-[#888] text-sm min-h-[44px] px-2">Annuler</button>
        </div>

        <div className="flex items-center justify-center gap-2 mb-6">
          {/* Molette minutes */}
          <div className="relative h-[132px] w-20 overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-[44px] bg-gradient-to-b from-[#1a1a1a] to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-[44px] bg-gradient-to-t from-[#1a1a1a] to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-x-0 top-[44px] h-[44px] border-y border-[#d4ff00]/30 z-10 pointer-events-none" />
            <div
              ref={minutesRef}
              className="h-full overflow-y-auto scrollbar-hide snap-y snap-mandatory"
              style={{ scrollSnapType: 'y mandatory' }}
              onScroll={() => handleScroll(minutesRef, setMinutes)}
            >
              <div style={{ height: ITEM_H }} />
              {Array.from({ length: 91 }, (_, i) => (
                <div key={i} className="snap-center flex items-center justify-center text-white text-2xl font-bold tabular-nums" style={{ height: ITEM_H, fontFamily: 'Bricolage Grotesque' }}>
                  {i}
                </div>
              ))}
              <div style={{ height: ITEM_H }} />
            </div>
          </div>
          <span className="text-[#888] text-sm font-medium">min</span>

          {/* Molette secondes */}
          <div className="relative h-[132px] w-20 overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-[44px] bg-gradient-to-b from-[#1a1a1a] to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-[44px] bg-gradient-to-t from-[#1a1a1a] to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-x-0 top-[44px] h-[44px] border-y border-[#d4ff00]/30 z-10 pointer-events-none" />
            <div
              ref={secondsRef}
              className="h-full overflow-y-auto scrollbar-hide snap-y snap-mandatory"
              style={{ scrollSnapType: 'y mandatory' }}
              onScroll={() => handleScroll(secondsRef, setSeconds)}
            >
              <div style={{ height: ITEM_H }} />
              {Array.from({ length: 60 }, (_, i) => (
                <div key={i} className="snap-center flex items-center justify-center text-white text-2xl font-bold tabular-nums" style={{ height: ITEM_H, fontFamily: 'Bricolage Grotesque' }}>
                  {String(i).padStart(2, '0')}
                </div>
              ))}
              <div style={{ height: ITEM_H }} />
            </div>
          </div>
          <span className="text-[#888] text-sm font-medium">sec</span>
        </div>

        <button
          onClick={() => { const total = minutes * 60 + seconds; if (total > 0) onStart(total) }}
          className="w-full py-3.5 min-h-[48px] rounded-xl text-sm font-bold bg-[#d4ff00] text-black hover:bg-[#c2ee00] transition-all active:scale-[0.97]"
        >
          Démarrer {minutes > 0 ? `${minutes}min` : ''}{seconds > 0 ? `${String(seconds).padStart(2, '0')}s` : minutes > 0 ? '' : '0s'}
        </button>
      </div>
    </div>
  )
}

function playBeep() {
  try {
    const ctx = new AudioContext()
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.value = 880
      gain.gain.value = 0.3
      osc.start(ctx.currentTime + i * 0.25)
      osc.stop(ctx.currentTime + i * 0.25 + 0.15)
    }
  } catch { /* Pas de son */ }
}

function formatTime(s: number) {
  const min = Math.floor(s / 60)
  const sec = s % 60
  return `${min}:${sec.toString().padStart(2, '0')}`
}

export function TrainMode({ sessionId, sessionName, workoutName, details, recovery, exercises }: TrainModeProps) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [showInfo, setShowInfo] = useState(false)
  const [finishing, setFinishing] = useState(false)
  // Afficher la modal feedback après avoir terminé la séance
  const [showFeedback, setShowFeedback] = useState(false)
  const router = useRouter()

  // Charges et répétitions saisies, par exercice (clé = identifiant de l'exercice)
  const [entries, setEntries] = useState<Record<string, { weight: string; reps: string }>>(() => {
    const init: Record<string, { weight: string; reps: string }> = {}
    for (const e of exercises) if (!init[e.exercise.id]) init[e.exercise.id] = initialEntry(e)
    return init
  })
  // Notes personnelles, par exercice
  const [notes, setNotes] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {}
    for (const e of exercises) init[e.exercise.id] = e.note ?? ''
    return init
  })
  const [showNote, setShowNote] = useState(false)
  // Bilan de fin de séance (null = pas affiché)
  const [recap, setRecap] = useState<RecapLine[] | null>(null)
  // Exercices dont l'athlète a modifié la charge ou la note depuis le dernier enregistrement
  const dirtyEntries = useRef<Set<string>>(new Set())
  const dirtyNotes = useRef<Set<string>>(new Set())

  function updateEntry(exerciseId: string, field: 'weight' | 'reps', value: string) {
    dirtyEntries.current.add(exerciseId)
    setEntries(prev => ({ ...prev, [exerciseId]: { ...prev[exerciseId], [field]: value } }))
  }

  function updateNote(exerciseId: string, value: string) {
    dirtyNotes.current.add(exerciseId)
    setNotes(prev => ({ ...prev, [exerciseId]: value }))
  }

  // Envoie la charge d'un exercice (champ vide = rien à retenir pour cette séance)
  function savePerformance(exerciseId: string) {
    const entry = entries[exerciseId]
    const weight = parseKg(entry?.weight)
    const reps = parseInt(entry?.reps ?? '', 10)
    dirtyEntries.current.delete(exerciseId)
    return saveExercisePerformance(
      sessionId,
      exerciseId,
      weight,
      Number.isFinite(reps) ? reps : null,
    )
  }

  // En changeant d'exercice : on enregistre seulement ce que l'athlète a modifié
  function saveIfModified(exerciseId: string) {
    if (dirtyEntries.current.has(exerciseId)) void savePerformance(exerciseId)
    if (dirtyNotes.current.has(exerciseId)) {
      dirtyNotes.current.delete(exerciseId)
      void saveExerciseNote(exerciseId, notes[exerciseId] ?? '')
    }
  }

  // En terminant la séance : toutes les charges renseignées sont enregistrées
  async function saveAll() {
    const ids = Array.from(new Set(exercises.map(e => e.exercise.id)))
    const hadSaved = new Set(exercises.filter(e => e.saved).map(e => e.exercise.id))
    const noteIds = Array.from(dirtyNotes.current)
    dirtyNotes.current.clear()
    await Promise.all([
      ...ids
        .filter(id => (entries[id]?.weight ?? '').trim() !== '' || hadSaved.has(id) || dirtyEntries.current.has(id))
        .map(id => savePerformance(id)),
      ...noteIds.map(id => saveExerciseNote(id, notes[id] ?? '')),
    ])
  }

  // Construit le bilan : une ligne par exercice dont la charge est renseignée
  function buildRecap(): RecapLine[] {
    const seen = new Set<string>()
    const lines: RecapLine[] = []
    for (const e of exercises) {
      const id = e.exercise.id
      if (seen.has(id)) continue
      seen.add(id)
      const weight = parseKg(entries[id]?.weight)
      if (weight == null) continue
      const best = e.best ?? null
      const last = e.last?.weight_kg ?? null
      const round = (n: number) => Math.round(n * 100) / 100
      let line: RecapLine
      if (best == null || last == null) line = { id, name: e.exercise.name, weight, kind: 'first', delta: 0 }
      else if (weight > best) line = { id, name: e.exercise.name, weight, kind: 'record', delta: round(weight - best) }
      else if (weight > last) line = { id, name: e.exercise.name, weight, kind: 'up', delta: round(weight - last) }
      else if (weight < last) line = { id, name: e.exercise.name, weight, kind: 'down', delta: round(last - weight) }
      else line = { id, name: e.exercise.name, weight, kind: 'same', delta: 0 }
      lines.push(line)
    }
    return lines
  }

  function goTo(index: number) {
    if (current) saveIfModified(current.exercise.id)
    setShowNote(false)
    setCurrentIndex(index)
  }

  const [timerMode, setTimerMode] = useState<'idle' | 'stopwatch' | 'countdown'>('idle')
  const [timerSeconds, setTimerSeconds] = useState(0)
  const [timerRunning, setTimerRunning] = useState(false)
  const [showPicker, setShowPicker] = useState(false)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  const total = exercises.length
  const hasExercises = total > 0
  const current = hasExercises ? exercises[currentIndex] : null
  const isFirst = currentIndex === 0
  const isLast = !hasExercises || currentIndex === total - 1
  const progressPercent = hasExercises ? ((currentIndex + 1) / total) * 100 : 0

  const stopTimer = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    setTimerRunning(false)
  }, [])

  function resetTimer() { stopTimer(); setTimerMode('idle'); setTimerSeconds(0) }
  function startStopwatch() { stopTimer(); setTimerMode('stopwatch'); setTimerSeconds(0); setTimerRunning(true) }
  function startCountdown(seconds: number) { stopTimer(); setTimerMode('countdown'); setTimerSeconds(seconds); setTimerRunning(true) }

  useEffect(() => {
    if (!timerRunning) return
    intervalRef.current = setInterval(() => {
      setTimerSeconds(prev => {
        if (timerMode === 'countdown') {
          if (prev <= 1) { playBeep(); stopTimer(); return 0 }
          return prev - 1
        }
        return prev + 1
      })
    }, 1000)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [timerRunning, timerMode, stopTimer])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { resetTimer() }, [currentIndex])

  return (
    <div className="fixed inset-0 bg-[#0a0a0a] z-50 flex flex-col">
      <style>{`.scrollbar-hide::-webkit-scrollbar { display: none } .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }`}</style>

      {/* Molette de sélection du temps */}
      {showPicker && (
        <TimerPicker
          onStart={(s) => { setShowPicker(false); startCountdown(s) }}
          onClose={() => setShowPicker(false)}
        />
      )}

      {/* Bilan de fin de séance : records et évolution, avant la fenêtre de ressenti */}
      {recap && (
        <SessionRecap
          lines={recap}
          onContinue={() => { setRecap(null); setShowFeedback(true) }}
        />
      )}

      {/* Modal feedback post-séance — affiché après avoir cliqué Terminer */}
      {showFeedback && (
        <SessionFeedbackModal
          sessionId={sessionId}
          onClose={() => {
            // L'utilisateur passe le feedback : rediriger quand même vers la séance
            setShowFeedback(false)
            router.push(`/client/session/${sessionId}`)
          }}
          onSubmitted={() => {
            // Feedback envoyé : rediriger vers la page de la séance
            setShowFeedback(false)
            router.push(`/client/session/${sessionId}`)
          }}
        />
      )}

      {/* Barre du haut */}
      <div className="flex items-center justify-between px-4 py-3 shrink-0">
        <Link
          href={`/client/session/${sessionId}`}
          className="text-sm text-[#888] hover:text-white transition-colors min-h-[44px] flex items-center gap-1"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Quitter
        </Link>
        <p className="text-xs text-[#888] truncate max-w-[150px] text-center">{sessionName}</p>
        <span className="text-xs text-[#888] tabular-nums min-w-[40px] text-right">{hasExercises ? `${currentIndex + 1}/${total}` : ''}</span>
      </div>

      {/* Barre de progression */}
      <div className="w-full h-0.5 bg-[#1a1a1a]">
        <div className="h-full bg-[#d4ff00] transition-all duration-300" style={{ width: `${progressPercent}%` }} />
      </div>

      {/* Zone vidéo ou affichage séance sans exercices */}
      <div className="flex-1 flex flex-col min-h-0">
        {current?.exercise.video_url ? (
          <div className="flex-1 flex items-center justify-center px-4 min-h-0">
            <video
              key={current.exercise.id}
              src={current.exercise.video_url}
              autoPlay loop muted playsInline
              className="w-full max-h-full rounded-2xl object-contain"
            />
          </div>
        ) : !hasExercises ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <h2 className="text-2xl font-extrabold text-white mb-2" style={{ fontFamily: 'Bricolage Grotesque' }}>
              {sessionName}
            </h2>
            {details && <p className="text-sm text-[#ccc] whitespace-pre-line mb-2">{details}</p>}
            {recovery && <p className="text-sm text-[#d4ff00]">{recovery}</p>}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="w-24 h-24 rounded-full bg-[#1a1a1a] flex items-center justify-center">
              <svg className="w-10 h-10 text-[#333]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z" />
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* Panneau bas */}
      <div className="shrink-0 bg-[#0a0a0a] px-4 pb-8 pt-4">
        {/* Exercice (masqué si pas d'exercices) */}
        {current && (
          <div className="text-center mb-4">
            <h2 className="text-xl font-extrabold text-white" style={{ fontFamily: 'Bricolage Grotesque' }}>
              {current.exercise.name}
            </h2>
            {(current.sets || current.reps) && (
              <p className="text-lg font-bold text-[#d4ff00] mt-1 tabular-nums">
                {current.sets && current.reps ? `${current.sets} × ${current.reps}` : current.sets || current.reps}
              </p>
            )}
            {current.coach_notes && <p className="text-sm text-[#888] mt-1">{current.coach_notes}</p>}
          </div>
        )}

        {/* Suivi de performance : charge réalisée, rappel de la dernière fois, note personnelle */}
        {current && (
          <div className="bg-[#141414] border border-[#2a2a2a] rounded-xl p-3 mb-4">
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="block text-[10px] text-[#777] uppercase tracking-wide mb-1">Poids (kg)</span>
                <input
                  value={entries[current.exercise.id]?.weight ?? ''}
                  onChange={(e) => updateEntry(current.exercise.id, 'weight', e.target.value)}
                  inputMode="decimal"
                  placeholder="—"
                  className="w-full px-3 min-h-[44px] bg-[#1c1c1c] border border-[#333] rounded-lg text-base font-bold text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-[#d4ff00] placeholder:text-[#444]"
                />
              </label>
              <label className="block">
                <span className="block text-[10px] text-[#777] uppercase tracking-wide mb-1">Répétitions</span>
                <input
                  value={entries[current.exercise.id]?.reps ?? ''}
                  onChange={(e) => updateEntry(current.exercise.id, 'reps', e.target.value)}
                  inputMode="numeric"
                  placeholder="—"
                  className="w-full px-3 min-h-[44px] bg-[#1c1c1c] border border-[#333] rounded-lg text-base font-bold text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-[#d4ff00] placeholder:text-[#444]"
                />
              </label>
            </div>

            {/* Repère en direct : la charge saisie dépasse le record */}
            {current.best != null && (parseKg(entries[current.exercise.id]?.weight) ?? 0) > current.best && (
              <p className="mt-2 inline-block bg-[#d4ff00] text-black text-xs font-extrabold px-2.5 py-1 rounded-full">
                Nouveau record en vue · ancien : {formatKg(current.best)} kg
              </p>
            )}

            {(current.target_weight_kg != null || current.last) && (
              <div className="mt-2 space-y-0.5">
                {current.target_weight_kg != null && (
                  <p className="text-xs text-[#d4ff00]">Consigne du coach : {formatKg(current.target_weight_kg)} kg</p>
                )}
                {current.last && (
                  <p className="text-xs text-[#888]">
                    La dernière fois : <span className="text-white font-semibold">{formatKg(current.last.weight_kg)} kg{current.last.reps ? ` × ${current.last.reps}` : ''}</span> · {formatAgo(current.last.performed_at)}
                  </p>
                )}
              </div>
            )}

            {/* Note personnelle : privée, retrouvée à chaque fois que cet exercice revient */}
            {showNote ? (
              <textarea
                value={notes[current.exercise.id] ?? ''}
                onChange={(e) => updateNote(current.exercise.id, e.target.value)}
                maxLength={500}
                rows={2}
                autoFocus
                placeholder="Réglage du banc, prise, sensation… Visible par toi seul."
                className="mt-2 w-full px-3 py-2 bg-[#1c1c1c] border border-[#333] rounded-lg text-base text-white focus:outline-none focus:ring-1 focus:ring-[#d4ff00] placeholder:text-[#555]"
              />
            ) : (
              <button
                onClick={() => setShowNote(true)}
                className="mt-1 w-full text-left text-xs min-h-[44px] flex items-center gap-1.5 text-[#888] hover:text-white transition-colors"
              >
                {notes[current.exercise.id]?.trim() ? (
                  <span className="line-clamp-2"><span className="text-[#d4ff00] font-semibold">Ma note :</span> {notes[current.exercise.id]}</span>
                ) : (
                  <span className="text-[#d4ff00]">+ Ajouter une note perso</span>
                )}
              </button>
            )}
          </div>
        )}

        {/* Timer */}
        <div className="mb-4">
          {timerMode === 'idle' ? (
            <div className="flex items-center justify-center gap-2">
              <button onClick={startStopwatch} className="px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold bg-[#1a1a1a] text-white hover:bg-[#242424] transition-colors flex items-center gap-1.5">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Chrono
              </button>
              {TIMER_PRESETS.map(p => (
                <button key={p.seconds} onClick={() => startCountdown(p.seconds)} className="px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold bg-[#1a1a1a] text-[#d4ff00] hover:bg-[#242424] transition-colors">
                  {p.label}
                </button>
              ))}
              <button onClick={() => setShowPicker(true)} className="w-11 min-h-[44px] rounded-xl text-lg font-bold bg-[#1a1a1a] text-[#d4ff00] hover:bg-[#242424] transition-colors flex items-center justify-center">
                +
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-4">
              <span className={`text-4xl font-extrabold tabular-nums ${
                timerMode === 'countdown' && timerSeconds <= 5 && timerSeconds > 0
                  ? 'text-red-400' : timerMode === 'countdown' ? 'text-[#d4ff00]' : 'text-white'
              }`} style={{ fontFamily: 'Bricolage Grotesque' }}>
                {formatTime(timerSeconds)}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => timerRunning ? stopTimer() : setTimerRunning(true)}
                  className="w-11 h-11 rounded-xl bg-[#1a1a1a] text-white hover:bg-[#242424] transition-colors flex items-center justify-center"
                  aria-label={timerRunning ? 'Pause' : 'Reprendre'}
                >
                  {timerRunning ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
                  ) : (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5.14v14.72a1 1 0 001.5.86l11.14-7.36a1 1 0 000-1.72L9.5 4.28a1 1 0 00-1.5.86z" /></svg>
                  )}
                </button>
                <button onClick={resetTimer} className="w-11 h-11 rounded-xl bg-[#1a1a1a] text-[#888] hover:bg-[#242424] transition-colors flex items-center justify-center" aria-label="Réinitialiser">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Instructions */}
        {(details || recovery) && (
          <>
            <button onClick={() => setShowInfo(!showInfo)} className="text-xs text-[#d4ff00] mx-auto block mb-3 min-h-[44px] flex items-center justify-center">
              {showInfo ? 'Masquer les instructions' : 'Voir les instructions'}
            </button>
            {showInfo && (
              <div className="bg-[#1a1a1a] rounded-xl p-4 mb-4 space-y-2">
                {workoutName && <span className="inline-block bg-[#d4ff00]/10 text-[#d4ff00] text-xs px-2 py-0.5 rounded-full font-medium">{workoutName}</span>}
                {details && <div><p className="text-xs text-[#888] uppercase tracking-wide">Description</p><p className="text-sm text-white whitespace-pre-line mt-0.5">{details}</p></div>}
                {recovery && <div><p className="text-xs text-[#888] uppercase tracking-wide">Récupération</p><p className="text-sm text-[#d4ff00] mt-0.5">{recovery}</p></div>}
              </div>
            )}
          </>
        )}

        {/* Navigation */}
        <div className="flex gap-3">
          {hasExercises && (
            <button
              onClick={() => { if (!isFirst) goTo(currentIndex - 1) }}
              disabled={isFirst}
              className={`flex-1 py-3.5 min-h-[48px] rounded-xl text-sm font-semibold transition-all ${
                isFirst ? 'bg-[#1a1a1a] text-[#333] cursor-not-allowed' : 'bg-[#1a1a1a] text-white hover:bg-[#242424] active:scale-[0.97]'
              }`}
            >
              Précédent
            </button>
          )}
          {isLast ? (
            <button
              onClick={async () => {
                setFinishing(true)
                await saveAll()
                await toggleSession(sessionId, true)
                setFinishing(false)
                // Bilan des charges d'abord (s'il y en a), puis la fenêtre de ressenti
                const lines = buildRecap()
                if (lines.length > 0) setRecap(lines)
                else setShowFeedback(true)
              }}
              disabled={finishing}
              className="flex-1 py-3.5 min-h-[48px] rounded-xl text-sm font-bold bg-[#d4ff00] text-black hover:bg-[#c2ee00] transition-all disabled:opacity-50 active:scale-[0.97]"
            >
              {finishing ? 'Enregistrement...' : 'Terminer la séance ✓'}
            </button>
          ) : (
            <button onClick={() => goTo(currentIndex + 1)} className="flex-1 py-3.5 min-h-[48px] rounded-xl text-sm font-bold bg-[#d4ff00] text-black hover:bg-[#c2ee00] transition-all active:scale-[0.97]">
              Suivant
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
