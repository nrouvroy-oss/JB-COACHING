// Logique de la page « Ma progression » : choix de la période et simplification de la courbe.
// Fonctions pures (sans accès à la base ni à l'horloge) pour pouvoir les tester facilement.

export interface ProgressPoint {
  weight: number
  reps: number | null
  // Date affichée (« 24 déc. »), calculée côté serveur
  label: string
  // Ancienneté de la séance en jours (0 = aujourd'hui)
  daysAgo: number
}

export type PeriodKey = '3m' | '6m' | '1y' | 'all'

export const PERIODS: { key: PeriodKey; label: string; days: number }[] = [
  { key: '3m', label: '3 mois', days: 92 },
  { key: '6m', label: '6 mois', days: 183 },
  { key: '1y', label: '1 an', days: 366 },
  { key: 'all', label: 'Tout', days: Infinity },
]

// Au-delà de ce nombre de points, la courbe est regroupée pour rester lisible
export const MAX_POINTS = 20

// Séances de la période choisie (de la plus ancienne à la plus récente)
export function filterByPeriod(points: ProgressPoint[], period: PeriodKey): ProgressPoint[] {
  const days = PERIODS.find((p) => p.key === period)?.days ?? Infinity
  return points.filter((p) => p.daysAgo <= days)
}

// Regroupe par tranches de N jours en gardant la meilleure charge de chaque tranche
function bestPerBucket(points: ProgressPoint[], bucketDays: number): ProgressPoint[] {
  const buckets = new Map<number, ProgressPoint>()
  for (const p of points) {
    const key = Math.floor(p.daysAgo / bucketDays)
    const best = buckets.get(key)
    if (!best || p.weight > best.weight) buckets.set(key, p)
  }
  // Tranche la plus ancienne (clé la plus grande) en premier
  return Array.from(buckets.entries()).sort((a, b) => b[0] - a[0]).map(([, p]) => p)
}

// Points réellement dessinés : toutes les séances si elles sont peu nombreuses,
// sinon une par semaine, puis une par mois si c'est encore trop dense.
export function simplifyForChart(points: ProgressPoint[]): { points: ProgressPoint[]; grouping: 'session' | 'week' | 'month' } {
  if (points.length <= MAX_POINTS) return { points, grouping: 'session' }
  const weekly = bestPerBucket(points, 7)
  if (weekly.length <= MAX_POINTS) return { points: weekly, grouping: 'week' }
  return { points: bestPerBucket(points, 30), grouping: 'month' }
}

// « 15 jours », « 3 semaines », « 4 mois » — null si tout s'est passé le même jour
export function formatSpan(days: number): string | null {
  if (days < 1) return null
  if (days === 1) return '1 jour'
  if (days < 21) return `${days} jours`
  if (days < 90) return `${Math.round(days / 7)} semaines`
  return `${Math.round(days / 30)} mois`
}
