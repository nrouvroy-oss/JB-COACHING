'use client'

// Vue « Ma progression » : un exercice par carte, courbe et chiffres clés au dépliage
import { useState } from 'react'
import Link from 'next/link'
import { PERIODS, filterByPeriod, simplifyForChart, formatSpan, type PeriodKey, type ProgressPoint } from '@/lib/progression'

export interface ExerciseProgress {
  id: string
  name: string
  // Une entrée par séance, de la plus ancienne à la plus récente (tout l'historique)
  points: ProgressPoint[]
  // Record de toujours
  record: number
  lastAt: string
}

// Affiche une charge à la française : 72,5 plutôt que 72.5
function formatKg(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',')
}

// Pastille d'évolution entre la première et la dernière charge
function DeltaBadge({ start, latest }: { start: number; latest: number }) {
  const delta = Math.round((latest - start) * 100) / 100
  if (delta > 0) return <span className="bg-[#d4ff00] text-black text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap">+{formatKg(delta)} kg</span>
  if (delta < 0) return <span className="bg-[#2a2a2a] text-[#999] text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap">−{formatKg(-delta)} kg</span>
  return <span className="bg-[#2a2a2a] text-[#999] text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap">Stable</span>
}

// Courbe des charges — dessinée à la main (SVG), sans bibliothèque
function WeightChart({ points, dense }: { points: ProgressPoint[]; dense: boolean }) {
  const W = 300
  const H = 130
  const left = 30
  const right = 290
  const top = 22
  const bottom = 100

  const weights = points.map((p) => p.weight)
  const min = Math.min(...weights)
  const max = Math.max(...weights)
  // Marge verticale pour que la courbe ne colle pas aux bords (et cas d'une charge constante)
  const pad = max === min ? Math.max(max * 0.1, 2.5) : (max - min) * 0.2
  const lo = Math.max(0, min - pad)
  const hi = max + pad

  const x = (i: number) => (points.length === 1 ? (left + right) / 2 : left + (i * (right - left)) / (points.length - 1))
  const y = (w: number) => bottom - ((w - lo) / (hi - lo)) * (bottom - top)

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(p.weight).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${bottom + 10} L${x(0).toFixed(1)} ${bottom + 10} Z`
  const lastIndex = points.length - 1
  const gridValues = [hi, (hi + lo) / 2, lo]
  // Meilleure charge de la courbe : repérée si ce n'est pas déjà le dernier point
  const bestIndex = weights.indexOf(max)
  const showBest = points.length > 2 && bestIndex !== lastIndex

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Évolution de ${formatKg(points[0].weight)} à ${formatKg(points[lastIndex].weight)} kg`}>
      {gridValues.map((v, i) => (
        <g key={i}>
          <line x1={left} y1={y(v)} x2={right} y2={y(v)} stroke="#2a2a2a" strokeWidth="1" />
          <text x="0" y={y(v) + 3} fontSize="9" fill="#666">{Math.round(v)}</text>
        </g>
      ))}
      {points.length > 1 && (
        <>
          <path d={area} fill="rgba(212,255,0,0.08)" />
          <path d={line} fill="none" stroke="#d4ff00" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {/* Un rond par point, sauf sur les longues périodes où le tracé seul est plus lisible */}
      {!dense && points.map((p, i) => (
        i === lastIndex
          ? null
          : <circle key={i} cx={x(i)} cy={y(p.weight)} r="3.5" fill="#1c1c1c" stroke="#d4ff00" strokeWidth="2" />
      ))}
      {showBest && (
        <>
          <circle cx={x(bestIndex)} cy={y(max)} r="4.5" fill="#1c1c1c" stroke="#d4ff00" strokeWidth="2" />
          <text x={x(bestIndex)} y={y(max) - 8} fontSize="9" fill="#999" textAnchor={bestIndex === 0 ? 'start' : 'middle'}>
            {formatKg(max)}
          </text>
        </>
      )}
      <circle cx={x(lastIndex)} cy={y(points[lastIndex].weight)} r="5" fill="#d4ff00" />
      <text x={x(lastIndex)} y={y(points[lastIndex].weight) - 9} fontSize="10" fontWeight="700" fill="#d4ff00" textAnchor={points.length === 1 ? 'middle' : 'end'}>
        {formatKg(points[lastIndex].weight)} kg
      </text>
      {points.length > 1 && (
        <>
          <text x={left} y={H - 4} fontSize="9" fill="#666">{points[0].label}</text>
          <text x={right} y={H - 4} fontSize="9" fill="#666" textAnchor="end">{points[lastIndex].label}</text>
        </>
      )}
    </svg>
  )
}

export function ProgressionView({ exercises }: { exercises: ExerciseProgress[] }) {
  // Le premier exercice (le plus récent) est déplié à l'arrivée
  const [openId, setOpenId] = useState<string | null>(exercises[0]?.id ?? null)
  // Période affichée — 3 mois par défaut
  const [period, setPeriod] = useState<PeriodKey>('3m')

  return (
    <div>
      <Link href="/client/parcours" className="text-sm text-[#888] hover:text-white transition-colors min-h-[44px] inline-flex items-center gap-1">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Mon parcours
      </Link>
      <h1 className="text-xl font-bold text-white mb-1" style={{ fontFamily: 'Bricolage Grotesque' }}>Ma progression</h1>
      <p className="text-sm text-[#888] mb-4">Les charges que tu notes pendant tes séances.</p>

      {exercises.length === 0 ? (
        <div className="bg-[#1c1c1c] rounded-2xl border border-[#2a2a2a] p-6 text-center">
          <p className="text-sm font-semibold text-white mb-1">Pas encore de charge notée</p>
          <p className="text-sm text-[#888]">
            Pendant ta prochaine séance, indique le poids soulevé sur un exercice : ta progression apparaîtra ici.
          </p>
        </div>
      ) : (
        <>
          {/* Sélecteur de période, commun à tous les exercices */}
          <div className="grid grid-cols-4 gap-1 bg-[#1c1c1c] border border-[#2a2a2a] rounded-xl p-1 mb-4" role="group" aria-label="Période affichée">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                aria-pressed={period === p.key}
                className={`min-h-[44px] rounded-lg text-xs font-bold transition-colors ${
                  period === p.key ? 'bg-[#d4ff00] text-black' : 'text-[#888] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {exercises.map((ex) => {
              const isOpen = openId === ex.id
              // Séances de la période, puis points réellement dessinés (regroupés si trop nombreux)
              const inPeriod = filterByPeriod(ex.points, period)
              const count = inPeriod.length
              const chart = simplifyForChart(inPeriod)
              const start = inPeriod[0]?.weight ?? 0
              const latest = inPeriod[count - 1]?.weight ?? 0
              const percent = start > 0 ? Math.round(((latest - start) / start) * 100) : 0
              const span = count > 1 ? formatSpan(inPeriod[0].daysAgo - inPeriod[count - 1].daysAgo) : null
              return (
                <div key={ex.id} className={`bg-[#1c1c1c] rounded-2xl border transition-colors ${isOpen ? 'border-[#d4ff00]/30' : 'border-[#2a2a2a]'}`}>
                  <button
                    onClick={() => setOpenId(isOpen ? null : ex.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-3 text-left p-4 min-h-[44px]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{ex.name}</p>
                      <p className="text-xs text-[#888]">
                        Record {formatKg(ex.record)} kg · {count} séance{count > 1 ? 's' : ''}
                      </p>
                    </div>
                    {/* Pas d'évolution à afficher sans au moins deux séances sur la période */}
                    {count === 0 ? null : count === 1
                      ? <span className="bg-[#2a2a2a] text-[#999] text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap">Référence</span>
                      : <DeltaBadge start={start} latest={latest} />}
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4">
                      {count === 0 ? (
                        <p className="text-xs text-[#888] text-center py-4">
                          Aucune séance sur cette période. Élargis la période pour revoir ton historique.
                        </p>
                      ) : (
                        <>
                          <WeightChart points={chart.points} dense={chart.grouping !== 'session'} />
                          {chart.grouping !== 'session' && (
                            <p className="text-[11px] text-[#666] text-center mt-1">
                              Meilleure charge de chaque {chart.grouping === 'week' ? 'semaine' : 'mois'}
                            </p>
                          )}
                          {count === 1 ? (
                            <p className="text-xs text-[#888] text-center mt-2">
                              C&apos;est ta charge de référence. Ta courbe se dessinera dès la prochaine séance.
                            </p>
                          ) : (
                            <>
                              <div className="grid grid-cols-3 gap-2 mt-3">
                                <div className="bg-[#141414] rounded-xl p-2.5 text-center">
                                  <p className="text-base font-extrabold text-white tabular-nums" style={{ fontFamily: 'Bricolage Grotesque' }}>{formatKg(start)} kg</p>
                                  <p className="text-[11px] text-[#888]">Départ</p>
                                </div>
                                <div className="bg-[#141414] rounded-xl p-2.5 text-center">
                                  <p className="text-base font-extrabold text-[#d4ff00] tabular-nums" style={{ fontFamily: 'Bricolage Grotesque' }}>{formatKg(ex.record)} kg</p>
                                  <p className="text-[11px] text-[#888]">Record</p>
                                </div>
                                <div className="bg-[#141414] rounded-xl p-2.5 text-center">
                                  <p className="text-base font-extrabold text-white tabular-nums" style={{ fontFamily: 'Bricolage Grotesque' }}>{percent > 0 ? '+' : ''}{percent} %</p>
                                  <p className="text-[11px] text-[#888]">Évolution</p>
                                </div>
                              </div>
                              {span && (
                                <p className="text-xs text-[#888] text-center mt-2">
                                  De {formatKg(start)} à {formatKg(latest)} kg en {span}
                                </p>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
