'use client'

// Bannière "Nouveauté" affichée au coach — masquable, mémorisée sur son profil
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { dismissAnnouncement } from '@/app/coach/actions'
import type { Announcement } from '@/lib/announcements'

export function AnnouncementBanner({ announcement }: { announcement: Announcement }) {
  const [hidden, setHidden] = useState(false)
  const [dismissing, setDismissing] = useState(false)
  const router = useRouter()

  async function handleDismiss() {
    setDismissing(true)
    setHidden(true)
    await dismissAnnouncement(announcement.key)
    router.refresh()
  }

  if (hidden) return null

  return (
    <div className="mb-4 rounded-xl border border-[#d4ff00]/30 bg-[#d4ff00]/10 p-4">
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-[#d4ff00]/20 flex items-center justify-center shrink-0">
          <svg className="w-4 h-4 text-[#d4ff00]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-[#d4ff00] uppercase tracking-wide">Nouveauté</p>
          <p className="text-sm font-semibold text-white mt-0.5">{announcement.title}</p>
          <p className="text-sm text-[#bbb] leading-relaxed mt-1">{announcement.description}</p>
          <button
            onClick={handleDismiss}
            disabled={dismissing}
            className="mt-3 text-xs font-bold text-black bg-[#d4ff00] px-4 py-2 rounded-lg hover:bg-[#c2ee00] transition-colors disabled:opacity-50"
          >
            J&apos;ai compris
          </button>
        </div>
      </div>
    </div>
  )
}
