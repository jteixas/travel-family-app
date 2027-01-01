export function formatDate(date: string | null, options?: Intl.DateTimeFormatOptions) {
  if (!date) return 'Sem data'
  const normalized = date.length === 10 ? `${date}T12:00:00` : date
  return new Intl.DateTimeFormat('pt-PT', options ?? { day: '2-digit', month: 'short' }).format(
    new Date(normalized),
  )
}

export function formatDateRange(start: string, end: string) {
  if (!start || !end) return 'Datas por definir'
  if (start === end) return formatDate(start, { day: '2-digit', month: 'short', year: 'numeric' })
  return `${formatDate(start, { day: '2-digit', month: 'short' })} — ${formatDate(end, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })}`
}

export function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value)
}

export function classNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ')
}
