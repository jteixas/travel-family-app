import Dexie, { type EntityTable } from 'dexie'
import type {
  FinancialRecord,
  ItineraryItem,
  OutboxEntry,
  PlanningTask,
  SyncCursor,
  Trip,
} from '../domain/types.ts'

export class TravelDatabase extends Dexie {
  trips!: EntityTable<Trip, 'id'>
  itineraryItems!: EntityTable<ItineraryItem, 'id'>
  financialRecords!: EntityTable<FinancialRecord, 'id'>
  planningTasks!: EntityTable<PlanningTask, 'id'>
  outbox!: EntityTable<OutboxEntry, 'key'>
  syncCursors!: EntityTable<SyncCursor, 'key'>

  constructor(name = 'family-travel-db') {
    super(name)

    this.version(1).stores({
      trips: 'id, status, start_date, updated_at, deleted_at',
      itineraryItems: 'id, trip_id, start_date, updated_at, deleted_at',
      financialRecords: 'id, trip_id, occurred_at, updated_at, deleted_at',
      planningTasks: 'id, trip_id, due_date, state, updated_at, deleted_at',
      outbox: 'key, entity_type, updated_at',
      syncCursors: 'key',
    })
  }
}

export const database = new TravelDatabase()
