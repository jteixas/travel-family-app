import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { zodToJsonSchema } from 'zod-to-json-schema'
import { tripFileSchemaV1 } from '../src/features/trips/model/tripSchema.ts'

async function main() {
  const schemaDir = resolve(process.cwd(), 'schema')
  await mkdir(schemaDir, { recursive: true })

  const schema = zodToJsonSchema(tripFileSchemaV1, {
    name: 'TripFile',
    target: 'jsonSchema7',
    $refStrategy: 'none',
  })

  const file = resolve(schemaDir, 'trip.schema.json')
  await writeFile(file, `${JSON.stringify(schema, null, 2)}\n`, 'utf8')
  console.log(`Schema gerado: ${file}`)
}

void main()
