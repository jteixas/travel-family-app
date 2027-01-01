import {
  expenseCategories,
  financialTypes,
  itineraryStates,
  itineraryTypes,
  paymentStatuses,
  taskPriorities,
  taskStates,
  tripStatuses,
} from './types.ts'
import type {
  FinancialRecord,
  ItineraryItem,
  PlanningTask,
  SyncEntity,
  SyncEntityType,
  Trip,
} from './types.ts'

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Registo remoto inválido: esperado um objeto.')
  }

  return value as Record<string, unknown>
}

function string(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Registo remoto inválido: "${field}" deve ser texto.`)
  }

  return value
}

function number(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Registo remoto inválido: "${field}" deve ser numérico.`)
  }

  return value
}

function boolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Registo remoto inválido: "${field}" deve ser booleano.`)
  }

  return value
}

function nullableString(value: unknown, field: string): string | null {
  if (value === null) return null
  return string(value, field)
}

function member<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new Error(`Registo remoto inválido: "${field}" contém um estado desconhecido.`)
  }

  return value as T
}

function metadata(value: Record<string, unknown>) {
  return {
    id: string(value.id, 'id'),
    updated_at: timestamp(value.updated_at, 'updated_at'),
    deleted_at: nullableTimestamp(value.deleted_at, 'deleted_at'),
  }
}

function timestamp(value: unknown, field: string) {
  const parsed = new Date(string(value, field))
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Registo remoto inválido: "${field}" não é um timestamp válido.`)
  }
  return parsed.toISOString()
}

function nullableTimestamp(value: unknown, field: string) {
  return value === null ? null : timestamp(value, field)
}

function parseTrip(raw: unknown): Trip {
  const value = object(raw)
  return {
    ...metadata(value),
    name: string(value.name, 'name'),
    destination_summary: string(value.destination_summary, 'destination_summary'),
    start_date: string(value.start_date, 'start_date'),
    end_date: string(value.end_date, 'end_date'),
    participants: string(value.participants, 'participants'),
    currency: string(value.currency, 'currency'),
    target_budget: number(value.target_budget, 'target_budget'),
    notes: string(value.notes, 'notes'),
    status: member(value.status, tripStatuses, 'status'),
  }
}

function parseItineraryItem(raw: unknown): ItineraryItem {
  const value = object(raw)
  return {
    ...metadata(value),
    trip_id: string(value.trip_id, 'trip_id'),
    start_date: string(value.start_date, 'start_date'),
    end_date: nullableString(value.end_date, 'end_date'),
    start_time: nullableString(value.start_time, 'start_time'),
    end_time: nullableString(value.end_time, 'end_time'),
    type: member(value.type, itineraryTypes, 'type'),
    title: string(value.title, 'title'),
    location: string(value.location, 'location'),
    origin: string(value.origin, 'origin'),
    destination: string(value.destination, 'destination'),
    provider: string(value.provider, 'provider'),
    booking_reference: string(value.booking_reference, 'booking_reference'),
    state: member(value.state, itineraryStates, 'state'),
    required: boolean(value.required, 'required'),
    duration_minutes:
      value.duration_minutes === null
        ? null
        : number(value.duration_minutes, 'duration_minutes'),
    reminder_date: nullableString(value.reminder_date, 'reminder_date'),
    notes: string(value.notes, 'notes'),
    sort_order: number(value.sort_order, 'sort_order'),
  }
}

function parseFinancialRecord(raw: unknown): FinancialRecord {
  const value = object(raw)
  return {
    ...metadata(value),
    trip_id: string(value.trip_id, 'trip_id'),
    itinerary_item_id: nullableString(value.itinerary_item_id, 'itinerary_item_id'),
    description: string(value.description, 'description'),
    category: member(value.category, expenseCategories, 'category'),
    amount: number(value.amount, 'amount'),
    currency: string(value.currency, 'currency'),
    record_type: member(value.record_type, financialTypes, 'record_type'),
    payment_status: member(value.payment_status, paymentStatuses, 'payment_status'),
    occurred_at: string(value.occurred_at, 'occurred_at'),
    paid_by: string(value.paid_by, 'paid_by'),
    notes: string(value.notes, 'notes'),
  }
}

function parsePlanningTask(raw: unknown): PlanningTask {
  const value = object(raw)
  return {
    ...metadata(value),
    trip_id: string(value.trip_id, 'trip_id'),
    itinerary_item_id: nullableString(value.itinerary_item_id, 'itinerary_item_id'),
    title: string(value.title, 'title'),
    due_date: nullableString(value.due_date, 'due_date'),
    category: string(value.category, 'category'),
    priority: member(value.priority, taskPriorities, 'priority'),
    state: member(value.state, taskStates, 'state'),
    notes: string(value.notes, 'notes'),
  }
}

export function parseSyncEntity(entityType: SyncEntityType, raw: unknown): SyncEntity {
  switch (entityType) {
    case 'trips':
      return parseTrip(raw)
    case 'itinerary_items':
      return parseItineraryItem(raw)
    case 'financial_records':
      return parseFinancialRecord(raw)
    case 'planning_tasks':
      return parsePlanningTask(raw)
  }
}
