import { useMemo, useState } from 'react'
import type { TripFileV1 } from './model/tripSchema.ts'
import {
  calculateBudgetScenarioTotals,
  summarizePaidByBase,
  summarizePaidByCategory,
  summarizePaidByDate,
} from './finance/financeCalculations.ts'
import type { ExpenseQuickSettings } from './TripSettingsPanel.tsx'

const simplifiedCategories = [
  'Alojamento',
  'Transportes',
  'Comida',
  'Atividades',
  'Compras',
  'Outros',
] as const

export function TripExpensesPanel({
  snapshot,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  quickSettings,
}: {
  snapshot: TripFileV1
  onAddExpense: (payload: {
    date: string
    category: string
    amount: number
    currency: 'EUR' | 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD'
    perEurRate: number
    status: 'estimated' | 'reserved' | 'paid'
    notes: string
  }) => Promise<void>
  onUpdateExpense: (
    expenseId: string,
    payload: {
      date: string
      category: string
      amount: number
      currency: 'EUR' | 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD'
      perEurRate: number
      status: 'estimated' | 'reserved' | 'paid'
      notes: string
    },
  ) => Promise<void>
  onDeleteExpense: (expenseId: string) => Promise<void>
  quickSettings: ExpenseQuickSettings
}) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [category, setCategory] = useState<(typeof simplifiedCategories)[number]>('Outros')
  const [amount, setAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null)
  const [selectedScenario, setSelectedScenario] = useState<'economy' | 'realistic' | 'comfort'>(
    'realistic',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const currency = quickSettings.defaultCurrency
  const status = quickSettings.defaultStatus
  const perEurRate = defaultRate(snapshot, quickSettings.defaultCurrency)

  const scenarios = useMemo(() => calculateBudgetScenarioTotals(snapshot), [snapshot])
  const categoryTotals = useMemo(() => summarizePaidByCategory(snapshot), [snapshot])
  const dayTotals = useMemo(() => summarizePaidByDate(snapshot), [snapshot])
  const baseTotals = useMemo(() => summarizePaidByBase(snapshot), [snapshot])
  const recentExpenses = useMemo(
    () =>
      snapshot.expenses
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 20),
    [snapshot.expenses],
  )
  const budgetByCategory = useMemo(() => {
    const spentByCategory = new Map(categoryTotals)
    return snapshot.budget.lines
      .map((line) => {
        const planned = line[selectedScenario]
        const spent = spentByCategory.get(line.category) ?? 0
        const available = planned - spent
        const usagePct = planned === 0 ? 0 : (spent / planned) * 100
        return {
          category: line.category,
          planned,
          spent,
          available,
          usagePct,
        }
      })
      .sort((a, b) => a.category.localeCompare(b.category))
  }, [snapshot.budget.lines, selectedScenario, categoryTotals])

  return (
    <section className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Registo rápido de gasto</h4>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Valor</span>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0,00"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Categoria</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as (typeof simplifiedCategories)[number])
              }
            >
              {simplifiedCategories.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Data</span>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <label className="text-sm sm:col-span-2 lg:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Notas / descrição
            </span>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Opcional"
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            disabled={busy}
            onClick={() => {
              const parsedAmount = Number(amount)
              setBusy(true)
              setError('')
              void onAddExpense({
                date,
                category,
                amount: parsedAmount,
                currency,
                perEurRate,
                status,
                notes,
              })
                .then(() => {
                  setAmount('')
                  setNotes('')
                })
                .catch((saveError: unknown) =>
                  setError(
                    saveError instanceof Error ? saveError.message : 'Não foi possível registar gasto.',
                  ),
                )
                .finally(() => setBusy(false))
            }}
          >
            {busy ? 'A guardar...' : 'Guardar gasto'}
          </button>
          <p className="text-xs text-slate-500">
            Configuração atual: {currency} · {statusLabel(status)} · câmbio {formatRate(perEurRate)} por EUR.
          </p>
        </div>
        {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Orçamento vs gasto (EUR)</h4>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {scenarios.map((scenario) => (
            <article key={scenario.scenario} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {scenarioLabel(scenario.scenario)}
              </p>
              <p className="mt-1 text-sm text-slate-600">Orçado: {formatCurrency(scenario.budget)} EUR</p>
              <p className="text-sm text-slate-600">Gasto pago: {formatCurrency(scenario.spentPaid)} EUR</p>
              <p className="text-sm text-slate-600">Disponível: {formatCurrency(scenario.available)} EUR</p>
              <p className="mt-1 text-xs font-semibold">
                {scenario.usagePct >= 100
                  ? '⚠️ Limite de 100% atingido'
                  : scenario.usagePct >= 80
                    ? '⚠️ Acima de 80%'
                    : 'Dentro do plano'}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-bold text-slate-900">Últimos gastos</h4>
          <p className="text-xs text-slate-500">Editar e apagar</p>
        </div>
        {recentExpenses.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem gastos registados.</p>
        ) : (
          <div className="mt-2 space-y-2">
            {recentExpenses.map((expense) => (
              <ExpenseRowEditor
                key={expense.id}
                expense={expense}
                expanded={editingExpenseId === expense.id}
                onToggle={() =>
                  setEditingExpenseId((current) => (current === expense.id ? null : expense.id))
                }
                onSave={(payload) => onUpdateExpense(expense.id, payload)}
                onDelete={() => onDeleteExpense(expense.id)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h4 className="font-bold text-slate-900">Orçamento por categoria (EUR)</h4>
          <label className="text-sm">
            <span className="sr-only">Cenário</span>
            <select
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
              value={selectedScenario}
              onChange={(event) =>
                setSelectedScenario(event.target.value as 'economy' | 'realistic' | 'comfort')
              }
            >
              <option value="economy">Económico</option>
              <option value="realistic">Realista</option>
              <option value="comfort">Confortável</option>
            </select>
          </label>
        </div>
        {budgetByCategory.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem linhas de orçamento definidas.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {budgetByCategory.map((row) => (
              <li key={row.category} className="rounded-xl border border-slate-200 p-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{row.category}</span>
                  <span className="text-xs">
                    {row.usagePct >= 100
                      ? '⚠️ 100%+'
                      : row.usagePct >= 80
                        ? '⚠️ 80%+'
                        : 'OK'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Orçado: {formatCurrency(row.planned)} · Gasto: {formatCurrency(row.spent)} ·
                  Disponível: {formatCurrency(row.available)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Totais por categoria (pagos, EUR)</h4>
        {categoryTotals.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem gastos pagos registados.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {categoryTotals.map(([entryCategory, total]) => (
              <li key={entryCategory} className="flex items-center justify-between text-sm">
                <span>{entryCategory}</span>
                <strong>{formatCurrency(total)} EUR</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Totais por dia (pagos, EUR)</h4>
        {dayTotals.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem gastos pagos registados.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {dayTotals.map(([entryDate, total]) => (
              <li key={entryDate} className="flex items-center justify-between text-sm">
                <span>{formatDate(entryDate)}</span>
                <strong>{formatCurrency(total)} EUR</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Totais por base (pagos, EUR)</h4>
        {baseTotals.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem gastos pagos registados.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {baseTotals.map(([entryBase, total]) => (
              <li key={entryBase} className="flex items-center justify-between text-sm">
                <span>{entryBase}</span>
                <strong>{formatCurrency(total)} EUR</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}

function defaultRate(snapshot: TripFileV1, currency: ExpenseQuickSettings['defaultCurrency']) {
  if (currency === 'EUR') return 1
  return snapshot.exchangeRates.find((entry) => entry.currency === currency)?.perEur ?? 1
}

function scenarioLabel(value: 'economy' | 'realistic' | 'comfort') {
  if (value === 'economy') return 'Económico'
  if (value === 'realistic') return 'Realista'
  return 'Confortável'
}

function formatCurrency(value: number) {
  return value.toLocaleString('pt-PT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function statusLabel(status: 'estimated' | 'reserved' | 'paid') {
  if (status === 'estimated') return 'Estimado'
  if (status === 'reserved') return 'Reservado'
  return 'Pago'
}

function formatRate(value: number) {
  return value.toLocaleString('pt-PT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

function ExpenseRowEditor({
  expense,
  expanded,
  onToggle,
  onSave,
  onDelete,
}: {
  expense: TripFileV1['expenses'][number]
  expanded: boolean
  onToggle: () => void
  onSave: (payload: {
    date: string
    category: string
    amount: number
    currency: 'EUR' | 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD'
    perEurRate: number
    status: 'estimated' | 'reserved' | 'paid'
    notes: string
  }) => Promise<void>
  onDelete: () => Promise<void>
}) {
  const [date, setDate] = useState(expense.date)
  const [category, setCategory] = useState(expense.category)
  const [amount, setAmount] = useState(String(expense.amount))
  const [status, setStatus] = useState<'estimated' | 'reserved' | 'paid'>(expense.status)
  const [notes, setNotes] = useState(expense.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  return (
    <article className="rounded-xl border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">
          {formatDate(expense.date)} · {expense.category} ·{' '}
          {formatCurrency(expense.amountEur ?? expense.amount / expense.perEurRate)} EUR
        </p>
        <button
          type="button"
          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          onClick={onToggle}
        >
          {expanded ? 'Fechar' : 'Editar'}
        </button>
      </div>
      {expanded && (
        <div className="mt-2 space-y-2">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Data</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Categoria</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Valor</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Estado</span>
              <select
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                value={status}
                onChange={(event) => setStatus(event.target.value as 'estimated' | 'reserved' | 'paid')}
              >
                <option value="estimated">Estimado</option>
                <option value="reserved">Reservado</option>
                <option value="paid">Pago</option>
              </select>
            </label>
            <label className="text-xs sm:col-span-2 lg:col-span-4">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Notas / descrição</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
              disabled={busy}
              onClick={() => {
                setBusy(true)
                setError('')
                void onSave({
                  date,
                  category,
                  amount: Number(amount),
                  currency: expense.currency,
                  perEurRate: expense.perEurRate,
                  status,
                  notes,
                })
                  .then(() => onToggle())
                  .catch((saveError: unknown) =>
                    setError(
                      saveError instanceof Error ? saveError.message : 'Não foi possível guardar.',
                    ),
                  )
                  .finally(() => setBusy(false))
              }}
            >
              Guardar
            </button>
            <button
              type="button"
              className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              disabled={busy}
              onClick={() => {
                setBusy(true)
                setError('')
                void onDelete()
                  .then(() => onToggle())
                  .catch((saveError: unknown) =>
                    setError(
                      saveError instanceof Error ? saveError.message : 'Não foi possível apagar.',
                    ),
                  )
                  .finally(() => setBusy(false))
              }}
            >
              Apagar
            </button>
          </div>
          {error && <p className="text-xs text-red-700">{error}</p>}
        </div>
      )}
    </article>
  )
}
