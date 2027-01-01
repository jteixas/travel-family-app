import { useMemo, useState } from 'react'
import type { TripFileV1 } from './model/tripSchema.ts'
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

type MapScope = 'day' | 'base'

interface MapPoint {
  id: string
  name: string
  category: string
  address: string
  lat: number
  lng: number
}

export function TripMapPanel({
  snapshot,
  globalQuery,
}: {
  snapshot: TripFileV1
  globalQuery: string
}) {
  const [scope, setScope] = useState<MapScope>('day')
  const [dayFilter, setDayFilter] = useState('all')
  const [baseFilter, setBaseFilter] = useState('all')
  const [query, setQuery] = useState('')

  const points = useMemo(() => {
    const terms = toSearchTerms(`${globalQuery} ${query}`)
    if (scope === 'day') {
      const selectedDayIds =
        dayFilter === 'all'
          ? snapshot.days.map((day) => day.id)
          : dayFilter === 'none'
            ? []
            : [dayFilter]
      const placeIds = new Set(
        snapshot.activities
          .filter((activity) => selectedDayIds.includes(activity.dayId))
          .map((activity) => activity.placeId)
          .filter((value): value is string => typeof value === 'string'),
      )
      return snapshot.places
        .filter((place) => placeIds.has(place.id))
        .filter((place) => place.lat !== null && place.lng !== null)
        .map((place) => toMapPoint(place))
        .filter((point) => pointMatchesTerms(point, terms))
    }

    return snapshot.places
      .filter((place) => (baseFilter === 'all' ? true : place.baseId === baseFilter))
      .filter((place) => place.lat !== null && place.lng !== null)
      .map((place) => toMapPoint(place))
      .filter((point) => pointMatchesTerms(point, terms))
  }, [scope, dayFilter, baseFilter, snapshot, globalQuery, query])

  const center = useMemo<[number, number]>(() => {
    if (points.length === 0) return [48.8566, 2.3522]
    const lat = points.reduce((sum, point) => sum + point.lat, 0) / points.length
    const lng = points.reduce((sum, point) => sum + point.lng, 0) / points.length
    return [lat, lng]
  }, [points])

  const dayOptions = useMemo(
    () =>
      snapshot.days
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((day) => ({ id: day.id, label: `Dia ${day.number} · ${formatDate(day.date)}` })),
    [snapshot.days],
  )

  const baseOptions = useMemo(
    () =>
      snapshot.bases
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((base) => ({ id: base.id, label: base.name })),
    [snapshot.bases],
  )

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Mapa (OpenStreetMap)</h4>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Âmbito</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={scope}
              onChange={(event) => setScope(event.target.value as MapScope)}
            >
              <option value="day">Pontos por dia</option>
              <option value="base">Pontos por base</option>
            </select>
          </label>

          {scope === 'day' ? (
            <label className="text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Dia</span>
              <select
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
                value={dayFilter}
                onChange={(event) => setDayFilter(event.target.value)}
              >
                <option value="all">Todos</option>
                {dayOptions.map((day) => (
                  <option key={day.id} value={day.id}>
                    {day.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Base</span>
              <select
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
                value={baseFilter}
                onChange={(event) => setBaseFilter(event.target.value)}
              >
                <option value="all">Todas</option>
                {baseOptions.map((base) => (
                  <option key={base.id} value={base.id}>
                    {base.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Pesquisar</span>
            <input
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              placeholder="Ex.: templo, restaurante, museu..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        {points.length === 0 ? (
          <p className="text-sm text-slate-500">
            Sem pontos com coordenadas para os filtros atuais. Verifique os locais do plano.
          </p>
        ) : (
          <>
            <p className="mb-2 text-xs text-slate-500">{points.length} pontos no mapa.</p>
            <div className="h-[420px] overflow-hidden rounded-xl border border-slate-200">
              <MapContainer center={center} zoom={12} scrollWheelZoom className="h-full w-full">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {points.map((point) => (
                  <Marker key={point.id} position={[point.lat, point.lng]}>
                    <Popup>
                      <strong>{point.name}</strong>
                      <br />
                      {point.category}
                      {point.address ? (
                        <>
                          <br />
                          {point.address}
                        </>
                      ) : null}
                    </Popup>
                  </Marker>
                ))}
              </MapContainer>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function toSearchTerms(value: string) {
  return value
    .toLocaleLowerCase('pt-PT')
    .trim()
    .split(/\s+/)
    .filter((term) => term.length > 0)
}

function toMapPoint(place: TripFileV1['places'][number]): MapPoint {
  if (place.lat === null || place.lng === null) {
    throw new Error('Ponto sem coordenadas não pode ser usado no mapa.')
  }
  return {
    id: place.id,
    name: place.name,
    category: place.category,
    address: place.address ?? '',
    lat: place.lat,
    lng: place.lng,
  }
}

function pointMatchesTerms(point: MapPoint, terms: ReadonlyArray<string>) {
  if (terms.length === 0) return true
  const searchable = `${point.name} ${point.category} ${point.address}`.toLocaleLowerCase('pt-PT')
  return terms.every((term) => searchable.includes(term))
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}
