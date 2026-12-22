import { expect, test } from '@playwright/test'

test('username -> galaxy -> pick a repository -> travel back in time', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('GitHub username').fill('Demo')
  await page.getByRole('button', { name: 'Explore' }).click()

  // The first visit compiles the page in dev mode, which can take longer than the default 5 s on CI.
  await expect(page).toHaveURL(/\/galaxy\/demo$/, { timeout: 30_000 }) // lowercased
  await expect(page.getByRole('heading', { level: 1 })).toContainText('demo')
  // 3D canvas, or the SVG map when the browser has no WebGL2: either way something is drawn.
  await expect(page.locator('.canvas canvas, .canvas svg').first()).toBeVisible()

  await page.getByRole('button', { name: /^demo-repo-/ }).first().click()
  await expect(page.getByRole('link', { name: 'Open on GitHub' })).toBeVisible()
  // The panel can be hidden to see only the galaxy, and brought back.
  await page.getByRole('button', { name: 'Full screen' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeHidden()
  await page.getByRole('button', { name: 'Show panel' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // Two README badges: the galaxy, and the selected repository.
  await expect(page.getByRole('button', { name: 'Copy Markdown' })).toHaveCount(2)
  await expect(page.getByRole('img', { name: /Preview: Activity of demo-repo-/ })).toBeVisible()
  // Details load on demand for the selected repository.
  await expect(page.getByText('Contributors')).toBeVisible()
  await expect(page.getByRole('img', { name: /Commit timeline of/ })).toBeVisible()

  const repos = page.getByRole('button', { name: /^demo-repo-/ })
  const all = await repos.count()
  await page.getByLabel('Time machine').fill(String(Date.UTC(2012, 0, 1)))
  await expect(page.getByText(/of 299 repositories existed/)).toBeVisible() // 300 minus the profile repository: the sun
  expect(await repos.count()).toBeLessThan(all)
})

test('share image and bad usernames', async ({ request }) => {
  const image = await request.get('/api/og/demo')
  expect(image.status()).toBe(200)
  expect(image.headers()['content-type']).toBe('image/png')
  expect((await request.get('/api/galaxy/-bad-')).status()).toBe(400)

  const card = await request.get('/api/card/demo')
  expect(card.status()).toBe(200)
  expect(card.headers()['content-type']).toContain('image/svg+xml')
  const svg = await card.text()
  expect(svg.match(/<circle /g)).toHaveLength(304) // 299 planets, the sun and its glow, 3 language dots
  expect(svg).toContain('@keyframes gg-spin') // the card is animated
  expect(svg).not.toContain('<script')

  const repoCard = await request.get('/api/card/Demo/Some.Repo')
  expect(repoCard.status()).toBe(200)
  expect(await repoCard.text()).toContain('Activity of demo/some.repo')
  expect((await request.get('/api/card/-bad-/repo')).status()).toBe(400)
})

test('repository page shows its history and a README snippet', async ({ page }) => {
  await page.goto('/repo/demo/some-repo')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('demo/some-repo')
  await expect(page.getByRole('img', { name: /Activity of demo\/some-repo/ })).toBeVisible()
  await expect(page.getByLabel(/README/)).toHaveValue(/\/api\/card\/demo\/some-repo\)/)
})
