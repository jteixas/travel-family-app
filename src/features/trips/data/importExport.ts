import { parseTripFileJson } from '../model/migrations.ts'
import type { TripFileV1 } from '../model/tripSchema.ts'
import { tripDocumentRepository } from './tripDocumentRepository.ts'

export type ImportMode = 'new' | 'update'

export interface SectionDiff {
  section: string
  added: number
  changed: number
  removed: number
  addedExamples: string[]
  changedExamples: string[]
  removedExamples: string[]
}

export interface ImportPreview {
  mode: ImportMode
  sections: SectionDiff[]
}

export interface ImportConflict {
  section: string
  itemId: string
  field: string
  message: string
}

export interface PreparedImport {
  mode: ImportMode
  imported: TripFileV1
  preview: ImportPreview
  conflicts: ImportConflict[]
  targetTripId: string
}

export interface ApplyImportOptions {
  allowRemovals: boolean
  conflictPolicy: 'keep_local' | 'use_imported'
}

type TrackedSection =
  | 'bases'
  | 'days'
  | 'places'
  | 'activities'
  | 'optionGroups'
  | 'transfers'
  | 'walkingRoutes'
  | 'expenses'
  | 'checklist'

const trackedSections: ReadonlyArray<TrackedSection> = [
  'bases',
  'days',
  'places',
  'activities',
  'optionGroups',
  'transfers',
  'walkingRoutes',
  'expenses',
  'checklist',
]

export async function prepareImport(
  fileText: string,
  mode: ImportMode,
  existingTripId: string | null,
): Promise<PreparedImport> {
  const imported = parseTripFileJson(fileText)
  const targetTripId = mode === 'new' ? imported.trip.id : ensureTargetTripId(existingTripId)
  const localDocument =
    mode === 'update'
      ? await tripDocumentRepository.getTripDocument(targetTripId)
      : undefined

  const preview = buildPreview(mode, imported, localDocument?.snapshot)
  const conflicts = localDocument ? detectConflicts(imported, localDocument.snapshot) : []

  return {
    mode,
    imported,
    preview,
    conflicts,
    targetTripId,
  }
}

export async function applyImport(prepared: PreparedImport, options: ApplyImportOptions) {
  await tripDocumentRepository.createWorkspaceBackup(
    `import:${prepared.mode}:${prepared.imported.trip.name}`,
  )

  const existing =
    prepared.mode === 'update'
      ? await tripDocumentRepository.getTripDocument(prepared.targetTripId)
      : undefined
  const snapshot = existing
    ? mergeForUpdate(
        existing.snapshot,
        prepared.imported,
        options.allowRemovals,
        options.conflictPolicy,
      )
    : prepared.imported

  await tripDocumentRepository.saveTripDocument(snapshot, 'import')
}

export async function exportTripPlan(tripId: string) {
  const record = await tripDocumentRepository.getTripDocument(tripId)
  if (!record) throw new Error('Viagem não encontrada.')
  return toPlanExport(record.snapshot)
}

export async function exportTripFullCopy(tripId: string) {
  const record = await tripDocumentRepository.getTripDocument(tripId)
  if (!record) throw new Error('Viagem não encontrada.')

  const backups = await tripDocumentRepository.listWorkspaceBackups()
  return {
    exportedAt: new Date().toISOString(),
    type: 'full',
    trip: record.snapshot,
    history: backups.filter((backup) => backup.snapshots.some((entry) => entry.id === tripId)),
  }
}

export async function exportTripExpensesCsv(tripId: string) {
  const record = await tripDocumentRepository.getTripDocument(tripId)
  if (!record) throw new Error('Viagem não encontrada.')

  const headers = [
    'id',
    'date',
    'category',
    'amount',
    'currency',
    'perEurRate',
    'amountEur',
    'status',
    'baseId',
    'dayId',
    'notes',
  ]

  const rows = record.snapshot.expenses.map((expense) => [
    expense.id,
    expense.date,
    expense.category,
    String(expense.amount),
    expense.currency,
    String(expense.perEurRate),
    String(expense.amountEur ?? ''),
    expense.status,
    String(expense.baseId ?? ''),
    String(expense.dayId ?? ''),
    csvEscape(expense.notes ?? ''),
  ])
  return [headers.join(','), ...rows.map((row) => row.map(csvEscape).join(','))].join('\n')
}

function toPlanExport(source: TripFileV1): TripFileV1 {
  return {
    ...source,
    activities: source.activities.map((activity) => ({
      ...activity,
      executionStatus: 'todo',
      rating: null,
      notes: '',
    })),
    days: source.days.map((day) => ({ ...day, notes: '' })),
    checklist: source.checklist.map((task) => ({ ...task, notes: '', status: 'todo' })),
    expenses: [],
  }
}

function ensureTargetTripId(existingTripId: string | null): string {
  if (!existingTripId) {
    throw new Error('Selecione uma viagem para atualizar.')
  }
  return existingTripId
}

function buildPreview(mode: ImportMode, imported: TripFileV1, local?: TripFileV1): ImportPreview {
  if (!local || mode === 'new') {
    return {
      mode,
      sections: trackedSections.map((section) => ({
        section,
        added: Array.isArray(imported[section]) ? imported[section].length : 0,
        changed: 0,
        removed: 0,
        addedExamples: collectExampleIds(imported[section], []),
        changedExamples: [],
        removedExamples: [],
      })),
    }
  }

  return {
    mode,
    sections: trackedSections.map((section) =>
      buildSectionDiff(section, imported[section], local[section]),
    ),
  }
}

function buildSectionDiff(section: TrackedSection, imported: unknown, local: unknown): SectionDiff {
  const importedById = indexById(imported)
  const localById = indexById(local)
  let added = 0
  let changed = 0
  let removed = 0
  const addedExamples: string[] = []
  const changedExamples: string[] = []
  const removedExamples: string[] = []

  for (const [id, importedRecord] of importedById) {
    const localRecord = localById.get(id)
    if (!localRecord) {
      added += 1
      pushExample(addedExamples, id)
      continue
    }
    if (JSON.stringify(localRecord) !== JSON.stringify(importedRecord)) {
      changed += 1
      pushExample(changedExamples, id)
    }
  }

  for (const id of localById.keys()) {
    if (!importedById.has(id)) {
      removed += 1
      pushExample(removedExamples, id)
    }
  }

  return {
    section,
    added,
    changed,
    removed,
    addedExamples,
    changedExamples,
    removedExamples,
  }
}

function indexById(value: unknown): Map<string, Record<string, unknown>> {
  if (!Array.isArray(value)) return new Map()
  const map = new Map<string, Record<string, unknown>>()
  for (const entry of value) {
    if (!isRecord(entry)) continue
    if (typeof entry.id !== 'string') continue
    map.set(entry.id, entry)
  }
  return map
}

function detectConflicts(imported: TripFileV1, local: TripFileV1): ImportConflict[] {
  const conflicts: ImportConflict[] = []

  const importedActivities = indexById(imported.activities)
  const localActivities = indexById(local.activities)
  for (const [id, localActivity] of localActivities) {
    const importedActivity = importedActivities.get(id)
    if (!importedActivity) continue
    collectFieldConflict(
      conflicts,
      'activities',
      id,
      'executionStatus',
      localActivity.executionStatus,
      importedActivity.executionStatus,
      'Estado de execução local será preservado.',
    )
    collectFieldConflict(
      conflicts,
      'activities',
      id,
      'notes',
      localActivity.notes,
      importedActivity.notes,
      'Notas locais serão preservadas.',
    )
    collectFieldConflict(
      conflicts,
      'activities',
      id,
      'rating',
      localActivity.rating,
      importedActivity.rating,
      'Avaliação local será preservada.',
    )
  }

  const importedChecklist = indexById(imported.checklist)
  const localChecklist = indexById(local.checklist)
  for (const [id, localTask] of localChecklist) {
    const importedTask = importedChecklist.get(id)
    if (!importedTask) continue
    collectFieldConflict(
      conflicts,
      'checklist',
      id,
      'status',
      localTask.status,
      importedTask.status,
      'Estado local da checklist será preservado.',
    )
    collectFieldConflict(
      conflicts,
      'checklist',
      id,
      'notes',
      localTask.notes,
      importedTask.notes,
      'Notas locais da checklist serão preservadas.',
    )
  }

  const importedDays = indexById(imported.days)
  const localDays = indexById(local.days)
  for (const [id, localDay] of localDays) {
    const importedDay = importedDays.get(id)
    if (!importedDay) continue
    collectFieldConflict(
      conflicts,
      'days',
      id,
      'notes',
      localDay.notes,
      importedDay.notes,
      'Notas pessoais do dia serão preservadas.',
    )
  }

  if (local.expenses.length > 0) {
    conflicts.push({
      section: 'expenses',
      itemId: 'all',
      field: 'expenses',
      message: 'Gastos locais são sempre preservados na atualização.',
    })
  }

  return conflicts
}

function collectFieldConflict(
  list: ImportConflict[],
  section: string,
  itemId: string,
  field: string,
  localValue: unknown,
  importedValue: unknown,
  message: string,
) {
  if (JSON.stringify(localValue) === JSON.stringify(importedValue)) return
  list.push({ section, itemId, field, message })
}

function mergeForUpdate(
  local: TripFileV1,
  imported: TripFileV1,
  allowRemovals: boolean,
  conflictPolicy: 'keep_local' | 'use_imported',
): TripFileV1 {
  const keepLocal = conflictPolicy === 'keep_local'
  const mergedActivities = mergeArrayWithLocalFields(
    local.activities,
    imported.activities,
    ['executionStatus', 'notes', 'rating'],
    allowRemovals,
    keepLocal,
  )
  const mergedChecklist = mergeArrayWithLocalFields(
    local.checklist,
    imported.checklist,
    ['status', 'notes'],
    allowRemovals,
    keepLocal,
  )
  const mergedDays = mergeArrayWithLocalFields(
    local.days,
    imported.days,
    ['notes'],
    allowRemovals,
    keepLocal,
  )

  return {
    ...imported,
    trip: {
      ...imported.trip,
      id: local.trip.id,
    },
    days: mergedDays,
    activities: mergedActivities,
    checklist: mergedChecklist,
    expenses: keepLocal ? local.expenses : imported.expenses,
  }
}

function mergeArrayWithLocalFields<
  T extends {
    id: string
  },
>(
  localEntries: T[],
  importedEntries: T[],
  localFieldNames: ReadonlyArray<keyof T>,
  allowRemovals: boolean,
  keepLocalFields: boolean,
) {
  const localById = new Map(localEntries.map((entry) => [entry.id, entry]))
  const merged = importedEntries.map((importedEntry) => {
    const local = localById.get(importedEntry.id)
    if (!local) return importedEntry

    if (!keepLocalFields) return importedEntry

    const withLocalFields = { ...importedEntry }
    for (const field of localFieldNames) {
      withLocalFields[field] = local[field]
    }
    return withLocalFields
  })

  if (!allowRemovals) {
    for (const local of localEntries) {
      if (!merged.some((entry) => entry.id === local.id)) merged.push(local)
    }
  }

  return merged
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function csvEscape(value: string) {
  const escaped = value.replace(/"/g, '""')
  return `"${escaped}"`
}

function collectExampleIds(value: unknown, excludeIds: ReadonlyArray<string>) {
  const excluded = new Set(excludeIds)
  const indexed = indexById(value)
  const output: string[] = []
  for (const id of indexed.keys()) {
    if (excluded.has(id)) continue
    pushExample(output, id)
  }
  return output
}

function pushExample(list: string[], id: string) {
  if (list.length >= 3) return
  list.push(id)
}
