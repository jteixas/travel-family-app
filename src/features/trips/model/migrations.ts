import { z } from 'zod/v3'
import { tripFileSchemaV1, type TripFileV1 } from './tripSchema.ts'

const versionProbeSchema = z
  .object({
    schemaVersion: z.string(),
  })
  .passthrough()

export function migrateToLatestTripFile(raw: unknown): TripFileV1 {
  const parsed = versionProbeSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error('Ficheiro inválido: falta schemaVersion.')
  }

  if (parsed.data.schemaVersion === '1.0') {
    const validated = tripFileSchemaV1.safeParse(raw)
    if (validated.success) return validated.data
    throw new Error(formatValidationErrors(validated.error.issues))
  }

  throw new Error(`schemaVersion "${parsed.data.schemaVersion}" não suportada na v1.`)
}

export function parseTripFileJson(text: string): TripFileV1 {
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch {
    throw new Error('O ficheiro não é um JSON válido (UTF-8).')
  }

  return migrateToLatestTripFile(raw)
}

function formatValidationErrors(
  issues: ReadonlyArray<{
    path: ReadonlyArray<string | number>
    message: string
  }>,
) {
  const top = issues.slice(0, 8)
  const lines = top.map((issue) => `- ${issue.path.join('.')} -> ${issue.message}`)
  const remainder =
    issues.length > top.length ? `\n- ... e mais ${issues.length - top.length} erro(s).` : ''
  return `Ficheiro inválido para schemaVersion 1.0:\n${lines.join('\n')}${remainder}`
}
