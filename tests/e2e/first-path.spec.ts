import { expect, test } from '@playwright/test'

test('P1-01 the web page shows a status that came through the API from Postgres', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Drop Tracker' })).toBeVisible()
  await expect(page.getByText('API: up')).toBeVisible()
  await expect(page.getByText('Database: up')).toBeVisible()
})

test('ARCH-1 the browser talks only to its own origin', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== baseURL) outside.push(request.url())
  })
  await page.goto('/', { waitUntil: 'networkidle' })
  expect(outside).toEqual([])
})
