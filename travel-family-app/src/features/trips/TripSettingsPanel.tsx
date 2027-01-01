import { useState } from 'react'
import type { TripFileV1 } from './model/tripSchema.ts'

const currencies = ['EUR', 'VND', 'THB', 'KHR', 'USD', 'SGD'] as const

export interface ExpenseQuickSettings {
  defaultCurrency: 'EUR' | 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD'
  defaultStatus: 'estimated' | 'reserved' | 'paid'
}

export function TripSettingsPanel({
  snapshot,
  quickSettings,
  onQuickSettingsChange,
  onUpdateExchangeRate,
}: {
  snapshot: TripFileV1
  quickSettings: ExpenseQuickSettings
  onQuickSettingsChange: (next: ExpenseQuickSettings) => void
  onUpdateExchangeRate: (
    currency: 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD',
    perEur: number,
  ) => Promise<void>
}) {
  return (
    <section className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Configurações gerais</h4>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Moeda predefinida dos gastos
            </span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={quickSettings.defaultCurrency}
              onChange={(event) =>
                onQuickSettingsChange({
                  ...quickSettings,
                  defaultCurrency: event.target.value as ExpenseQuickSettings['defaultCurrency'],
                })
              }
            >
              {currencies.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Estado predefinido do gasto
            </span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
              value={quickSettings.defaultStatus}
              onChange={(event) =>
                onQuickSettingsChange({
                  ...quickSettings,
                  defaultStatus: event.target.value as ExpenseQuickSettings['defaultStatus'],
                })
              }
            >
              <option value="estimated">Estimado</option>
              <option value="reserved">Reservado</option>
              <option value="paid">Pago</option>
            </select>
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="font-bold text-slate-900">Câmbios por EUR</h4>
        <p className="mt-1 text-xs text-slate-500">
          Estas taxas são usadas por novos gastos. Gastos antigos mantêm a taxa guardada no momento.
        </p>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {(['VND', 'THB', 'KHR', 'USD', 'SGD'] as const).map((currency) => (
            <ExchangeRateRow
              key={currency}
              currency={currency}
              currentRate={snapshot.exchangeRates.find((entry) => entry.currency === currency)?.perEur ?? 1}
              onSave={(perEur) => onUpdateExchangeRate(currency, perEur)}
            />
          ))}
        </div>
      </section>
    </section>
  )
}

function ExchangeRateRow({
  currency,
  currentRate,
  onSave,
}: {
  currency: 'VND' | 'THB' | 'KHR' | 'USD' | 'SGD'
  currentRate: number
  onSave: (perEur: number) => Promise<void>
}) {
  const [value, setValue] = useState(String(currentRate))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  return (
    <article className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{currency}</p>
      <div className="mt-2 flex items-center gap-2">
        <input
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          type="number"
          min="0"
          step="0.0001"
          inputMode="decimal"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <button
          type="button"
          className="rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          disabled={busy}
          onClick={() => {
            const parsed = Number(value)
            setBusy(true)
            setError('')
            void onSave(parsed)
              .catch((saveError: unknown) =>
                setError(saveError instanceof Error ? saveError.message : 'Não foi possível guardar.'),
              )
              .finally(() => setBusy(false))
          }}
        >
          {busy ? 'A guardar...' : 'Guardar'}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </article>
  )
}
