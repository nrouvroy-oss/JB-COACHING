// Tableau de bord coach — requêtes optimisées
import { createServerClient } from '@/lib/supabase/server'
import { CoachDashboardClient } from './dashboard-client'
import { getMondayOfThisWeek } from '@/lib/date-utils'
import { AnnouncementBanner } from '@/components/coach/announcement-banner'
import { COACH_ANNOUNCEMENTS } from '@/lib/announcements'

export default async function CoachDashboard() {
  const supabase = await createServerClient()

  const { data: { user } } = await supabase.auth.getUser()

  // ── Vague 1 : tout ce qui ne dépend que du coach, demandé en même temps ──
  const [
    { data: coachProfile },
    { data: allClients },
    { data: recentFeedbacks },
    { data: lastActiveLog },
    { count: customExerciseCount },
    { count: workoutCount },
  ] = await Promise.all([
    // Prénom du coach + nouveautés déjà vues
    user
      ? supabase.from('profiles').select('first_name, full_name, seen_announcements').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
    // Les clients de ce coach
    supabase
      .from('profiles')
      .select('id, first_name, last_name, full_name')
      .eq('role', 'client')
      .eq('coach_id', user!.id),
    // Les 5 derniers feedbacks
    supabase
      .from('exercise_logs')
      .select(`
        id,
        feedback,
        completed_at,
        client:profiles!client_id(id, full_name, first_name, last_name),
        session_exercise:session_exercises!session_exercise_id(
          exercise:exercises(name)
        )
      `)
      .not('feedback', 'is', null)
      .order('completed_at', { ascending: false })
      .limit(5),
    // Dernier client actif (pour le raccourci)
    supabase
      .from('exercise_logs')
      .select('client_id')
      .eq('completed', true)
      .order('completed_at', { ascending: false })
      .limit(1),
    // Checklist onboarding — exercices et programmes perso du coach
    supabase.from('exercises').select('id', { count: 'exact', head: true }).eq('coach_id', user!.id),
    supabase.from('workouts').select('id', { count: 'exact', head: true }).eq('coach_id', user!.id),
  ])

  const coachFirstName = coachProfile?.first_name ?? coachProfile?.full_name?.split(' ')[0] ?? 'Coach'

  // Première nouveauté non encore vue par le coach
  const seenAnnouncements: string[] = coachProfile?.seen_announcements ?? []
  const nextAnnouncement = COACH_ANNOUNCEMENTS.find((a) => !seenAnnouncements.includes(a.key)) ?? null

  const clientCount = allClients?.length ?? 0

  // IDs des clients de ce coach (pour filtrer les requêtes suivantes)
  const myClientIds = (allClients ?? []).map(c => c.id)
  const hasMyClients = myClientIds.length > 0

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const mondayDate = getMondayOfThisWeek()
  const lastActiveClientId = lastActiveLog?.[0]?.client_id ?? null

  // ── Vague 2 : ce qui dépend de la liste des clients, demandé en même temps ──
  const [
    { count: recentFeedbackCount },
    { data: activeSessionLogs },
    { data: allSessionLogs },
    { data: lastActiveProfile },
    { count: pendingObjectifs },
    { count: activeObjectifs },
    { count: programCount },
  ] = await Promise.all([
    // Feedbacks récents (7 jours)
    hasMyClients
      ? supabase
          .from('exercise_logs')
          .select('*', { count: 'exact', head: true })
          .not('feedback', 'is', null)
          .gte('completed_at', sevenDaysAgo)
          .in('client_id', myClientIds)
      : Promise.resolve({ count: 0 }),
    // Clients actifs cette semaine
    hasMyClients
      ? supabase
          .from('session_logs')
          .select('client_id')
          .eq('completed', true)
          .gte('completed_at', mondayDate)
          .in('client_id', myClientIds)
      : Promise.resolve({ data: [] as { client_id: string }[] }),
    // Dernière activité de chaque client (pour les inactifs)
    hasMyClients
      ? supabase
          .from('session_logs')
          .select('client_id, completed_at')
          .eq('completed', true)
          .in('client_id', myClientIds)
          .order('completed_at', { ascending: false })
      : Promise.resolve({ data: [] as { client_id: string; completed_at: string | null }[] }),
    // Profil du dernier client actif
    lastActiveClientId
      ? supabase.from('profiles').select('*').eq('id', lastActiveClientId).single()
      : Promise.resolve({ data: null }),
    // Objectifs sportifs en attente / actifs
    hasMyClients
      ? supabase.from('race_goals').select('id', { count: 'exact', head: true }).eq('status', 'pending').in('client_id', myClientIds)
      : Promise.resolve({ count: 0 }),
    hasMyClients
      ? supabase.from('race_goals').select('id', { count: 'exact', head: true }).eq('status', 'active').in('client_id', myClientIds)
      : Promise.resolve({ count: 0 }),
    // Le coach a-t-il créé au moins un plan d'entraînement ?
    hasMyClients
      ? supabase.from('programs').select('id', { count: 'exact', head: true }).in('client_id', myClientIds)
      : Promise.resolve({ count: 0 }),
  ])

  const activeClientIds = new Set((activeSessionLogs ?? []).map(l => l.client_id))
  const activeThisWeek = activeClientIds.size

  const lastActivityMap = new Map<string, string>()
  if (allSessionLogs) {
    for (const log of allSessionLogs) {
      if (!lastActivityMap.has(log.client_id) && log.completed_at) {
        lastActivityMap.set(log.client_id, log.completed_at)
      }
    }
  }

  // Construire la liste des clients inactifs cette semaine
  const inactiveClients = (allClients ?? [])
    .filter(c => !activeClientIds.has(c.id))
    .map(c => ({
      id: c.id,
      name: (c.first_name && c.last_name) ? `${c.first_name} ${c.last_name}` : c.full_name,
      lastActivity: lastActivityMap.get(c.id) ?? null,
    }))
    .sort((a, b) => {
      // Jamais connectés en dernier, sinon par date décroissante
      if (!a.lastActivity && !b.lastActivity) return 0
      if (!a.lastActivity) return 1
      if (!b.lastActivity) return -1
      return new Date(a.lastActivity).getTime() - new Date(b.lastActivity).getTime()
    })

  // Raccourci vers le dernier client actif ; à défaut, le premier client de la liste
  let lastActiveClient = lastActiveProfile
  if (!lastActiveClient && allClients && allClients.length > 0) {
    const { data: firstClient } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', allClients[0].id)
      .single()
    lastActiveClient = firstClient
  }

  // Déterminer si le coach est nouveau (aucun client, aucun exercice perso)
  const hasClients = clientCount > 0
  const hasExercises = (customExerciseCount ?? 0) > 0
  const hasWorkouts = (workoutCount ?? 0) > 0
  const hasProgram = (programCount ?? 0) > 0
  const isNewCoach = !hasClients && !hasExercises && !hasWorkouts

  return (
    <>
      {nextAnnouncement && <AnnouncementBanner announcement={nextAnnouncement} />}
      <CoachDashboardClient
      stats={{
        clientCount,
        activeThisWeek,
        recentFeedbackCount: recentFeedbackCount ?? 0,
      }}
      pendingObjectifs={pendingObjectifs ?? 0}
      activeObjectifs={activeObjectifs ?? 0}
      recentFeedbacks={recentFeedbacks ?? []}
      lastActiveClient={lastActiveClient}
      inactiveClients={inactiveClients}
      coachFirstName={coachFirstName}
      onboarding={isNewCoach ? {
        hasExercises,
        hasWorkouts,
        hasClients,
        hasProgram,
      } : undefined}
      />
    </>
  )
}
