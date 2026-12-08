// Bannière de notification : le coach a répondu à un ou plusieurs commentaires
import Link from 'next/link'

interface ReplySession {
  id: string
  name: string
  weekNumber: number | null
}

export function CoachReplyBanner({ sessions }: { sessions: ReplySession[] }) {
  if (sessions.length === 0) return null

  return (
    <div className="mb-4 rounded-xl border border-[#d4ff00]/30 bg-[#d4ff00]/10 p-3">
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-[#d4ff00]/20 flex items-center justify-center shrink-0">
          <svg className="w-4 h-4 text-[#d4ff00]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white">
            {sessions.length === 1
              ? 'Ton coach a répondu à un commentaire'
              : `Ton coach a répondu à ${sessions.length} commentaires`}
          </p>
          <div className="flex flex-wrap gap-2 mt-2">
            {sessions.map((s) => (
              <Link
                key={s.id}
                href={s.weekNumber ? `/client/session/${s.id}?week=${s.weekNumber}` : `/client/session/${s.id}`}
                className="text-xs font-medium text-black bg-[#d4ff00] px-3 py-1.5 rounded-lg hover:bg-[#c2ee00] transition-colors"
              >
                Voir {s.name} →
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
