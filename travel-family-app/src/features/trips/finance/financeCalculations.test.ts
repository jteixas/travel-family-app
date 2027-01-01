import { describe, expect, it } from 'vitest'
import type { TripFileV1 } from '../model/tripSchema.ts'
import {
  applyContingency,
  summarizePaidByBase,
  summarizePaidByCategory,
  summarizePaidByDate,
} from './financeCalculations.ts'

describe('financeCalculations', () => {
  it('applies contingency to the three accepted reference totals', () => {
    expect(applyContingency(8070, 10)).toBe(8877)
    expect(applyContingency(12105, 12)).toBe(13557.6)
    expect(applyContingency(15340, 15)).toBe(17641)
  })

  it('calculates paid totals by category, day and base', () => {
    const snapshot: TripFileV1 = {
      schemaVersion: '1.0',
      trip: {
        id: 'trip-test',
        name: 'Teste',
        startDate: '2027-01-01',
        endDate: '2027-01-03',
        travellers: 2,
        baseCurrency: 'EUR',
      },
      exchangeRates: [{ currency: 'VND', perEur: 40000 }],
      bases: [
        {
          id: 'base-1',
          name: 'Hanói',
          recommendedAreas: '',
          avoidAreas: '',
          tips: [],
          warnings: [],
          apps: [],
          payment: '',
        },
        {
          id: 'base-2',
          name: 'Ha Long',
          recommendedAreas: '',
          avoidAreas: '',
          tips: [],
          warnings: [],
          apps: [],
          payment: '',
        },
      ],
      days: [
        {
          id: 'day-1',
          date: '2027-01-01',
          number: 1,
          baseId: 'base-1',
          summary: '',
          notes: '',
          status: 'planned',
        },
        {
          id: 'day-2',
          date: '2027-01-02',
          number: 2,
          baseId: 'base-1',
          summary: '',
          notes: '',
          status: 'planned',
        },
      ],
      places: [],
      activities: [],
      optionGroups: [],
      transfers: [],
      walkingRoutes: [],
      budget: {
        contingencyPct: { economy: 10, realistic: 12, comfort: 15 },
        lines: [],
      },
      expenses: [
        {
          id: 'exp-1',
          date: '2027-01-01',
          category: 'Comida',
          amount: 100,
          currency: 'EUR',
          perEurRate: 1,
          status: 'paid',
          notes: '',
        },
        {
          id: 'exp-2',
          date: '2027-01-01',
          category: 'Transportes',
          amount: 20000,
          currency: 'VND',
          perEurRate: 40000,
          status: 'paid',
          notes: '',
        },
        {
          id: 'exp-3',
          date: '2027-01-02',
          category: 'Comida',
          amount: 10,
          currency: 'EUR',
          perEurRate: 1,
          status: 'reserved',
          notes: '',
        },
        {
          id: 'exp-4',
          date: '2027-01-02',
          category: 'Comida',
          amount: 20,
          currency: 'EUR',
          perEurRate: 1,
          baseId: 'base-2',
          status: 'paid',
          notes: '',
        },
      ],
      checklist: [],
    }

    expect(summarizePaidByCategory(snapshot)).toEqual([
      ['Comida', 120],
      ['Transportes', 0.5],
    ])
    expect(summarizePaidByDate(snapshot)).toEqual([
      ['2027-01-01', 100.5],
      ['2027-01-02', 20],
    ])
    expect(summarizePaidByBase(snapshot)).toEqual([
      ['Hanói', 100.5],
      ['Ha Long', 20],
    ])
  })
})
