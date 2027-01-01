import type { TripFileV1 } from '../model/tripSchema.ts'

export type BudgetScenario = 'economy' | 'realistic' | 'comfort'

export function applyContingency(baseAmount: number, contingencyPct: number) {
  return roundCurrency(baseAmount * (1 + contingencyPct / 100))
}

export function getExpenseAmountEur(expense: TripFileV1['expenses'][number]) {
  if (typeof expense.amountEur === 'number') return expense.amountEur
  if (expense.currency === 'EUR') return roundCurrency(expense.amount)
  return roundCurrency(expense.amount / expense.perEurRate)
}

export function calculateBudgetScenarioTotals(snapshot: TripFileV1) {
  return (['economy', 'realistic', 'comfort'] as BudgetScenario[]).map((scenario) => {
    const planned = roundCurrency(
      snapshot.budget.lines.reduce((sum, line) => sum + line[scenario], 0),
    )
    const contingencyPct = snapshot.budget.contingencyPct[scenario]
    const budget = applyContingency(planned, contingencyPct)
    const spentPaid = roundCurrency(
      snapshot.expenses
        .filter((expense) => expense.status === 'paid')
        .reduce((sum, expense) => sum + getExpenseAmountEur(expense), 0),
    )
    const available = roundCurrency(budget - spentPaid)
    const usagePct = budget === 0 ? 0 : (spentPaid / budget) * 100
    return {
      scenario,
      planned,
      contingencyPct,
      budget,
      spentPaid,
      available,
      usagePct,
    }
  })
}

export function summarizePaidByCategory(snapshot: TripFileV1) {
  const map = new Map<string, number>()
  for (const expense of snapshot.expenses) {
    if (expense.status !== 'paid') continue
    const current = map.get(expense.category) ?? 0
    map.set(expense.category, roundCurrency(current + getExpenseAmountEur(expense)))
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1])
}

export function summarizePaidByDate(snapshot: TripFileV1) {
  const map = new Map<string, number>()
  for (const expense of snapshot.expenses) {
    if (expense.status !== 'paid') continue
    const current = map.get(expense.date) ?? 0
    map.set(expense.date, roundCurrency(current + getExpenseAmountEur(expense)))
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
}

export function summarizePaidByBase(snapshot: TripFileV1) {
  const dayByDate = new Map(snapshot.days.map((day) => [day.date, day]))
  const baseById = new Map(snapshot.bases.map((base) => [base.id, base.name]))
  const map = new Map<string, number>()

  for (const expense of snapshot.expenses) {
    if (expense.status !== 'paid') continue
    const baseIdFromDate = dayByDate.get(expense.date)?.baseId ?? null
    const effectiveBaseId = expense.baseId ?? baseIdFromDate
    const label = effectiveBaseId ? (baseById.get(effectiveBaseId) ?? effectiveBaseId) : 'Sem base'
    const current = map.get(label) ?? 0
    map.set(label, roundCurrency(current + getExpenseAmountEur(expense)))
  }

  return [...map.entries()].sort((a, b) => b[1] - a[1])
}

function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}
