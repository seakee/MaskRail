import { expect, test } from '@playwright/test'

const baseUrl = 'http://127.0.0.1:4173/MaskRail'

test('GitHub Pages base path supports deep links, internal navigation, and offline reload', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${baseUrl}/docs/cli?lang=zh-CN`)
  await expect(page.getByRole('heading', { level: 1, name: '从命令行脱敏本地文件' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => document.documentElement.clientWidth),
  )

  const internalHrefs = await page.locator('a[href^="/MaskRail/"]').evaluateAll((links) =>
    links.map((link) => link.getAttribute('href')),
  )
  expect(internalHrefs.length).toBeGreaterThan(5)

  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toBe(`${baseUrl}/`)

  await context.setOffline(true)
  try {
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: '从命令行脱敏本地文件' })).toBeVisible()
    await page.locator('header .brand').click()
    await expect(page.getByRole('heading', { level: 1, name: '分享前先在本地脱敏日志与截图。' })).toBeVisible()
    await page.goto(`${baseUrl}/pdf-redactor?lang=zh-CN`, { waitUntil: 'domcontentloaded' })
    await expect(
      page.getByRole('heading', { level: 1, name: '在本地逐页视觉脱敏 PDF，并重建全新安全文件。' }),
    ).toBeVisible()
    await page.getByRole('button', { name: '载入示例' }).click()
    await expect(page.getByTestId('pdf-page-indicator')).toHaveText('第 1 / 2 页')
  } finally {
    await context.setOffline(false)
  }
})
