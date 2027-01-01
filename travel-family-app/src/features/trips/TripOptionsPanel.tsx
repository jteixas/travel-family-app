import { useMemo, useState } from 'react'
import type { TripFileV1 } from './model/tripSchema.ts'

type OptionGroupType = TripFileV1['optionGroups'][number]['type']

const groupTypeLabels: Record<OptionGroupType, string> = {
  hotel: 'Alojamento',
  cruise: 'Cruzeiro',
  restaurant: 'Restaurante',
  poi: 'Ponto de interesse',
  experience: 'Experiência',
  transport: 'Transporte',
}

export function TripOptionsPanel({
  snapshot,
  onSetActiveOption,
}: {
  snapshot: TripFileV1
  onSetActiveOption: (optionGroupId: string, activeOptionId: string | null) => Promise<void>
}) {
  const [typeFilter, setTypeFilter] = useState<'all' | OptionGroupType>('all')
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const typeOptions = useMemo(
    () => [...new Set(snapshot.optionGroups.map((group) => group.type))].sort(),
    [snapshot.optionGroups],
  )

  const visibleGroups = useMemo(
    () =>
      snapshot.optionGroups.filter((group) => {
        if (typeFilter === 'all') return true
        return group.type === typeFilter
      }),
    [snapshot.optionGroups, typeFilter],
  )

  return (
    <section className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Tipo</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as 'all' | OptionGroupType)}
            >
              <option value="all">Todos</option>
              {typeOptions.map((type) => (
                <option key={type} value={type}>
                  {groupTypeLabels[type]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {visibleGroups.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
          Sem grupos de opções para o filtro atual.
        </p>
      ) : (
        visibleGroups.map((group) => {
          const base = snapshot.bases.find((entry) => entry.id === group.baseId)
          const day = group.dayId ? snapshot.days.find((entry) => entry.id === group.dayId) : null
          const activeOption = group.options.find((entry) => entry.id === group.activeOptionId) ?? null
          const priceRange = getGroupPriceRange(group.options)
          const budgetLine = findBudgetLineForGroup(snapshot, group.type)
          const budgetRealistic = budgetLine?.realistic ?? null

          return (
            <section key={group.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h4 className="font-bold text-slate-900">{groupTypeLabels[group.type]}</h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Grupo {group.id} · Base: {base?.name ?? group.baseId}
                    {day ? ` · Dia ${day.number} (${formatDate(day.date)})` : ''}
                  </p>
                </div>
                <div className="text-xs text-slate-600">
                  {activeOption ? (
                    <p>
                      Ativa: <strong>{activeOption.name}</strong>
                    </p>
                  ) : (
                    <p>
                      Sem opção ativa · Intervalo:{' '}
                      <strong>{formatPriceRange(priceRange.min, priceRange.max, priceRange.currency)}</strong>
                    </p>
                  )}
                  {budgetRealistic !== null && (
                    <p>
                      Orçamento realista (categoria): <strong>{formatEur(budgetRealistic)} EUR</strong>
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3 grid gap-2 lg:grid-cols-2">
                {group.options.map((option) => (
                  <article
                    key={option.id}
                    className={`rounded-xl border p-3 ${
                      group.activeOptionId === option.id
                        ? 'border-teal-300 bg-teal-50'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">{option.name}</p>
                        <p className="mt-1 text-xs text-slate-600">
                          {formatPriceRange(option.priceMin, option.priceMax, option.currency)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyGroupId === group.id}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          group.activeOptionId === option.id
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-300 text-slate-700 hover:bg-white'
                        } disabled:opacity-50`}
                        onClick={() => {
                          setBusyGroupId(group.id)
                          setError('')
                          void onSetActiveOption(group.id, option.id)
                            .catch((setErrorValue: unknown) =>
                              setError(
                                setErrorValue instanceof Error
                                  ? setErrorValue.message
                                  : 'Não foi possível escolher a opção ativa.',
                              ),
                            )
                            .finally(() => setBusyGroupId(null))
                        }}
                      >
                        {group.activeOptionId === option.id ? 'Ativa' : 'Escolher'}
                      </button>
                    </div>
                    {option.rating && <p className="mt-2 text-xs text-slate-600">Nota: {option.rating}</p>}
                    {option.pros && <p className="mt-1 text-xs text-slate-600">Prós: {option.pros}</p>}
                    {option.alerts && <p className="mt-1 text-xs text-red-700">Alertas: {option.alerts}</p>}
                    {option.url && (
                      <a
                        className="mt-2 inline-block text-xs font-semibold text-teal-700 underline"
                        href={option.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir ligação
                      </a>
                    )}
                  </article>
                ))}
              </div>

              <div className="mt-3">
                <button
                  type="button"
                  disabled={busyGroupId === group.id || group.activeOptionId === null}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  onClick={() => {
                    setBusyGroupId(group.id)
                    setError('')
                    void onSetActiveOption(group.id, null)
                      .catch((setErrorValue: unknown) =>
                        setError(
                          setErrorValue instanceof Error
                            ? setErrorValue.message
                            : 'Não foi possível limpar a opção ativa.',
                        ),
                      )
                      .finally(() => setBusyGroupId(null))
                  }}
                >
                  Limpar opção ativa
                </button>
              </div>
            </section>
          )
        })
      )}
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </section>
  )
}

function getGroupPriceRange(options: TripFileV1['optionGroups'][number]['options']) {
  const prices = options
    .flatMap((option) => [option.priceMin, option.priceMax])
    .filter((value): value is number => typeof value === 'number')
  if (prices.length === 0) return { min: null as number | null, max: null as number | null, currency: 'EUR' }
  const firstWithCurrency = options.find((option) => option.priceMin !== null || option.priceMax !== null)
  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
    currency: firstWithCurrency?.currency ?? 'EUR',
  }
}

function formatPriceRange(min: number | null, max: number | null, currency: string) {
  if (min === null && max === null) return `Sem preço (${currency})`
  if (min !== null && max !== null) return `${min} - ${max} ${currency}`
  if (min !== null) return `Desde ${min} ${currency}`
  return `Até ${max} ${currency}`
}

function findBudgetLineForGroup(snapshot: TripFileV1, type: OptionGroupType) {
  const keywords: Record<OptionGroupType, string[]> = {
    hotel: ['alojamento', 'hotel'],
    cruise: ['cruzeiro', 'experiência'],
    restaurant: ['comida', 'restaurante'],
    poi: ['atividade', 'ponto'],
    experience: ['atividade', 'experiência'],
    transport: ['transporte'],
  }
  const normalizedKeywords = keywords[type]
  return snapshot.budget.lines.find((line) =>
    normalizedKeywords.some((keyword) => line.category.toLocaleLowerCase('pt-PT').includes(keyword)),
  )
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

function formatEur(value: number) {
  return value.toLocaleString('pt-PT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}
