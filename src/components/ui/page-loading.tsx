// État de chargement affiché immédiatement pendant que la page va chercher ses données.
// Il reprend la forme générale d'une page (titre + cartes) pour éviter un saut à l'arrivée.
export function PageLoading() {
  return (
    <div className="animate-pulse" role="status" aria-label="Chargement">
      <div className="h-6 w-40 rounded-lg bg-[#2a2a2a] mb-2" />
      <div className="h-4 w-56 rounded-lg bg-[#242424] mb-6" />
      <div className="space-y-3">
        <div className="h-24 rounded-2xl bg-[#242424] border border-[#2a2a2a]" />
        <div className="h-24 rounded-2xl bg-[#242424] border border-[#2a2a2a]" />
        <div className="h-24 rounded-2xl bg-[#242424] border border-[#2a2a2a]" />
      </div>
    </div>
  )
}
