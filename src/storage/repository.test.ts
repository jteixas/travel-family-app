import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { createTrip } from '../domain/factories.ts'
import { createUuid } from '../utils/createUuid.ts'
import { TravelDatabase } from './database.ts'
import { TravelRepository } from './repository.ts'

const databases: TravelDatabase[] = []

function setup() {
  const db = new TravelDatabase(`travel-test-${createUuid()}`)
  const repository = new TravelRepository(db)
  databases.push(db)
  return { db, repository }
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.delete()))
})

describe('TravelRepository', () => {
  it('persists edits locally and keeps one outbox entry per record', async () => {
    const { db, repository } = setup()
    const trip = createTrip()
    trip.name = 'Japão 2028'
    trip.start_date = '2028-04-01'
    trip.end_date = '2028-04-15'

    await repository.saveTrip(trip)
    await repository.saveTrip({ ...trip, name: 'Japão 2028 — confirmado' })

    expect((await repository.getTrips()).at(0)?.name).toBe('Japão 2028 — confirmado')
    const outbox = await db.outbox.toArray()
    expect(outbox).toHaveLength(1)
    expect(outbox[0]?.entity_type).toBe('trips')
  })

  it('soft deletes records locally and exposes them in the sync queue', async () => {
    const { db, repository } = setup()
    const trip = await repository.saveTrip({
      ...createTrip(),
      name: 'Ilhas 2028',
      start_date: '2028-06-01',
      end_date: '2028-06-10',
    })

    await repository.deleteTrip(trip.id)

    expect(await repository.getTrips()).toHaveLength(0)
    expect((await db.trips.get(trip.id))?.deleted_at).not.toBeNull()
    expect(await db.outbox.count()).toBe(1)
  })

  it('does not overwrite a newer local record with an older remote copy', async () => {
    const { db, repository } = setup()
    const local = await repository.saveTrip({
      ...createTrip(),
      name: 'Versão local',
      start_date: '2028-09-01',
      end_date: '2028-09-10',
      updated_at: '2028-01-02T12:00:00.000Z',
    })
    await db.outbox.delete(`trips:${local.id}`)

    const applied = await repository.replaceFromRemote('trips', {
      ...local,
      name: 'Versão remota antiga',
      updated_at: '2000-01-01T12:00:00.000Z',
    })

    expect(applied).toBe(false)
    expect((await db.trips.get(local.id))?.name).toBe('Versão local')
  })

  it('accepts a newer remote copy and removes its stale local outbox entry', async () => {
    const { db, repository } = setup()
    const local = await repository.saveTrip({
      ...createTrip(),
      name: 'Planeada offline',
      start_date: '2028-10-01',
      end_date: '2028-10-10',
    })

    const applied = await repository.replaceFromRemote('trips', {
      ...local,
      name: 'Atualizada noutro dispositivo',
      updated_at: '2099-01-01T12:00:00.000Z',
    })

    expect(applied).toBe(true)
    expect((await db.trips.get(local.id))?.name).toBe('Atualizada noutro dispositivo')
    expect(await db.outbox.count()).toBe(0)
  })
})
