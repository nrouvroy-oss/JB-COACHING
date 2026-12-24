// Page principale de l'espace client — charge le programme actif du client
import { createServerClient } from '@/lib/supabase/server'
import { ClientProgramView } from './program-view'
import { CoachReplyBanner } from '@/components/client/coach-reply-banner'
import { AnnouncementBanner } from '@/components/coach/announcement-banner'
import { CLIENT_ANNOUNCEMENTS } from '@/lib/announcements'

export default async function ClientProgramPage() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return null

  // Profil, plan actif, première visite et réponses du coach : quatre questions
  // indépendantes, posées en même temps
  const [
    { data: profile },
    { data: program },
    { count: sessionLogCount },
    { data: unreadReplies },
  ] = await Promise.all([
    // Prénom du client + nouveautés déjà vues
    supabase.from('profiles').select('first_name, full_name, seen_announcements').eq('id', user.id).single(),
    // Programme actif avec toutes les relations imbriquées
    supabase
      .from('programs')
      .select(`
        *,
        weeks(
          *,
          sessions(
            *,
            workout:workouts(id, name),
            session_log:session_logs(*),
            session_exercises(
              *,
              exercise:exercises(*),
              exercise_log:exercise_logs(*)
            )
          )
        )
      `)
      .eq('client_id', user.id)
      .eq('status', 'active')
      .single(),
    // Première connexion ? (aucun session_log)
    supabase.from('session_logs').select('id', { count: 'exact', head: true }).eq('client_id', user.id),
    // Réponses du coach non lues → bannière de notification
    supabase
      .from('exercise_logs')
      .select('id, session_exercise:session_exercises(session_id, session:sessions(id, name, week:weeks(week_number)))')
      .eq('client_id', user.id)
      .not('coach_reply', 'is', null)
      .eq('coach_reply_read', false),
  ])

  // Prochaine nouveauté que l'athlète n'a pas encore validée (bannière « Nouveauté »)
  const seenAnnouncements: string[] = profile?.seen_announcements ?? []
  const nextAnnouncement = CLIENT_ANNOUNCEMENTS.find((a) => !seenAnnouncements.includes(a.key)) ?? null

  // Utilise first_name en priorité, repli sur le premier mot de full_name pour les anciens comptes
  const firstName = profile?.first_name ?? profile?.full_name?.split(' ')[0] ?? ''

  const isFirstVisit = (sessionLogCount ?? 0) === 0 && !program

  // Regrouper par séance (une entrée par séance, avec le lien vers la bonne semaine)
  const replySessionsMap = new Map<string, { id: string; name: string; weekNumber: number | null }>()
  for (const log of (unreadReplies ?? [])) {
    const se = Array.isArray(log.session_exercise) ? log.session_exercise[0] : log.session_exercise
    const sess = Array.isArray(se?.session) ? se.session[0] : se?.session
    if (!sess) continue
    const week = Array.isArray(sess.week) ? sess.week[0] : sess.week
    replySessionsMap.set(sess.id, { id: sess.id, name: sess.name, weekNumber: week?.week_number ?? null })
  }
  const replySessions = Array.from(replySessionsMap.values())

  if (!program) {
    return (
      <div className="py-8">
        {/* Message de bienvenue à la première connexion */}
        {isFirstVisit && (
          <div className="mb-6">
            <h1
              className="text-2xl font-extrabold text-white mb-2"
              style={{ fontFamily: 'Bricolage Grotesque' }}
            >
              Bienvenue {firstName} !
            </h1>
            <p className="text-[#888] text-sm mb-6">Ton espace entraînement est prêt.</p>

            <div className="space-y-3">
              <div className="flex items-start gap-3 bg-[#1c1c1c] rounded-xl border border-[#2a2a2a] p-4">
                <div className="w-8 h-8 rounded-lg bg-[#d4ff00]/10 flex items-center justify-center shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-[#d4ff00]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Ton plan arrive bientôt</p>
                  <p className="text-xs text-[#888] mt-0.5">Ton coach prépare ton programme personnalisé</p>
                </div>
              </div>

              <div className="flex items-start gap-3 bg-[#1c1c1c] rounded-xl border border-[#2a2a2a] p-4">
                <div className="w-8 h-8 rounded-lg bg-[#d4ff00]/10 flex items-center justify-center shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-[#d4ff00]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Lance tes séances avec Go</p>
                  <p className="text-xs text-[#888] mt-0.5">Vidéos en boucle, chrono intégré, tout est guidé</p>
                </div>
              </div>

              <div className="flex items-start gap-3 bg-[#1c1c1c] rounded-xl border border-[#2a2a2a] p-4">
                <div className="w-8 h-8 rounded-lg bg-[#d4ff00]/10 flex items-center justify-center shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-[#d4ff00]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Donne ton feedback</p>
                  <p className="text-xs text-[#888] mt-0.5">Après chaque séance, ton coach suit ta progression</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* État vide quand pas de programme */}
        {!isFirstVisit && (
          <div className="text-center py-12">
            <div className="relative h-40 rounded-2xl overflow-hidden mb-4 mx-auto">
              <img
                src="https://images.unsplash.com/photo-1526506118085-60ce8714f8c5?w=600&q=80"
                alt=""
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/60" />
              <div className="relative h-full flex items-center justify-center px-4">
                <p className="text-white font-semibold text-center">Ton coach te prépare un plan</p>
              </div>
            </div>
            <p className="text-[#888]">Aucun plan pour le moment.</p>
            <p className="text-sm text-[#777] mt-2">Ton coach te préparera bientôt un plan !</p>
          </div>
        )}
      </div>
    )
  }

  // Les brouillons sont déjà bloqués par la base ; on masque en plus les semaines
  // qui n'ont aucune séance visible (semaines préparées à l'avance par le coach)
  const visibleProgram = {
    ...program,
    weeks: (program.weeks ?? []).filter((w: { sessions?: unknown[] }) => (w.sessions?.length ?? 0) > 0),
  }

  return (
    <>
      {nextAnnouncement && <AnnouncementBanner announcement={nextAnnouncement} />}
      <CoachReplyBanner sessions={replySessions} />
      <ClientProgramView program={visibleProgram} firstName={firstName} />
    </>
  )
}
