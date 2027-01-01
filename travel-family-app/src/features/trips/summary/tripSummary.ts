import { applyContingency, getExpenseAmountEur } from '../finance/financeCalculations.ts'
import type { TripFileV1 } from '../model/tripSchema.ts'

interface SummaryBucket {
  label: string
  planned: number
  done: number
}

export interface TripSummaryData {
  plannedActivities: number
  doneActivities: number
  skippedActivities: number
  byBase: SummaryBucket[]
  byCategory: SummaryBucket[]
  favorites: Array<{ id: string; title: string; rating: number; notes: string }>
  walkingPlannedKm: number
  walkingCompletedKm: number
  realisticBudget: number
  spentPaid: number
  available: number
  notes: string[]
}

export function calculateTripSummary(snapshot: TripFileV1): TripSummaryData {
  const visibleActivities = snapshot.activities.filter(
    (activity) => !(activity as TripFileV1['activities'][number] & { deletedAt?: string | null }).deletedAt,
  )
  const dayById = new Map(snapshot.days.map((day) => [day.id, day]))
  const baseById = new Map(snapshot.bases.map((base) => [base.id, base.name]))

  const byBaseMap = new Map<string, { planned: number; done: number }>()
  const byCategoryMap = new Map<string, { planned: number; done: number }>()

  for (const activity of visibleActivities) {
    const day = dayById.get(activity.dayId)
    const baseLabel = day?.baseId ? (baseById.get(day.baseId) ?? day.baseId) : 'Sem base'
    const currentBase = byBaseMap.get(baseLabel) ?? { planned: 0, done: 0 }
    byBaseMap.set(baseLabel, {
      planned: currentBase.planned + 1,
      done: currentBase.done + (activity.executionStatus === 'done' ? 1 : 0),
    })

    const categoryLabel = activity.category || 'Sem categoria'
    const currentCategory = byCategoryMap.get(categoryLabel) ?? { planned: 0, done: 0 }
    byCategoryMap.set(categoryLabel, {
      planned: currentCategory.planned + 1,
      done: currentCategory.done + (activity.executionStatus === 'done' ? 1 : 0),
    })
  }

  const favorites = visibleActivities
    .filter((activity) => activity.executionStatus === 'done' && (activity.rating ?? 0) >= 4)
    .map((activity) => ({
      id: activity.id,
      title: activity.title,
      rating: activity.rating ?? 0,
      notes: activity.notes ?? '',
    }))
    .sort((a, b) => b.rating - a.rating || a.title.localeCompare(b.title))

  const walkingPlannedKm = round2(
    snapshot.walkingRoutes.reduce((sum, route) => sum + route.distanceKm, 0),
  )

  const activitiesByDay = new Map<string, typeof visibleActivities>()
  for (const day of snapshot.days) activitiesByDay.set(day.id, [])
  for (const activity of visibleActivities) {
    activitiesByDay.set(activity.dayId, [...(activitiesByDay.get(activity.dayId) ?? []), activity])
  }

  const walkingCompletedKm = round2(
    snapshot.walkingRoutes.reduce((sum, route) => {
      if (!route.dayId) return sum
      const dayActivities = activitiesByDay.get(route.dayId) ?? []
      if (dayActivities.length === 0) return sum
      const fullyDone = dayActivities.every((activity) => activity.executionStatus === 'done')
      return sum + (fullyDone ? route.distanceKm : 0)
    }, 0),
  )

  const realisticPlanned = snapshot.budget.lines.reduce((sum, line) => sum + line.realistic, 0)
  const realisticBudget = round2(
    applyContingency(realisticPlanned, snapshot.budget.contingencyPct.realistic),
  )
  const spentPaid = round2(
    snapshot.expenses
      .filter((expense) => expense.status === 'paid')
      .reduce((sum, expense) => sum + getExpenseAmountEur(expense), 0),
  )
  const available = round2(realisticBudget - spentPaid)

  const notes = visibleActivities
    .filter((activity) => activity.notes && activity.notes.trim().length > 0)
    .map((activity) => `${activity.title}: ${activity.notes?.trim()}`)
    .slice(0, 10)

  return {
    plannedActivities: visibleActivities.length,
    doneActivities: visibleActivities.filter((activity) => activity.executionStatus === 'done').length,
    skippedActivities: visibleActivities.filter((activity) => activity.executionStatus === 'skipped').length,
    byBase: [...byBaseMap.entries()]
      .map(([label, values]) => ({ label, planned: values.planned, done: values.done }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    byCategory: [...byCategoryMap.entries()]
      .map(([label, values]) => ({ label, planned: values.planned, done: values.done }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    favorites,
    walkingPlannedKm,
    walkingCompletedKm,
    realisticBudget,
    spentPaid,
    available,
    notes,
  }
}

export function buildTripSummaryHtml(snapshot: TripFileV1, summary: TripSummaryData) {
  const generatedAt = new Date().toLocaleString('pt-PT')
  const completionPct =
    summary.plannedActivities === 0
      ? 0
      : Math.round((summary.doneActivities / summary.plannedActivities) * 100)

  return `<!doctype html>
<html lang="pt-PT">
<head>
  <meta charset="utf-8" />
  <title>Resumo da viagem - ${escapeHtml(snapshot.trip.name)}</title>
  <style>
    body { font-family: Inter, Arial, sans-serif; margin: 24px; color: #0f172a; }
    h1, h2 { margin: 0 0 12px; }
    .muted { color: #475569; }
    .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 12px 0 24px; }
    .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 12px; }
    table { border-collapse: collapse; width: 100%; margin-top: 8px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px; text-align: left; }
    th { background: #f8fafc; }
    ul { margin-top: 8px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>Resumo da viagem — ${escapeHtml(snapshot.trip.name)}</h1>
  <p class="muted">Gerado em ${generatedAt}</p>
  <p class="muted">${escapeHtml(formatDate(snapshot.trip.startDate))} a ${escapeHtml(formatDate(snapshot.trip.endDate))}</p>

  <section class="grid">
    <article class="card"><strong>Atividades concluídas</strong><br/>${summary.doneActivities}/${summary.plannedActivities} (${completionPct}%)</article>
    <article class="card"><strong>Atividades saltadas</strong><br/>${summary.skippedActivities}</article>
    <article class="card"><strong>Orçamento realista disponível</strong><br/>${formatEur(summary.available)} EUR</article>
    <article class="card"><strong>Quilómetros a pé planeados</strong><br/>${formatKm(summary.walkingPlannedKm)} km</article>
    <article class="card"><strong>Quilómetros a pé concluídos</strong><br/>${formatKm(summary.walkingCompletedKm)} km</article>
    <article class="card"><strong>Gasto pago</strong><br/>${formatEur(summary.spentPaid)} EUR</article>
  </section>

  <h2>Execução por base</h2>
  ${tableHtml(summary.byBase)}

  <h2>Execução por categoria</h2>
  ${tableHtml(summary.byCategory)}

  <h2>Favoritos</h2>
  ${
    summary.favorites.length === 0
      ? '<p class="muted">Sem favoritos ainda.</p>'
      : `<ul>${summary.favorites
          .map((favorite) => `<li>${escapeHtml(favorite.title)} · ${favorite.rating}/5${favorite.notes ? ` · ${escapeHtml(favorite.notes)}` : ''}</li>`)
          .join('')}</ul>`
  }

  <h2>Notas</h2>
  ${
    summary.notes.length === 0
      ? '<p class="muted">Sem notas registadas.</p>'
      : `<ul>${summary.notes.map((note) => `<li>${escapeHtml(note)}</li>`).join('')}</ul>`
  }
</body>
</html>`
}

function tableHtml(rows: SummaryBucket[]) {
  if (rows.length === 0) return '<p class="muted">Sem dados.</p>'
  return `<table><thead><tr><th>Nome</th><th>Planeado</th><th>Concluído</th></tr></thead><tbody>${rows
    .map((row) => `<tr><td>${escapeHtml(row.label)}</td><td>${row.planned}</td><td>${row.done}</td></tr>`)
    .join('')}</tbody></table>`
}

function formatEur(value: number) {
  return value.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatKm(value: number) {
  return value.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}
