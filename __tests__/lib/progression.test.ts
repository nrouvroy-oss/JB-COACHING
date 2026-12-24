// Tests de la logique « Ma progression » sur un long historique (impossible à créer à l'écran)
import { describe, it, expect } from 'vitest'
import { filterByPeriod, simplifyForChart, formatSpan, MAX_POINTS, type ProgressPoint } from '@/lib/progression'

// Fabrique un historique : une séance tous les `everyDays` jours pendant `totalDays` jours,
// avec une charge qui monte régulièrement (la plus ancienne en premier)
function history(totalDays: number, everyDays: number): ProgressPoint[] {
  const points: ProgressPoint[] = []
  for (let daysAgo = totalDays; daysAgo >= 0; daysAgo -= everyDays) {
    points.push({ weight: 60 + (totalDays - daysAgo) / 10, reps: 8, label: `j-${daysAgo}`, daysAgo })
  }
  return points
}

describe('filterByPeriod', () => {
  const twoYears = history(730, 3)

  it('ne garde que les séances de la période', () => {
    expect(filterByPeriod(twoYears, '3m').every((p) => p.daysAgo <= 92)).toBe(true)
    expect(filterByPeriod(twoYears, '6m').every((p) => p.daysAgo <= 183)).toBe(true)
    expect(filterByPeriod(twoYears, '1y').every((p) => p.daysAgo <= 366)).toBe(true)
  })

  it('« Tout » garde tout l’historique', () => {
    expect(filterByPeriod(twoYears, 'all')).toHaveLength(twoYears.length)
  })

  it('conserve l’ordre du plus ancien au plus récent', () => {
    const filtered = filterByPeriod(twoYears, '6m')
    expect(filtered[0].daysAgo).toBeGreaterThan(filtered[filtered.length - 1].daysAgo)
  })
})

describe('simplifyForChart', () => {
  it('laisse les séances telles quelles quand elles sont peu nombreuses', () => {
    const few = history(30, 3)
    const result = simplifyForChart(few)
    expect(result.grouping).toBe('session')
    expect(result.points).toEqual(few)
  })

  it('regroupe par semaine sur 3 mois à 2-3 séances par semaine', () => {
    const result = simplifyForChart(filterByPeriod(history(730, 3), '3m'))
    expect(result.grouping).toBe('week')
    expect(result.points.length).toBeLessThanOrEqual(MAX_POINTS)
  })

  it('regroupe par mois sur un an', () => {
    const result = simplifyForChart(filterByPeriod(history(730, 3), '1y'))
    expect(result.grouping).toBe('month')
    expect(result.points.length).toBeLessThanOrEqual(MAX_POINTS)
  })

  it('garde la meilleure charge de chaque tranche et l’ordre chronologique', () => {
    const points: ProgressPoint[] = [
      ...history(200, 2),
      // Une contre-performance et un pic dans la même semaine récente
      { weight: 40, reps: 8, label: 'bas', daysAgo: 1 },
      { weight: 120, reps: 8, label: 'pic', daysAgo: 0 },
    ]
    const result = simplifyForChart(points)
    const last = result.points[result.points.length - 1]
    expect(last.label).toBe('pic')
    for (let i = 1; i < result.points.length; i++) {
      expect(result.points[i].daysAgo).toBeLessThan(result.points[i - 1].daysAgo)
    }
  })

  it('ne perd jamais le record de la période', () => {
    const points = filterByPeriod(history(730, 3), '1y')
    const record = Math.max(...points.map((p) => p.weight))
    expect(Math.max(...simplifyForChart(points).points.map((p) => p.weight))).toBe(record)
  })
})

describe('formatSpan', () => {
  it('formate les durées en français', () => {
    expect(formatSpan(0)).toBeNull()
    expect(formatSpan(1)).toBe('1 jour')
    expect(formatSpan(15)).toBe('15 jours')
    expect(formatSpan(42)).toBe('6 semaines')
    expect(formatSpan(180)).toBe('6 mois')
  })
})
