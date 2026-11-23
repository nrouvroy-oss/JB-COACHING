'use client'

// Champ de réponse coach sur un feedback client
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { submitCoachReply } from '@/app/coach/clients/[id]/actions'

interface CoachReplyInputProps {
  exerciseLogId: string
  initialReply: string
}

export function CoachReplyInput({ exerciseLogId, initialReply }: CoachReplyInputProps) {
  const [reply, setReply] = useState(initialReply)
  const [editing, setEditing] = useState(false)
  const [sending, setSending] = useState(false)
  const router = useRouter()

  async function handleSubmit() {
    setSending(true)
    await submitCoachReply(exerciseLogId, reply)
    setSending(false)
    setEditing(false)
    router.refresh()
  }

  if (!editing && !reply) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="text-xs text-[#d4ff00] hover:text-[#c2ee00] transition-colors mt-1"
      >
        Répondre
      </button>
    )
  }

  if (!editing && reply) {
    return (
      <div className="mt-1.5 pl-3 border-l-2 border-[#d4ff00]/30">
        <p className="text-xs text-[#888]">Votre réponse :</p>
        <p className="text-sm text-white leading-relaxed">{reply}</p>
        <button onClick={() => setEditing(true)} className="text-xs text-[#d4ff00] hover:text-[#c2ee00] transition-colors mt-0.5">
          Modifier
        </button>
      </div>
    )
  }

  return (
    <div className="mt-1.5 flex gap-2">
      <input
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        placeholder="Votre réponse..."
        className="flex-1 px-3 py-1.5 bg-[#0a0a0a] border border-[#333] rounded-lg text-sm text-white focus:outline-none focus:ring-1 focus:ring-[#d4ff00] focus:border-[#d4ff00] placeholder:text-[#555]"
        autoFocus
      />
      <button
        onClick={handleSubmit}
        disabled={sending}
        className="px-3 py-1.5 bg-[#d4ff00] text-black text-xs font-bold rounded-lg hover:bg-[#c2ee00] transition-colors disabled:opacity-50"
      >
        {sending ? '...' : 'OK'}
      </button>
      <button
        onClick={() => { setReply(initialReply); setEditing(false) }}
        className="px-2 py-1.5 text-xs text-[#888] hover:text-white transition-colors"
      >
        ✕
      </button>
    </div>
  )
}
