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
    await page.getByRole('button', { name: '菜单' }).click()
    await page.getByRole('link', { name: '首页' }).click()
    await expect(page.getByRole('heading', { level: 1, name: '分享前先处理日志和开发者文本。' })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})
