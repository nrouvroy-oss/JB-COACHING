// Page « Ma progression » — charges notées par l'athlète, regroupées par exercice
import { createServerClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ProgressionView, type ExerciseProgress } from './progression-view'

// Dates formatées côté serveur, à l'heure française, pour un affichage identique partout
const DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' })

export default async function ProgressionPage() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Toutes les charges de l'athlète, de la plus ancienne à la plus récente
  const { data: rows } = await supabase
    .from('exercise_performances')
    .select('exercise_id, weight_kg, reps, performed_at, exercise:exercises(name)')
    .eq('client_id', user.id)
    .order('performed_at', { ascending: true })
    .limit(3000)

  // Ancienneté de chaque séance en jours, calculée une fois ici pour tout l'affichage
  const now = new Date().getTime()
  const daysAgo = (iso: string) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000))

  // Regrouper par exercice
  type Group = { name: string; rows: { weight: number; reps: number | null; at: string }[] }
  const byExercise = new Map<string, Group>()
  for (const row of rows ?? []) {
    const exercise = Array.isArray(row.exercise) ? row.exercise[0] : row.exercise
    const group: Group = byExercise.get(row.exercise_id) ?? { name: exercise?.name ?? 'Exercice', rows: [] }
    group.rows.push({ weight: Number(row.weight_kg), reps: row.reps ?? null, at: row.performed_at })
    byExercise.set(row.exercise_id, group)
  }

  const exercises: ExerciseProgress[] = Array.from(byExercise.entries())
    .map(([id, group]) => ({
      id,
      name: group.name,
      points: group.rows.map((r) => ({
        weight: r.weight,
        reps: r.reps,
        label: DAY_FORMAT.format(new Date(r.at)),
        daysAgo: daysAgo(r.at),
      })),
      // Record de toujours, quelle que soit la période affichée
      record: Math.max(...group.rows.map((r) => r.weight)),
      lastAt: group.rows[group.rows.length - 1].at,
    }))
    // L'exercice travaillé le plus récemment en premier
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt))

  return <ProgressionView exercises={exercises} />
}
