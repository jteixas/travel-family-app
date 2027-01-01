import { liveQuery } from 'dexie'
import type { EntityTable } from 'dexie'
import type {
  FinancialRecord,
  ItineraryItem,
  PlanningTask,
  SyncEntity,
  SyncEntityType,
  SyncMetadata,
  Trip,
} from '../domain/types.ts'
import { database, type TravelDatabase } from './database.ts'

const outboxChangeEvent = 'travel:outbox-change'

function notifyOutboxChange() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(outboxChangeEvent))
}

function touch<T extends SyncMetadata>(record: T): T {
  return { ...record, updated_at: new Date().toISOString() }
}

export class TravelRepository {
  private readonly db: TravelDatabase

  constructor(db: TravelDatabase = database) {
    this.db = db
  }

  observe<T>(query: () => Promise<T>, onChange: (value: T) => void) {
    const subscription = liveQuery(query).subscribe({
      next: onChange,
      error: (error: unknown) => console.error('Falha ao observar dados locais.', error),
    })

    return () => subscription.unsubscribe()
  }

  getTrips() {
    return this.db.trips.filter((trip) => trip.deleted_at === null).sortBy('start_date')
  }

  getTrip(id: string) {
    return this.db.trips.get(id)
  }

  getItinerary(tripId: string) {
    return this.db.itineraryItems
      .where('trip_id')
      .equals(tripId)
      .filter((item) => item.deleted_at === null)
      .sortBy('sort_order')
  }

  getFinancialRecords(tripId: string) {
    return this.db.financialRecords
      .where('trip_id')
      .equals(tripId)
      .filter((record) => record.deleted_at === null)
      .sortBy('occurred_at')
  }

  getPlanningTasks(tripId: string) {
    return this.db.planningTasks
      .where('trip_id')
      .equals(tripId)
      .filter((task) => task.deleted_at === null)
      .sortBy('due_date')
  }

  saveTrip(trip: Trip) {
    return this.persist(this.db.trips, 'trips', trip)
  }

  saveItineraryItem(item: ItineraryItem) {
    return this.persist(this.db.itineraryItems, 'itinerary_items', item)
  }

  saveFinancialRecord(record: FinancialRecord) {
    return this.persist(this.db.financialRecords, 'financial_records', record)
  }

  savePlanningTask(task: PlanningTask) {
    return this.persist(this.db.planningTasks, 'planning_tasks', task)
  }

  deleteTrip(id: string) {
    return this.softDelete(this.db.trips, 'trips', id)
  }

  deleteItineraryItem(id: string) {
    return this.softDelete(this.db.itineraryItems, 'itinerary_items', id)
  }

  deleteFinancialRecord(id: string) {
    return this.softDelete(this.db.financialRecords, 'financial_records', id)
  }

  deletePlanningTask(id: string) {
    return this.softDelete(this.db.planningTasks, 'planning_tasks', id)
  }

  onOutboxChange(listener: () => void) {
    window.addEventListener(outboxChangeEvent, listener)
    return () => window.removeEventListener(outboxChangeEvent, listener)
  }

  private async persist<T extends SyncMetadata>(
    table: EntityTable<T, 'id'>,
    entityType: SyncEntityType,
    value: T,
  ) {
    const record = touch(value)
    const key = `${entityType}:${record.id}`

    await this.db.transaction('rw', table, this.db.outbox, async () => {
      await table.put(record)
      await this.db.outbox.put({
        key,
        entity_type: entityType,
        record_id: record.id,
        updated_at: record.updated_at,
      })
    })
    notifyOutboxChange()
    return record
  }

  private async softDelete<T extends SyncMetadata>(
    table: EntityTable<T, 'id'>,
    entityType: SyncEntityType,
    id: string,
  ) {
    const existing = await table.get({ id })
    if (!existing) throw new Error(`Não foi possível encontrar o registo "${id}".`)

    const timestamp = new Date().toISOString()
    const record = { ...existing, updated_at: timestamp, deleted_at: timestamp } as T
    const key = `${entityType}:${id}`

    await this.db.transaction('rw', table, this.db.outbox, async () => {
      await table.put(record)
      await this.db.outbox.put({
        key,
        entity_type: entityType,
        record_id: id,
        updated_at: timestamp,
      })
    })
    notifyOutboxChange()
  }

  async replaceFromRemote(entityType: SyncEntityType, record: SyncEntity) {
    return this.db.transaction(
      'rw',
      this.db.trips,
      this.db.itineraryItems,
      this.db.financialRecords,
      this.db.planningTasks,
      this.db.outbox,
      async () => {
        const local = await this.getRemoteDestination(entityType, record.id)
        if (local && new Date(local.updated_at) >= new Date(record.updated_at)) {
          return false
        }

        await this.putRemoteRecord(entityType, record)
        await this.db.outbox.delete(`${entityType}:${record.id}`)
        return true
      },
    )
  }

  private async getRemoteDestination(entityType: SyncEntityType, id: string) {
    switch (entityType) {
      case 'trips':
        return this.db.trips.get(id)
      case 'itinerary_items':
        return this.db.itineraryItems.get(id)
      case 'financial_records':
        return this.db.financialRecords.get(id)
      case 'planning_tasks':
        return this.db.planningTasks.get(id)
    }
  }

  private async putRemoteRecord(entityType: SyncEntityType, record: SyncEntity) {
    switch (entityType) {
      case 'trips':
        await this.db.trips.put(record as Trip)
        break
      case 'itinerary_items':
        await this.db.itineraryItems.put(record as ItineraryItem)
        break
      case 'financial_records':
        await this.db.financialRecords.put(record as FinancialRecord)
        break
      case 'planning_tasks':
        await this.db.planningTasks.put(record as PlanningTask)
        break
    }
  }
}

export const repository = new TravelRepository()
