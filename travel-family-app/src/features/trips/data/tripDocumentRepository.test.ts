import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { TripFileV1 } from '../model/tripSchema.ts'
import { tripDocumentDatabase } from './tripDocumentDatabase.ts'
import { tripDocumentRepository } from './tripDocumentRepository.ts'

const baseSnapshot: TripFileV1 = {
  schemaVersion: '1.0',
  trip: {
    id: 'trip-repo-test',
    name: 'Teste',
    startDate: '2027-01-01',
    endDate: '2027-01-03',
    travellers: 2,
    baseCurrency: 'EUR',
  },
  exchangeRates: [{ currency: 'VND', perEur: 40000 }],
  bases: [],
  days: [],
  places: [],
  activities: [],
  optionGroups: [],
  transfers: [],
  walkingRoutes: [],
  budget: {
    contingencyPct: { economy: 10, realistic: 12, comfort: 15 },
    lines: [],
  },
  expenses: [],
  checklist: [],
}

beforeEach(async () => {
  await tripDocumentDatabase.changeHistory.clear()
  await tripDocumentDatabase.workspaceBackups.clear()
  await tripDocumentDatabase.tripDocuments.clear()
})

describe('tripDocumentRepository expenses', () => {
  it('adds, updates, deletes and undoes expense deletion', async () => {
    await tripDocumentRepository.saveTripDocument(baseSnapshot, 'import')

    await tripDocumentRepository.addExpense(baseSnapshot.trip.id, {
      date: '2027-01-01',
      category: 'Comida',
      amount: 100,
      currency: 'EUR',
      perEurRate: 1,
      status: 'paid',
      notes: '',
    })

    const afterCreate = await tripDocumentRepository.getTripDocument(baseSnapshot.trip.id)
    expect(afterCreate?.snapshot.expenses).toHaveLength(1)
    const expenseId = afterCreate?.snapshot.expenses[0]?.id
    expect(expenseId).toBeTruthy()
    if (!expenseId) throw new Error('Expense ID missing.')

    await tripDocumentRepository.updateExpense(baseSnapshot.trip.id, expenseId, {
      date: '2027-01-02',
      category: 'Transportes',
      amount: 50,
      currency: 'EUR',
      perEurRate: 1,
      status: 'reserved',
      notes: 'Alterado',
    })

    const afterUpdate = await tripDocumentRepository.getTripDocument(baseSnapshot.trip.id)
    expect(afterUpdate?.snapshot.expenses[0]?.category).toBe('Transportes')
    expect(afterUpdate?.snapshot.expenses[0]?.status).toBe('reserved')

    await tripDocumentRepository.deleteExpense(baseSnapshot.trip.id, expenseId)
    const afterDelete = await tripDocumentRepository.getTripDocument(baseSnapshot.trip.id)
    expect(afterDelete?.snapshot.expenses).toHaveLength(0)

    await tripDocumentRepository.undoLastAction(baseSnapshot.trip.id)
    const afterUndo = await tripDocumentRepository.getTripDocument(baseSnapshot.trip.id)
    expect(afterUndo?.snapshot.expenses).toHaveLength(1)
    expect(afterUndo?.snapshot.expenses[0]?.id).toBe(expenseId)
  })
})

describe('tripDocumentRepository option groups', () => {
  it('updates active option and supports undo', async () => {
    const snapshotWithOptions: TripFileV1 = {
      ...baseSnapshot,
      optionGroups: [
        {
          id: 'group-1',
          type: 'hotel',
          baseId: 'base-1',
          dayId: null,
          activeOptionId: null,
          options: [
            {
              id: 'opt-1',
              name: 'Hotel A',
              priceMin: 120,
              priceMax: 180,
              priceUnit: 'night',
              currency: 'EUR',
              rating: '',
              pros: '',
              alerts: '',
              url: '',
              bookingStatus: '',
              freeCancellationUntil: null,
            },
            {
              id: 'opt-2',
              name: 'Hotel B',
              priceMin: 90,
              priceMax: 140,
              priceUnit: 'night',
              currency: 'EUR',
              rating: '',
              pros: '',
              alerts: '',
              url: '',
              bookingStatus: '',
              freeCancellationUntil: null,
            },
          ],
        },
      ],
    }

    await tripDocumentRepository.saveTripDocument(snapshotWithOptions, 'import')

    await tripDocumentRepository.setOptionGroupActiveOption(baseSnapshot.trip.id, 'group-1', 'opt-2')
    const afterSet = await tripDocumentRepository.getTripDocument(baseSnapshot.trip.id)
    expect(afterSet?.snapshot.optionGroups[0]?.activeOptionId).toBe('opt-2')

    await tripDocumentRepository.undoLastAction(baseSnapshot.trip.id)
    const afterUndo = await tripDocumentRepository.getTripDocument(baseSnapshot.trip.id)
    expect(afterUndo?.snapshot.optionGroups[0]?.activeOptionId).toBeNull()
  })
})

describe('tripDocumentRepository checklist', () => {
  it('updates checklist status and supports undo', async () => {
    const snapshotWithChecklist: TripFileV1 = {
      ...baseSnapshot,
      checklist: [
        {
          id: 'check-1',
          task: 'Pedir visto',
          period: '',
          dueDate: '2027-01-15',
          priority: 'high',
          status: 'todo',
          notes: '',
        },
      ],
    }

    await tripDocumentRepository.saveTripDocument(snapshotWithChecklist, 'import')

    await tripDocumentRepository.updateChecklistStatus(baseSnapshot.trip.id, 'check-1', 'done')
    const afterUpdate = await tripDocumentRepository.getTripDocument(baseSnapshot.trip.id)
    expect(afterUpdate?.snapshot.checklist[0]?.status).toBe('done')

    await tripDocumentRepository.undoLastAction(baseSnapshot.trip.id)
    const afterUndo = await tripDocumentRepository.getTripDocument(baseSnapshot.trip.id)
    expect(afterUndo?.snapshot.checklist[0]?.status).toBe('todo')
  })
})
