import { liveQuery } from 'dexie'
import type { TripFileV1 } from '../model/tripSchema.ts'
import { createUuid } from '../../../utils/createUuid.ts'
import {
  type ChangeHistoryRecord,
  tripDocumentDatabase,
  type TripDocumentRecord,
  type WorkspaceBackupRecord,
} from './tripDocumentDatabase.ts'

export interface TripSummary {
  id: string
  name: string
  startDate: string
  endDate: string
  updatedAt: string
}

export interface TripChangeHistoryEntry {
  id: string
  timestamp: string
  entityType: 'activity' | 'base' | 'day' | 'expense' | 'optionGroup' | 'checklist'
  entityId: string
  field: string
  beforeValue: unknown
  afterValue: unknown
  origin: 'manual' | 'import'
  actionGroupId: string
  undoneAt: string | null
}

type TrashAwareActivity = TripFileV1['activities'][number] & {
  deletedAt?: string | null
}
type ActivityPriority = 'mandatory' | 'recommended' | 'optional'
type BaseEditableField =
  | 'name'
  | 'checkIn'
  | 'checkOut'
  | 'recommendedAreas'
  | 'avoidAreas'
  | 'payment'
type DayEditableField = 'baseId' | 'summary' | 'notes' | 'status'
type ExpenseEditableField = 'date' | 'category' | 'amount' | 'currency' | 'perEurRate' | 'amountEur' | 'status' | 'notes' | '__created' | '__deleted'
type OptionGroupEditableField = 'activeOptionId'
type ChecklistEditableField = 'status'

export class TripDocumentRepository {
  async listTrips() {
    const records = await tripDocumentDatabase.tripDocuments
      .filter((record) => record.archivedAt === null)
      .sortBy('startDate')
    return records.map(toSummary)
  }

  async getTripDocument(id: string) {
    return tripDocumentDatabase.tripDocuments.get(id)
  }

  async saveTripDocument(snapshot: TripFileV1, source: 'manual' | 'import') {
    const now = new Date().toISOString()
    const record: TripDocumentRecord = {
      id: snapshot.trip.id,
      name: snapshot.trip.name,
      startDate: snapshot.trip.startDate,
      endDate: snapshot.trip.endDate,
      updatedAt: now,
      archivedAt: null,
      source,
      snapshot,
    }

    await tripDocumentDatabase.tripDocuments.put(record)
    return record
  }

  async archiveTrip(id: string) {
    const existing = await tripDocumentDatabase.tripDocuments.get(id)
    if (!existing) throw new Error('Viagem nÃ£o encontrada.')
    await tripDocumentDatabase.tripDocuments.put({
      ...existing,
      archivedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
  }

  async createWorkspaceBackup(reason: string) {
    const snapshots = await tripDocumentDatabase.tripDocuments.toArray()
    const backup: WorkspaceBackupRecord = {
      id: createUuid(),
      createdAt: new Date().toISOString(),
      reason,
      snapshots,
    }
    await tripDocumentDatabase.workspaceBackups.put(backup)
    return backup
  }

  async listWorkspaceBackups() {
    return tripDocumentDatabase.workspaceBackups.reverse().sortBy('createdAt')
  }

  async listChangeHistory(tripId: string, limit = 50): Promise<TripChangeHistoryEntry[]> {
    const records = await tripDocumentDatabase.changeHistory
      .where('tripId')
      .equals(tripId)
      .reverse()
      .sortBy('timestamp')
    return records.slice(0, limit).map(toHistoryEntry)
  }

  async updateActivityExecutionStatus(
    tripId: string,
    activityId: string,
    executionStatus: 'todo' | 'done' | 'skipped',
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')

        const activityIndex = trip.snapshot.activities.findIndex((entry) => entry.id === activityId)
        if (activityIndex < 0) throw new Error('Atividade nÃ£o encontrada.')

        const current = trip.snapshot.activities[activityIndex]
        if (current.executionStatus === executionStatus) return

        const updatedActivities = trip.snapshot.activities.slice()
        updatedActivities[activityIndex] = { ...current, executionStatus }

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            activities: updatedActivities,
          },
        })

        await tripDocumentDatabase.changeHistory.put(
          createHistoryEntry(
            'activity',
            tripId,
            activityId,
            'executionStatus',
            current.executionStatus,
            executionStatus,
            actionGroupId,
            now,
          ),
        )
      },
    )
  }

  async updateActivityReview(
    tripId: string,
    activityId: string,
    payload: {
      rating: number | null
      notes: string
    },
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')

        const activityIndex = trip.snapshot.activities.findIndex((entry) => entry.id === activityId)
        if (activityIndex < 0) throw new Error('Atividade nÃ£o encontrada.')

        const current = trip.snapshot.activities[activityIndex]
        const nextRating = payload.rating
        const nextNotes = payload.notes.trim()
        const changedFields: ChangeHistoryRecord[] = []

        if (current.rating !== nextRating) {
          changedFields.push(
            createHistoryEntry(
              'activity',
              tripId,
              activityId,
              'rating',
              current.rating,
              nextRating,
              actionGroupId,
              now,
            ),
          )
        }

        if ((current.notes ?? '') !== nextNotes) {
          changedFields.push(
            createHistoryEntry(
              'activity',
              tripId,
              activityId,
              'notes',
              current.notes ?? '',
              nextNotes,
              actionGroupId,
              now,
            ),
          )
        }

        if (changedFields.length === 0) return

        const updatedActivities = trip.snapshot.activities.slice()
        updatedActivities[activityIndex] = { ...current, rating: nextRating, notes: nextNotes }

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            activities: updatedActivities,
          },
        })

        for (const historyEntry of changedFields) {
          await tripDocumentDatabase.changeHistory.put(historyEntry)
        }
      },
    )
  }

  async updateActivityPlanDetails(
    tripId: string,
    activityId: string,
    payload: {
      title: string
      startTime: string | null
      endTime: string | null
      category: string
      priority: ActivityPriority
    },
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()
    const nextTitle = payload.title.trim()
    const nextCategory = payload.category.trim()
    const nextStartTime = normalizeTimeValue(payload.startTime)
    const nextEndTime = normalizeTimeValue(payload.endTime)
    const nextPriority = payload.priority

    if (!nextTitle) throw new Error('O tÃ­tulo da atividade Ã© obrigatÃ³rio.')
    if (!nextCategory) throw new Error('A categoria da atividade Ã© obrigatÃ³ria.')
    if (!isPriority(nextPriority)) throw new Error('Prioridade invÃ¡lida.')

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')

        const activityIndex = trip.snapshot.activities.findIndex((entry) => entry.id === activityId)
        if (activityIndex < 0) throw new Error('Atividade nÃ£o encontrada.')

        const current = trip.snapshot.activities[activityIndex]
        const changedFields: ChangeHistoryRecord[] = []

        pushActivityChange(changedFields, tripId, activityId, 'title', current.title, nextTitle, actionGroupId, now)
        pushActivityChange(
          changedFields,
          tripId,
          activityId,
          'startTime',
          current.startTime ?? null,
          nextStartTime,
          actionGroupId,
          now,
        )
        pushActivityChange(
          changedFields,
          tripId,
          activityId,
          'endTime',
          current.endTime ?? null,
          nextEndTime,
          actionGroupId,
          now,
        )
        pushActivityChange(
          changedFields,
          tripId,
          activityId,
          'category',
          current.category,
          nextCategory,
          actionGroupId,
          now,
        )
        pushActivityChange(
          changedFields,
          tripId,
          activityId,
          'priority',
          current.priority,
          nextPriority,
          actionGroupId,
          now,
        )

        if (changedFields.length === 0) return

        const updatedActivities = trip.snapshot.activities.slice()
        updatedActivities[activityIndex] = {
          ...current,
          title: nextTitle,
          startTime: nextStartTime,
          endTime: nextEndTime,
          category: nextCategory,
          priority: nextPriority,
        }

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            activities: updatedActivities,
          },
        })

        for (const historyEntry of changedFields) {
          await tripDocumentDatabase.changeHistory.put(historyEntry)
        }
      },
    )
  }

  async updateBaseDetails(
    tripId: string,
    baseId: string,
    payload: {
      name: string
      checkIn: string | null
      checkOut: string | null
      recommendedAreas: string
      avoidAreas: string
      payment: string
    },
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()
    const next = {
      name: payload.name.trim(),
      checkIn: normalizeDateValue(payload.checkIn),
      checkOut: normalizeDateValue(payload.checkOut),
      recommendedAreas: payload.recommendedAreas.trim(),
      avoidAreas: payload.avoidAreas.trim(),
      payment: payload.payment.trim(),
    }

    if (!next.name) throw new Error('O nome da base Ã© obrigatÃ³rio.')

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')

        const baseIndex = trip.snapshot.bases.findIndex((entry) => entry.id === baseId)
        if (baseIndex < 0) throw new Error('Base nÃ£o encontrada.')

        const current = trip.snapshot.bases[baseIndex]
        const changes: ChangeHistoryRecord[] = []

        collectBaseChange(changes, tripId, baseId, 'name', current.name, next.name, actionGroupId, now)
        collectBaseChange(
          changes,
          tripId,
          baseId,
          'checkIn',
          current.checkIn ?? null,
          next.checkIn,
          actionGroupId,
          now,
        )
        collectBaseChange(
          changes,
          tripId,
          baseId,
          'checkOut',
          current.checkOut ?? null,
          next.checkOut,
          actionGroupId,
          now,
        )
        collectBaseChange(
          changes,
          tripId,
          baseId,
          'recommendedAreas',
          current.recommendedAreas ?? '',
          next.recommendedAreas,
          actionGroupId,
          now,
        )
        collectBaseChange(
          changes,
          tripId,
          baseId,
          'avoidAreas',
          current.avoidAreas ?? '',
          next.avoidAreas,
          actionGroupId,
          now,
        )
        collectBaseChange(
          changes,
          tripId,
          baseId,
          'payment',
          current.payment ?? '',
          next.payment,
          actionGroupId,
          now,
        )

        if (changes.length === 0) return

        const updatedBases = trip.snapshot.bases.slice()
        updatedBases[baseIndex] = { ...current, ...next }
        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            bases: updatedBases,
          },
        })
        for (const change of changes) await tripDocumentDatabase.changeHistory.put(change)
      },
    )
  }

  async updateDayDetails(
    tripId: string,
    dayId: string,
    payload: {
      baseId: string | null
      summary: string
      notes: string
      status: string
    },
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()
    const next = {
      baseId: payload.baseId,
      summary: payload.summary.trim(),
      notes: payload.notes.trim(),
      status: payload.status.trim(),
    }

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')
        const dayIndex = trip.snapshot.days.findIndex((entry) => entry.id === dayId)
        if (dayIndex < 0) throw new Error('Dia nÃ£o encontrado.')

        const current = trip.snapshot.days[dayIndex]
        const changes: ChangeHistoryRecord[] = []
        collectDayChange(changes, tripId, dayId, 'baseId', current.baseId ?? null, next.baseId, actionGroupId, now)
        collectDayChange(changes, tripId, dayId, 'summary', current.summary ?? '', next.summary, actionGroupId, now)
        collectDayChange(changes, tripId, dayId, 'notes', current.notes ?? '', next.notes, actionGroupId, now)
        collectDayChange(changes, tripId, dayId, 'status', current.status ?? '', next.status, actionGroupId, now)
        if (changes.length === 0) return

        const updatedDays = trip.snapshot.days.slice()
        updatedDays[dayIndex] = { ...current, ...next }
        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            days: updatedDays,
          },
        })
        for (const change of changes) await tripDocumentDatabase.changeHistory.put(change)
      },
    )
  }

  async addExpense(
    tripId: string,
    payload: {
      date: string
      category: string
      amount: number
      currency: 'EUR' | 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD'
      perEurRate: number
      status: 'estimated' | 'reserved' | 'paid'
      notes: string
    },
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()
    const date = payload.date.trim()
    const category = payload.category.trim()
    const notes = payload.notes.trim()
    const amount = payload.amount
    const perEurRate = payload.perEurRate

    if (!isIsoDate(date)) throw new Error('Data invÃ¡lida. Use o formato YYYY-MM-DD.')
    if (!category) throw new Error('A categoria do gasto Ã© obrigatÃ³ria.')
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('O valor do gasto tem de ser maior que zero.')
    if (!Number.isFinite(perEurRate) || perEurRate <= 0) throw new Error('Taxa por EUR invÃ¡lida.')

    const amountEur = roundTo2(payload.currency === 'EUR' ? amount : amount / perEurRate)
    const expenseId = `expense-${date}-${createUuid().slice(0, 8)}`

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')

        const createdExpense: TripFileV1['expenses'][number] = {
          id: expenseId,
          date,
          category,
          amount,
          currency: payload.currency,
          perEurRate,
          amountEur,
          baseId: null,
          dayId: null,
          status: payload.status,
          notes,
        }

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            expenses: [...trip.snapshot.expenses, createdExpense],
          },
        })

        await tripDocumentDatabase.changeHistory.put(
          createHistoryEntry(
            'expense',
            tripId,
            expenseId,
            '__created',
            null,
            createdExpense,
            actionGroupId,
            now,
          ),
        )
      },
    )
  }

  async updateExpense(
    tripId: string,
    expenseId: string,
    payload: {
      date: string
      category: string
      amount: number
      currency: 'EUR' | 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD'
      perEurRate: number
      status: 'estimated' | 'reserved' | 'paid'
      notes: string
    },
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()
    const date = payload.date.trim()
    const category = payload.category.trim()
    const notes = payload.notes.trim()
    const amount = payload.amount
    const perEurRate = payload.perEurRate

    if (!isIsoDate(date)) throw new Error('Data invÃ¡lida. Use o formato YYYY-MM-DD.')
    if (!category) throw new Error('A categoria do gasto Ã© obrigatÃ³ria.')
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('O valor do gasto tem de ser maior que zero.')
    if (!Number.isFinite(perEurRate) || perEurRate <= 0) throw new Error('Taxa por EUR invÃ¡lida.')

    const amountEur = roundTo2(payload.currency === 'EUR' ? amount : amount / perEurRate)

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')
        const expenseIndex = trip.snapshot.expenses.findIndex((entry) => entry.id === expenseId)
        if (expenseIndex < 0) throw new Error('Gasto nÃ£o encontrado.')

        const current = trip.snapshot.expenses[expenseIndex]
        const next = {
          date,
          category,
          amount,
          currency: payload.currency,
          perEurRate,
          amountEur,
          status: payload.status,
          notes,
        }

        const changes: ChangeHistoryRecord[] = []
        collectExpenseChange(changes, tripId, expenseId, 'date', current.date, next.date, actionGroupId, now)
        collectExpenseChange(changes, tripId, expenseId, 'category', current.category, next.category, actionGroupId, now)
        collectExpenseChange(changes, tripId, expenseId, 'amount', current.amount, next.amount, actionGroupId, now)
        collectExpenseChange(changes, tripId, expenseId, 'currency', current.currency, next.currency, actionGroupId, now)
        collectExpenseChange(changes, tripId, expenseId, 'perEurRate', current.perEurRate, next.perEurRate, actionGroupId, now)
        collectExpenseChange(changes, tripId, expenseId, 'amountEur', current.amountEur ?? null, next.amountEur, actionGroupId, now)
        collectExpenseChange(changes, tripId, expenseId, 'status', current.status, next.status, actionGroupId, now)
        collectExpenseChange(changes, tripId, expenseId, 'notes', current.notes ?? '', next.notes, actionGroupId, now)
        if (changes.length === 0) return

        const updatedExpenses = trip.snapshot.expenses.slice()
        updatedExpenses[expenseIndex] = { ...current, ...next }
        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            expenses: updatedExpenses,
          },
        })
        for (const change of changes) await tripDocumentDatabase.changeHistory.put(change)
      },
    )
  }

  async updateChecklistStatus(
    tripId: string,
    checklistId: string,
    status: 'todo' | 'in_progress' | 'done',
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')
        const checklistIndex = trip.snapshot.checklist.findIndex((entry) => entry.id === checklistId)
        if (checklistIndex < 0) throw new Error('Tarefa de checklist nÃ£o encontrada.')

        const current = trip.snapshot.checklist[checklistIndex]
        if ((current.status ?? '') === status) return

        const updatedChecklist = trip.snapshot.checklist.slice()
        updatedChecklist[checklistIndex] = { ...current, status }

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            checklist: updatedChecklist,
          },
        })

        const changes: ChangeHistoryRecord[] = []
        collectChecklistChange(
          changes,
          tripId,
          checklistId,
          'status',
          current.status ?? '',
          status,
          actionGroupId,
          now,
        )
        for (const change of changes) await tripDocumentDatabase.changeHistory.put(change)
      },
    )
  }

  async deleteExpense(tripId: string, expenseId: string) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')
        const expenseIndex = trip.snapshot.expenses.findIndex((entry) => entry.id === expenseId)
        if (expenseIndex < 0) throw new Error('Gasto nÃ£o encontrado.')

        const current = trip.snapshot.expenses[expenseIndex]
        const updatedExpenses = trip.snapshot.expenses.filter((entry) => entry.id !== expenseId)
        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            expenses: updatedExpenses,
          },
        })

        await tripDocumentDatabase.changeHistory.put(
          createHistoryEntry(
            'expense',
            tripId,
            expenseId,
            '__deleted',
            current,
            null,
            actionGroupId,
            now,
          ),
        )
      },
    )
  }

  async updateExchangeRate(
    tripId: string,
    currency: 'EUR' | 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD',
    perEur: number,
  ) {
    if (currency === 'EUR') throw new Error('A taxa de EUR Ã© sempre 1.')
    if (!Number.isFinite(perEur) || perEur <= 0) throw new Error('Taxa por EUR invÃ¡lida.')

    const now = new Date().toISOString()
    await tripDocumentDatabase.transaction('rw', tripDocumentDatabase.tripDocuments, async () => {
      const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
      if (!trip) throw new Error('Viagem nÃ£o encontrada.')

      const rates = trip.snapshot.exchangeRates.slice()
      const index = rates.findIndex((entry) => entry.currency === currency)
      if (index >= 0) {
        rates[index] = { ...rates[index], perEur }
      } else {
        rates.push({ currency, perEur })
      }

      await tripDocumentDatabase.tripDocuments.put({
        ...trip,
        updatedAt: now,
        source: 'manual',
        snapshot: {
          ...trip.snapshot,
          exchangeRates: rates,
        },
      })
    })
  }

  async setOptionGroupActiveOption(
    tripId: string,
    optionGroupId: string,
    activeOptionId: string | null,
  ) {
    const actionGroupId = createUuid()
    const now = new Date().toISOString()

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')
        const groupIndex = trip.snapshot.optionGroups.findIndex((entry) => entry.id === optionGroupId)
        if (groupIndex < 0) throw new Error('Grupo de opÃ§Ãµes nÃ£o encontrado.')

        const current = trip.snapshot.optionGroups[groupIndex]
        if (
          activeOptionId !== null &&
          !current.options.some((option) => option.id === activeOptionId)
        ) {
          throw new Error('OpÃ§Ã£o ativa invÃ¡lida para este grupo.')
        }

        const nextActiveOptionId = activeOptionId
        if ((current.activeOptionId ?? null) === nextActiveOptionId) return

        const updatedOptionGroups = trip.snapshot.optionGroups.slice()
        updatedOptionGroups[groupIndex] = { ...current, activeOptionId: nextActiveOptionId }

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            optionGroups: updatedOptionGroups,
          },
        })

        const changes: ChangeHistoryRecord[] = []
        collectOptionGroupChange(
          changes,
          tripId,
          optionGroupId,
          'activeOptionId',
          current.activeOptionId ?? null,
          nextActiveOptionId,
          actionGroupId,
          now,
        )
        for (const change of changes) await tripDocumentDatabase.changeHistory.put(change)
      },
    )
  }

  async undoLastAction(tripId: string) {
    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const history = await tripDocumentDatabase.changeHistory
          .where('tripId')
          .equals(tripId)
          .reverse()
          .sortBy('timestamp')
        const last = history.find((entry) => entry.undoneAt === null && entry.origin === 'manual')
        if (!last) throw new Error('NÃ£o hÃ¡ aÃ§Ãµes para anular.')

        const groupEntries = history.filter(
          (entry) =>
            entry.actionGroupId === last.actionGroupId &&
            entry.undoneAt === null &&
            entry.origin === 'manual',
        )
        if (groupEntries.length === 0) throw new Error('NÃ£o hÃ¡ aÃ§Ãµes para anular.')

        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')
        const now = new Date().toISOString()
        const updatedActivities = trip.snapshot.activities.slice()
        const updatedBases = trip.snapshot.bases.slice()
        const updatedDays = trip.snapshot.days.slice()
        const updatedOptionGroups = trip.snapshot.optionGroups.slice()
        const updatedChecklist = trip.snapshot.checklist.slice()
        let updatedExpenses = trip.snapshot.expenses.slice()

        for (const entry of groupEntries) {
          const beforeValue = parseJsonValue(entry.beforeJson)
          if (entry.entityType === 'activity') {
            const activityIndex = updatedActivities.findIndex((activity) => activity.id === entry.entityId)
            if (activityIndex < 0) continue
            const next = applyActivityBeforeValue(updatedActivities[activityIndex], entry.field, beforeValue)
            if (!next) continue
            updatedActivities[activityIndex] = next
            continue
          }
          if (entry.entityType === 'base') {
            const baseIndex = updatedBases.findIndex((base) => base.id === entry.entityId)
            if (baseIndex < 0) continue
            updatedBases[baseIndex] = applyBaseBeforeValue(updatedBases[baseIndex], entry.field, beforeValue)
            continue
          }
          if (entry.entityType === 'day') {
            const dayIndex = updatedDays.findIndex((day) => day.id === entry.entityId)
            if (dayIndex < 0) continue
            updatedDays[dayIndex] = applyDayBeforeValue(updatedDays[dayIndex], entry.field, beforeValue)
            continue
          }
          if (entry.entityType === 'expense') {
            updatedExpenses = applyExpenseBeforeValue(
              updatedExpenses,
              entry.entityId,
              entry.field,
              beforeValue,
            )
            continue
          }
          if (entry.entityType === 'optionGroup') {
            const optionGroupIndex = updatedOptionGroups.findIndex(
              (optionGroup) => optionGroup.id === entry.entityId,
            )
            if (optionGroupIndex < 0) continue
            updatedOptionGroups[optionGroupIndex] = applyOptionGroupBeforeValue(
              updatedOptionGroups[optionGroupIndex],
              entry.field,
              beforeValue,
            )
            continue
          }
          if (entry.entityType === 'checklist') {
            const checklistIndex = updatedChecklist.findIndex((task) => task.id === entry.entityId)
            if (checklistIndex < 0) continue
            updatedChecklist[checklistIndex] = applyChecklistBeforeValue(
              updatedChecklist[checklistIndex],
              entry.field,
              beforeValue,
            )
          }
        }

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          source: 'manual',
          updatedAt: now,
          snapshot: {
            ...trip.snapshot,
            activities: updatedActivities,
            bases: updatedBases,
            days: updatedDays,
            optionGroups: updatedOptionGroups,
            checklist: updatedChecklist,
            expenses: updatedExpenses,
          },
        })

        for (const entry of groupEntries) {
          await tripDocumentDatabase.changeHistory.put({
            ...entry,
            undoneAt: now,
          })
        }
      },
    )
  }

  async restoreHistoryEntry(tripId: string, historyId: string) {
    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')

        const historyEntry = await tripDocumentDatabase.changeHistory.get(historyId)
        if (!historyEntry || historyEntry.tripId !== tripId) {
          throw new Error('Entrada de histÃ³rico nÃ£o encontrada.')
        }

        const beforeValue = parseJsonValue(historyEntry.beforeJson)
        const now = new Date().toISOString()
        const actionGroupId = createUuid()
        const updatedActivities = trip.snapshot.activities.slice()
        const updatedBases = trip.snapshot.bases.slice()
        const updatedDays = trip.snapshot.days.slice()
        const updatedOptionGroups = trip.snapshot.optionGroups.slice()
        const updatedChecklist = trip.snapshot.checklist.slice()
        let updatedExpenses = trip.snapshot.expenses.slice()

        let currentValue: unknown
        if (historyEntry.entityType === 'activity') {
          const activityIndex = updatedActivities.findIndex(
            (activity) => activity.id === historyEntry.entityId,
          )
          if (activityIndex < 0) throw new Error('Atividade nÃ£o encontrada para restauro.')
          currentValue = readActivityFieldValue(updatedActivities[activityIndex], historyEntry.field)
          const next = applyActivityBeforeValue(updatedActivities[activityIndex], historyEntry.field, beforeValue)
          if (!next) throw new Error('Campo de atividade nÃ£o suportado para restauro.')
          updatedActivities[activityIndex] = next
        } else if (historyEntry.entityType === 'base') {
          const baseIndex = updatedBases.findIndex((base) => base.id === historyEntry.entityId)
          if (baseIndex < 0) throw new Error('Base nÃ£o encontrada para restauro.')
          currentValue = readBaseFieldValue(updatedBases[baseIndex], historyEntry.field)
          updatedBases[baseIndex] = applyBaseBeforeValue(updatedBases[baseIndex], historyEntry.field, beforeValue)
        } else if (historyEntry.entityType === 'day') {
          const dayIndex = updatedDays.findIndex((day) => day.id === historyEntry.entityId)
          if (dayIndex < 0) throw new Error('Dia nÃ£o encontrado para restauro.')
          currentValue = readDayFieldValue(updatedDays[dayIndex], historyEntry.field)
          updatedDays[dayIndex] = applyDayBeforeValue(updatedDays[dayIndex], historyEntry.field, beforeValue)
        } else if (historyEntry.entityType === 'expense') {
          currentValue = readExpenseFieldValue(updatedExpenses, historyEntry.entityId, historyEntry.field)
          updatedExpenses = applyExpenseBeforeValue(
            updatedExpenses,
            historyEntry.entityId,
            historyEntry.field,
            beforeValue,
          )
        } else if (historyEntry.entityType === 'optionGroup') {
          const optionGroupIndex = updatedOptionGroups.findIndex(
            (optionGroup) => optionGroup.id === historyEntry.entityId,
          )
          if (optionGroupIndex < 0) throw new Error('Grupo de opÃ§Ãµes nÃ£o encontrado para restauro.')
          currentValue = readOptionGroupFieldValue(updatedOptionGroups[optionGroupIndex], historyEntry.field)
          updatedOptionGroups[optionGroupIndex] = applyOptionGroupBeforeValue(
            updatedOptionGroups[optionGroupIndex],
            historyEntry.field,
            beforeValue,
          )
        } else if (historyEntry.entityType === 'checklist') {
          const checklistIndex = updatedChecklist.findIndex((task) => task.id === historyEntry.entityId)
          if (checklistIndex < 0) throw new Error('Tarefa de checklist nÃ£o encontrada para restauro.')
          currentValue = readChecklistFieldValue(updatedChecklist[checklistIndex], historyEntry.field)
          updatedChecklist[checklistIndex] = applyChecklistBeforeValue(
            updatedChecklist[checklistIndex],
            historyEntry.field,
            beforeValue,
          )
        } else {
          throw new Error('Tipo de entidade nÃ£o suportado para restauro.')
        }

        if (JSON.stringify(currentValue) === JSON.stringify(beforeValue)) return

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          source: 'manual',
          updatedAt: now,
          snapshot: {
            ...trip.snapshot,
            activities: updatedActivities,
            bases: updatedBases,
            days: updatedDays,
            optionGroups: updatedOptionGroups,
            checklist: updatedChecklist,
            expenses: updatedExpenses,
          },
        })

        await tripDocumentDatabase.changeHistory.put({
          id: createUuid(),
          tripId,
          timestamp: now,
          entityType: historyEntry.entityType,
          entityId: historyEntry.entityId,
          field: historyEntry.field,
          beforeJson: JSON.stringify(currentValue),
          afterJson: JSON.stringify(beforeValue),
          origin: 'manual',
          actionGroupId,
          undoneAt: null,
        })
      },
    )
  }

  async listDeletedActivities(tripId: string) {
    const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
    if (!trip) throw new Error('Viagem nÃ£o encontrada.')
    return trip.snapshot.activities
      .filter((entry) => (entry as TrashAwareActivity).deletedAt)
      .sort((a, b) =>
        ((b as TrashAwareActivity).deletedAt ?? '').localeCompare(
          (a as TrashAwareActivity).deletedAt ?? '',
        ),
      )
      .map((entry) => ({
        id: entry.id,
        title: entry.title,
        dayId: entry.dayId,
        deletedAt: (entry as TrashAwareActivity).deletedAt ?? '',
      }))
  }

  async softDeleteActivity(tripId: string, activityId: string) {
    await this.setActivityDeletedState(tripId, activityId, true)
  }

  async restoreDeletedActivity(tripId: string, activityId: string) {
    await this.setActivityDeletedState(tripId, activityId, false)
  }

  observeTrips(onChange: (value: TripSummary[]) => void) {
    const subscription = liveQuery(() => this.listTrips()).subscribe({
      next: onChange,
      error: (error: unknown) => console.error('Falha ao observar viagens locais.', error),
    })

    return () => subscription.unsubscribe()
  }

  private async setActivityDeletedState(tripId: string, activityId: string, deleted: boolean) {
    const now = new Date().toISOString()
    const actionGroupId = createUuid()

    await tripDocumentDatabase.transaction(
      'rw',
      tripDocumentDatabase.tripDocuments,
      tripDocumentDatabase.changeHistory,
      async () => {
        const trip = await tripDocumentDatabase.tripDocuments.get(tripId)
        if (!trip) throw new Error('Viagem nÃ£o encontrada.')

        const activityIndex = trip.snapshot.activities.findIndex((entry) => entry.id === activityId)
        if (activityIndex < 0) throw new Error('Atividade nÃ£o encontrada.')

        const current = trip.snapshot.activities[activityIndex] as TrashAwareActivity
        const beforeValue = current.deletedAt ?? null
        const afterValue = deleted ? now : null
        if (beforeValue === afterValue) return

        const updatedActivities = trip.snapshot.activities.slice()
        updatedActivities[activityIndex] = { ...current, deletedAt: afterValue }

        await tripDocumentDatabase.tripDocuments.put({
          ...trip,
          updatedAt: now,
          source: 'manual',
          snapshot: {
            ...trip.snapshot,
            activities: updatedActivities,
          },
        })

        await tripDocumentDatabase.changeHistory.put(
          createHistoryEntry(
            'activity',
            tripId,
            activityId,
            'deletedAt',
            beforeValue,
            afterValue,
            actionGroupId,
            now,
          ),
        )
      },
    )
  }
}

function toSummary(record: TripDocumentRecord): TripSummary {
  return {
    id: record.id,
    name: record.name,
    startDate: record.startDate,
    endDate: record.endDate,
    updatedAt: record.updatedAt,
  }
}

export const tripDocumentRepository = new TripDocumentRepository()

function toHistoryEntry(record: ChangeHistoryRecord): TripChangeHistoryEntry {
  return {
    id: record.id,
    timestamp: record.timestamp,
    entityType: record.entityType,
    entityId: record.entityId,
    field: record.field,
    beforeValue: parseJsonValue(record.beforeJson),
    afterValue: parseJsonValue(record.afterJson),
    origin: record.origin,
    actionGroupId: record.actionGroupId,
    undoneAt: record.undoneAt,
  }
}

function parseJsonValue(value: string) {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value
  }
}

function createHistoryEntry(
  entityType: 'activity' | 'base' | 'day' | 'expense' | 'optionGroup' | 'checklist',
  tripId: string,
  entityId: string,
  field: string,
  beforeValue: unknown,
  afterValue: unknown,
  actionGroupId: string,
  timestamp: string,
): ChangeHistoryRecord {
  return {
    id: createUuid(),
    tripId,
    timestamp,
    entityType,
    entityId,
    field,
    beforeJson: JSON.stringify(beforeValue),
    afterJson: JSON.stringify(afterValue),
    origin: 'manual',
    actionGroupId,
    undoneAt: null,
  }
}

function pushActivityChange(
  changes: ChangeHistoryRecord[],
  tripId: string,
  activityId: string,
  field: string,
  beforeValue: unknown,
  afterValue: unknown,
  actionGroupId: string,
  timestamp: string,
) {
  if (JSON.stringify(beforeValue) === JSON.stringify(afterValue)) return
  changes.push(
    createHistoryEntry(
      'activity',
      tripId,
      activityId,
      field,
      beforeValue,
      afterValue,
      actionGroupId,
      timestamp,
    ),
  )
}

function collectChecklistChange(
  changes: ChangeHistoryRecord[],
  tripId: string,
  checklistId: string,
  field: ChecklistEditableField,
  beforeValue: unknown,
  afterValue: unknown,
  actionGroupId: string,
  timestamp: string,
) {
  if (JSON.stringify(beforeValue) === JSON.stringify(afterValue)) return
  changes.push(
    createHistoryEntry(
      'checklist',
      tripId,
      checklistId,
      field,
      beforeValue,
      afterValue,
      actionGroupId,
      timestamp,
    ),
  )
}

function collectOptionGroupChange(
  changes: ChangeHistoryRecord[],
  tripId: string,
  optionGroupId: string,
  field: OptionGroupEditableField,
  beforeValue: unknown,
  afterValue: unknown,
  actionGroupId: string,
  timestamp: string,
) {
  if (JSON.stringify(beforeValue) === JSON.stringify(afterValue)) return
  changes.push(
    createHistoryEntry(
      'optionGroup',
      tripId,
      optionGroupId,
      field,
      beforeValue,
      afterValue,
      actionGroupId,
      timestamp,
    ),
  )
}

function collectExpenseChange(
  changes: ChangeHistoryRecord[],
  tripId: string,
  expenseId: string,
  field: ExpenseEditableField,
  beforeValue: unknown,
  afterValue: unknown,
  actionGroupId: string,
  timestamp: string,
) {
  if (JSON.stringify(beforeValue) === JSON.stringify(afterValue)) return
  changes.push(
    createHistoryEntry(
      'expense',
      tripId,
      expenseId,
      field,
      beforeValue,
      afterValue,
      actionGroupId,
      timestamp,
    ),
  )
}

function collectBaseChange(
  changes: ChangeHistoryRecord[],
  tripId: string,
  baseId: string,
  field: BaseEditableField,
  beforeValue: unknown,
  afterValue: unknown,
  actionGroupId: string,
  timestamp: string,
) {
  if (JSON.stringify(beforeValue) === JSON.stringify(afterValue)) return
  changes.push(
    createHistoryEntry(
      'base',
      tripId,
      baseId,
      field,
      beforeValue,
      afterValue,
      actionGroupId,
      timestamp,
    ),
  )
}

function collectDayChange(
  changes: ChangeHistoryRecord[],
  tripId: string,
  dayId: string,
  field: DayEditableField,
  beforeValue: unknown,
  afterValue: unknown,
  actionGroupId: string,
  timestamp: string,
) {
  if (JSON.stringify(beforeValue) === JSON.stringify(afterValue)) return
  changes.push(
    createHistoryEntry('day', tripId, dayId, field, beforeValue, afterValue, actionGroupId, timestamp),
  )
}

function normalizeTimeValue(value: string | null) {
  if (!value) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function normalizeDateValue(value: string | null) {
  if (!value) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function isPriority(value: unknown): value is ActivityPriority {
  return value === 'mandatory' || value === 'recommended' || value === 'optional'
}

function applyActivityBeforeValue(
  activity: TripFileV1['activities'][number],
  field: string,
  beforeValue: unknown,
): TripFileV1['activities'][number] | null {
  if (field === 'executionStatus') {
    if (beforeValue !== 'todo' && beforeValue !== 'done' && beforeValue !== 'skipped') return null
    return {
      ...activity,
      executionStatus: beforeValue as TripFileV1['activities'][number]['executionStatus'],
    }
  }
  if (field === 'rating') {
    if (beforeValue !== null && typeof beforeValue !== 'number') return null
    return { ...activity, rating: beforeValue }
  }
  if (field === 'notes') {
    if (typeof beforeValue !== 'string') return null
    return { ...activity, notes: beforeValue }
  }
  if (field === 'deletedAt') {
    if (beforeValue !== null && typeof beforeValue !== 'string') return null
    return {
      ...(activity as TrashAwareActivity),
      deletedAt: beforeValue,
    }
  }
  if (field === 'title') {
    if (typeof beforeValue !== 'string') return null
    return { ...activity, title: beforeValue }
  }
  if (field === 'startTime') {
    if (beforeValue !== null && typeof beforeValue !== 'string') return null
    return { ...activity, startTime: beforeValue }
  }
  if (field === 'endTime') {
    if (beforeValue !== null && typeof beforeValue !== 'string') return null
    return { ...activity, endTime: beforeValue }
  }
  if (field === 'category') {
    if (typeof beforeValue !== 'string') return null
    return { ...activity, category: beforeValue }
  }
  if (field === 'priority') {
    if (!isPriority(beforeValue)) return null
    return { ...activity, priority: beforeValue }
  }
  return null
}

function readActivityFieldValue(activity: TripFileV1['activities'][number], field: string) {
  if (field === 'executionStatus') return activity.executionStatus
  if (field === 'rating') return activity.rating ?? null
  if (field === 'notes') return activity.notes ?? ''
  if (field === 'deletedAt') return (activity as TrashAwareActivity).deletedAt ?? null
  if (field === 'title') return activity.title
  if (field === 'startTime') return activity.startTime ?? null
  if (field === 'endTime') return activity.endTime ?? null
  if (field === 'category') return activity.category
  if (field === 'priority') return activity.priority
  throw new Error('Campo de atividade nÃ£o suportado.')
}

function readBaseFieldValue(base: TripFileV1['bases'][number], field: string) {
  if (field === 'name') return base.name
  if (field === 'checkIn') return base.checkIn ?? null
  if (field === 'checkOut') return base.checkOut ?? null
  if (field === 'recommendedAreas') return base.recommendedAreas ?? ''
  if (field === 'avoidAreas') return base.avoidAreas ?? ''
  if (field === 'payment') return base.payment ?? ''
  throw new Error('Campo de base nÃ£o suportado.')
}

function applyBaseBeforeValue(
  base: TripFileV1['bases'][number],
  field: string,
  beforeValue: unknown,
) {
  if (field === 'name') {
    if (typeof beforeValue !== 'string') throw new Error('Valor de nome invÃ¡lido no histÃ³rico.')
    return { ...base, name: beforeValue }
  }
  if (field === 'checkIn') {
    if (beforeValue !== null && typeof beforeValue !== 'string') {
      throw new Error('Valor de check-in invÃ¡lido no histÃ³rico.')
    }
    return { ...base, checkIn: beforeValue }
  }
  if (field === 'checkOut') {
    if (beforeValue !== null && typeof beforeValue !== 'string') {
      throw new Error('Valor de check-out invÃ¡lido no histÃ³rico.')
    }
    return { ...base, checkOut: beforeValue }
  }
  if (field === 'recommendedAreas') {
    if (typeof beforeValue !== 'string') throw new Error('Valor de zonas recomendado invÃ¡lido.')
    return { ...base, recommendedAreas: beforeValue }
  }
  if (field === 'avoidAreas') {
    if (typeof beforeValue !== 'string') throw new Error('Valor de zonas a evitar invÃ¡lido.')
    return { ...base, avoidAreas: beforeValue }
  }
  if (field === 'payment') {
    if (typeof beforeValue !== 'string') throw new Error('Valor de pagamento invÃ¡lido.')
    return { ...base, payment: beforeValue }
  }
  throw new Error('Campo de base nÃ£o suportado para restauro.')
}

function readDayFieldValue(day: TripFileV1['days'][number], field: string) {
  if (field === 'baseId') return day.baseId ?? null
  if (field === 'summary') return day.summary ?? ''
  if (field === 'notes') return day.notes ?? ''
  if (field === 'status') return day.status ?? ''
  throw new Error('Campo de dia nÃ£o suportado.')
}

function applyDayBeforeValue(
  day: TripFileV1['days'][number],
  field: string,
  beforeValue: unknown,
) {
  if (field === 'baseId') {
    if (beforeValue !== null && typeof beforeValue !== 'string') {
      throw new Error('Valor de baseId invÃ¡lido no histÃ³rico.')
    }
    return { ...day, baseId: beforeValue }
  }
  if (field === 'summary') {
    if (typeof beforeValue !== 'string') throw new Error('Valor de resumo invÃ¡lido no histÃ³rico.')
    return { ...day, summary: beforeValue }
  }
  if (field === 'notes') {
    if (typeof beforeValue !== 'string') throw new Error('Valor de notas invÃ¡lido no histÃ³rico.')
    return { ...day, notes: beforeValue }
  }
  if (field === 'status') {
    if (typeof beforeValue !== 'string') throw new Error('Valor de estado invÃ¡lido no histÃ³rico.')
    return { ...day, status: beforeValue }
  }
  throw new Error('Campo de dia nÃ£o suportado para restauro.')
}

function readChecklistFieldValue(
  checklist: TripFileV1['checklist'][number],
  field: string,
) {
  if (field === 'status') return checklist.status ?? ''
  throw new Error('Campo de checklist nÃ£o suportado.')
}

function applyChecklistBeforeValue(
  checklist: TripFileV1['checklist'][number],
  field: string,
  beforeValue: unknown,
) {
  if (field === 'status') {
    if (typeof beforeValue !== 'string') throw new Error('Valor de estado invÃ¡lido no histÃ³rico.')
    return { ...checklist, status: beforeValue }
  }
  throw new Error('Campo de checklist nÃ£o suportado para restauro.')
}

function readOptionGroupFieldValue(
  optionGroup: TripFileV1['optionGroups'][number],
  field: string,
) {
  if (field === 'activeOptionId') return optionGroup.activeOptionId ?? null
  throw new Error('Campo de grupo de opÃ§Ãµes nÃ£o suportado.')
}

function applyOptionGroupBeforeValue(
  optionGroup: TripFileV1['optionGroups'][number],
  field: string,
  beforeValue: unknown,
) {
  if (field === 'activeOptionId') {
    if (beforeValue !== null && typeof beforeValue !== 'string') {
      throw new Error('Valor de activeOptionId invÃ¡lido no histÃ³rico.')
    }
    return { ...optionGroup, activeOptionId: beforeValue }
  }
  throw new Error('Campo de grupo de opÃ§Ãµes nÃ£o suportado para restauro.')
}

function readExpenseFieldValue(
  expenses: TripFileV1['expenses'],
  expenseId: string,
  field: string,
) {
  const expense = expenses.find((entry) => entry.id === expenseId)
  if (field === '__created') return expense ?? null
  if (field === '__deleted') return expense ?? null
  if (!expense) throw new Error('Gasto nÃ£o encontrado para restauro.')
  if (field === 'date') return expense.date
  if (field === 'category') return expense.category
  if (field === 'amount') return expense.amount
  if (field === 'currency') return expense.currency
  if (field === 'perEurRate') return expense.perEurRate
  if (field === 'amountEur') return expense.amountEur ?? null
  if (field === 'status') return expense.status
  if (field === 'notes') return expense.notes ?? ''
  throw new Error('Campo de gasto nÃ£o suportado.')
}

function applyExpenseBeforeValue(
  expenses: TripFileV1['expenses'],
  expenseId: string,
  field: string,
  beforeValue: unknown,
): TripFileV1['expenses'] {
  if (field === '__created') {
    return expenses.filter((entry) => entry.id !== expenseId)
  }
  if (field === '__deleted') {
    if (!isRecord(beforeValue) || typeof beforeValue.id !== 'string') {
      throw new Error('Valor de restauro de gasto invÃ¡lido.')
    }
    const restored = beforeValue as TripFileV1['expenses'][number]
    return [...expenses.filter((entry) => entry.id !== expenseId), restored]
  }

  const index = expenses.findIndex((entry) => entry.id === expenseId)
  if (index < 0) throw new Error('Gasto nÃ£o encontrado para restauro.')
  const current = expenses[index]
  const updated = expenses.slice()

  if (field === 'date') {
    if (typeof beforeValue !== 'string') throw new Error('Data de gasto invÃ¡lida no histÃ³rico.')
    updated[index] = { ...current, date: beforeValue }
    return updated
  }
  if (field === 'category') {
    if (typeof beforeValue !== 'string') throw new Error('Categoria de gasto invÃ¡lida no histÃ³rico.')
    updated[index] = { ...current, category: beforeValue }
    return updated
  }
  if (field === 'amount') {
    if (typeof beforeValue !== 'number') throw new Error('Valor de gasto invÃ¡lido no histÃ³rico.')
    updated[index] = { ...current, amount: beforeValue }
    return updated
  }
  if (field === 'currency') {
    if (
      beforeValue !== 'EUR' &&
      beforeValue !== 'VND' &&
      beforeValue !== 'THB' &&
      beforeValue !== 'KHR' &&
      beforeValue !== 'USD' &&
      beforeValue !== 'SGD'
    ) {
      throw new Error('Moeda de gasto invÃ¡lida no histÃ³rico.')
    }
    updated[index] = { ...current, currency: beforeValue }
    return updated
  }
  if (field === 'perEurRate') {
    if (typeof beforeValue !== 'number') throw new Error('Taxa de cÃ¢mbio invÃ¡lida no histÃ³rico.')
    updated[index] = { ...current, perEurRate: beforeValue }
    return updated
  }
  if (field === 'amountEur') {
    if (beforeValue !== null && typeof beforeValue !== 'number') {
      throw new Error('Montante em EUR invÃ¡lido no histÃ³rico.')
    }
    updated[index] = { ...current, amountEur: beforeValue ?? undefined }
    return updated
  }
  if (field === 'status') {
    if (beforeValue !== 'estimated' && beforeValue !== 'reserved' && beforeValue !== 'paid') {
      throw new Error('Estado de gasto invÃ¡lido no histÃ³rico.')
    }
    updated[index] = { ...current, status: beforeValue }
    return updated
  }
  if (field === 'notes') {
    if (typeof beforeValue !== 'string') throw new Error('Notas de gasto invÃ¡lidas no histÃ³rico.')
    updated[index] = { ...current, notes: beforeValue }
    return updated
  }

  throw new Error('Campo de gasto nÃ£o suportado para restauro.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isIsoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function roundTo2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

