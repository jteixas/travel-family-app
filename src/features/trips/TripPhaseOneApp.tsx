import { useEffect, useMemo, useState } from 'react'
import { appName } from '../../config/app.ts'
import {
  applyImport,
  exportTripExpensesCsv,
  exportTripFullCopy,
  exportTripPlan,
  prepareImport,
  type ImportMode,
  type PreparedImport,
} from './data/importExport.ts'
import { buildTripSummaryHtml, calculateTripSummary } from './summary/tripSummary.ts'
import {
  tripDocumentRepository,
  type TripChangeHistoryEntry,
  type TripSummary,
} from './data/tripDocumentRepository.ts'
import { TripConsultation } from './TripConsultation.tsx'
import type { TripFileV1 } from './model/tripSchema.ts'

interface DeletedActivitySummary {
  id: string
  title: string
  dayId: string
  deletedAt: string
}

export function TripPhaseOneApp() {
  const [trips, setTrips] = useState<TripSummary[]>([])
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null)
  const [selectedSnapshot, setSelectedSnapshot] = useState<TripFileV1 | null>(null)
  const [historyEntries, setHistoryEntries] = useState<TripChangeHistoryEntry[]>([])
  const [deletedActivities, setDeletedActivities] = useState<DeletedActivitySummary[]>([])
  const [actionMessage, setActionMessage] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [isOnline, setIsOnline] = useState<boolean>(() => window.navigator.onLine)

  useEffect(() => {
    return tripDocumentRepository.observeTrips(setTrips)
  }, [])

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const effectiveSelectedTripId = useMemo(() => {
    if (selectedTripId && trips.some((trip) => trip.id === selectedTripId)) return selectedTripId
    return trips[0]?.id ?? null
  }, [selectedTripId, trips])

  const selectedTrip = useMemo(
    () => trips.find((trip) => trip.id === effectiveSelectedTripId) ?? null,
    [trips, effectiveSelectedTripId],
  )

  useEffect(() => {
    let active = true
    if (!effectiveSelectedTripId) return

    void Promise.all([
      tripDocumentRepository.getTripDocument(effectiveSelectedTripId),
      tripDocumentRepository.listChangeHistory(effectiveSelectedTripId, 20),
      tripDocumentRepository.listDeletedActivities(effectiveSelectedTripId),
    ]).then(([record, history, deleted]) => {
      if (!active) return
      setSelectedSnapshot(record?.snapshot ?? null)
      setHistoryEntries(history)
      setDeletedActivities(deleted)
    })

    return () => {
      active = false
    }
  }, [effectiveSelectedTripId, selectedTrip?.updatedAt])

  return (
    <div className="min-h-svh bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Fases 1-6</p>
            <h1 className="text-sm font-bold">{appName}</h1>
          </div>
          <button
            type="button"
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            onClick={() => setImportOpen(true)}
          >
            Importar ficheiro
          </button>
        </div>
        {!isOnline && (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 sm:px-6">
            Está sem ligação à internet. Pode continuar a usar a app em modo offline.
          </div>
        )}
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:grid-cols-[320px_1fr] sm:px-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Viagens</h2>
          <div className="mt-3 space-y-2">
            {trips.length === 0 && (
              <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
                <p>Sem viagens ainda. Importe um ficheiro <code>.trip.json</code>.</p>
                <p className="mt-1 text-xs">Próximo passo: botão “Importar ficheiro” no topo.</p>
              </div>
            )}
            {trips.map((trip) => (
              <button
                type="button"
                key={trip.id}
                onClick={() => setSelectedTripId(trip.id)}
                className={`w-full rounded-xl border p-3 text-left ${
                  trip.id === effectiveSelectedTripId
                    ? 'border-teal-300 bg-teal-50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <p className="font-semibold">{trip.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDate(trip.startDate)} — {formatDate(trip.endDate)}
                </p>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {!selectedTrip ? (
            <p className="text-sm text-slate-500">Selecione uma viagem para ver ações de exportação.</p>
          ) : (
            <>
              <TripDetail trip={selectedTrip} />
              {selectedSnapshot && (
                <TripConsultation
                  snapshot={selectedSnapshot}
                  onSetExecutionStatus={async (activityId, status) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.updateActivityExecutionStatus(
                        effectiveSelectedTripId,
                        activityId,
                        status,
                      )
                      setActionMessage('Estado da atividade atualizado.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível atualizar estado.',
                      )
                    }
                  }}
                  onUpdateActivityReview={async (activityId, payload) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.updateActivityReview(
                        effectiveSelectedTripId,
                        activityId,
                        payload,
                      )
                      setActionMessage('Avaliação/nota da atividade atualizada.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error
                          ? error.message
                          : 'Não foi possível atualizar avaliação/nota.',
                      )
                    }
                  }}
                  onUpdateActivityPlan={async (activityId, payload) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.updateActivityPlanDetails(
                        effectiveSelectedTripId,
                        activityId,
                        payload,
                      )
                      setActionMessage('Detalhes da atividade atualizados.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error
                          ? error.message
                          : 'Não foi possível atualizar detalhes da atividade.',
                      )
                    }
                  }}
                  onUpdateBase={async (baseId, payload) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.updateBaseDetails(
                        effectiveSelectedTripId,
                        baseId,
                        payload,
                      )
                      setActionMessage('Base atualizada com sucesso.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível atualizar a base.',
                      )
                    }
                  }}
                  onUpdateDay={async (dayId, payload) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.updateDayDetails(
                        effectiveSelectedTripId,
                        dayId,
                        payload,
                      )
                      setActionMessage('Dia atualizado com sucesso.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível atualizar o dia.',
                      )
                    }
                  }}
                  onDeleteActivity={async (activityId) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.softDeleteActivity(
                        effectiveSelectedTripId,
                        activityId,
                      )
                      setActionMessage('Atividade movida para o lixo.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível mover para lixo.',
                      )
                    }
                  }}
                  onAddExpense={async (payload) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.addExpense(effectiveSelectedTripId, payload)
                      setActionMessage('Gasto registado com sucesso.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível registar gasto.',
                      )
                    }
                  }}
                  onUpdateExpense={async (expenseId, payload) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.updateExpense(
                        effectiveSelectedTripId,
                        expenseId,
                        payload,
                      )
                      setActionMessage('Gasto atualizado com sucesso.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível atualizar gasto.',
                      )
                    }
                  }}
                  onDeleteExpense={async (expenseId) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.deleteExpense(effectiveSelectedTripId, expenseId)
                      setActionMessage('Gasto apagado com sucesso.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível apagar gasto.',
                      )
                    }
                  }}
                  onUpdateChecklistStatus={async (checklistId, status) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.updateChecklistStatus(
                        effectiveSelectedTripId,
                        checklistId,
                        status,
                      )
                      setActionMessage('Estado da tarefa atualizado com sucesso.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível atualizar tarefa.',
                      )
                    }
                  }}
                  onExportSummaryHtml={() => {
                    if (!selectedSnapshot) return
                    const summary = calculateTripSummary(selectedSnapshot)
                    const html = buildTripSummaryHtml(selectedSnapshot, summary)
                    downloadText(
                      `${selectedSnapshot.trip.id}.summary.html`,
                      html,
                      'text/html;charset=utf-8',
                    )
                    setActionMessage('Resumo HTML exportado com sucesso.')
                  }}
                  onSetActiveOption={async (optionGroupId, activeOptionId) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.setOptionGroupActiveOption(
                        effectiveSelectedTripId,
                        optionGroupId,
                        activeOptionId,
                      )
                      setActionMessage('Opção ativa atualizada com sucesso.')
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível atualizar opção ativa.',
                      )
                    }
                  }}
                  onUpdateExchangeRate={async (currency, perEur) => {
                    if (!effectiveSelectedTripId) return
                    try {
                      await tripDocumentRepository.updateExchangeRate(
                        effectiveSelectedTripId,
                        currency,
                        perEur,
                      )
                      setActionMessage(`Câmbio ${currency}/EUR atualizado.`)
                    } catch (error) {
                      setActionMessage(
                        error instanceof Error ? error.message : 'Não foi possível atualizar o câmbio.',
                      )
                    }
                  }}
                />
              )}
              {selectedTrip && (
                <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-slate-600">
                      Histórico de alterações
                    </h3>
                    <button
                      type="button"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      onClick={() =>
                        void tripDocumentRepository
                          .undoLastAction(selectedTrip.id)
                          .then(() => setActionMessage('Última ação anulada.'))
                          .catch((error: unknown) =>
                            setActionMessage(
                              error instanceof Error ? error.message : 'Não foi possível anular.',
                            ),
                          )
                      }
                    >
                      Anular última ação
                    </button>
                  </div>
                  {actionMessage && (
                    <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
                      {actionMessage}
                    </p>
                  )}
                  {historyEntries.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">Sem alterações manuais ainda.</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {historyEntries.slice(0, 10).map((entry) => (
                        <article key={entry.id} className="rounded-xl border border-slate-200 p-3">
                          <p className="text-xs text-slate-500">
                            {new Date(entry.timestamp).toLocaleString('pt-PT')} ·{' '}
                            {historyEntityLabel(entry.entityType)} {entry.entityId}
                          </p>
                          <p className="mt-1 text-sm text-slate-800">
                            {formatHistoryValue(entry.beforeValue)} →{' '}
                            {formatHistoryValue(entry.afterValue)}
                            {entry.undoneAt ? ' (anulada)' : ''}
                          </p>
                          {!entry.undoneAt && (
                            <button
                              type="button"
                              className="mt-2 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              onClick={() =>
                                void tripDocumentRepository
                                  .restoreHistoryEntry(selectedTrip.id, entry.id)
                                  .then(() =>
                                    setActionMessage('Versão anterior restaurada com sucesso.'),
                                  )
                                  .catch((error: unknown) =>
                                    setActionMessage(
                                      error instanceof Error
                                        ? error.message
                                        : 'Não foi possível restaurar esta versão.',
                                    ),
                                  )
                              }
                            >
                              Restaurar este valor anterior
                            </button>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
              {selectedTrip && (
                <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-4">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-600">Lixo</h3>
                  {deletedActivities.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">Sem atividades no lixo.</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {deletedActivities.slice(0, 20).map((activity) => (
                        <article key={activity.id} className="rounded-xl border border-slate-200 p-3">
                          <p className="font-semibold text-slate-900">{activity.title}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            Apagada em {new Date(activity.deletedAt).toLocaleString('pt-PT')}
                          </p>
                          <button
                            type="button"
                            className="mt-2 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            onClick={() =>
                              void tripDocumentRepository
                                .restoreDeletedActivity(selectedTrip.id, activity.id)
                                .then(() =>
                                  setActionMessage('Atividade recuperada do lixo com sucesso.'),
                                )
                                .catch((error: unknown) =>
                                  setActionMessage(
                                    error instanceof Error
                                      ? error.message
                                      : 'Não foi possível recuperar atividade.',
                                  ),
                                )
                            }
                          >
                            Recuperar
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </section>
      </main>

      {importOpen && (
        <ImportDialog
          trips={trips}
          onClose={() => setImportOpen(false)}
          onImported={(tripId) => {
            setSelectedTripId(tripId)
            setImportOpen(false)
          }}
        />
      )}
    </div>
  )
}

function TripDetail({ trip }: { trip: TripSummary }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function run(label: string, callback: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try {
      await callback()
      setMessage(`${label} concluída.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Operação falhou.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">Exportação</p>
      <h2 className="mt-1 text-2xl font-bold">{trip.name}</h2>
      <p className="mt-1 text-sm text-slate-500">
        Última atualização: {new Date(trip.updatedAt).toLocaleString('pt-PT')}
      </p>

      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        <button
          type="button"
          disabled={busy}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          onClick={() =>
            void run('Exportação do plano', async () => {
              const payload = await exportTripPlan(trip.id)
              downloadJson(`${trip.id}.plan.trip.json`, payload)
            })
          }
        >
          Exportar plano
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          onClick={() =>
            void run('Exportação completa', async () => {
              const payload = await exportTripFullCopy(trip.id)
              downloadJson(`${trip.id}.full.trip.json`, payload)
            })
          }
        >
          Exportar completo
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          onClick={() =>
            void run('Exportação CSV', async () => {
              const csv = await exportTripExpensesCsv(trip.id)
              downloadText(`${trip.id}.expenses.csv`, csv, 'text/csv;charset=utf-8')
            })
          }
        >
          Exportar gastos CSV
        </button>
      </div>
      {message && <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">{message}</p>}
    </div>
  )
}

function ImportDialog({
  trips,
  onClose,
  onImported,
}: {
  trips: TripSummary[]
  onClose: () => void
  onImported: (tripId: string) => void
}) {
  const hasTrips = trips.length > 0
  const [mode, setMode] = useState<ImportMode>('new')
  const [existingTripId, setExistingTripId] = useState<string>('')
  const [prepared, setPrepared] = useState<PreparedImport | null>(null)
  const [allowRemovals, setAllowRemovals] = useState(false)
  const [conflictPolicy, setConflictPolicy] = useState<'keep_local' | 'use_imported'>(
    'keep_local',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function readFile(file: File) {
    setError('')
    setPrepared(null)
    try {
      if (mode === 'update' && !existingTripId) {
        throw new Error('Selecione uma viagem existente para atualizar.')
      }
      const text = await file.text()
      const next = await prepareImport(text, mode, existingTripId || null)
      setPrepared(next)
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : 'Falha ao ler ficheiro.')
    }
  }

  async function confirmImport() {
    if (!prepared) return
    setBusy(true)
    setError('')
    try {
      await applyImport(prepared, { allowRemovals, conflictPolicy })
      onImported(prepared.targetTripId)
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Falha na importação.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Importar viagem"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="max-h-[95svh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-3xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">Importar ficheiro .trip.json</h2>
            <p className="mt-1 text-sm text-slate-500">
              A app cria backup automático antes de aplicar alterações.
            </p>
          </div>
          <button type="button" className="text-slate-500 hover:text-slate-700" onClick={onClose}>
            Fechar
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Modo</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={mode}
              onChange={(event) => {
                const nextMode = event.target.value as ImportMode
                if (nextMode === 'update' && !hasTrips) return
                setMode(nextMode)
                if (nextMode === 'update' && !existingTripId) {
                  setExistingTripId(trips[0]?.id ?? '')
                }
                setPrepared(null)
              }}
            >
              <option value="new">Nova viagem</option>
              <option value="update" disabled={!hasTrips}>
                Atualizar existente
              </option>
            </select>
            {!hasTrips && (
              <p className="mt-1 text-xs text-slate-500">
                Sem viagens atuais: use “Nova viagem” na primeira importação.
              </p>
            )}
          </label>

          <label className="text-sm">
            <span className="mb-1 block font-medium">Viagem existente</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2 disabled:bg-slate-50"
              value={existingTripId}
              disabled={mode !== 'update'}
              onChange={(event) => setExistingTripId(event.target.value)}
            >
              <option value="">Selecionar</option>
              {trips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-3 block text-sm">
          <span className="mb-1 block font-medium">Ficheiro</span>
          <input
            type="file"
            accept=".json,.trip.json,application/json"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              void readFile(file)
            }}
          />
        </label>

        {prepared && (
          <div className="mt-4 rounded-2xl border border-slate-200 p-4">
            <p className="text-sm font-semibold">Pré-visualização</p>
            <div className="mt-2 overflow-auto">
              <table className="min-w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-500">
                    <th className="py-1 pr-3">Secção</th>
                    <th className="py-1 pr-3">Novos</th>
                    <th className="py-1 pr-3">Alterados</th>
                    <th className="py-1">Removidos</th>
                  </tr>
                </thead>
                <tbody>
                  {prepared.preview.sections.map((section) => (
                    <tr key={section.section} className="border-t border-slate-100">
                      <td className="py-1 pr-3">{section.section}</td>
                      <td className="py-1 pr-3">
                        {section.added}
                        {section.addedExamples.length > 0 && (
                          <div className="text-[11px] text-slate-500">
                            ex.: {section.addedExamples.join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="py-1 pr-3">
                        {section.changed}
                        {section.changedExamples.length > 0 && (
                          <div className="text-[11px] text-slate-500">
                            ex.: {section.changedExamples.join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="py-1">
                        {section.removed}
                        {section.removedExamples.length > 0 && (
                          <div className="text-[11px] text-slate-500">
                            ex.: {section.removedExamples.join(', ')}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {prepared.conflicts.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">
                  Conflitos detetados ({prepared.conflicts.length}):
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  {prepared.conflicts.slice(0, 8).map((conflict, index) => (
                    <li key={`${conflict.section}-${conflict.itemId}-${conflict.field}-${index}`}>
                      [{conflict.section}] {conflict.itemId} · {conflict.field} — {conflict.message}
                    </li>
                  ))}
                  {prepared.conflicts.length > 8 && (
                    <li>... e mais {prepared.conflicts.length - 8} conflitos.</li>
                  )}
                </ul>

                <label className="mt-3 block text-sm text-amber-900">
                  <span className="mb-1 block font-medium">Como resolver conflitos</span>
                  <select
                    className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-slate-800"
                    value={conflictPolicy}
                    onChange={(event) =>
                      setConflictPolicy(event.target.value as 'keep_local' | 'use_imported')
                    }
                  >
                    <option value="keep_local">
                      Manter dados locais (gastos/estado/notas/avaliações)
                    </option>
                    <option value="use_imported">Usar dados do ficheiro importado</option>
                  </select>
                </label>
              </div>
            )}
          </div>
        )}

        <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={allowRemovals}
            onChange={(event) => setAllowRemovals(event.target.checked)}
          />
          Permitir remoções sugeridas na atualização (sem isto, itens removidos no ficheiro mantêm-se na app).
        </label>

        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!prepared || busy}
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            onClick={() => void confirmImport()}
          >
            {busy ? 'A importar...' : 'Confirmar importação'}
          </button>
        </div>
      </div>
    </div>
  )
}

function downloadJson(name: string, value: unknown) {
  downloadText(name, `${JSON.stringify(value, null, 2)}\n`, 'application/json;charset=utf-8')
}

function downloadText(name: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

function historyEntityLabel(entityType: TripChangeHistoryEntry['entityType']) {
  if (entityType === 'activity') return 'atividade'
  if (entityType === 'base') return 'base'
  if (entityType === 'day') return 'dia'
  if (entityType === 'optionGroup') return 'grupo de opções'
  if (entityType === 'checklist') return 'checklist'
  return 'gasto'
}

function formatHistoryValue(value: unknown) {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}
