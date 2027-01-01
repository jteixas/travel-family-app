import { useMemo } from 'react'
import type { TripFileV1 } from './model/tripSchema.ts'
import { calculateTripSummary } from './summary/tripSummary.ts'

export function TripSummaryPanel({
  snapshot,
  onExportHtml,
}: {
  snapshot: TripFileV1
  onExportHtml: () => void
}) {
  const summary = useMemo(() => calculateTripSummary(snapshot), [snapshot])
  const completionPct =
    summary.plannedActivities === 0
      ? 0
      : Math.round((summary.doneActivities / summary.plannedActivities) * 100)

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="font-bold text-slate-900">Resumo final da viagem</h4>
            <p className="mt-1 text-xs text-slate-500">
              {formatDate(snapshot.trip.startDate)} — {formatDate(snapshot.trip.endDate)}
            </p>
          </div>
          <button
            type="button"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            onClick={onExportHtml}
          >
            Exportar resumo HTML
          </button>
        </div>

        <div className="mt-3 grid gap-2 md:grid-cols-3">
          <SummaryCard
            label="Atividades concluídas"
            value={`${summary.doneActivities}/${summary.plannedActivities}`}
            detail={`${completionPct}%`}
          />
          <SummaryCard
            label="Atividades saltadas"
            value={String(summary.skippedActivities)}
            detail="execução"
          />
          <SummaryCard
            label="Orçamento disponível"
            value={`${formatNumber(summary.available)} EUR`}
            detail="cenário realista"
          />
          <SummaryCard
            label="A pé planeado"
            value={`${formatNumber(summary.walkingPlannedKm, 1)} km`}
            detail="rotas"
          />
          <SummaryCard
            label="A pé concluído"
            value={`${formatNumber(summary.walkingCompletedKm, 1)} km`}
            detail="rotas concluídas"
          />
          <SummaryCard
            label="Gasto pago"
            value={`${formatNumber(summary.spentPaid)} EUR`}
            detail="acumulado"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Execução por base</h4>
        <SummaryTable rows={summary.byBase} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Execução por categoria</h4>
        <SummaryTable rows={summary.byCategory} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Favoritos</h4>
        {summary.favorites.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem favoritos ainda.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {summary.favorites.map((favorite) => (
              <li key={favorite.id} className="text-sm text-slate-700">
                <span className="font-semibold">{favorite.title}</span> · {favorite.rating}/5
                {favorite.notes ? ` · ${favorite.notes}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Notas</h4>
        {summary.notes.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem notas registadas.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {summary.notes.map((note) => (
              <li key={note} className="text-sm text-slate-700">
                {note}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
      <p className="mt-1 font-bold text-slate-900">{value}</p>
      <p className="text-xs text-slate-600">{detail}</p>
    </article>
  )
}

function SummaryTable({ rows }: { rows: Array<{ label: string; planned: number; done: number }> }) {
  if (rows.length === 0) return <p className="mt-2 text-sm text-slate-500">Sem dados.</p>
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
            <th className="px-2 py-1.5">Nome</th>
            <th className="px-2 py-1.5">Planeado</th>
            <th className="px-2 py-1.5">Concluído</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-slate-100 text-slate-700">
              <td className="px-2 py-1.5">{row.label}</td>
              <td className="px-2 py-1.5">{row.planned}</td>
              <td className="px-2 py-1.5">{row.done}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function formatNumber(value: number, decimals = 2) {
  return value.toLocaleString('pt-PT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}
