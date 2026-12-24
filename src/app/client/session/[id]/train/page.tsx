// Page serveur — récupère les exercices (workout OU session_exercises) puis passe au composant client
import { createServerClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { TrainMode } from './train-mode'

export default async function TrainPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = await params
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: session } = await supabase
    .from('sessions')
    .select('*, session_excluded_exercises(workout_exercise_id), session_exercise_details(workout_exercise_id, sets, reps), session_exercises(*, exercise:exercises(id, name, video_url, description))')
    .eq('id', sessionId)
    .single()

  if (!session) redirect('/client')

  let trainExercises: any[] = []
  let trainName = session.name

  // Priorité 1 : exercices du workout assigné (ancien système)
  if (session.workout_id) {
    const { data: workout } = await supabase
      .from('workouts')
      .select('name, workout_exercises(*, exercise:exercises(id, name, video_url, description))')
      .eq('id', session.workout_id)
      .single()

    if (workout) {
      trainName = workout.name
      const exclusions: string[] = ((session as any).session_excluded_exercises ?? []).map((e: any) => e.workout_exercise_id)
      const detailsMap: Record<string, { sets: string; reps: string }> = {}
      for (const d of ((session as any).session_exercise_details ?? [])) {
        detailsMap[d.workout_exercise_id] = { sets: d.sets, reps: d.reps }
      }
      trainExercises = [...(workout.workout_exercises || [])]
        .sort((a: any, b: any) => a.order_index - b.order_index)
        .map((we: any) => ({
          id: we.id,
          coach_notes: we.coach_notes,
          sets: detailsMap[we.id]?.sets ?? '',
          reps: detailsMap[we.id]?.reps ?? '',
          exercise: Array.isArray(we.exercise) ? we.exercise[0] : we.exercise,
        }))
        .filter((we: any) => we.exercise && !exclusions.includes(we.id))
    }
  }

  // Priorité 2 : exercices directs de la séance (session_exercises)
  if (trainExercises.length === 0 && session.session_exercises?.length > 0) {
    trainExercises = [...session.session_exercises]
      .sort((a: any, b: any) => a.order_index - b.order_index)
      .map((se: any) => ({
        id: se.id,
        coach_notes: se.coach_notes || '',
        sets: se.sets > 0 ? String(se.sets) : '',
        reps: se.reps !== '0' ? se.reps : '',
        target_weight_kg: se.target_weight_kg != null ? Number(se.target_weight_kg) : null,
        exercise: Array.isArray(se.exercise) ? se.exercise[0] : se.exercise,
      }))
      .filter((se: any) => se.exercise)
  }

  // ── Suivi de performance : charge déjà saisie, dernière fois, note personnelle ──
  const exerciseIds: string[] = Array.from(new Set(trainExercises.map((e) => e.exercise.id)))

  if (exerciseIds.length > 0) {
    const [{ data: currentPerfs }, { data: previousPerfs }, { data: notes }] = await Promise.all([
      // Ce que l'athlète a déjà saisi pour cette séance (s'il la reprend)
      supabase
        .from('exercise_performances')
        .select('exercise_id, weight_kg, reps')
        .eq('client_id', user.id)
        .eq('session_id', sessionId),
      // Historique sur ces exercices, hors séance en cours, du plus récent au plus ancien
      supabase
        .from('exercise_performances')
        .select('exercise_id, weight_kg, reps, performed_at')
        .eq('client_id', user.id)
        .in('exercise_id', exerciseIds)
        .or(`session_id.is.null,session_id.neq.${sessionId}`)
        .order('performed_at', { ascending: false })
        .limit(300),
      supabase
        .from('exercise_notes')
        .select('exercise_id, note')
        .eq('client_id', user.id)
        .in('exercise_id', exerciseIds),
    ])

    const currentMap = new Map((currentPerfs ?? []).map((p) => [p.exercise_id, p]))
    // La liste est triée du plus récent au plus ancien : on garde la première ligne par exercice
    const lastMap = new Map<string, { weight_kg: number; reps: number | null; performed_at: string }>()
    // Meilleure charge déjà réalisée par exercice (hors séance en cours) = record à battre
    const bestMap = new Map<string, number>()
    for (const p of (previousPerfs ?? [])) {
      if (!lastMap.has(p.exercise_id)) lastMap.set(p.exercise_id, p)
      const weight = Number(p.weight_kg)
      if (weight > (bestMap.get(p.exercise_id) ?? 0)) bestMap.set(p.exercise_id, weight)
    }
    const noteMap = new Map((notes ?? []).map((n) => [n.exercise_id, n.note]))

    trainExercises = trainExercises.map((e) => {
      const current = currentMap.get(e.exercise.id)
      const last = lastMap.get(e.exercise.id)
      return {
        ...e,
        target_weight_kg: e.target_weight_kg ?? null,
        saved: current ? { weight_kg: Number(current.weight_kg), reps: current.reps ?? null } : null,
        last: last ? { weight_kg: Number(last.weight_kg), reps: last.reps ?? null, performed_at: last.performed_at } : null,
        best: bestMap.get(e.exercise.id) ?? null,
        note: noteMap.get(e.exercise.id) ?? '',
      }
    })
  }

  // Plus de redirection : le mode entraînement fonctionne même sans exercices (chrono seul)

  return (
    <TrainMode
      sessionId={sessionId}
      sessionName={session.name}
      workoutName={trainName}
      details={session.details || ''}
      recovery={session.recovery || ''}
      exercises={trainExercises}
    />
  )
}
