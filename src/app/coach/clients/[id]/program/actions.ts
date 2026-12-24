'use server'

// Actions serveur pour la gestion des programmes, semaines, séances et exercices
import { createServerClient } from '@/lib/supabase/server'
import { requireCoach } from '@/lib/auth'
import { revalidatePath } from 'next/cache'

// Crée un nouveau programme actif pour un client (désactive les anciens)
export async function createProgram(clientId: string, name: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()

  // Désactiver les anciens programmes de ce client
  await supabase
    .from('programs')
    .update({ status: 'completed' })
    .eq('client_id', clientId)
    .eq('status', 'active')

  const { error } = await supabase
    .from('programs')
    .insert({ name, client_id: clientId, coach_id: user.id })

  if (error) return { error: 'Erreur lors de la création' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Supprime un programme et toutes ses données (semaines, séances, exercices, logs)
export async function deleteProgram(programId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase.from('programs').delete().eq('id', programId)
  if (error) return { error: 'Erreur lors de la suppression' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Renomme un programme
export async function renameProgram(programId: string, newName: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase
    .from('programs')
    .update({ name: newName })
    .eq('id', programId)
  if (error) return { error: 'Erreur lors du renommage' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Met à jour les séries/reps d'un exercice pour une séance spécifique
export async function updateExerciseDetails(sessionId: string, workoutExerciseId: string, sets: string, reps: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase
    .from('session_exercise_details')
    .upsert(
      { session_id: sessionId, workout_exercise_id: workoutExerciseId, sets, reps },
      { onConflict: 'session_id,workout_exercise_id' }
    )
  if (error) return { error: 'Erreur lors de la mise à jour' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Masque un exercice du programme pour cette séance uniquement (ne touche pas au template)
export async function excludeWorkoutExercise(sessionId: string, workoutExerciseId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase
    .from('session_excluded_exercises')
    .insert({ session_id: sessionId, workout_exercise_id: workoutExerciseId })
  if (error) return { error: "Erreur lors de l'exclusion" }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Réintègre un exercice précédemment masqué
export async function includeWorkoutExercise(sessionId: string, workoutExerciseId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase
    .from('session_excluded_exercises')
    .delete()
    .eq('session_id', sessionId)
    .eq('workout_exercise_id', workoutExerciseId)
  if (error) return { error: 'Erreur lors de la réintégration' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Assigne un programme (workout) à une séance
export async function assignWorkoutToSession(sessionId: string, workoutId: string | null, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase
    .from('sessions')
    .update({ workout_id: workoutId })
    .eq('id', sessionId)
  if (error) return { error: "Erreur lors de l'assignation" }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Ajoute une semaine à un programme
export async function addWeek(programId: string, weekNumber: number, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase.from('weeks').insert({ program_id: programId, week_number: weekNumber })
  if (error) return { error: "Erreur lors de l'ajout de la semaine" }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Supprime une semaine et toutes ses séances
export async function deleteWeek(weekId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase.from('weeks').delete().eq('id', weekId)
  if (error) return { error: 'Erreur lors de la suppression' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Ajoute une séance à une semaine avec le prochain order_index disponible
export async function addSession(weekId: string, name: string, dayOfWeek: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()

  // Récupérer le prochain order_index
  const { data: existing } = await supabase
    .from('sessions')
    .select('order_index')
    .eq('week_id', weekId)
    .order('order_index', { ascending: false })
    .limit(1)

  const nextIndex = (existing?.[0]?.order_index ?? -1) + 1

  const { error } = await supabase
    .from('sessions')
    // Nouvelle séance = brouillon : le client ne la voit qu'après publication
    .insert({ week_id: weekId, name, day_of_week: dayOfWeek, order_index: nextIndex, is_published: false })

  if (error) return { error: "Erreur lors de l'ajout de la séance" }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Met à jour une séance (nom, jour, détails, récupération + champs trail optionnels)
export async function updateSession(
  sessionId: string,
  name: string,
  dayOfWeek: string,
  clientId: string,
  details?: string,
  recovery?: string,
  sessionType?: string | null,
  durationMinutes?: number | null,
  distanceKm?: number | null,
  elevationGainM?: number | null,
  intensity?: string | null,
  objective?: string | null,
) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase
    .from('sessions')
    .update({
      name,
      day_of_week: dayOfWeek,
      details: details ?? '',
      recovery: recovery ?? '',
      // Champs trail — null efface la valeur existante
      session_type: sessionType ?? null,
      duration_minutes: durationMinutes ?? null,
      distance_km: distanceKm ?? null,
      elevation_gain_m: elevationGainM ?? null,
      intensity: intensity ?? null,
      objective: objective ?? null,
    })
    .eq('id', sessionId)
  if (error) return { error: 'Erreur lors de la mise à jour' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Publie une séance : elle devient visible pour le client
export async function publishSession(sessionId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase.from('sessions').update({ is_published: true }).eq('id', sessionId)
  if (error) return { error: 'Erreur lors de la publication' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Repasse une séance en brouillon : elle disparaît chez le client
// Refusé si le client l'a déjà terminée, pour ne pas effacer son historique
export async function unpublishSession(sessionId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()

  const { count, error: logError } = await supabase
    .from('session_logs')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', sessionId)
    .eq('completed', true)
  if (logError) return { error: 'Erreur lors de la vérification' }
  if ((count ?? 0) > 0) return { error: 'Le client a déjà terminé cette séance : elle ne peut plus repasser en brouillon.' }

  const { error } = await supabase.from('sessions').update({ is_published: false }).eq('id', sessionId)
  if (error) return { error: 'Erreur lors du passage en brouillon' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Publie d'un coup toutes les séances en brouillon d'une semaine
export async function publishWeek(weekId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase
    .from('sessions')
    .update({ is_published: true })
    .eq('week_id', weekId)
    .eq('is_published', false)
  if (error) return { error: 'Erreur lors de la publication' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Supprime une séance et tous ses exercices
export async function deleteSession(sessionId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase.from('sessions').delete().eq('id', sessionId)
  if (error) return { error: 'Erreur lors de la suppression' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Ajoute un exercice à une séance avec les paramètres (séries, reps, repos, notes)
export async function addExerciseToSession(
  sessionId: string,
  exerciseId: string,
  sets: number,
  reps: string,
  restSeconds: number,
  coachNotes: string,
  clientId: string,
  durationSeconds?: number | null
) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()

  const { data: existing } = await supabase
    .from('session_exercises')
    .select('order_index')
    .eq('session_id', sessionId)
    .order('order_index', { ascending: false })
    .limit(1)

  const nextIndex = (existing?.[0]?.order_index ?? -1) + 1

  const { error } = await supabase.from('session_exercises').insert({
    session_id: sessionId,
    exercise_id: exerciseId,
    sets,
    reps,
    rest_seconds: restSeconds,
    duration_seconds: durationSeconds ?? null,
    coach_notes: coachNotes,
    order_index: nextIndex,
  })

  if (error) return { error: "Erreur lors de l'ajout" }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Retire un exercice d'une séance
export async function removeExerciseFromSession(sessionExerciseId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase.from('session_exercises').delete().eq('id', sessionExerciseId)
  if (error) return { error: 'Erreur lors de la suppression' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Duplique un programme existant pour un autre client
export async function duplicateProgram(sourceProgramId: string, clientId: string, newName: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()

  // Désactiver les anciens programmes du client
  await supabase
    .from('programs')
    .update({ status: 'completed' })
    .eq('client_id', clientId)
    .eq('status', 'active')

  // Créer le nouveau programme
  const { data: newProgram, error: progError } = await supabase
    .from('programs')
    .insert({ name: newName, client_id: clientId, coach_id: user.id })
    .select()
    .single()

  if (progError || !newProgram) return { error: 'Erreur lors de la création du programme' }

  // Récupérer le programme source avec toutes ses données
  const { data: source } = await supabase
    .from('programs')
    .select(`
      weeks(
        *,
        sessions(
          *,
          session_exercises(*)
        )
      )
    `)
    .eq('id', sourceProgramId)
    .single()

  if (!source?.weeks) return { error: 'Programme source introuvable' }

  // Dupliquer semaines → séances → exercices
  for (const week of source.weeks) {
    const { data: newWeek } = await supabase
      .from('weeks')
      .insert({ program_id: newProgram.id, week_number: week.week_number })
      .select()
      .single()

    if (!newWeek) continue

    for (const session of (week as any).sessions || []) {
      const { data: newSession } = await supabase
        .from('sessions')
        .insert({
          week_id: newWeek.id,
          name: session.name,
          day_of_week: session.day_of_week,
          order_index: session.order_index,
          details: session.details ?? '',
          recovery: session.recovery ?? '',
          // Séances copiées = brouillons, le coach publie quand il veut
          is_published: false,
        })
        .select()
        .single()

      if (!newSession) continue

      for (const se of (session as any).session_exercises || []) {
        await supabase.from('session_exercises').insert({
          session_id: newSession.id,
          exercise_id: se.exercise_id,
          sets: se.sets,
          reps: se.reps,
          rest_seconds: se.rest_seconds,
          coach_notes: se.coach_notes,
          order_index: se.order_index,
        })
      }
    }
  }

  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Met à jour les objectifs de volume d'une semaine (distance, durée, D+)
export async function updateWeekTargets(
  weekId: string,
  targetDistanceKm: number | null,
  targetDurationMinutes: number | null,
  targetElevationGainM: number | null,
  clientId: string,
) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }
  const supabase = await createServerClient()
  const { error } = await supabase
    .from('weeks')
    .update({
      target_distance_km: targetDistanceKm,
      target_duration_minutes: targetDurationMinutes,
      target_elevation_gain_m: targetElevationGainM,
    })
    .eq('id', weekId)
  if (error) return { error: 'Erreur' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Importe les exercices d'un programme (workout) dans une séance via session_exercises
export async function importWorkoutToSession(sessionId: string, workoutId: string, clientId: string) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()

  const { data: workout } = await supabase
    .from('workouts')
    .select('name, workout_exercises(*, exercise:exercises(id))')
    .eq('id', workoutId)
    .single()

  if (!workout) return { error: 'Programme introuvable' }

  const { data: existing } = await supabase
    .from('session_exercises')
    .select('order_index')
    .eq('session_id', sessionId)
    .order('order_index', { ascending: false })
    .limit(1)

  let nextIndex = (existing?.[0]?.order_index ?? -1) + 1

  const sorted = [...(workout.workout_exercises || [])].sort(
    (a: { order_index: number }, b: { order_index: number }) => a.order_index - b.order_index
  )

  for (const we of sorted) {
    const exerciseId = Array.isArray(we.exercise) ? we.exercise[0]?.id : (we.exercise as any)?.id
    if (!exerciseId) continue

    await supabase.from('session_exercises').insert({
      session_id: sessionId,
      exercise_id: exerciseId,
      sets: 0,
      reps: '0',
      rest_seconds: 0,
      coach_notes: we.coach_notes || '',
      order_index: nextIndex++,
      source_workout_id: workoutId,
      source_workout_name: workout.name,
    })
  }

  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}

// Met à jour les paramètres d'un exercice dans une séance
export async function updateSessionExercise(
  sessionExerciseId: string,
  data: { sets?: number; reps?: string; rest_seconds?: number; duration_seconds?: number | null; coach_notes?: string; target_weight_kg?: number | null },
  clientId: string
) {
  const user = await requireCoach()
  if (!user) return { error: 'Non autorisé' }

  const supabase = await createServerClient()
  const { error } = await supabase.from('session_exercises').update(data).eq('id', sessionExerciseId)
  if (error) return { error: 'Erreur lors de la mise à jour' }
  revalidatePath(`/coach/clients/${clientId}/program`)
  return {}
}
