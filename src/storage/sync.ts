import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseSyncConfig, type SupabaseSyncConfig } from '../config/app.ts'
import { parseSyncEntity } from '../domain/schemas.ts'
import type {
  FinancialRecord,
  ItineraryItem,
  OutboxEntry,
  PlanningTask,
  SyncEntity,
  SyncEntityType,
  Trip,
} from '../domain/types.ts'
import { database } from './database.ts'
import { repository } from './repository.ts'

const entityTypes: SyncEntityType[] = [
  'trips',
  'itinerary_items',
  'financial_records',
  'planning_tasks',
]
const beginningOfTime = '1970-01-01T00:00:00.000Z'

export type SyncStatus =
  | { state: 'local'; message: string }
  | { state: 'offline'; message: string }
  | { state: 'idle'; message: string }
  | { state: 'syncing'; message: string }
  | { state: 'synced'; message: string; at: string }
  | { state: 'error'; message: string }

export class TravelSyncEngine {
  private client: SupabaseClient | null = null
  private config: SupabaseSyncConfig | null = null
  private running: Promise<void> | null = null
  private status: SyncStatus
  private listeners = new Set<(status: SyncStatus) => void>()

  constructor() {
    try {
      this.config = getSupabaseSyncConfig()
      this.status = this.config
        ? navigator.onLine
          ? { state: 'idle', message: 'Pronto para sincronizar' }
          : { state: 'offline', message: 'Offline' }
        : { state: 'local', message: 'Modo local' }
    } catch (error) {
      this.client = null
      this.status = { state: 'error', message: errorMessage(error) }
    }
  }

  start() {
    const handleOnline = () => void this.sync()
    const handleOffline = () => this.setStatus({ state: 'offline', message: 'Offline' })
    const stopOutbox = repository.onOutboxChange(() => {
      window.setTimeout(() => void this.sync(), 150)
    })

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    void this.sync()

    return () => {
      stopOutbox()
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }

  subscribe(listener: (status: SyncStatus) => void) {
    this.listeners.add(listener)
    listener(this.status)
    return () => this.listeners.delete(listener)
  }

  sync() {
    if (!this.config) return this.running ?? Promise.resolve()
    if (!navigator.onLine) {
      this.setStatus({ state: 'offline', message: 'Offline' })
      return Promise.resolve()
    }
    if (this.running) return this.running

    this.running = this.getClient()
      .then((client) => this.performSync(client))
      .catch((error: unknown) => {
        console.error('Falha na sincronização.', error)
        this.setStatus({ state: 'error', message: errorMessage(error) })
      })
      .finally(() => {
        this.running = null
      })
    return this.running
  }

  private async performSync(client: SupabaseClient) {
    this.setStatus({ state: 'syncing', message: 'A sincronizar' })
    await this.pull(client)
    await this.push(client)
    this.setStatus({
      state: 'synced',
      message: 'Sincronizado',
      at: new Date().toISOString(),
    })
  }

  private async push(client: SupabaseClient) {
    const order: Record<SyncEntityType, number> = {
      trips: 0,
      itinerary_items: 1,
      financial_records: 2,
      planning_tasks: 2,
    }
    const entries = (await database.outbox.toArray()).sort(
      (a, b) => order[a.entity_type] - order[b.entity_type],
    )
    for (const entry of entries) {
      const record = await this.readLocalRecord(entry)
      if (!record) {
        await database.outbox.delete(entry.key)
        continue
      }

      const error = await this.pushRecord(client, entry.entity_type, record)
      if (error) throw new Error(`Envio para "${entry.entity_type}": ${error.message}`)

      await database.transaction('rw', database.outbox, async () => {
        const current = await database.outbox.get(entry.key)
        if (current?.updated_at === entry.updated_at) await database.outbox.delete(entry.key)
      })
    }
  }

  private async pull(client: SupabaseClient) {
    for (const entityType of entityTypes) {
      const cursor = await database.syncCursors.get(entityType)
      const from = cursor?.last_pulled_at ?? beginningOfTime
      const result = await client
        .from(entityType)
        .select('*')
        .gt('updated_at', from)
        .order('updated_at', { ascending: true })

      if (result.error) {
        throw new Error(`Leitura de "${entityType}": ${result.error.message}`)
      }

      let latest = from
      for (const raw of result.data ?? []) {
        const record = parseSyncEntity(entityType, raw)
        await repository.replaceFromRemote(entityType, record)
        if (record.updated_at > latest) latest = record.updated_at
      }

      await database.syncCursors.put({ key: entityType, last_pulled_at: latest })
    }
  }

  private readLocalRecord(entry: OutboxEntry): Promise<SyncEntity | undefined> {
    switch (entry.entity_type) {
      case 'trips':
        return database.trips.get(entry.record_id)
      case 'itinerary_items':
        return database.itineraryItems.get(entry.record_id)
      case 'financial_records':
        return database.financialRecords.get(entry.record_id)
      case 'planning_tasks':
        return database.planningTasks.get(entry.record_id)
    }
  }

  private async pushRecord(
    client: SupabaseClient,
    entityType: SyncEntityType,
    record: SyncEntity,
  ) {
    switch (entityType) {
      case 'trips':
        return (await client.from('trips').upsert(record as Trip)).error
      case 'itinerary_items':
        return (await client.from('itinerary_items').upsert(record as ItineraryItem)).error
      case 'financial_records':
        return (await client.from('financial_records').upsert(record as FinancialRecord)).error
      case 'planning_tasks':
        return (await client.from('planning_tasks').upsert(record as PlanningTask)).error
    }
  }

  private setStatus(status: SyncStatus) {
    this.status = status
    for (const listener of this.listeners) listener(status)
  }

  private async getClient() {
    if (this.client) return this.client
    if (!this.config) throw new Error('Supabase não está configurado.')
    const { createClient } = await import('@supabase/supabase-js')
    this.client = createClient(this.config.url, this.config.anonKey)
    return this.client
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Não foi possível sincronizar.'
}

export const syncEngine = new TravelSyncEngine()
