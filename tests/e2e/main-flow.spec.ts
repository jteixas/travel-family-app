import { expect, test } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const sampleTripPath = path.resolve(__dirname, '../../examples/asia-2027.example.trip.json')

test('importar, marcar feito, registar gasto e anular', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: 'Importar ficheiro' }).click()
  await page.locator('input[type="file"]').setInputFiles(sampleTripPath)
  await expect(page.getByText('Pré-visualização')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar importação' }).click()

  await expect(page.getByRole('heading', { name: 'Ásia 2027 (exemplo fictício)' })).toBeVisible()

  await page.getByRole('button', { name: 'Feito' }).first().click({ force: true })
  await expect(page.getByText('Estado da atividade atualizado.')).toBeVisible()

  await page.getByRole('button', { name: 'Gastos', exact: true }).click({ force: true })
  await page.getByLabel('Valor').fill('12.50')
  await page.getByLabel('Categoria').selectOption({ label: 'Comida' })
  await page.getByLabel('Notas / descrição').fill('Teste e2e')
  await page.getByRole('button', { name: 'Guardar gasto' }).click({ force: true })
  await expect(page.getByText('Sem gastos registados.')).not.toBeVisible()

  await page.getByRole('button', { name: 'Anular última ação' }).click({ force: true })
  await expect(page.getByText('Última ação anulada.')).toBeVisible()
})
