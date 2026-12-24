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
    key: 'session-drafts-2026-12',
    title: 'Prépare tes séances à l’avance',
    description:
      'Tes nouvelles séances sont maintenant créées en brouillon : ton client ne les voit pas tant que tu n’as pas appuyé sur « Publier » (ou « Publier la semaine »). Tes séances déjà en place restent visibles. Dans le plan, la semaine la plus récente s’affiche désormais en premier.',
  },
  {
    key: 'exercise-weight-2026-12',
    title: 'Indique la charge, tes athlètes suivent leurs progrès',
    description:
      'En modifiant un exercice d’une séance, tu peux maintenant indiquer une charge conseillée. Pendant l’entraînement, ton athlète note le poids réellement soulevé et retrouve celui de la dernière fois. Il peut aussi garder une note personnelle par exercice.',
  },
  {
    key: 'coach-reply-2026-12',
    title: 'Réponds aux commentaires de tes clients',
    description:
      'Tu peux maintenant répondre aux commentaires de tes clients, directement depuis leur suivi. Ta réponse apparaît sous leur commentaire et ils sont notifiés à l’ouverture de l’appli.',
  },
]

// Nouveautés affichées à l'athlète (espace client), sur le même principe.
export const CLIENT_ANNOUNCEMENTS: Announcement[] = [
  {
    key: 'client-weight-2026-12',
    title: 'Note tes charges, suis tes progrès',
    description:
      'Pendant l’entraînement, tu peux maintenant noter le poids soulevé sur chaque exercice. La fois suivante, l’appli te rappelle ta dernière charge. Tu peux aussi garder une note perso par exercice (réglages, sensations) : toi seul la vois. Retrouve ta courbe de progression dans « Mon parcours ».',
  },
]
