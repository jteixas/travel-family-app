import { describe, expect, it } from 'vitest'
import type { TripFileV1 } from '../model/tripSchema.ts'
import { buildTripSummaryHtml, calculateTripSummary } from './tripSummary.ts'

describe('tripSummary', () => {
  it('calculates completion, walking and budget totals', () => {
    const snapshot: TripFileV1 = {
      schemaVersion: '1.0',
      trip: {
        id: 'trip-summary',
        name: 'Resumo',
        startDate: '2027-01-01',
        endDate: '2027-01-05',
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
      ],
      days: [
        { id: 'day-1', date: '2027-01-01', number: 1, baseId: 'base-1', summary: '', notes: '', status: 'planned' },
        { id: 'day-2', date: '2027-01-02', number: 2, baseId: 'base-1', summary: '', notes: '', status: 'planned' },
      ],
      places: [],
      activities: [
        {
          id: 'act-1',
          dayId: 'day-1',
          placeId: null,
          title: 'Museu',
          startTime: '10:00',
          endTime: '12:00',
          timeText: '',
          durationHours: 2,
          category: 'Atividades',
          priority: 'mandatory',
          planningStatus: 'planned',
          executionStatus: 'done',
          rating: 5,
          notes: 'Excelente',
          optionGroupId: null,
        },
        {
          id: 'act-2',
          dayId: 'day-2',
          placeId: null,
          title: 'Mercado',
          startTime: '15:00',
          endTime: '17:00',
          timeText: '',
          durationHours: 2,
          category: 'Compras',
          priority: 'optional',
          planningStatus: 'planned',
          executionStatus: 'skipped',
          rating: null,
          notes: '',
          optionGroupId: null,
        },
      ],
      optionGroups: [],
      transfers: [],
      walkingRoutes: [
        { id: 'walk-1', baseId: 'base-1', dayId: 'day-1', name: 'Centro', distanceKm: 3.2, duration: '', difficulty: '', stops: [], tips: '' },
        { id: 'walk-2', baseId: 'base-1', dayId: 'day-2', name: 'Bairro velho', distanceKm: 2.8, duration: '', difficulty: '', stops: [], tips: '' },
      ],
      budget: {
        contingencyPct: { economy: 10, realistic: 12, comfort: 15 },
        lines: [{ id: 'b1', category: 'Atividades', economy: 100, realistic: 200, comfort: 300, notes: '' }],
      },
      expenses: [
        { id: 'e1', date: '2027-01-01', category: 'Atividades', amount: 40, currency: 'EUR', perEurRate: 1, status: 'paid', notes: '' },
      ],
      checklist: [],
    }

    const summary = calculateTripSummary(snapshot)
    expect(summary.plannedActivities).toBe(2)
    expect(summary.doneActivities).toBe(1)
    expect(summary.skippedActivities).toBe(1)
    expect(summary.walkingPlannedKm).toBe(6)
    expect(summary.walkingCompletedKm).toBe(3.2)
    expect(summary.realisticBudget).toBe(224)
    expect(summary.spentPaid).toBe(40)
    expect(summary.available).toBe(184)
    expect(summary.favorites).toHaveLength(1)
  })

  it('builds printable html export', () => {
    const snapshot: TripFileV1 = {
      schemaVersion: '1.0',
      trip: {
        id: 'trip-summary-html',
        name: 'Resumo HTML',
        startDate: '2027-01-01',
        endDate: '2027-01-02',
        travellers: 2,
        baseCurrency: 'EUR',
      },
      exchangeRates: [],
      bases: [],
      days: [],
      places: [],
      activities: [],
      optionGroups: [],
      transfers: [],
      walkingRoutes: [],
      budget: { contingencyPct: { economy: 10, realistic: 12, comfort: 15 }, lines: [] },
      expenses: [],
      checklist: [],
    }

    const summary = calculateTripSummary(snapshot)
    const html = buildTripSummaryHtml(snapshot, summary)
    expect(html).toContain('<html lang="pt-PT">')
    expect(html).toContain('Resumo da viagem — Resumo HTML')
  })
})
