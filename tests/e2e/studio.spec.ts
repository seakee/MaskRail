import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const routes = [
  ['/', '分享前先在本地脱敏日志与截图。'],
  ['/log-sanitizer', '发布前扫描日志并脱敏密钥。'],
  ['/rules', '在本地测试规则包。'],
  ['/docs', 'MaskRail 文档'],
  ['/docs/getting-started', '本地运行 MaskRail'],
  ['/docs/cli', '从命令行脱敏本地文件'],
  ['/docs/mcp', '本地文件工具'],
  ['/docs/rules', '规则包与规则编写'],
  ['/docs/github-pages', '发布开源演示站'],
  ['/privacy', '不上传。无需账号。不收集内容。'],
  ['/security', '本地优先的安全模型，并明确边界。'],
  ['/self-hosting', '将 MaskRail 部署为静态浏览器应用。'],
  ['/how-local-processing-works', '浏览器本地处理如何工作。'],
  ['/image-redactor', '导出前在浏览器本地手动打码图片。'],
  ['/pdf-redactor', '在本地逐页视觉脱敏 PDF，并重建全新安全文件。'],
] as const

for (const viewport of [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'narrow', width: 360, height: 640 },
]) {
  test(`all routes fit the ${viewport.name} viewport`, async ({ page }) => {
    await page.setViewportSize(viewport)

    for (const [path, heading] of routes) {
      await page.goto(`${path}?lang=zh-CN`)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      const dimensions = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }))
      expect(dimensions.scrollWidth, path).toBe(dimensions.clientWidth)
    }

    if (viewport.width <= 900) {
      await page.goto('/?lang=zh-CN')
      await expect(page.getByRole('heading', { level: 1, name: routes[0][1] })).toBeVisible()
      const headerHeight = await page.locator('.site-header').evaluate((element) => element.getBoundingClientRect().height)
      expect(headerHeight).toBeLessThanOrEqual(80)
    }
  })
}

test('desktop and tablet headers stay on one row without clipped navigation', async ({ page }) => {
  for (const viewport of [
    { name: 'desktop', width: 1440, height: 1000 },
    { name: 'tablet', width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/log-sanitizer?lang=zh-CN')

    await expect(page.locator('.menu-toggle'), viewport.name).toBeHidden()
    const primaryNav = page.getByRole('navigation', { name: '主导航' })
    await expect(primaryNav.getByRole('link', { name: '日志脱敏' }), viewport.name).toBeVisible()
    await expect(primaryNav.getByRole('link', { name: '图片打码' }), viewport.name).toBeVisible()
    await expect(primaryNav.getByRole('link', { name: 'PDF 脱敏' }), viewport.name).toBeVisible()
    await expect(primaryNav.getByRole('link', { name: '规则测试器' }), viewport.name).toBeVisible()
    await expect(primaryNav.getByRole('link', { name: '文档' }), viewport.name).toBeVisible()
    await expect(primaryNav.getByRole('link', { name: '隐私' }), viewport.name).toBeVisible()

    const layout = await page.evaluate(() => {
      const rect = (selector: string) => {
        const box = document.querySelector(selector)?.getBoundingClientRect()
        if (!box) return null
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, height: box.height }
      }
      return {
        header: rect('.site-header'),
        inner: rect('.site-header-inner'),
        brand: rect('.site-header-inner > .brand'),
        navigation: rect('.header-navigation'),
        nav: rect('.site-nav'),
        controls: rect('.header-controls'),
        links: [...document.querySelectorAll('.site-nav a')].map((link) => {
          const box = link.getBoundingClientRect()
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom }
        }),
      }
    })

    expect(layout.header, viewport.name).not.toBeNull()
    expect(layout.inner, viewport.name).not.toBeNull()
    expect(layout.header?.height ?? Infinity, viewport.name).toBeLessThanOrEqual(72)

    const inner = layout.inner!
    for (const [name, box] of [
      ['brand', layout.brand],
      ['navigation', layout.navigation],
      ['nav', layout.nav],
      ['controls', layout.controls],
      ...layout.links.map((box, index) => [`nav-link-${index}`, box] as const),
    ] as const) {
      expect(box, `${viewport.name}:${name}`).not.toBeNull()
      expect(box!.left, `${viewport.name}:${name}:left`).toBeGreaterThanOrEqual(inner.left - 1)
      expect(box!.right, `${viewport.name}:${name}:right`).toBeLessThanOrEqual(inner.right + 1)
      expect(box!.top, `${viewport.name}:${name}:top`).toBeGreaterThanOrEqual(inner.top - 1)
      expect(box!.bottom, `${viewport.name}:${name}:bottom`).toBeLessThanOrEqual(inner.bottom + 1)
    }
  }
})

test('key desktop content avoids orphan headings and empty grid tracks', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })

  await page.goto('/?lang=zh-CN')
  const homeHeading = await page.getByRole('heading', { level: 1, name: routes[0][1] }).boundingBox()
  expect(homeHeading?.height ?? Infinity).toBeLessThanOrEqual(120)

  await page.goto('/self-hosting?lang=zh-CN')
  const selfHostingHeading = await page.getByRole('heading', { level: 1, name: routes[11][1] }).boundingBox()
  expect(selfHostingHeading?.height ?? Infinity).toBeLessThanOrEqual(64)

  await page.goto('/how-local-processing-works?lang=zh-CN')
  const exampleSection = page.locator('.local-log-example')
  const exampleCard = exampleSection.locator('.card')
  const sectionBox = await exampleSection.boundingBox()
  const cardBox = await exampleCard.boundingBox()
  const codeBox = await exampleCard.locator('.code-view').boundingBox()
  expect(cardBox?.width ?? 0).toBeGreaterThanOrEqual((sectionBox?.width ?? Infinity) - 2)
  expect(codeBox?.height ?? Infinity).toBeLessThanOrEqual(220)
})

test('mobile navigation is collapsed, accessible, and routes correctly', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?lang=zh-CN')

  const menu = page.getByRole('button', { name: '菜单' })
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await page.locator('.site-nav a').filter({ hasText: '日志脱敏' }).click()
  await expect(page.getByRole('heading', { level: 1, name: routes[1][1] })).toBeVisible()
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.site-nav a').filter({ hasText: '日志脱敏' })).toHaveAttribute('aria-current', 'page')

  await page.goto('/rules?lang=zh-CN')
  await expect(page.locator('.site-nav a').filter({ hasText: '日志脱敏' })).not.toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.site-nav a').filter({ hasText: '规则测试器' })).toHaveAttribute('aria-current', 'page')
  await page.goto('/docs/cli?lang=zh-CN')
  await expect(page.locator('.site-nav a').filter({ hasText: '文档' })).not.toHaveAttribute('aria-current', 'page')
})

test('local file import, redaction, privacy attributes, and clear confirmation work', async ({ page }) => {
  const externalRequests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:4173') externalRequests.push(request.url())
  })

  await page.goto('/log-sanitizer?lang=zh-CN')
  const input = page.getByRole('textbox', { name: '原始日志' })
  const output = page.getByRole('textbox', { name: '脱敏预览（已替换）' })
  const secret = 'A'.repeat(40)

  await page.getByLabel('导入本地文本文件').setInputFiles({
    name: 'qa.log',
    mimeType: 'text/plain',
    buffer: Buffer.from(`S3 Secret Key: ${secret}\ncontact: qa@example.com\nip: 192.168.1.42\n`),
  })

  await expect(page.getByRole('status')).toContainText('已在本地读取 qa.log')
  await expect(input).toContainText('S3 Secret Key')
  await expect(input).toHaveAttribute('spellcheck', 'false')
  await expect(output).toHaveAttribute('spellcheck', 'false')
  await expect(output).not.toContainText(secret)
  await expect(output).toContainText('[REDACTED_AWS_SECRET_ACCESS_KEY_1]')
  await page.getByRole('button', { name: '清空' }).click()
  await expect(input).not.toHaveValue('')
  await page.getByRole('button', { name: '确认清空' }).click()
  await expect(input).toHaveValue('')
  expect(externalRequests).toEqual([])

  const storage = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    indexedDb: indexedDB.databases ? await indexedDB.databases() : [],
    cookie: document.cookie,
  }))
  expect(storage).toEqual({ local: [], session: [], indexedDb: [], cookie: '' })
})

test('rule tester reports real counts, states, source packs, and expanded results', async ({ page }) => {
  await page.goto('/rules?lang=zh-CN')
  await expect(page.locator('.rule-pack-card')).toHaveCount(16)
  await expect(page.getByRole('button', { name: '全部 16' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '已启用 14' })).toBeVisible()
  await expect(page.getByRole('button', { name: '已停用 2' })).toBeVisible()

  await page.getByRole('button', { name: '停用 通用' }).click()
  await expect(page.getByRole('button', { name: '已启用 13' })).toBeVisible()
  await expect(page.getByRole('button', { name: '已停用 3' })).toBeVisible()
  await expect(page.getByText('● 已停用').first()).toBeVisible()
  await page.getByRole('button', { name: '已停用 3' }).click()
  await expect(page.locator('.rule-pack-card')).toHaveCount(3)

  await page.goto('/rules?lang=en')
  await expect(page.locator('.rule-pack-card')).toHaveCount(16)
  await expect(page.getByRole('button', { name: 'Enabled 15' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Disabled 1' })).toBeVisible()

  await page.goto('/rules?lang=zh-CN')
  const input = page.getByRole('textbox', { name: '待测试文本' })
  await input.fill(Array.from({ length: 10 }, (_, index) => `contact${index}: user${index}@example.com`).join('\n'))
  await page.getByRole('button', { name: /运行测试/ }).click()
  const resultsTable = page.locator('.tester-grid .result-table').first()
  await expect(resultsTable.getByRole('row')).toHaveCount(9)
  const showAll = page.getByRole('button', { name: /查看全部/ })
  await expect(showAll).toBeVisible()
  await showAll.click()
  expect(await resultsTable.getByRole('row').count()).toBeGreaterThan(9)
  await expect(resultsTable).toContainText('通用')
  await expect(resultsTable).not.toContainText('identity')
})

test('skip link, switch labels, locale scope, and 404 metadata are correct', async ({ page }) => {
  await page.goto('/?lang=zh-CN')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: '跳到主要内容' })).toBeFocused()
  await expect(page.getByLabel('语言').locator('option')).toHaveCount(2)

  await page.goto('/rules?lang=zh-CN')
  const ruleSwitch = page.getByRole('checkbox', { name: '停用 通用 规则包' })
  await expect(ruleSwitch).toBeVisible()
  await ruleSwitch.focus()
  const focusShadow = await ruleSwitch.evaluate((element) => getComputedStyle(element.nextElementSibling as Element).boxShadow)
  expect(focusShadow).not.toBe('none')

  await page.goto('/not-a-real-page?lang=zh-CN')
  await expect(page.getByRole('heading', { level: 1, name: '页面未找到。' })).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,follow')
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/not-a-real-page$/)
})

test('mobile touch targets, contrast, and console output meet the release baseline', async ({ page }) => {
  const consoleProblems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') consoleProblems.push(message.text())
  })
  page.on('pageerror', (error) => consoleProblems.push(error.message))

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/log-sanitizer?lang=zh-CN')
  for (const button of await page.locator('main .link-button:visible').all()) {
    const box = await button.boundingBox()
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(24)
  }

  await page.goto('/rules?lang=zh-CN')
  const switchBox = await page.locator('.rule-pack-card .switch').first().boundingBox()
  expect(switchBox?.width ?? 0).toBeGreaterThanOrEqual(24)
  expect(switchBox?.height ?? 0).toBeGreaterThanOrEqual(24)

  const footerContrast = await page.locator('.footer-brand small').first().evaluate((element) => {
    const parse = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
    const luminance = (rgb: number[]) => {
      const channels = rgb.map((value) => {
        const normalized = value / 255
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
    }
    const foreground = luminance(parse(getComputedStyle(element).color))
    const background = luminance(parse(getComputedStyle(document.body).backgroundColor))
    return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
  })
  expect(footerContrast).toBeGreaterThanOrEqual(4.5)
  expect(consoleProblems).toEqual([])
})

test('a fresh production load works offline before visiting lazy routes', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?lang=zh-CN')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await page.waitForFunction(async () => {
    const cacheName = (await caches.keys()).find((name) => name.startsWith('maskrail-static-'))
    if (!cacheName) return false
    const requests = await (await caches.open(cacheName)).keys()
    const paths = requests.map((request) => new URL(request.url).pathname)
    return paths.some((path) => path.includes('index-') && path.endsWith('.js')) && paths.some((path) => path.includes('RuleTesterPage-'))
  })

  await context.setOffline(true)
  try {
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1, name: routes[0][1] })).toBeVisible()
    await page.getByRole('button', { name: '菜单' }).click()
    await page.locator('.site-nav a').filter({ hasText: '日志脱敏' }).click()
    await expect(page.getByRole('heading', { level: 1, name: routes[1][1] })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})

test('image redactor supports local sample, manual drag boxes, undo/redo, export, and zero external requests', async ({
  page,
}) => {
  const externalRequests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:4173' && url.protocol !== 'blob:' && url.protocol !== 'data:') {
      externalRequests.push(request.url())
    }
  })

  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/image-redactor?lang=zh-CN')
  await expect(page.getByRole('heading', { level: 1, name: '导出前在浏览器本地手动打码图片。' })).toBeVisible()

  await page.getByRole('button', { name: '载入示例' }).click()
  const canvas = page.getByTestId('image-redactor-canvas')
  await expect(canvas).toBeVisible()

  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  // Draw a solid black box
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.45)
  await page.mouse.up()
  await expect(page.getByTestId('image-region-count')).toHaveText('1')

  // Switch to mosaic and draw a second box
  await page.getByRole('button', { name: '马赛克' }).click()
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.55)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.68)
  await page.mouse.up()
  await expect(page.getByTestId('image-region-count')).toHaveText('2')

  // Undo then redo
  await page.getByRole('button', { name: '撤销' }).click()
  await expect(page.getByTestId('image-region-count')).toHaveText('1')
  await page.getByRole('button', { name: '重做' }).click()
  await expect(page.getByTestId('image-region-count')).toHaveText('2')

  // Verify pixel inside the first black region is solid obsidian (#09090b)
  const centerPixel = await canvas.evaluate((el: HTMLCanvasElement) => {
    const ctx = el.getContext('2d')
    if (!ctx) return null
    const px = ctx.getImageData(Math.floor(el.width * 0.45), Math.floor(el.height * 0.37), 1, 1).data
    return [px[0], px[1], px[2], px[3]]
  })
  expect(centerPixel).toEqual([9, 9, 11, 255])

  // Export clean image locally
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载图片' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('sample-console.redacted.png')
  expect(externalRequests).toEqual([])
})

test('pdf redactor supports local sample, page isolation, black-box redaction, clean PDF export, and zero external requests', async ({
  page,
}) => {
  const externalRequests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:4173' && url.protocol !== 'blob:' && url.protocol !== 'data:') {
      externalRequests.push(request.url())
    }
  })

  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/pdf-redactor?lang=zh-CN')
  await expect(
    page.getByRole('heading', { level: 1, name: '在本地逐页视觉脱敏 PDF，并重建全新安全文件。' }),
  ).toBeVisible()

  await page.getByRole('button', { name: '载入示例' }).click()
  const canvas = page.getByTestId('pdf-redactor-canvas')
  await expect(canvas).toBeVisible()
  await expect(page.getByTestId('pdf-page-indicator')).toHaveText('第 1 / 2 页')

  // Wait until PDF.js finished rendering page 1 into a non-empty canvas
  await expect
    .poll(async () => canvas.evaluate((el: HTMLCanvasElement) => el.width * el.height))
    .toBeGreaterThan(100000)

  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  // Draw black box on page 1
  await page.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.28)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.36)
  await page.mouse.up()
  await expect(page.getByTestId('pdf-page-region-count')).toHaveText('1')

  // Verify center pixel inside page 1 redaction box is solid obsidian (#09090b)
  await expect
    .poll(async () =>
      canvas.evaluate((el: HTMLCanvasElement) => {
        const ctx = el.getContext('2d')
        if (!ctx) return null
        const px = ctx.getImageData(Math.floor(el.width * 0.55), Math.floor(el.height * 0.32), 1, 1).data
        return [px[0], px[1], px[2], px[3]]
      }),
    )
    .toEqual([9, 9, 11, 255])

  // Navigate to page 2 -> page-isolated count starts at 0
  await page.getByTestId('pdf-next-page').click()
  await expect(page.getByTestId('pdf-page-indicator')).toHaveText('第 2 / 2 页')
  await expect(page.getByTestId('pdf-page-region-count')).toHaveText('0')

  // Draw black box on page 2 -> total = 2, page 2 = 1
  const box2 = await canvas.boundingBox()
  expect(box2).not.toBeNull()
  if (!box2) return
  await page.mouse.move(box2.x + box2.width * 0.28, box2.y + box2.height * 0.24)
  await page.mouse.down()
  await page.mouse.move(box2.x + box2.width * 0.8, box2.y + box2.height * 0.32)
  await page.mouse.up()
  await expect(page.getByTestId('pdf-page-region-count')).toHaveText('1')
  await expect(page.getByTestId('pdf-total-regions')).toContainText('2')

  // Export clean raster PDF and verify header + absence of original selectable secret strings
  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('pdf-export-button').click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('sample-incident-report.redacted.pdf')

  const filePath = await download.path()
  expect(filePath).not.toBeNull()
  if (filePath) {
    const bytes = await readFile(filePath)
    const latin1 = bytes.toString('latin1')
    expect(latin1.startsWith('%PDF-')).toBe(true)
    expect(latin1).not.toContain('mr-demo-syntheticKey9876543210')
    expect(latin1).not.toContain('oncall.alice@internal.example')
  }

  // Zero default localStorage writes and zero external network requests
  expect(await page.evaluate(() => window.localStorage.length)).toBe(0)
  expect(externalRequests).toEqual([])
})
