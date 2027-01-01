import { useState, type FormEvent } from 'react'
import {
  expenseCategoryLabels,
  financialTypeLabels,
  itineraryStateLabels,
  itineraryTypeLabels,
  paymentStatusLabels,
  taskPriorityLabels,
  taskStateLabels,
  tripStatusLabels,
} from '../config/labels.ts'
import {
  expenseCategories,
  financialTypes,
  itineraryStates,
  itineraryTypes,
  paymentStatuses,
  taskPriorities,
  taskStates,
  tripStatuses,
  type FinancialRecord,
  type ItineraryItem,
  type PlanningTask,
  type Trip,
} from '../domain/types.ts'
import { Field, FormActions, inputClass, Modal } from './components.tsx'

interface FormProps<T> {
  value: T
  title: string
  onClose: () => void
  onSave: (value: T) => Promise<void>
}

function useFormSave<T>(initial: T, onSave: (value: T) => Promise<void>, onClose: () => void) {
  const [value, setValue] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave(value)
      onClose()
    } catch (saveError) {
      console.error(saveError)
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível guardar.')
    } finally {
      setBusy(false)
    }
  }

  return { value, setValue, busy, error, submit }
}

function ErrorMessage({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </p>
  ) : null
}

export function TripForm({ value: initial, title, onClose, onSave }: FormProps<Trip>) {
  const { value, setValue, busy, error, submit } = useFormSave(initial, onSave, onClose)
  const update = <K extends keyof Trip>(key: K, next: Trip[K]) =>
    setValue((current) => ({ ...current, [key]: next }))

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome da viagem" full>
            <input className={inputClass} required value={value.name} onChange={(e) => update('name', e.target.value)} />
          </Field>
          <Field label="Destino / resumo" full>
            <input className={inputClass} placeholder="Ex.: Lisboa → Ásia" value={value.destination_summary} onChange={(e) => update('destination_summary', e.target.value)} />
          </Field>
          <Field label="Data de início">
            <input className={inputClass} required type="date" value={value.start_date} onChange={(e) => update('start_date', e.target.value)} />
          </Field>
          <Field label="Data de fim">
            <input className={inputClass} required min={value.start_date} type="date" value={value.end_date} onChange={(e) => update('end_date', e.target.value)} />
          </Field>
          <Field label="Participantes">
            <input className={inputClass} value={value.participants} onChange={(e) => update('participants', e.target.value)} />
          </Field>
          <Field label="Estado">
            <select className={inputClass} value={value.status} onChange={(e) => update('status', e.target.value as Trip['status'])}>
              {tripStatuses.map((state) => <option key={state} value={state}>{tripStatusLabels[state]}</option>)}
            </select>
          </Field>
          <Field label="Orçamento-alvo">
            <input className={inputClass} min="0" step="0.01" type="number" value={value.target_budget || ''} onChange={(e) => update('target_budget', Number(e.target.value))} />
          </Field>
          <Field label="Moeda">
            <input className={inputClass} maxLength={3} value={value.currency} onChange={(e) => update('currency', e.target.value.toUpperCase())} />
          </Field>
          <Field label="Notas" full>
            <textarea className={inputClass} rows={4} value={value.notes} onChange={(e) => update('notes', e.target.value)} />
          </Field>
        </div>
        <div className="mt-4"><ErrorMessage message={error} /></div>
        <FormActions onCancel={onClose} busy={busy} />
      </form>
    </Modal>
  )
}

export function ItineraryForm({
  value: initial,
  title,
  onClose,
  onSave,
}: FormProps<ItineraryItem>) {
  const { value, setValue, busy, error, submit } = useFormSave(initial, onSave, onClose)
  const update = <K extends keyof ItineraryItem>(key: K, next: ItineraryItem[K]) =>
    setValue((current) => ({ ...current, [key]: next }))

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Título" full>
            <input className={inputClass} required value={value.title} onChange={(e) => update('title', e.target.value)} />
          </Field>
          <Field label="Tipo">
            <select className={inputClass} value={value.type} onChange={(e) => update('type', e.target.value as ItineraryItem['type'])}>
              {itineraryTypes.map((type) => <option key={type} value={type}>{itineraryTypeLabels[type]}</option>)}
            </select>
          </Field>
          <Field label="Estado">
            <select className={inputClass} value={value.state} onChange={(e) => update('state', e.target.value as ItineraryItem['state'])}>
              {itineraryStates.map((state) => <option key={state} value={state}>{itineraryStateLabels[state]}</option>)}
            </select>
          </Field>
          <Field label="Data / início">
            <input className={inputClass} required type="date" value={value.start_date} onChange={(e) => update('start_date', e.target.value)} />
          </Field>
          <Field label="Data de fim">
            <input className={inputClass} min={value.start_date} type="date" value={value.end_date ?? ''} onChange={(e) => update('end_date', e.target.value || null)} />
          </Field>
          <Field label="Hora de início">
            <input className={inputClass} type="time" value={value.start_time ?? ''} onChange={(e) => update('start_time', e.target.value || null)} />
          </Field>
          <Field label="Hora de fim">
            <input className={inputClass} type="time" value={value.end_time ?? ''} onChange={(e) => update('end_time', e.target.value || null)} />
          </Field>
          <Field label="Local">
            <input className={inputClass} value={value.location} onChange={(e) => update('location', e.target.value)} />
          </Field>
          <Field label="Origem">
            <input className={inputClass} value={value.origin} onChange={(e) => update('origin', e.target.value)} />
          </Field>
          <Field label="Destino">
            <input className={inputClass} value={value.destination} onChange={(e) => update('destination', e.target.value)} />
          </Field>
          <Field label="Fornecedor / alojamento">
            <input className={inputClass} value={value.provider} onChange={(e) => update('provider', e.target.value)} />
          </Field>
          <Field label="Referência da reserva">
            <input className={inputClass} value={value.booking_reference} onChange={(e) => update('booking_reference', e.target.value)} />
          </Field>
          <Field label="Duração (minutos)">
            <input className={inputClass} min="0" type="number" value={value.duration_minutes ?? ''} onChange={(e) => update('duration_minutes', e.target.value ? Number(e.target.value) : null)} />
          </Field>
          <Field label="Alertar / confirmar até">
            <input className={inputClass} type="date" value={value.reminder_date ?? ''} onChange={(e) => update('reminder_date', e.target.value || null)} />
          </Field>
          <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-700 sm:col-span-2">
            <input type="checkbox" checked={value.required} onChange={(e) => update('required', e.target.checked)} />
            Item obrigatório
          </label>
          <Field label="Notas" full>
            <textarea className={inputClass} rows={4} value={value.notes} onChange={(e) => update('notes', e.target.value)} />
          </Field>
        </div>
        <div className="mt-4"><ErrorMessage message={error} /></div>
        <FormActions onCancel={onClose} busy={busy} />
      </form>
    </Modal>
  )
}

export function FinancialForm({
  value: initial,
  title,
  onClose,
  onSave,
  items,
}: FormProps<FinancialRecord> & { items: ItineraryItem[] }) {
  const { value, setValue, busy, error, submit } = useFormSave(initial, onSave, onClose)
  const update = <K extends keyof FinancialRecord>(key: K, next: FinancialRecord[K]) =>
    setValue((current) => ({ ...current, [key]: next }))

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Descrição" full>
            <input className={inputClass} required value={value.description} onChange={(e) => update('description', e.target.value)} />
          </Field>
          <Field label="Valor">
            <input className={inputClass} required min="0" step="0.01" type="number" value={value.amount || ''} onChange={(e) => update('amount', Number(e.target.value))} />
          </Field>
          <Field label="Moeda">
            <input className={inputClass} maxLength={3} required value={value.currency} onChange={(e) => update('currency', e.target.value.toUpperCase())} />
          </Field>
          <Field label="Categoria">
            <select className={inputClass} value={value.category} onChange={(e) => update('category', e.target.value as FinancialRecord['category'])}>
              {expenseCategories.map((category) => <option key={category} value={category}>{expenseCategoryLabels[category]}</option>)}
            </select>
          </Field>
          <Field label="Natureza">
            <select className={inputClass} value={value.record_type} onChange={(e) => update('record_type', e.target.value as FinancialRecord['record_type'])}>
              {financialTypes.map((type) => <option key={type} value={type}>{financialTypeLabels[type]}</option>)}
            </select>
          </Field>
          <Field label="Situação">
            <select className={inputClass} value={value.payment_status} onChange={(e) => update('payment_status', e.target.value as FinancialRecord['payment_status'])}>
              {paymentStatuses.map((status) => <option key={status} value={status}>{paymentStatusLabels[status]}</option>)}
            </select>
          </Field>
          <Field label="Data">
            <input className={inputClass} required type="date" value={value.occurred_at} onChange={(e) => update('occurred_at', e.target.value)} />
          </Field>
          <Field label="Pago por">
            <input className={inputClass} value={value.paid_by} onChange={(e) => update('paid_by', e.target.value)} />
          </Field>
          <Field label="Ligado ao roteiro" full>
            <select className={inputClass} value={value.itinerary_item_id ?? ''} onChange={(e) => update('itinerary_item_id', e.target.value || null)}>
              <option value="">Sem ligação</option>
              {items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </Field>
          <Field label="Notas" full>
            <textarea className={inputClass} rows={3} value={value.notes} onChange={(e) => update('notes', e.target.value)} />
          </Field>
        </div>
        <div className="mt-4"><ErrorMessage message={error} /></div>
        <FormActions onCancel={onClose} busy={busy} />
      </form>
    </Modal>
  )
}

export function TaskForm({
  value: initial,
  title,
  onClose,
  onSave,
  items,
}: FormProps<PlanningTask> & { items: ItineraryItem[] }) {
  const { value, setValue, busy, error, submit } = useFormSave(initial, onSave, onClose)
  const update = <K extends keyof PlanningTask>(key: K, next: PlanningTask[K]) =>
    setValue((current) => ({ ...current, [key]: next }))

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tarefa" full>
            <input className={inputClass} required value={value.title} onChange={(e) => update('title', e.target.value)} />
          </Field>
          <Field label="Data-limite">
            <input className={inputClass} type="date" value={value.due_date ?? ''} onChange={(e) => update('due_date', e.target.value || null)} />
          </Field>
          <Field label="Categoria">
            <input className={inputClass} value={value.category} onChange={(e) => update('category', e.target.value)} />
          </Field>
          <Field label="Prioridade">
            <select className={inputClass} value={value.priority} onChange={(e) => update('priority', e.target.value as PlanningTask['priority'])}>
              {taskPriorities.map((priority) => <option key={priority} value={priority}>{taskPriorityLabels[priority]}</option>)}
            </select>
          </Field>
          <Field label="Estado">
            <select className={inputClass} value={value.state} onChange={(e) => update('state', e.target.value as PlanningTask['state'])}>
              {taskStates.map((state) => <option key={state} value={state}>{taskStateLabels[state]}</option>)}
            </select>
          </Field>
          <Field label="Ligada ao roteiro" full>
            <select className={inputClass} value={value.itinerary_item_id ?? ''} onChange={(e) => update('itinerary_item_id', e.target.value || null)}>
              <option value="">Sem ligação</option>
              {items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </Field>
          <Field label="Notas" full>
            <textarea className={inputClass} rows={3} value={value.notes} onChange={(e) => update('notes', e.target.value)} />
          </Field>
        </div>
        <div className="mt-4"><ErrorMessage message={error} /></div>
        <FormActions onCancel={onClose} busy={busy} />
      </form>
    </Modal>
  )
}
