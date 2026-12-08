'use client'

// Marque les réponses du coach comme lues dès l'ouverture de la séance
import { useEffect } from 'react'
import { markCoachRepliesRead } from '@/app/client/actions'

export function MarkRepliesRead({ sessionId }: { sessionId: string }) {
  useEffect(() => {
    markCoachRepliesRead(sessionId)
  }, [sessionId])

  return null
}
