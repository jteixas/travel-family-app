import type {
  FinancialRecord,
  ItineraryItem,
  PlanningTask,
  Trip,
} from './types.ts'
import { createUuid } from '../utils/createUuid.ts'

function metadata() {
  return {
    id: createUuid(),
    updated_at: new Date().toISOString(),
    deleted_at: null,
  }
}

export function createTrip(): Trip {
  return {
    ...metadata(),
    name: '',
    destination_summary: '',
    start_date: '',
    end_date: '',
    participants: '2 adultos',
    currency: 'EUR',
    target_budget: 0,
    notes: '',
    status: 'planned',
  }
}

export function createItineraryItem(tripId: string, sortOrder: number): ItineraryItem {
  return {
    ...metadata(),
    trip_id: tripId,
    start_date: '',
    end_date: null,
    start_time: null,
    end_time: null,
    type: 'activity',
    title: '',
    location: '',
    origin: '',
    destination: '',
    provider: '',
    booking_reference: '',
    state: 'idea',
    required: true,
    duration_minutes: null,
    reminder_date: null,
    notes: '',
    sort_order: sortOrder,
  }
}

export function createFinancialRecord(tripId: string, currency: string): FinancialRecord {
  return {
    ...metadata(),
    trip_id: tripId,
    itinerary_item_id: null,
    description: '',
    category: 'other',
    amount: 0,
    currency,
    record_type: 'estimated',
    payment_status: 'unpaid',
    occurred_at: '',
    paid_by: '',
    notes: '',
  }
}

export function createPlanningTask(tripId: string): PlanningTask {
  return {
    ...metadata(),
    trip_id: tripId,
    itinerary_item_id: null,
    title: '',
    due_date: null,
    category: 'Planeamento',
    priority: 'medium',
    state: 'todo',
    notes: '',
  }
}
