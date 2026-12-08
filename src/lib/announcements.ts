// Nouveautés affichées au coach lors de sa prochaine ouverture.
// Pour annoncer une amélioration : ajouter une entrée en haut de la liste.
// La clé doit être unique et stable (elle sert à mémoriser que le coach l'a vue).

export interface Announcement {
  key: string
  title: string
  description: string
}

export const COACH_ANNOUNCEMENTS: Announcement[] = [
  {
    key: 'coach-reply-2026-12',
    title: 'Réponds aux commentaires de tes clients',
    description:
      'Tu peux maintenant répondre aux commentaires de tes clients, directement depuis leur suivi. Ta réponse apparaît sous leur commentaire et ils sont notifiés à l’ouverture de l’appli.',
  },
]
