import Dexie, { type EntityTable } from 'dexie'
import type { TripFileV1 } from '../model/tripSchema.ts'

export interface TripDocumentRecord {
  id: string
  name: string
  startDate: string
  endDate: string
  updatedAt: string
  archivedAt: string | null
  source: 'manual' | 'import'
  snapshot: TripFileV1
}

export interface WorkspaceBackupRecord {
  id: string
  createdAt: string
  reason: string
  snapshots: TripDocumentRecord[]
}

export interface ChangeHistoryRecord {
  id: string
  tripId: string
  timestamp: string
  entityType: 'activity' | 'base' | 'day' | 'expense' | 'optionGroup' | 'checklist'
  entityId: string
  field: string
  beforeJson: string
  afterJson: string
  origin: 'manual' | 'import'
  actionGroupId: string
  undoneAt: string | null
}

export class TripDocumentDatabase extends Dexie {
  tripDocuments!: EntityTable<TripDocumentRecord, 'id'>
  workspaceBackups!: EntityTable<WorkspaceBackupRecord, 'id'>
  changeHistory!: EntityTable<ChangeHistoryRecord, 'id'>

  constructor(name = 'travel-trip-docs-db') {
    super(name)

    this.version(1).stores({
      tripDocuments: 'id,name,startDate,endDate,updatedAt,archivedAt',
      workspaceBackups: 'id,createdAt',
    })

    this.version(2).stores({
      tripDocuments: 'id,name,startDate,endDate,updatedAt,archivedAt',
      workspaceBackups: 'id,createdAt',
      changeHistory: 'id,tripId,timestamp,entityType,entityId,actionGroupId,undoneAt',
    })
  }
}

export const tripDocumentDatabase = new TripDocumentDatabase()
