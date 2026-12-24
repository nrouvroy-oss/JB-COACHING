'use server'

import { createServerClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

// Marquer un exercice comme complété ou non
export async function toggleExercise(sessionExerciseId: string, clientId: string, completed: boolean) {
  const supabase = await createServerClient()

  // Vérifier que c'est bien le bon client
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.id !== clientId) return { error: 'Non autorisé' }

  // Upsert le log (créer ou mettre à jour)
  const { error } = await supabase
    .from('exercise_logs')
    .upsert(
      {
        session_exercise_id: sessionExerciseId,
        client_id: clientId,
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      },
      { onConflict: 'session_exercise_id,client_id' }
    )

  if (error) return { error: 'Erreur lors de la mise à jour' }
  revalidatePath('/client')
  return {}
}

// Marquer une séance comme complétée ou non
export async function toggleSession(sessionId: string, completed: boolean) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Non autorisé' }

  // Utilise le client authentifié — la policy RLS "Le client gère ses session_logs"
  // autorise via USING (client_id = auth.uid()) et WITH CHECK (client_id = auth.uid())
  const { error } = await supabase
    .from('session_logs')
    .upsert(
      {
        session_id: sessionId,
        client_id: user.id,
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      },
      { onConflict: 'session_id,client_id' }
    )

  if (error) return { error: 'Erreur lors de la mise à jour' }
  revalidatePath('/client')
  return {}
}

// Enregistrer le commentaire d'un client sur un exercice
export async function submitFeedback(sessionExerciseId: string, clientId: string, feedback: string) {
  const supabase = await createServerClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.id !== clientId) return { error: 'Non autorisé' }

  const { error } = await supabase
    .from('exercise_logs')
    .upsert(
      {
        session_exercise_id: sessionExerciseId,
        client_id: clientId,
        feedback,
      },
      { onConflict: 'session_exercise_id,client_id' }
    )

  if (error) return { error: 'Erreur lors de l\'envoi' }
  revalidatePath('/client')
  return {}
}

// Marquer comme lues les réponses du coach dans une séance (appelé à l'ouverture)
export async function markCoachRepliesRead(sessionId: string) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  // Récupérer les exercices de cette séance
  const { data: sessionExercises } = await supabase
    .from('session_exercises')
    .select('id')
    .eq('session_id', sessionId)

  if (!sessionExercises || sessionExercises.length === 0) return

  const ids = sessionExercises.map((se) => se.id)

  await supabase
    .from('exercise_logs')
    .update({ coach_reply_read: true })
    .eq('client_id', user.id)
    .in('session_exercise_id', ids)
    .not('coach_reply', 'is', null)
    .eq('coach_reply_read', false)

  revalidatePath('/client')
}

// Enregistrer le feedback post-séance (RPE, ressenti, complétion, données réelles)
export async function submitSessionFeedback(
  sessionId: string,
  completion: string,
  difficultyRpe: number | null,
  feeling: string | null,
  comment: string | null,
  actualDuration: number | null,
  actualDistance: number | null,
  actualElevation: number | null,
) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Non connecté' }

  const { error } = await supabase
    .from('session_feedbacks')
    .upsert({
      session_id: sessionId,
      client_id: user.id,
      completion,
      difficulty_rpe: difficultyRpe,
      feeling,
      comment,
      actual_duration_minutes: actualDuration,
      actual_distance_km: actualDistance,
      actual_elevation_m: actualElevation,
    }, { onConflict: 'session_id,client_id' })

  if (error) return { error: 'Erreur' }
  revalidatePath('/client')
  return {}
}

// Enregistre la charge réellement soulevée par l'athlète sur un exercice d'une séance.
// Charge vide ou invalide = on retire l'enregistrement de cette séance pour cet exercice.
export async function saveExercisePerformance(
  sessionId: string,
  exerciseId: string,
  weightKg: number | null,
  reps: number | null,
) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Non connecté' }

  // Vérifie que la séance est bien visible par ce client (règles d'accès de la base)
  const { data: session } = await supabase.from('sessions').select('id').eq('id', sessionId).single()
  if (!session) return { error: 'Séance introuvable' }

  const validWeight = weightKg != null && Number.isFinite(weightKg) && weightKg > 0 && weightKg <= 1000
  if (!validWeight) {
    const { error } = await supabase
      .from('exercise_performances')
      .delete()
      .eq('client_id', user.id)
      .eq('session_id', sessionId)
      .eq('exercise_id', exerciseId)
    if (error) return { error: 'Erreur lors de la mise à jour' }
    return {}
  }

  const validReps = reps != null && Number.isInteger(reps) && reps > 0 && reps <= 1000 ? reps : null

  const { error } = await supabase
    .from('exercise_performances')
    .upsert(
      {
        client_id: user.id,
        session_id: sessionId,
        exercise_id: exerciseId,
        weight_kg: Math.round(weightKg * 100) / 100,
        reps: validReps,
      },
      { onConflict: 'client_id,session_id,exercise_id' }
    )

  if (error) return { error: "Erreur lors de l'enregistrement" }
  return {}
}

// Enregistre la note personnelle de l'athlète sur un exercice (privée, retrouvée à chaque séance)
export async function saveExerciseNote(exerciseId: string, note: string) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Non connecté' }

  const { error } = await supabase
    .from('exercise_notes')
    .upsert(
      {
        client_id: user.id,
        exercise_id: exerciseId,
        note: note.trim().slice(0, 500),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'client_id,exercise_id' }
    )

  if (error) return { error: "Erreur lors de l'enregistrement" }
  return {}
}
