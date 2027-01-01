export const tripStatuses = ['planned', 'in_progress', 'completed', 'cancelled'] as const
export const itineraryTypes = [
  'flight',
  'transport',
  'accommodation',
  'activity',
  'meal',
  'free_day',
  'other',
] as const
export const itineraryStates = ['idea', 'pending', 'booked', 'completed', 'cancelled'] as const
export const expenseCategories = [
  'flights',
  'transport',
  'accommodation',
  'food',
  'activities',
  'insurance',
  'shopping',
  'other',
] as const
export const financialTypes = ['estimated', 'actual'] as const
export const paymentStatuses = ['unpaid', 'paid'] as const
export const taskPriorities = ['low', 'medium', 'high'] as const
export const taskStates = ['todo', 'done', 'not_applicable'] as const

export type TripStatus = (typeof tripStatuses)[number]
export type ItineraryType = (typeof itineraryTypes)[number]
export type ItineraryState = (typeof itineraryStates)[number]
export type ExpenseCategory = (typeof expenseCategories)[number]
export type FinancialType = (typeof financialTypes)[number]
export type PaymentStatus = (typeof paymentStatuses)[number]
export type TaskPriority = (typeof taskPriorities)[number]
export type TaskState = (typeof taskStates)[number]

export interface SyncMetadata {
  id: string
  updated_at: string
  deleted_at: string | null
}

export interface Trip extends SyncMetadata {
  name: string
  destination_summary: string
  start_date: string
  end_date: string
  participants: string
  currency: string
  target_budget: number
  notes: string
  status: TripStatus
}

export interface ItineraryItem extends SyncMetadata {
  trip_id: string
  start_date: string
  end_date: string | null
  start_time: string | null
  end_time: string | null
  type: ItineraryType
  title: string
  location: string
  origin: string
  destination: string
  provider: string
  booking_reference: string
  state: ItineraryState
  required: boolean
  duration_minutes: number | null
  reminder_date: string | null
  notes: string
  sort_order: number
}

export interface FinancialRecord extends SyncMetadata {
  trip_id: string
  itinerary_item_id: string | null
  description: string
  category: ExpenseCategory
  amount: number
  currency: string
  record_type: FinancialType
  payment_status: PaymentStatus
  occurred_at: string
  paid_by: string
  notes: string
}

export interface PlanningTask extends SyncMetadata {
  trip_id: string
  itinerary_item_id: string | null
  title: string
  due_date: string | null
  category: string
  priority: TaskPriority
  state: TaskState
  notes: string
}

export type SyncEntityType = 'trips' | 'itinerary_items' | 'financial_records' | 'planning_tasks'
export type SyncEntity = Trip | ItineraryItem | FinancialRecord | PlanningTask

export interface OutboxEntry {
  key: string
  entity_type: SyncEntityType
  record_id: string
  updated_at: string
}

export interface SyncCursor {
  key: SyncEntityType
  last_pulled_at: string
}
