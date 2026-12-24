// Page du programme d'un client spécifique — récupère les données côté serveur
import { createServerClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ProgramPageClient } from './program-client'

export default async function ClientProgramPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: clientId } = await params
  const supabase = await createServerClient()

  // Toutes les données de la page sont indépendantes : on les demande en même temps
  const [
    { data: client },
    { data: program },
    { data: exercises },
    { data: workouts },
    { data: archivedPrograms },
    { data: allPrograms },
  ] = await Promise.all([
    // Profil du client
    supabase.from('profiles').select('*').eq('id', clientId).single(),
    // Programme actif avec toutes les relations imbriquées
    supabase
      .from('programs')
      .select(`
        *,
        client:profiles!client_id(*),
        weeks(
          *,
          sessions(
            *,
            session_excluded_exercises(workout_exercise_id),
            session_exercise_details(workout_exercise_id, sets, reps),
            session_exercises(
              *,
              exercise:exercises(*)
            )
          )
        )
      `)
      .eq('client_id', clientId)
      .eq('status', 'active')
      .single(),
    // Tous les exercices pour le picker
    supabase.from('exercises').select('*').order('name'),
    // Programmes (workouts) avec leurs exercices pour les importer dans les séances
    supabase
      .from('workouts')
      .select('id, name, workout_exercises(id, order_index, coach_notes, exercise:exercises(id, name, category, video_url))')
      .order('name'),
    // Plans archivés de ce client
    supabase
      .from('programs')
      .select('id, name, status, created_at, weeks(id, week_number, sessions(id))')
      .eq('client_id', clientId)
      .eq('status', 'completed')
      .order('created_at', { ascending: false }),
    // Plans d'autres clients (pour copier un plan existant)
    supabase
      .from('programs')
      .select('id, name, client_id, client:profiles!client_id(full_name, first_name, last_name)')
      .not('client_id', 'is', null)
      .neq('client_id', clientId)
      .order('created_at', { ascending: false }),
  ])

  if (!client) redirect('/coach')

  // Formater la liste pour l'affichage
  const otherClientPrograms = (allPrograms ?? []).map((p: any) => {
    const c = Array.isArray(p.client) ? p.client[0] : p.client
    return {
      id: p.id,
      name: p.name,
      client_name: c ? (c.first_name && c.last_name ? `${c.first_name} ${c.last_name}` : c.full_name) : 'Client',
    }
  })

  return (
    <ProgramPageClient
      client={client}
      program={program}
      exercises={exercises ?? []}
      workouts={(workouts ?? []) as any}
      otherClientPrograms={otherClientPrograms}
      archivedPrograms={archivedPrograms ?? []}
    />
  )
}
