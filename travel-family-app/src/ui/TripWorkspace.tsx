import { useState } from 'react'
import {
  expenseCategoryLabels,
  financialTypeLabels,
  itineraryStateLabels,
  itineraryTypeLabels,
  paymentStatusLabels,
  taskPriorityLabels,
  taskStateLabels,
} from '../config/labels.ts'
import {
  createFinancialRecord,
  createItineraryItem,
  createPlanningTask,
} from '../domain/factories.ts'
import type {
  FinancialRecord,
  ItineraryItem,
  PlanningTask,
  Trip,
} from '../domain/types.ts'
import { repository } from '../storage/repository.ts'
import { Button, EmptyState } from './components.tsx'
import { FinancialForm, ItineraryForm, TaskForm } from './forms.tsx'
import { useLocalQuery } from './hooks.ts'
import { classNames, formatDate, formatDateRange, formatMoney } from './utils.ts'

type Tab = 'overview' | 'agenda' | 'finances' | 'planning'
interface WorkspaceData {
  items: ItineraryItem[]
  finances: FinancialRecord[]
  tasks: PlanningTask[]
}
type Editor =
  | { type: 'itinerary'; value: ItineraryItem }
  | { type: 'financial'; value: FinancialRecord }
  | { type: 'task'; value: PlanningTask }
  | null

export function TripWorkspace({
  trip,
  onBack,
  onEditTrip,
  onDeleteTrip,
}: {
  trip: Trip
  onBack: () => void
  onEditTrip: () => void
  onDeleteTrip: () => void
}) {
  const [tab, setTab] = useState<Tab>('overview')
  const [editor, setEditor] = useState<Editor>(null)
  const data = useLocalQuery<WorkspaceData>(
    `workspace:${trip.id}`,
    async () => {
      const [items, finances, tasks] = await Promise.all([
        repository.getItinerary(trip.id),
        repository.getFinancialRecords(trip.id),
        repository.getPlanningTasks(trip.id),
      ])
      return { items, finances, tasks }
    },
    { items: [], finances: [], tasks: [] },
  )

  const estimated = data.finances
    .filter((record) => record.record_type === 'estimated')
    .reduce((total, record) => total + record.amount, 0)
  const actual = data.finances
    .filter((record) => record.record_type === 'actual')
    .reduce((total, record) => total + record.amount, 0)
  const paid = data.finances
    .filter((record) => record.record_type === 'actual' && record.payment_status === 'paid')
    .reduce((total, record) => total + record.amount, 0)
  const pendingTasks = data.tasks.filter((task) => task.state === 'todo').length
  const booked = data.items.filter((item) => item.state === 'booked').length

  function newItem() {
    setEditor({
      type: 'itinerary',
      value: createItineraryItem(trip.id, data.items.length),
    })
  }

  function newFinancial() {
    setEditor({ type: 'financial', value: createFinancialRecord(trip.id, trip.currency) })
  }

  function newTask() {
    setEditor({ type: 'task', value: createPlanningTask(trip.id) })
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <button type="button" onClick={onBack} className="mb-5 text-sm font-semibold text-slate-500 hover:text-teal-700">
        ← Todas as viagens
      </button>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-teal-700">{formatDateRange(trip.start_date, trip.end_date)}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{trip.name}</h1>
          <p className="mt-2 text-sm text-slate-500">{trip.destination_summary || 'Destino por definir'} · {trip.participants}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onEditTrip}>Editar viagem</Button>
          <Button variant="danger" onClick={onDeleteTrip}>Apagar</Button>
        </div>
      </div>

      <nav className="mt-8 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Secções da viagem">
        {([
          ['overview', 'Resumo'],
          ['agenda', 'Agenda'],
          ['finances', 'Finanças'],
          ['planning', 'Planeamento'],
        ] as Array<[Tab, string]>).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={classNames(
              'min-w-fit flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition',
              tab === key ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50',
            )}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-6">
        {tab === 'overview' && (
          <Overview
            trip={trip}
            estimated={estimated}
            actual={actual}
            paid={paid}
            pendingTasks={pendingTasks}
            booked={booked}
            items={data.items}
            onNavigate={setTab}
          />
        )}
        {tab === 'agenda' && <Agenda items={data.items} onAdd={newItem} onEdit={(value) => setEditor({ type: 'itinerary', value })} />}
        {tab === 'finances' && (
          <Finances
            records={data.finances}
            trip={trip}
            onAdd={newFinancial}
            onEdit={(value) => setEditor({ type: 'financial', value })}
          />
        )}
        {tab === 'planning' && (
          <Planning
            tasks={data.tasks}
            onAdd={newTask}
            onEdit={(value) => setEditor({ type: 'task', value })}
          />
        )}
      </div>

      {editor?.type === 'itinerary' && (
        <ItineraryForm
          title={editor.value.title ? 'Editar item da agenda' : 'Novo item da agenda'}
          value={editor.value}
          onClose={() => setEditor(null)}
          onSave={async (value) => {
            await repository.saveItineraryItem(value)
          }}
        />
      )}
      {editor?.type === 'financial' && (
        <FinancialForm
          title={editor.value.description ? 'Editar valor' : 'Novo valor financeiro'}
          value={editor.value}
          onClose={() => setEditor(null)}
          onSave={async (value) => {
            await repository.saveFinancialRecord(value)
          }}
          items={data.items}
        />
      )}
      {editor?.type === 'task' && (
        <TaskForm
          title={editor.value.title ? 'Editar tarefa' : 'Nova tarefa'}
          value={editor.value}
          onClose={() => setEditor(null)}
          onSave={async (value) => {
            await repository.savePlanningTask(value)
          }}
          items={data.items}
        />
      )}
    </main>
  )
}

function Overview({
  trip,
  estimated,
  actual,
  paid,
  pendingTasks,
  booked,
  items,
  onNavigate,
}: {
  trip: Trip
  estimated: number
  actual: number
  paid: number
  pendingTasks: number
  booked: number
  items: ItineraryItem[]
  onNavigate: (tab: Tab) => void
}) {
  const nextItems = [...items]
    .filter((item) => item.state !== 'completed' && item.state !== 'cancelled')
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .slice(0, 4)

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Orçamento" value={formatMoney(trip.target_budget, trip.currency)} detail={`Estimado: ${formatMoney(estimated, trip.currency)}`} />
        <Metric label="Gastos reais" value={formatMoney(actual, trip.currency)} detail={`${formatMoney(paid, trip.currency)} pagos`} />
        <Metric label="Saldo" value={formatMoney(trip.target_budget - actual, trip.currency)} detail="Face ao orçamento-alvo" />
        <Metric label="A preparar" value={String(pendingTasks)} detail={`${booked} itens reservados`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Próximos itens</h2>
            <button type="button" onClick={() => onNavigate('agenda')} className="text-sm font-semibold text-teal-700">Ver agenda</button>
          </div>
          {nextItems.length ? (
            <div className="space-y-1">
              {nextItems.map((item) => (
                <div key={item.id} className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-slate-50">
                  <div className="w-12 shrink-0 text-center">
                    <p className="text-xs font-bold uppercase text-slate-400">{formatDate(item.start_date, { month: 'short' })}</p>
                    <p className="text-xl font-bold text-slate-800">{formatDate(item.start_date, { day: '2-digit' })}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-800">{item.title}</p>
                    <p className="truncate text-sm text-slate-500">{item.location || item.destination || itineraryTypeLabels[item.type]}</p>
                  </div>
                  <StatusPill label={itineraryStateLabels[item.state]} state={item.state} />
                </div>
              ))}
            </div>
          ) : <p className="py-8 text-center text-sm text-slate-500">Ainda não existem itens na agenda.</p>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-gradient-to-br from-teal-700 to-cyan-900 p-5 text-white shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-100">Notas da viagem</p>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-teal-50">{trip.notes || 'Adicione decisões, preferências, contactos ou detalhes que não cabem no roteiro.'}</p>
        </section>
      </div>
    </div>
  )
}

function Agenda({
  items,
  onAdd,
  onEdit,
}: {
  items: ItineraryItem[]
  onAdd: () => void
  onEdit: (item: ItineraryItem) => void
}) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'booked'>('all')
  const visible = items.filter((item) => filter === 'all' || item.state === filter)
  const grouped = visible.reduce<Record<string, ItineraryItem[]>>((groups, item) => {
    groups[item.start_date] = [...(groups[item.start_date] ?? []), item]
    return groups
  }, {})

  return (
    <SectionShell
      title="Agenda"
      description="Voos, alojamentos, transportes, atividades e momentos livres."
      onAdd={onAdd}
      filters={(
        <div className="flex rounded-xl bg-slate-100 p-1">
          {([
            ['all', 'Todos'],
            ['pending', 'Pendentes'],
            ['booked', 'Reservados'],
          ] as const).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setFilter(key)} className={classNames('rounded-lg px-3 py-1.5 text-xs font-semibold', filter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>{label}</button>
          ))}
        </div>
      )}
    >
      {visible.length === 0 ? (
        <EmptyState title="Agenda sem itens" description="Adicione o primeiro voo, alojamento, transporte ou atividade." action={<Button onClick={onAdd}>Adicionar item</Button>} />
      ) : (
        <div className="space-y-7">
          {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([date, dayItems]) => (
            <section key={date}>
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">{formatDate(date, { weekday: 'long', day: '2-digit', month: 'long' })}</h3>
              <div className="space-y-2">
                {dayItems.map((item) => (
                  <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex gap-3">
                      <button type="button" onClick={() => onEdit(item)} className="flex min-w-0 flex-1 gap-3 text-left">
                        <div className="min-w-14 text-sm font-bold text-teal-700">{item.start_time || '--:--'}</div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold uppercase text-slate-400">{itineraryTypeLabels[item.type]}</span>
                            {!item.required && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700">Opcional</span>}
                          </div>
                          <h4 className="mt-1 font-bold text-slate-900">{item.title}</h4>
                          {(item.origin || item.destination || item.location) && <p className="mt-1 text-sm text-slate-500">{[item.origin, item.destination, item.location].filter(Boolean).join(' · ')}</p>}
                          {item.provider && <p className="mt-1 text-xs text-slate-500">{item.provider}{item.booking_reference ? ` · Ref. ${item.booking_reference}` : ''}</p>}
                          {item.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.notes}</p>}
                        </div>
                      </button>
                      <div className="flex flex-col items-end gap-2">
                        <StatusPill label={itineraryStateLabels[item.state]} state={item.state} />
                        <DeleteButton onDelete={() => repository.deleteItineraryItem(item.id)} />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </SectionShell>
  )
}

function Finances({
  records,
  trip,
  onAdd,
  onEdit,
}: {
  records: FinancialRecord[]
  trip: Trip
  onAdd: () => void
  onEdit: (record: FinancialRecord) => void
}) {
  return (
    <SectionShell title="Finanças" description="Acompanhe estimativas, compromissos e pagamentos reais." onAdd={onAdd}>
      {records.length === 0 ? (
        <EmptyState title="Sem valores registados" description="Adicione uma estimativa ou um gasto real para começar a acompanhar o orçamento." action={<Button onClick={onAdd}>Adicionar valor</Button>} />
      ) : (
        <div className="space-y-2">
          {[...records].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)).map((record) => (
            <article key={record.id} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <button type="button" onClick={() => onEdit(record)} className="min-w-0 flex-1 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase text-slate-400">{expenseCategoryLabels[record.category]}</span>
                  <StatusPill label={financialTypeLabels[record.record_type]} state={record.record_type} />
                </div>
                <h3 className="mt-1 font-semibold text-slate-900">{record.description}</h3>
                <p className="mt-1 text-xs text-slate-500">{formatDate(record.occurred_at, { day: '2-digit', month: 'short', year: 'numeric' })}{record.paid_by ? ` · ${record.paid_by}` : ''}</p>
              </button>
              <div className="text-right">
                <p className="font-bold text-slate-900">{formatMoney(record.amount, record.currency || trip.currency)}</p>
                <p className="text-xs text-slate-500">{paymentStatusLabels[record.payment_status]}</p>
                <div className="mt-2"><DeleteButton onDelete={() => repository.deleteFinancialRecord(record.id)} /></div>
              </div>
            </article>
          ))}
        </div>
      )}
    </SectionShell>
  )
}

function Planning({
  tasks,
  onAdd,
  onEdit,
}: {
  tasks: PlanningTask[]
  onAdd: () => void
  onEdit: (task: PlanningTask) => void
}) {
  const ordered = [...tasks].sort((a, b) => {
    if (a.state !== 'todo' && b.state === 'todo') return 1
    if (a.state === 'todo' && b.state !== 'todo') return -1
    return (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999')
  })

  return (
    <SectionShell title="Planeamento" description="Checklist de pesquisas, reservas, confirmações e documentos." onAdd={onAdd}>
      {ordered.length === 0 ? (
        <EmptyState title="Nada por confirmar" description="Crie tarefas com prazo, prioridade e ligação ao roteiro quando necessário." action={<Button onClick={onAdd}>Adicionar tarefa</Button>} />
      ) : (
        <div className="space-y-2">
          {ordered.map((task) => (
            <article key={task.id} className={classNames('flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-sm', task.state === 'done' ? 'border-slate-100 opacity-70' : 'border-slate-200')}>
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 rounded accent-teal-700"
                aria-label={`Concluir ${task.title}`}
                checked={task.state === 'done'}
                onChange={(event) => void repository.savePlanningTask({ ...task, state: event.target.checked ? 'done' : 'todo' })}
              />
              <button type="button" onClick={() => onEdit(task)} className="min-w-0 flex-1 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase text-slate-400">{task.category}</span>
                  <StatusPill label={taskPriorityLabels[task.priority]} state={task.priority} />
                  <span className="text-xs text-slate-400">{taskStateLabels[task.state]}</span>
                </div>
                <h3 className={classNames('mt-1 font-semibold text-slate-900', task.state === 'done' && 'line-through')}>{task.title}</h3>
                {task.due_date && <p className="mt-1 text-xs text-slate-500">Até {formatDate(task.due_date, { day: '2-digit', month: 'long', year: 'numeric' })}</p>}
                {task.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{task.notes}</p>}
              </button>
              <DeleteButton onDelete={() => repository.deletePlanningTask(task.id)} />
            </article>
          ))}
        </div>
      )}
    </SectionShell>
  )
}

function SectionShell({
  title,
  description,
  onAdd,
  filters,
  children,
}: {
  title: string
  description: string
  onAdd: () => void
  filters?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section>
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-bold text-slate-950">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filters}
          <Button onClick={onAdd}>+ Adicionar</Button>
        </div>
      </div>
      {children}
    </section>
  )
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-950">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  )
}

function StatusPill({ label, state }: { label: string; state: string }) {
  const style =
    state === 'booked' || state === 'done' || state === 'paid'
      ? 'bg-emerald-50 text-emerald-700'
      : state === 'cancelled' || state === 'not_applicable'
        ? 'bg-slate-100 text-slate-500'
        : state === 'pending' || state === 'high'
          ? 'bg-amber-50 text-amber-800'
          : state === 'estimated' || state === 'idea'
            ? 'bg-violet-50 text-violet-700'
            : 'bg-sky-50 text-sky-700'
  return <span className={classNames('inline-flex rounded-full px-2 py-0.5 text-xs font-semibold', style)}>{label}</span>
}

function DeleteButton({ onDelete }: { onDelete: () => Promise<void> }) {
  return (
    <button
      type="button"
      className="text-xs font-semibold text-slate-400 hover:text-red-600"
      onClick={() => {
        if (window.confirm('Apagar este registo?')) void onDelete()
      }}
    >
      Apagar
    </button>
  )
}
