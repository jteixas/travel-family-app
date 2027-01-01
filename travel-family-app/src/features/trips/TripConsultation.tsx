import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import type { TripFileV1 } from './model/tripSchema.ts'
import type { ExpenseQuickSettings } from './TripSettingsPanel.tsx'

const TripExpensesPanel = lazy(async () => ({
  default: (await import('./TripExpensesPanel.tsx')).TripExpensesPanel,
}))
const TripMapPanel = lazy(async () => ({
  default: (await import('./TripMapPanel.tsx')).TripMapPanel,
}))
const TripOptionsPanel = lazy(async () => ({
  default: (await import('./TripOptionsPanel.tsx')).TripOptionsPanel,
}))
const TripSettingsPanel = lazy(async () => ({
  default: (await import('./TripSettingsPanel.tsx')).TripSettingsPanel,
}))
const TripSummaryPanel = lazy(async () => ({
  default: (await import('./TripSummaryPanel.tsx')).TripSummaryPanel,
}))

type Tab = 'today' | 'agenda' | 'bases' | 'routes' | 'map' | 'options' | 'expenses' | 'checklists' | 'summary' | 'settings'
type AgendaStateFilter = 'all' | 'todo' | 'done' | 'skipped'

function hasDay<T extends { day: TripFileV1['days'][number] | undefined }>(
  entry: T,
): entry is T & { day: TripFileV1['days'][number] } {
  return Boolean(entry.day)
}
type TrashAwareActivity = TripFileV1['activities'][number] & {
  deletedAt?: string | null
}

export function TripConsultation({
  snapshot,
  onSetExecutionStatus,
  onUpdateActivityReview,
  onUpdateActivityPlan,
  onUpdateBase,
  onUpdateDay,
  onDeleteActivity,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onUpdateChecklistStatus,
  onExportSummaryHtml,
  onSetActiveOption,
  onUpdateExchangeRate,
}: {
  snapshot: TripFileV1
  onSetExecutionStatus: (activityId: string, status: 'todo' | 'done' | 'skipped') => Promise<void>
  onUpdateActivityReview: (
    activityId: string,
    payload: { rating: number | null; notes: string },
  ) => Promise<void>
  onUpdateActivityPlan: (
    activityId: string,
    payload: {
      title: string
      startTime: string | null
      endTime: string | null
      category: string
      priority: 'mandatory' | 'recommended' | 'optional'
    },
  ) => Promise<void>
  onUpdateBase: (
    baseId: string,
    payload: {
      name: string
      checkIn: string | null
      checkOut: string | null
      recommendedAreas: string
      avoidAreas: string
      payment: string
    },
  ) => Promise<void>
  onUpdateDay: (
    dayId: string,
    payload: {
      baseId: string | null
      summary: string
      notes: string
      status: string
    },
  ) => Promise<void>
  onDeleteActivity: (activityId: string) => Promise<void>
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
  onUpdateChecklistStatus: (
    checklistId: string,
    status: 'todo' | 'in_progress' | 'done',
  ) => Promise<void>
  onExportSummaryHtml: () => void
  onSetActiveOption: (optionGroupId: string, activeOptionId: string | null) => Promise<void>
  onUpdateExchangeRate: (
    currency: 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD',
    perEur: number,
  ) => Promise<void>
}) {
  const [tab, setTab] = useState<Tab>('today')
  const [agendaDayFilter, setAgendaDayFilter] = useState('all')
  const [globalQuery, setGlobalQuery] = useState('')
  const [quickActionMessage, setQuickActionMessage] = useState('')
  const [quickActionsOpen, setQuickActionsOpen] = useState(false)
  const [quickSettingsByTrip, setQuickSettingsByTrip] = useState<Record<string, ExpenseQuickSettings>>({})
  const quickSettings = useMemo(
    () =>
      quickSettingsByTrip[snapshot.trip.id] ??
      loadExpenseQuickSettings(snapshot.trip.id, snapshot.trip.baseCurrency),
    [quickSettingsByTrip, snapshot.trip.id, snapshot.trip.baseCurrency],
  )

  useEffect(() => {
    if (!quickActionMessage) return
    const timer = window.setTimeout(() => setQuickActionMessage(''), 3500)
    return () => window.clearTimeout(timer)
  }, [quickActionMessage])

  return (
    <section className="mt-8 border-t border-slate-100 pt-6">
      <div className="mb-4">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Fases 2-6</p>
        <h3 className="text-xl font-bold text-slate-900">Consulta do roteiro, mapa, percursos, opções, gastos e checklists</h3>
      </div>

      <section className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="text-sm">
          <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">
            Pesquisa global
          </span>
          <input
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
            placeholder="Pesquisar em atividades, locais e bases..."
            value={globalQuery}
            onChange={(event) => setGlobalQuery(event.target.value)}
          />
        </label>
      </section>

      <nav className="mb-4 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1">
        {([
          ['today', 'Hoje'],
          ['agenda', 'Agenda'],
          ['bases', 'Bases'],
          ['routes', 'Percursos'],
          ['map', 'Mapa'],
          ['options', 'Opções'],
          ['expenses', 'Gastos'],
          ['checklists', 'Checklists'],
          ['summary', 'Resumo'],
          ['settings', 'Configurações'],
        ] as Array<[Tab, string]>).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-w-fit flex-1 rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === key ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'today' && (
        <TodayView
          snapshot={snapshot}
          globalQuery={globalQuery}
          onSetExecutionStatus={onSetExecutionStatus}
          onUpdateActivityReview={onUpdateActivityReview}
          onUpdateActivityPlan={onUpdateActivityPlan}
          onDeleteActivity={onDeleteActivity}
          onOpenAgendaDay={(dayId) => {
            setAgendaDayFilter(dayId ?? 'all')
            setTab('agenda')
          }}
        />
      )}
      {tab === 'agenda' && (
        <AgendaView
          snapshot={snapshot}
          globalQuery={globalQuery}
          onSetExecutionStatus={onSetExecutionStatus}
          onUpdateActivityReview={onUpdateActivityReview}
          onUpdateActivityPlan={onUpdateActivityPlan}
          onDeleteActivity={onDeleteActivity}
          onUpdateDay={onUpdateDay}
          dayFilter={agendaDayFilter}
          onDayFilterChange={setAgendaDayFilter}
        />
      )}
      {tab === 'bases' && (
        <BasesView snapshot={snapshot} globalQuery={globalQuery} onUpdateBase={onUpdateBase} />
      )}
      {tab === 'routes' && <RoutesView snapshot={snapshot} globalQuery={globalQuery} />}
      {tab === 'map' && (
        <Suspense fallback={<ModuleLoadingState />}>
          <TripMapPanel snapshot={snapshot} globalQuery={globalQuery} />
        </Suspense>
      )}
      {tab === 'options' && (
        <Suspense fallback={<ModuleLoadingState />}>
          <TripOptionsPanel snapshot={snapshot} onSetActiveOption={onSetActiveOption} />
        </Suspense>
      )}
      {tab === 'expenses' && (
        <Suspense fallback={<ModuleLoadingState />}>
          <TripExpensesPanel
            snapshot={snapshot}
            onAddExpense={onAddExpense}
            onUpdateExpense={onUpdateExpense}
            onDeleteExpense={onDeleteExpense}
            quickSettings={quickSettings}
          />
        </Suspense>
      )}
      {tab === 'checklists' && (
        <ChecklistsView
          snapshot={snapshot}
          globalQuery={globalQuery}
          onUpdateChecklistStatus={onUpdateChecklistStatus}
        />
      )}
      {tab === 'summary' && (
        <Suspense fallback={<ModuleLoadingState />}>
          <TripSummaryPanel snapshot={snapshot} onExportHtml={onExportSummaryHtml} />
        </Suspense>
      )}
      {tab === 'settings' && (
        <Suspense fallback={<ModuleLoadingState />}>
          <TripSettingsPanel
            snapshot={snapshot}
            quickSettings={quickSettings}
            onQuickSettingsChange={(next) => {
              setQuickSettingsByTrip((current) => ({ ...current, [snapshot.trip.id]: next }))
              window.localStorage.setItem(expenseQuickSettingsKey(snapshot.trip.id), JSON.stringify(next))
            }}
            onUpdateExchangeRate={onUpdateExchangeRate}
          />
        </Suspense>
      )}

      <div className="fixed bottom-4 right-4 z-40">
        <div className="relative">
          <button
            type="button"
            className="h-12 w-12 rounded-full bg-teal-700 text-2xl font-bold text-white shadow-lg hover:bg-teal-800"
            aria-label="Ações rápidas"
            onClick={() => setQuickActionsOpen((value) => !value)}
          >
            +
          </button>
          {quickActionsOpen && (
            <div className="absolute bottom-14 right-0 flex w-52 flex-col gap-2">
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 shadow hover:bg-slate-50"
              onClick={() => {
                setTab('expenses')
                setQuickActionMessage('Ação rápida: registar gasto (até 3 passos).')
                setQuickActionsOpen(false)
              }}
            >
              + Gasto
            </button>
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 shadow hover:bg-slate-50"
              onClick={() => {
                setTab('agenda')
                setQuickActionMessage('Ação rápida: editar atividade na Agenda.')
                setQuickActionsOpen(false)
              }}
            >
              + Atividade
            </button>
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 shadow hover:bg-slate-50"
              onClick={() => {
                setTab('summary')
                setQuickActionMessage('Ação rápida: consultar notas no Resumo.')
                setQuickActionsOpen(false)
              }}
            >
              + Nota
            </button>
            </div>
          )}
        </div>
      </div>
      {quickActionMessage && (
        <p className="fixed bottom-4 left-4 z-40 rounded-xl bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
          {quickActionMessage}
        </p>
      )}
    </section>
  )
}

function expenseQuickSettingsKey(tripId: string) {
  return `trip-expense-quick-settings:${tripId}`
}

function loadExpenseQuickSettings(
  tripId: string,
  fallbackCurrency: 'EUR' | 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD',
): ExpenseQuickSettings {
  const defaults: ExpenseQuickSettings = {
    defaultCurrency: fallbackCurrency,
    defaultStatus: 'paid',
  }
  const raw = window.localStorage.getItem(expenseQuickSettingsKey(tripId))
  if (!raw) return defaults
  try {
    const parsed = JSON.parse(raw) as Partial<ExpenseQuickSettings>
    return {
      defaultCurrency: isCurrency(parsed.defaultCurrency) ? parsed.defaultCurrency : defaults.defaultCurrency,
      defaultStatus: isExpenseStatus(parsed.defaultStatus) ? parsed.defaultStatus : defaults.defaultStatus,
    }
  } catch {
    return defaults
  }
}

function isCurrency(value: unknown): value is ExpenseQuickSettings['defaultCurrency'] {
  return (
    value === 'EUR' ||
    value === 'VND' ||
    value === 'THB' ||
    value === 'KHR' ||
    value === 'USD' ||
    value === 'SGD'
  )
}

function isExpenseStatus(value: unknown): value is ExpenseQuickSettings['defaultStatus'] {
  return value === 'estimated' || value === 'reserved' || value === 'paid'
}

function ModuleLoadingState() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
      A carregar módulo...
    </div>
  )
}

function ChecklistsView({
  snapshot,
  globalQuery,
  onUpdateChecklistStatus,
}: {
  snapshot: TripFileV1
  globalQuery: string
  onUpdateChecklistStatus: (
    checklistId: string,
    status: 'todo' | 'in_progress' | 'done',
  ) => Promise<void>
}) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'in_progress' | 'done'>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [today] = useState(() => new Date().toISOString().slice(0, 10))

  const visibleChecklist = useMemo(() => {
    const terms = toSearchTerms(`${globalQuery} ${query}`)
    return snapshot.checklist
      .slice()
      .sort((a, b) => (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31'))
      .filter((task) => {
        if (statusFilter !== 'all' && task.status !== statusFilter) return false
        if (terms.length === 0) return true
        const searchable = [
          task.task,
          task.period ?? '',
          task.priority ?? '',
          task.status ?? '',
          task.notes ?? '',
        ]
          .join(' ')
          .toLocaleLowerCase('pt-PT')
        return matchesAllTerms(searchable, terms)
      })
  }, [snapshot.checklist, globalQuery, query, statusFilter])

  const upcomingDeadlines = useMemo(() => {
    const checklistDeadlines = snapshot.checklist
      .filter((task) => task.dueDate)
      .map((task) => ({
        id: `checklist-${task.id}`,
        kind: 'checklist' as const,
        label: task.task,
        date: task.dueDate ?? '',
        status: task.status ?? '',
      }))
    const cancellationDeadlines = snapshot.optionGroups.flatMap((group) =>
      group.options
        .filter((option) => option.freeCancellationUntil)
        .map((option) => ({
          id: `cancel-${group.id}-${option.id}`,
          kind: 'cancellation' as const,
          label: `${option.name} (${group.type})`,
          date: option.freeCancellationUntil ?? '',
          status: option.bookingStatus ?? '',
        })),
    )
    return [...checklistDeadlines, ...cancellationDeadlines]
      .filter((entry) => entry.date)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 10)
  }, [snapshot.checklist, snapshot.optionGroups])

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Prazos próximos</h4>
        {upcomingDeadlines.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem prazos definidos.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {upcomingDeadlines.map((deadline) => {
              const urgency = deadline.date < today ? 'overdue' : daysUntil(today, deadline.date) <= 7 ? 'soon' : 'normal'
              return (
                <li
                  key={deadline.id}
                  className={`rounded-xl border p-2 text-sm ${
                    urgency === 'overdue'
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : urgency === 'soon'
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="font-semibold">{formatDate(deadline.date)}</span> · {deadline.label}
                  {deadline.kind === 'cancellation' ? ' · fim de cancelamento gratuito' : ''}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Tarefas de checklist</h4>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Pesquisar</span>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              placeholder="Ex.: visto, reserva, formulário..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Estado</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as 'all' | 'todo' | 'in_progress' | 'done')
              }
            >
              <option value="all">Todos</option>
              <option value="todo">Por fazer</option>
              <option value="in_progress">Em curso</option>
              <option value="done">Concluído</option>
            </select>
          </label>
        </div>

        {visibleChecklist.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Sem tarefas para os filtros atuais.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {visibleChecklist.map((task) => (
              <article key={task.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">{task.task}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Prazo: {task.dueDate ? formatDate(task.dueDate) : 'sem prazo'} · Prioridade:{' '}
                  {task.priority ?? 'não definida'} · Estado: {task.status ?? 'todo'}
                </p>
                {task.notes && <p className="mt-1 text-sm text-slate-600">{task.notes}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  {([
                    ['todo', 'Por fazer'],
                    ['in_progress', 'Em curso'],
                    ['done', 'Concluído'],
                  ] as const).map(([status, label]) => (
                    <button
                      key={status}
                      type="button"
                      disabled={busyId === task.id || task.status === status}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                        task.status === status
                          ? 'bg-teal-700 text-white'
                          : 'border border-slate-200 text-slate-700 hover:bg-white'
                      }`}
                      onClick={() => {
                        setBusyId(task.id)
                        setError('')
                        void onUpdateChecklistStatus(task.id, status)
                          .catch((updateError: unknown) =>
                            setError(
                              updateError instanceof Error
                                ? updateError.message
                                : 'Não foi possível atualizar o estado da tarefa.',
                            ),
                          )
                          .finally(() => setBusyId(null))
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </section>
    </div>
  )
}

function TodayView({
  snapshot,
  globalQuery,
  onSetExecutionStatus,
  onUpdateActivityReview,
  onUpdateActivityPlan,
  onDeleteActivity,
  onOpenAgendaDay,
}: {
  snapshot: TripFileV1
  globalQuery: string
  onSetExecutionStatus: (activityId: string, status: 'todo' | 'done' | 'skipped') => Promise<void>
  onUpdateActivityReview: (
    activityId: string,
    payload: { rating: number | null; notes: string },
  ) => Promise<void>
  onUpdateActivityPlan: (
    activityId: string,
    payload: {
      title: string
      startTime: string | null
      endTime: string | null
      category: string
      priority: 'mandatory' | 'recommended' | 'optional'
    },
  ) => Promise<void>
  onDeleteActivity: (activityId: string) => Promise<void>
  onOpenAgendaDay: (dayId: string | null) => void
}) {
  const [todayDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [pendingOnly, setPendingOnly] = useState(false)
  const day = snapshot.days.find((entry) => entry.date === todayDate) ?? snapshot.days[0] ?? null
  const activities = day
    ? snapshot.activities
        .filter((activity) => isActivityVisible(activity))
        .filter((activity) => activity.dayId === day.id)
        .sort((a, b) => (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99'))
    : []
  const queryTerms = useMemo(() => toSearchTerms(globalQuery), [globalQuery])
  const visibleActivities = activities.filter((activity) => {
    if (pendingOnly && activity.executionStatus === 'done') return false
    if (queryTerms.length === 0) return true
    const place = activity.placeId
      ? snapshot.places.find((entry) => entry.id === activity.placeId)
      : undefined
    const searchable = [
      activity.title,
      activity.category,
      activity.notes ?? '',
      place?.name ?? '',
      place?.address ?? '',
    ]
      .join(' ')
      .toLocaleLowerCase('pt-PT')
    return matchesAllTerms(searchable, queryTerms)
  })
  const base = day ? snapshot.bases.find((entry) => entry.id === day.baseId) : undefined
  const next = activities.find((activity) => activity.executionStatus !== 'done') ?? activities[0]
  const dayTransfers = day
    ? snapshot.transfers.filter((transfer) => transfer.dayId === day.id)
    : []

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Hoje</h4>
        {!day ? (
          <p className="mt-2 text-sm text-slate-500">Sem dias definidos no plano.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-500">
              Dia {day.number} · {formatDate(day.date)} · Base: {base?.name ?? 'Sem base'}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  pendingOnly ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'
                }`}
                onClick={() => setPendingOnly((value) => !value)}
              >
                {pendingOnly ? 'A mostrar só pendentes' : 'Mostrar só pendentes'}
              </button>
              <button
                type="button"
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                onClick={() => onOpenAgendaDay(day.id)}
              >
                Ver agenda deste dia
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {visibleActivities.length === 0 && (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
                  Sem atividades para os filtros atuais.
                </p>
              )}
              {visibleActivities.map((activity) => (
                <article key={activity.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs font-bold uppercase text-slate-500">
                    {activity.startTime ?? '--:--'} · {activity.category}
                  </p>
                  <p className="mt-1 font-semibold text-slate-900">{activity.title}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusBadge state={activity.executionStatus} />
                    <PriorityBadge priority={activity.priority} />
                  </div>
                  <ExecutionActions
                    status={activity.executionStatus}
                    onSetStatus={(status) => onSetExecutionStatus(activity.id, status)}
                  />
                  <ActivityPlanEditor
                    key={`plan-${activity.id}-${activity.title}-${activity.startTime ?? ''}-${activity.endTime ?? ''}-${activity.category}-${activity.priority}`}
                    title={activity.title}
                    startTime={activity.startTime ?? null}
                    endTime={activity.endTime ?? null}
                    category={activity.category}
                    priority={activity.priority}
                    onSave={(payload) => onUpdateActivityPlan(activity.id, payload)}
                  />
                  <DeleteActivityAction onDelete={() => onDeleteActivity(activity.id)} />
                  <ActivityReviewEditor
                    key={`${activity.id}-${String(activity.rating ?? '')}-${activity.notes ?? ''}`}
                    rating={activity.rating ?? null}
                    notes={activity.notes ?? ''}
                    onSave={(payload) => onUpdateActivityReview(activity.id, payload)}
                  />
                </article>
              ))}
            </div>
            {base && (
              <article className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-bold uppercase text-slate-500">Base atual</p>
                <p className="mt-1 font-semibold text-slate-900">{base.name}</p>
                {base.tips.length > 0 && (
                  <p className="mt-2 text-sm text-slate-700">
                    <span className="font-semibold">Dica:</span> {base.tips[0]}
                  </p>
                )}
                {base.warnings.length > 0 && (
                  <p className="mt-2 text-sm text-amber-900">
                    <span className="font-semibold">Aviso:</span> {base.warnings[0]}
                  </p>
                )}
                {base.apps.length > 0 && (
                  <p className="mt-2 text-sm text-slate-700">
                    <span className="font-semibold">Apps úteis:</span> {base.apps.join(', ')}
                  </p>
                )}
              </article>
            )}
          </>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Trajeto do dia</h4>
        {dayTransfers.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem percurso definido para este dia.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {dayTransfers.map((transfer) => (
              <article key={transfer.id} className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold uppercase text-slate-500">
                  {transfer.mode} · {transfer.from || 'origem por definir'} →{' '}
                  {transfer.to || 'destino por definir'}
                </p>
                {transfer.main && (
                  <p className="mt-1 text-sm text-slate-700">
                    <span className="font-semibold">Principal:</span> {transfer.main}
                  </p>
                )}
                {transfer.alternative && (
                  <p className="mt-1 text-sm text-slate-700">
                    <span className="font-semibold">Alternativa:</span> {transfer.alternative}
                  </p>
                )}
                {(transfer.doorToDoor || transfer.safetyMargin) && (
                  <p className="mt-1 text-sm text-slate-600">
                    {transfer.doorToDoor ? `Porta-a-porta: ${transfer.doorToDoor}` : ''}
                    {transfer.doorToDoor && transfer.safetyMargin ? ' · ' : ''}
                    {transfer.safetyMargin ? `Margem: ${transfer.safetyMargin}` : ''}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    onClick={() => openNavigation(transfer.from, transfer.to, 'driving')}
                  >
                    Carro
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    onClick={() => openNavigation(transfer.from, transfer.to, 'transit')}
                  >
                    Transportes
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    onClick={() => openNavigation(transfer.from, transfer.to, 'walking')}
                  >
                    A pé
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Próximo passo</h4>
        {!next ? (
          <p className="mt-2 text-sm text-slate-500">Sem próximo passo definido.</p>
        ) : (
          <>
            <p className="mt-2 font-semibold">{next.title}</p>
            <p className="mt-1 text-sm text-slate-600">
              {next.startTime ?? '--:--'} · {next.executionStatus}
            </p>
            <button
              type="button"
              className="mt-4 rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              onClick={() => {
                const place = next.placeId
                  ? snapshot.places.find((entry) => entry.id === next.placeId)
                  : undefined
                const destination = place?.address || place?.name || next.title
                const query = encodeURIComponent(destination)
                window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank')
              }}
            >
              Navegar
            </button>
          </>
        )}
      </section>
    </div>
  )
}

function AgendaView({
  snapshot,
  globalQuery,
  onSetExecutionStatus,
  onUpdateActivityReview,
  onUpdateActivityPlan,
  onDeleteActivity,
  onUpdateDay,
  dayFilter,
  onDayFilterChange,
}: {
  snapshot: TripFileV1
  globalQuery: string
  onSetExecutionStatus: (activityId: string, status: 'todo' | 'done' | 'skipped') => Promise<void>
  onUpdateActivityReview: (
    activityId: string,
    payload: { rating: number | null; notes: string },
  ) => Promise<void>
  onUpdateActivityPlan: (
    activityId: string,
    payload: {
      title: string
      startTime: string | null
      endTime: string | null
      category: string
      priority: 'mandatory' | 'recommended' | 'optional'
    },
  ) => Promise<void>
  onDeleteActivity: (activityId: string) => Promise<void>
  onUpdateDay: (
    dayId: string,
    payload: {
      baseId: string | null
      summary: string
      notes: string
      status: string
    },
  ) => Promise<void>
  dayFilter: string
  onDayFilterChange: (value: string) => void
}) {
  const [query, setQuery] = useState('')
  const [baseFilter, setBaseFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [stateFilter, setStateFilter] = useState<AgendaStateFilter>('all')

  const dayOptions = useMemo(
    () =>
      snapshot.days
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((day) => ({
          id: day.id,
          label: `Dia ${day.number} · ${formatDate(day.date)}`,
          baseId: day.baseId ?? 'none',
        })),
    [snapshot.days],
  )

  const baseOptions = useMemo(
    () =>
      snapshot.bases
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((base) => ({ id: base.id, label: base.name })),
    [snapshot.bases],
  )

  const categoryOptions = useMemo(
    () =>
      [...new Set(snapshot.activities.map((activity) => activity.category))]
        .filter((entry) => entry.length > 0)
        .sort((a, b) => a.localeCompare(b)),
    [snapshot.activities],
  )

  const grouped = useMemo(() => {
    const groups = new Map<string, typeof snapshot.activities>()
    for (const day of snapshot.days) {
      groups.set(day.id, [])
    }
    for (const activity of snapshot.activities) {
      if (!isActivityVisible(activity)) continue
      groups.set(activity.dayId, [...(groups.get(activity.dayId) ?? []), activity])
    }
    const queryTerms = toSearchTerms(`${globalQuery} ${query}`)
    return [...groups.entries()]
      .map(([dayId, activities]) => ({
        day: snapshot.days.find((entry) => entry.id === dayId),
        activities: [...activities].sort((a, b) =>
          (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99'),
        ),
      }))
      .filter((entry) => {
        if (!entry.day) return false
        if (dayFilter !== 'all' && entry.day.id !== dayFilter) return false
        if (baseFilter !== 'all' && (entry.day.baseId ?? 'none') !== baseFilter) return false
        return true
      })
      .map((entry) => ({
        ...entry,
        activities: entry.activities.filter((activity) => {
          if (categoryFilter !== 'all' && activity.category !== categoryFilter) return false
          if (stateFilter !== 'all' && activity.executionStatus !== stateFilter) return false
          if (queryTerms.length === 0) return true
          const place = activity.placeId
            ? snapshot.places.find((entry) => entry.id === activity.placeId)
            : undefined
          const searchable = [
            activity.title,
            activity.category,
            activity.notes ?? '',
            place?.name ?? '',
            place?.address ?? '',
          ]
            .join(' ')
            .toLocaleLowerCase('pt-PT')
          return matchesAllTerms(searchable, queryTerms)
        }),
      }))
      .map((entry) => {
        const nextAction =
          entry.activities.find((activity) => activity.executionStatus !== 'done') ??
          entry.activities[0] ??
          null
        const blocks = dayBlockOrder
          .map((block) => ({
            block,
            activities: entry.activities.filter(
              (activity) => getDayBlock(activity.startTime) === block,
            ),
          }))
          .filter((block) => block.activities.length > 0)
        return { ...entry, nextAction, blocks }
      })
      .filter(hasDay)
      .filter((entry) => entry.activities.length > 0)
      .sort((a, b) => a.day.date.localeCompare(b.day.date))
  }, [
    snapshot.activities,
    snapshot.days,
    snapshot.places,
    globalQuery,
    query,
    dayFilter,
    baseFilter,
    categoryFilter,
    stateFilter,
  ])

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Pesquisa e filtros</h4>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Pesquisar</span>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              placeholder="Título, categoria, notas..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Dia</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={dayFilter}
              onChange={(event) => onDayFilterChange(event.target.value)}
            >
              <option value="all">Todos</option>
              {dayOptions.map((day) => (
                <option key={day.id} value={day.id}>
                  {day.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Base</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={baseFilter}
              onChange={(event) => setBaseFilter(event.target.value)}
            >
              <option value="all">Todas</option>
              <option value="none">Sem base</option>
              {baseOptions.map((base) => (
                <option key={base.id} value={base.id}>
                  {base.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Categoria</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">Todas</option>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Estado</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={stateFilter}
              onChange={(event) => setStateFilter(event.target.value as AgendaStateFilter)}
            >
              <option value="all">Todos</option>
              <option value="todo">Por fazer</option>
              <option value="done">Feito</option>
              <option value="skipped">Saltado</option>
            </select>
          </label>
        </div>
      </section>

      {grouped.length === 0 && (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
          Sem resultados para os filtros atuais.
        </p>
      )}
      {grouped.map((entry) => (
        <section key={entry.day.id} className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h4 className="font-bold text-slate-900">
                {formatDate(entry.day.date)} · Dia {entry.day.number}
              </h4>
              <DayEditor
                key={`day-${entry.day.id}-${entry.day.baseId ?? ''}-${entry.day.summary ?? ''}-${entry.day.notes ?? ''}-${entry.day.status ?? ''}`}
                day={entry.day}
                bases={snapshot.bases}
                onSave={(payload) => onUpdateDay(entry.day.id, payload)}
              />
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              {entry.nextAction && (
                <p className="rounded-xl bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                  Próxima ação: {entry.nextAction.startTime ?? '--:--'} · {entry.nextAction.title}
                </p>
              )}
            </div>
          </div>
          <div className="mt-3 space-y-4">
            {entry.blocks.map((block) => (
              <div key={`${entry.day.id}-${block.block}`}>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  {dayBlockLabels[block.block]}
                </p>
                <div className="space-y-2">
                  {block.activities.map((activity) => (
                    <article
                      key={activity.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <p className="text-xs font-semibold uppercase text-slate-500">
                        {activity.startTime ?? '--:--'} — {activity.endTime ?? '--:--'} ·{' '}
                        {activity.category}
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">{activity.title}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StatusBadge state={activity.executionStatus} />
                        <PriorityBadge priority={activity.priority} />
                      </div>
                      <ExecutionActions
                        status={activity.executionStatus}
                        onSetStatus={(status) => onSetExecutionStatus(activity.id, status)}
                      />
                      <ActivityPlanEditor
                        key={`plan-${activity.id}-${activity.title}-${activity.startTime ?? ''}-${activity.endTime ?? ''}-${activity.category}-${activity.priority}`}
                        title={activity.title}
                        startTime={activity.startTime ?? null}
                        endTime={activity.endTime ?? null}
                        category={activity.category}
                        priority={activity.priority}
                        onSave={(payload) => onUpdateActivityPlan(activity.id, payload)}
                      />
                      <DeleteActivityAction onDelete={() => onDeleteActivity(activity.id)} />
                      <ActivityReviewEditor
                        key={`${activity.id}-${String(activity.rating ?? '')}-${activity.notes ?? ''}`}
                        rating={activity.rating ?? null}
                        notes={activity.notes ?? ''}
                        onSave={(payload) => onUpdateActivityReview(activity.id, payload)}
                      />
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function RoutesView({
  snapshot,
  globalQuery,
}: {
  snapshot: TripFileV1
  globalQuery: string
}) {
  const [query, setQuery] = useState('')
  const [dayFilter, setDayFilter] = useState('all')
  const [baseFilter, setBaseFilter] = useState('all')

  const dayOptions = useMemo(
    () =>
      snapshot.days
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((day) => ({
          id: day.id,
          label: `Dia ${day.number} · ${formatDate(day.date)}`,
          baseId: day.baseId ?? 'none',
        })),
    [snapshot.days],
  )

  const baseOptions = useMemo(
    () =>
      snapshot.bases
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((base) => ({ id: base.id, label: base.name })),
    [snapshot.bases],
  )

  const transferCards = useMemo(() => {
    const terms = toSearchTerms(`${globalQuery} ${query}`)
    return snapshot.transfers
      .map((transfer) => {
        const day = snapshot.days.find((entry) => entry.id === transfer.dayId)
        const base = day ? snapshot.bases.find((entry) => entry.id === day.baseId) : undefined
        return { transfer, day, base }
      })
      .filter((entry) => {
        if (dayFilter !== 'all' && entry.transfer.dayId !== dayFilter) return false
        if (baseFilter !== 'all' && (entry.day?.baseId ?? 'none') !== baseFilter) return false
        if (terms.length === 0) return true
        const searchable = [
          entry.transfer.mode,
          entry.transfer.from,
          entry.transfer.to,
          entry.transfer.main,
          entry.transfer.alternative,
          entry.transfer.notes,
        ]
          .join(' ')
          .toLocaleLowerCase('pt-PT')
        return matchesAllTerms(searchable, terms)
      })
  }, [snapshot.transfers, snapshot.days, snapshot.bases, globalQuery, query, dayFilter, baseFilter])

  const walkingCards = useMemo(() => {
    const terms = toSearchTerms(`${globalQuery} ${query}`)
    return snapshot.walkingRoutes
      .map((route) => {
        const day = route.dayId ? snapshot.days.find((entry) => entry.id === route.dayId) : undefined
        const base = snapshot.bases.find((entry) => entry.id === route.baseId)
        return { route, day, base }
      })
      .filter((entry) => {
        if (dayFilter !== 'all' && (entry.route.dayId ?? 'none') !== dayFilter) return false
        if (baseFilter !== 'all' && entry.route.baseId !== baseFilter) return false
        if (terms.length === 0) return true
        const searchable = [
          entry.route.name,
          entry.route.difficulty ?? '',
          entry.route.duration ?? '',
          entry.route.tips ?? '',
          ...entry.route.stops.map((stop) => stop.name),
        ]
          .join(' ')
          .toLocaleLowerCase('pt-PT')
        return matchesAllTerms(searchable, terms)
      })
  }, [snapshot.walkingRoutes, snapshot.days, snapshot.bases, globalQuery, query, dayFilter, baseFilter])

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Pesquisa e filtros</h4>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Pesquisar</span>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              placeholder="Ex.: voo, ferry, caminhada, margem..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Dia</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={dayFilter}
              onChange={(event) => setDayFilter(event.target.value)}
            >
              <option value="all">Todos</option>
              <option value="none">Sem dia</option>
              {dayOptions.map((day) => (
                <option key={day.id} value={day.id}>
                  {day.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Base</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={baseFilter}
              onChange={(event) => setBaseFilter(event.target.value)}
            >
              <option value="all">Todas</option>
              {baseOptions.map((base) => (
                <option key={base.id} value={base.id}>
                  {base.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Transferências e deslocações</h4>
        {transferCards.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem transferências para os filtros atuais.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {transferCards.map(({ transfer, day, base }) => (
              <article key={transfer.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-bold uppercase text-slate-500">
                  {transfer.mode} · {transfer.from || 'origem por definir'} →{' '}
                  {transfer.to || 'destino por definir'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {day ? `Dia ${day.number} (${formatDate(day.date)})` : 'Sem dia'} · Base:{' '}
                  {base?.name ?? 'Sem base'}
                </p>
                {transfer.main && (
                  <p className="mt-1 text-sm text-slate-700">
                    <span className="font-semibold">Principal:</span> {transfer.main}
                  </p>
                )}
                {transfer.alternative && (
                  <p className="mt-1 text-sm text-slate-700">
                    <span className="font-semibold">Alternativa:</span> {transfer.alternative}
                  </p>
                )}
                {(transfer.doorToDoor || transfer.safetyMargin) && (
                  <p className="mt-1 text-sm text-slate-600">
                    {transfer.doorToDoor ? `Porta-a-porta: ${transfer.doorToDoor}` : ''}
                    {transfer.doorToDoor && transfer.safetyMargin ? ' · ' : ''}
                    {transfer.safetyMargin ? `Margem: ${transfer.safetyMargin}` : ''}
                  </p>
                )}
                {transfer.notes && (
                  <p className="mt-1 text-sm text-slate-600">
                    <span className="font-semibold">Notas:</span> {transfer.notes}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-white"
                    onClick={() =>
                      openNavigation(
                        transfer.from ?? '',
                        transfer.to ?? '',
                        transferModeToMapsMode(transfer.mode),
                      )
                    }
                  >
                    Navegar
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Percursos a pé</h4>
        {walkingCards.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Sem percursos a pé para os filtros atuais.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {walkingCards.map(({ route, day, base }) => (
              <article key={route.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">{route.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {day ? `Dia ${day.number} (${formatDate(day.date)})` : 'Sem dia'} · Base:{' '}
                  {base?.name ?? route.baseId}
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  Distância: {route.distanceKm.toLocaleString('pt-PT', { maximumFractionDigits: 2 })} km
                  {route.duration ? ` · Duração: ${route.duration}` : ''}
                  {route.difficulty ? ` · Exigência: ${route.difficulty}` : ''}
                </p>
                {route.tips && (
                  <p className="mt-1 text-sm text-slate-600">
                    <span className="font-semibold">Dicas:</span> {route.tips}
                  </p>
                )}
                <ol className="mt-2 space-y-1">
                  {route.stops
                    .slice()
                    .sort((a, b) => a.order - b.order)
                    .map((stop) => (
                      <li key={`${route.id}-${stop.order}-${stop.name}`} className="text-sm text-slate-700">
                        {stop.order}. {stop.name}
                        {stop.hiddenGem ? ' · hidden gem' : ''}
                        {stop.lat !== null && stop.lng !== null
                          ? ` · (${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)})`
                          : ''}
                      </li>
                    ))}
                </ol>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-white"
                    onClick={() => openWalkingRouteNavigation(route)}
                  >
                    Navegar percurso
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function BasesView({
  snapshot,
  globalQuery,
  onUpdateBase,
}: {
  snapshot: TripFileV1
  globalQuery: string
  onUpdateBase: (
    baseId: string,
    payload: {
      name: string
      checkIn: string | null
      checkOut: string | null
      recommendedAreas: string
      avoidAreas: string
      payment: string
    },
  ) => Promise<void>
}) {
  const [query, setQuery] = useState('')
  const [baseFilter, setBaseFilter] = useState('all')

  const baseOptions = useMemo(
    () =>
      snapshot.bases
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((base) => ({ id: base.id, label: base.name })),
    [snapshot.bases],
  )

  const visibleBases = useMemo(() => {
    const queryTerms = toSearchTerms(`${globalQuery} ${query}`)
    return snapshot.bases
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .filter((base) => {
        if (baseFilter !== 'all' && base.id !== baseFilter) return false
        if (queryTerms.length === 0) return true
        const searchable = [
          base.name,
          base.recommendedAreas ?? '',
          base.avoidAreas ?? '',
          base.payment ?? '',
          base.tips.join(' '),
          base.warnings.join(' '),
          base.apps.join(' '),
        ]
          .join(' ')
          .toLocaleLowerCase('pt-PT')
        return matchesAllTerms(searchable, queryTerms)
      })
  }, [snapshot.bases, globalQuery, query, baseFilter])

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Pesquisa e filtros</h4>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Pesquisar</span>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              placeholder="Nome, zonas, avisos..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Base</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={baseFilter}
              onChange={(event) => setBaseFilter(event.target.value)}
            >
              <option value="all">Todas</option>
              {baseOptions.map((base) => (
                <option key={base.id} value={base.id}>
                  {base.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {visibleBases.map((base) => (
          <article key={base.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <h4 className="font-bold text-slate-900">{base.name}</h4>
            <p className="mt-1 text-sm text-slate-500">
              {base.checkIn ? formatDate(base.checkIn) : '--/--/----'} →{' '}
              {base.checkOut ? formatDate(base.checkOut) : '--/--/----'}
            </p>
            {base.recommendedAreas && (
              <p className="mt-3 text-sm text-slate-700">
                <span className="font-semibold">Zonas recomendadas:</span> {base.recommendedAreas}
              </p>
            )}
            {base.avoidAreas && (
              <p className="mt-2 text-sm text-slate-700">
                <span className="font-semibold">A evitar:</span> {base.avoidAreas}
              </p>
            )}
            {base.warnings.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-4 text-sm text-slate-700">
                {base.warnings.map((warning, index) => (
                  <li key={`${base.id}-warn-${index}`}>{warning}</li>
                ))}
              </ul>
            )}
            <BaseEditor
              key={`base-${base.id}-${base.name}-${base.checkIn ?? ''}-${base.checkOut ?? ''}-${base.recommendedAreas ?? ''}-${base.avoidAreas ?? ''}-${base.payment ?? ''}`}
              base={base}
              onSave={(payload) => onUpdateBase(base.id, payload)}
            />
          </article>
        ))}
      </div>
      {visibleBases.length === 0 && (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
          Sem bases para os filtros atuais.
        </p>
      )}
    </div>
  )
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

function StatusBadge({ state }: { state: 'todo' | 'done' | 'skipped' }) {
  const style =
    state === 'done'
      ? 'bg-emerald-50 text-emerald-700'
      : state === 'skipped'
        ? 'bg-slate-100 text-slate-600'
        : 'bg-amber-50 text-amber-800'
  const label = state === 'done' ? 'Feito' : state === 'skipped' ? 'Saltado' : 'Por fazer'
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${style}`}>{label}</span>
}

function PriorityBadge({
  priority,
}: {
  priority: 'mandatory' | 'recommended' | 'optional'
}) {
  const style =
    priority === 'mandatory'
      ? 'bg-red-50 text-red-700'
      : priority === 'recommended'
        ? 'bg-sky-50 text-sky-700'
        : 'bg-violet-50 text-violet-700'
  const label =
    priority === 'mandatory' ? 'Obrigatória' : priority === 'recommended' ? 'Recomendada' : 'Opcional'
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${style}`}>{label}</span>
}

function ExecutionActions({
  status,
  onSetStatus,
}: {
  status: 'todo' | 'done' | 'skipped'
  onSetStatus: (status: 'todo' | 'done' | 'skipped') => Promise<void>
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <button
        type="button"
        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
          status === 'done'
            ? 'bg-emerald-100 text-emerald-800'
            : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
        }`}
        onClick={() => void onSetStatus('done')}
      >
        Feito
      </button>
      <button
        type="button"
        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
          status === 'skipped'
            ? 'bg-slate-200 text-slate-800'
            : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
        }`}
        onClick={() => void onSetStatus('skipped')}
      >
        Saltado
      </button>
      <button
        type="button"
        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
          status === 'todo'
            ? 'bg-amber-100 text-amber-800'
            : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
        }`}
        onClick={() => void onSetStatus('todo')}
      >
        Por fazer
      </button>
    </div>
  )
}

function ActivityPlanEditor({
  title,
  startTime,
  endTime,
  category,
  priority,
  onSave,
}: {
  title: string
  startTime: string | null
  endTime: string | null
  category: string
  priority: 'mandatory' | 'recommended' | 'optional'
  onSave: (payload: {
    title: string
    startTime: string | null
    endTime: string | null
    category: string
    priority: 'mandatory' | 'recommended' | 'optional'
  }) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [localTitle, setLocalTitle] = useState(title)
  const [localStartTime, setLocalStartTime] = useState(startTime ?? '')
  const [localEndTime, setLocalEndTime] = useState(endTime ?? '')
  const [localCategory, setLocalCategory] = useState(category)
  const [localPriority, setLocalPriority] = useState(priority)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const dirty =
    localTitle !== title ||
    localStartTime !== (startTime ?? '') ||
    localEndTime !== (endTime ?? '') ||
    localCategory !== category ||
    localPriority !== priority

  return (
    <div className="mt-2">
      {!open ? (
        <button
          type="button"
          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => setOpen(true)}
        >
          Editar atividade
        </button>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-2.5">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs sm:col-span-2">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Título</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={localTitle}
                onChange={(event) => setLocalTitle(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Hora início</span>
              <input
                type="time"
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={localStartTime}
                onChange={(event) => setLocalStartTime(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Hora fim</span>
              <input
                type="time"
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={localEndTime}
                onChange={(event) => setLocalEndTime(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Categoria</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={localCategory}
                onChange={(event) => setLocalCategory(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Prioridade</span>
              <select
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={localPriority}
                onChange={(event) =>
                  setLocalPriority(
                    event.target.value as 'mandatory' | 'recommended' | 'optional',
                  )
                }
              >
                <option value="mandatory">Obrigatória</option>
                <option value="recommended">Recomendada</option>
                <option value="optional">Opcional</option>
              </select>
            </label>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
              disabled={!dirty || busy}
              onClick={() => {
                setBusy(true)
                setError('')
                void onSave({
                  title: localTitle,
                  startTime: localStartTime || null,
                  endTime: localEndTime || null,
                  category: localCategory,
                  priority: localPriority,
                })
                  .then(() => setOpen(false))
                  .catch((saveError: unknown) =>
                    setError(
                      saveError instanceof Error
                        ? saveError.message
                        : 'Não foi possível guardar edição da atividade.',
                    ),
                  )
                  .finally(() => setBusy(false))
              }}
            >
              {busy ? 'A guardar...' : 'Guardar edição'}
            </button>
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => {
                setOpen(false)
                setError('')
                setLocalTitle(title)
                setLocalStartTime(startTime ?? '')
                setLocalEndTime(endTime ?? '')
                setLocalCategory(category)
                setLocalPriority(priority)
              }}
            >
              Cancelar
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
        </div>
      )}
    </div>
  )
}

function BaseEditor({
  base,
  onSave,
}: {
  base: TripFileV1['bases'][number]
  onSave: (payload: {
    name: string
    checkIn: string | null
    checkOut: string | null
    recommendedAreas: string
    avoidAreas: string
    payment: string
  }) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(base.name)
  const [checkIn, setCheckIn] = useState(base.checkIn ?? '')
  const [checkOut, setCheckOut] = useState(base.checkOut ?? '')
  const [recommendedAreas, setRecommendedAreas] = useState(base.recommendedAreas ?? '')
  const [avoidAreas, setAvoidAreas] = useState(base.avoidAreas ?? '')
  const [payment, setPayment] = useState(base.payment ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const dirty =
    name !== base.name ||
    checkIn !== (base.checkIn ?? '') ||
    checkOut !== (base.checkOut ?? '') ||
    recommendedAreas !== (base.recommendedAreas ?? '') ||
    avoidAreas !== (base.avoidAreas ?? '') ||
    payment !== (base.payment ?? '')

  return (
    <div className="mt-3">
      {!open ? (
        <button
          type="button"
          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => setOpen(true)}
        >
          Editar base
        </button>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs sm:col-span-2">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Nome</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Check-in</span>
              <input
                type="date"
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={checkIn}
                onChange={(event) => setCheckIn(event.target.value)}
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Check-out</span>
              <input
                type="date"
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={checkOut}
                onChange={(event) => setCheckOut(event.target.value)}
              />
            </label>
            <label className="text-xs sm:col-span-2">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Zonas recomendadas</span>
              <textarea
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                rows={2}
                value={recommendedAreas}
                onChange={(event) => setRecommendedAreas(event.target.value)}
              />
            </label>
            <label className="text-xs sm:col-span-2">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Zonas a evitar</span>
              <textarea
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                rows={2}
                value={avoidAreas}
                onChange={(event) => setAvoidAreas(event.target.value)}
              />
            </label>
            <label className="text-xs sm:col-span-2">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Pagamento</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={payment}
                onChange={(event) => setPayment(event.target.value)}
              />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
              disabled={!dirty || busy}
              onClick={() => {
                setBusy(true)
                setError('')
                void onSave({
                  name,
                  checkIn: checkIn || null,
                  checkOut: checkOut || null,
                  recommendedAreas,
                  avoidAreas,
                  payment,
                })
                  .then(() => setOpen(false))
                  .catch((saveError: unknown) =>
                    setError(
                      saveError instanceof Error
                        ? saveError.message
                        : 'Não foi possível guardar a base.',
                    ),
                  )
                  .finally(() => setBusy(false))
              }}
            >
              {busy ? 'A guardar...' : 'Guardar base'}
            </button>
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => {
                setOpen(false)
                setError('')
                setName(base.name)
                setCheckIn(base.checkIn ?? '')
                setCheckOut(base.checkOut ?? '')
                setRecommendedAreas(base.recommendedAreas ?? '')
                setAvoidAreas(base.avoidAreas ?? '')
                setPayment(base.payment ?? '')
              }}
            >
              Cancelar
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
        </div>
      )}
    </div>
  )
}

function DayEditor({
  day,
  bases,
  onSave,
}: {
  day: TripFileV1['days'][number] | undefined
  bases: TripFileV1['bases']
  onSave: (payload: {
    baseId: string | null
    summary: string
    notes: string
    status: string
  }) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [baseId, setBaseId] = useState(day?.baseId ?? '')
  const [summary, setSummary] = useState(day?.summary ?? '')
  const [notes, setNotes] = useState(day?.notes ?? '')
  const [status, setStatus] = useState(day?.status ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!day) return null

  const dirty =
    baseId !== (day.baseId ?? '') ||
    summary !== (day.summary ?? '') ||
    notes !== (day.notes ?? '') ||
    status !== (day.status ?? '')

  return (
    <div className="mt-2">
      {!open ? (
        <button
          type="button"
          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => setOpen(true)}
        >
          Editar dia
        </button>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Base</span>
              <select
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={baseId}
                onChange={(event) => setBaseId(event.target.value)}
              >
                <option value="">Sem base</option>
                {bases.map((base) => (
                  <option key={base.id} value={base.id}>
                    {base.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Estado</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              />
            </label>
            <label className="text-xs sm:col-span-2">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Resumo</span>
              <input
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
              />
            </label>
            <label className="text-xs sm:col-span-2">
              <span className="mb-1 block font-semibold uppercase text-slate-500">Notas</span>
              <textarea
                className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
              disabled={!dirty || busy}
              onClick={() => {
                setBusy(true)
                setError('')
                void onSave({
                  baseId: baseId || null,
                  summary,
                  notes,
                  status,
                })
                  .then(() => setOpen(false))
                  .catch((saveError: unknown) =>
                    setError(
                      saveError instanceof Error ? saveError.message : 'Não foi possível guardar o dia.',
                    ),
                  )
                  .finally(() => setBusy(false))
              }}
            >
              {busy ? 'A guardar...' : 'Guardar dia'}
            </button>
            <button
              type="button"
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => {
                setOpen(false)
                setError('')
                setBaseId(day.baseId ?? '')
                setSummary(day.summary ?? '')
                setNotes(day.notes ?? '')
                setStatus(day.status ?? '')
              }}
            >
              Cancelar
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
        </div>
      )}
    </div>
  )
}

function DeleteActivityAction({ onDelete }: { onDelete: () => Promise<void> }) {
  return (
    <button
      type="button"
      className="mt-2 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
      onClick={() => {
        if (!window.confirm('Mover esta atividade para o lixo?')) return
        void onDelete()
      }}
    >
      Mover para lixo
    </button>
  )
}

function ActivityReviewEditor({
  rating,
  notes,
  onSave,
}: {
  rating: number | null
  notes: string
  onSave: (payload: { rating: number | null; notes: string }) => Promise<void>
}) {
  const [localRating, setLocalRating] = useState<number | null>(rating)
  const [localNotes, setLocalNotes] = useState(notes)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const dirty = localRating !== rating || localNotes !== notes

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-2.5">
      <div className="grid gap-2 sm:grid-cols-[120px_1fr_auto] sm:items-end">
        <label className="text-xs">
          <span className="mb-1 block font-semibold uppercase text-slate-500">Avaliação</span>
          <select
            className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            value={localRating === null ? '' : String(localRating)}
            onChange={(event) => {
              const next = event.target.value
              setLocalRating(next ? Number(next) : null)
            }}
          >
            <option value="">Sem avaliação</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
            <option value="5">5</option>
          </select>
        </label>
        <label className="text-xs">
          <span className="mb-1 block font-semibold uppercase text-slate-500">Nota curta</span>
          <input
            className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            placeholder="Ex.: melhor ao fim da tarde"
            value={localNotes}
            onChange={(event) => setLocalNotes(event.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={!dirty || busy}
          className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          onClick={() => {
            setBusy(true)
            setError('')
            void onSave({ rating: localRating, notes: localNotes })
              .catch((saveError: unknown) =>
                setError(
                  saveError instanceof Error
                    ? saveError.message
                    : 'Não foi possível guardar avaliação/nota.',
                ),
              )
              .finally(() => setBusy(false))
          }}
        >
          {busy ? 'A guardar...' : 'Guardar'}
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  )
}

const dayBlockOrder = ['morning', 'afternoon', 'evening', 'night', 'unscheduled'] as const
type DayBlock = (typeof dayBlockOrder)[number]

const dayBlockLabels: Record<DayBlock, string> = {
  morning: 'Manhã',
  afternoon: 'Tarde',
  evening: 'Fim de tarde',
  night: 'Noite',
  unscheduled: 'Sem hora definida',
}

function getDayBlock(startTime: string | null): DayBlock {
  if (!startTime) return 'unscheduled'
  const [hourText] = startTime.split(':')
  const hour = Number(hourText)
  if (!Number.isFinite(hour)) return 'unscheduled'
  if (hour < 12) return 'morning'
  if (hour < 18) return 'afternoon'
  if (hour < 21) return 'evening'
  return 'night'
}

function toSearchTerms(value: string) {
  return value
    .toLocaleLowerCase('pt-PT')
    .trim()
    .split(/\s+/)
    .filter((term) => term.length > 0)
}

function matchesAllTerms(searchable: string, terms: ReadonlyArray<string>) {
  return terms.every((term) => searchable.includes(term))
}

function isActivityVisible(activity: TripFileV1['activities'][number]) {
  return !((activity as TrashAwareActivity).deletedAt)
}

function openNavigation(
  from: string,
  to: string,
  mode: 'driving' | 'transit' | 'walking',
) {
  const origin = from.trim()
  const destination = to.trim()
  if (!origin && !destination) {
    window.open('https://www.google.com/maps', '_blank')
    return
  }

  if (!origin || !destination) {
    const query = encodeURIComponent(destination || origin)
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank')
    return
  }

  const originQuery = encodeURIComponent(origin)
  const destinationQuery = encodeURIComponent(destination)
  window.open(
    `https://www.google.com/maps/dir/?api=1&origin=${originQuery}&destination=${destinationQuery}&travelmode=${mode}`,
    '_blank',
  )
}

function transferModeToMapsMode(
  mode: TripFileV1['transfers'][number]['mode'],
): 'driving' | 'transit' | 'walking' {
  if (mode === 'car') return 'driving'
  if (mode === 'walk') return 'walking'
  return 'transit'
}

function openWalkingRouteNavigation(route: TripFileV1['walkingRoutes'][number]) {
  const orderedStops = route.stops.slice().sort((a, b) => a.order - b.order)
  if (orderedStops.length === 0) {
    window.open('https://www.google.com/maps', '_blank')
    return
  }

  if (orderedStops.length === 1) {
    const query = encodeURIComponent(stopToQuery(orderedStops[0]))
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank')
    return
  }

  const first = orderedStops[0]
  const last = orderedStops[orderedStops.length - 1]
  if (!first || !last) {
    window.open('https://www.google.com/maps', '_blank')
    return
  }

  const origin = encodeURIComponent(stopToQuery(first))
  const destination = encodeURIComponent(stopToQuery(last))
  const intermediate = orderedStops.slice(1, -1).map((stop) => stopToQuery(stop))
  const waypoints = intermediate.length > 0 ? `&waypoints=${encodeURIComponent(intermediate.join('|'))}` : ''
  window.open(
    `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=walking${waypoints}`,
    '_blank',
  )
}

function stopToQuery(stop: TripFileV1['walkingRoutes'][number]['stops'][number]) {
  if (stop.lat !== null && stop.lng !== null) return `${stop.lat},${stop.lng}`
  return stop.name
}

function daysUntil(fromIsoDate: string, toIsoDate: string) {
  const from = new Date(`${fromIsoDate}T00:00:00Z`).getTime()
  const to = new Date(`${toIsoDate}T00:00:00Z`).getTime()
  return Math.floor((to - from) / (1000 * 60 * 60 * 24))
}
