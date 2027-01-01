import { tripStatusLabels } from '../config/labels.ts'
import type { Trip } from '../domain/types.ts'
import { Button, EmptyState } from './components.tsx'
import { formatDateRange, formatMoney } from './utils.ts'

export function TripList({
  trips,
  onOpen,
  onCreate,
}: {
  trips: Trip[]
  onOpen: (trip: Trip) => void
  onCreate: () => void
}) {
  const active = trips.filter((trip) => trip.status !== 'completed' && trip.status !== 'cancelled')
  const history = trips.filter((trip) => trip.status === 'completed' || trip.status === 'cancelled')

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Os nossos planos</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Viagens</h1>
          <p className="mt-2 text-sm text-slate-500">Planeie e consulte tudo, mesmo sem internet.</p>
        </div>
        <Button type="button" onClick={onCreate}>+ Nova viagem</Button>
      </div>

      {trips.length === 0 ? (
        <EmptyState
          title="A primeira viagem começa aqui"
          description="Crie uma viagem para organizar datas, roteiro, custos e tudo o que falta confirmar."
          action={<Button onClick={onCreate}>Criar primeira viagem</Button>}
        />
      ) : (
        <div className="space-y-10">
          <TripSection title="Planeadas e em curso" trips={active} onOpen={onOpen} />
          <TripSection title="Histórico" trips={history} onOpen={onOpen} />
        </div>
      )}
    </main>
  )
}

function TripSection({
  title,
  trips,
  onOpen,
}: {
  title: string
  trips: Trip[]
  onOpen: (trip: Trip) => void
}) {
  if (trips.length === 0) return null
  return (
    <section>
      <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">{title}</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {trips.map((trip) => (
          <button
            type="button"
            key={trip.id}
            onClick={() => onOpen(trip)}
            className="group overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
          >
            <div className="mb-8 flex items-start justify-between gap-3">
              <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800">
                {tripStatusLabels[trip.status]}
              </span>
              <span className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-teal-700">→</span>
            </div>
            <h3 className="text-xl font-bold tracking-tight text-slate-950">{trip.name}</h3>
            <p className="mt-1 min-h-5 text-sm text-slate-500">{trip.destination_summary || 'Destino por definir'}</p>
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="text-sm font-medium text-slate-700">{formatDateRange(trip.start_date, trip.end_date)}</p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>{trip.participants || 'Participantes por definir'}</span>
                <span>{formatMoney(trip.target_budget, trip.currency)}</span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}
