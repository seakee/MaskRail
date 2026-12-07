(() => {
  const root = document.documentElement
  const currentLocale = root.getAttribute('data-locale') || 'en'

  // 1. Theme toggle
  const themeBtn = document.getElementById('theme-toggle')
  if (themeBtn) {
    const syncIcon = () => {
      const dark = root.dataset.theme === 'dark'
      themeBtn.textContent = dark ? '☀' : '☾'
    }
    syncIcon()
    themeBtn.addEventListener('click', () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
      root.dataset.theme = next
      try {
        window.localStorage.setItem('maskrail-docs-theme', next)
      } catch {}
      syncIcon()
    })
  }

  // 2. Remember explicit language switches
  document.querySelectorAll('[data-save-lang]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-save-lang')
      if (target) {
        try {
          window.localStorage.setItem('maskrail-docs-lang', target)
        } catch {}
      }
    })
  })

  // 3. Mobile sidebar drawer
  const menuBtn = document.getElementById('mobile-menu-toggle')
  const sidebar = document.getElementById('docs-sidebar')
  const scrim = document.getElementById('sidebar-scrim')
  const setDrawer = (open) => {
    if (!sidebar || !scrim || !menuBtn) return
    sidebar.setAttribute('data-open', open ? 'true' : 'false')
    scrim.setAttribute('data-open', open ? 'true' : 'false')
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
  }
  menuBtn?.addEventListener('click', () => {
    setDrawer(sidebar?.getAttribute('data-open') !== 'true')
  })
  scrim?.addEventListener('click', () => setDrawer(false))

  // 4. Code block copy buttons
  document.querySelectorAll('.code-copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const code = btn.closest('.code-block')?.querySelector('pre code')?.textContent || ''
      const copyLabel = btn.getAttribute('data-copy-label') || 'Copy'
      const copiedLabel = btn.getAttribute('data-copied-label') || 'Copied ✓'
      try {
        await navigator.clipboard.writeText(code)
        btn.textContent = copiedLabel
        btn.setAttribute('data-copied', 'true')
        window.setTimeout(() => {
          btn.textContent = copyLabel
          btn.removeAttribute('data-copied')
        }, 1500)
      } catch {}
    })
  })

  // 5. Right TOC active heading tracker
  const tocLinks = [...document.querySelectorAll('.toc-link')]
  if (tocLinks.length > 0 && 'IntersectionObserver' in window) {
    const map = new Map()
    for (const link of tocLinks) {
      const id = decodeURIComponent((link.getAttribute('href') || '').replace(/^#/, ''))
      const target = document.getElementById(id)
      if (target) map.set(target, link)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            tocLinks.forEach((l) => l.classList.remove('is-active'))
            map.get(entry.target)?.classList.add('is-active')
            break
          }
        }
      },
      { rootMargin: '-72px 0px -70% 0px', threshold: 0 },
    )
    map.forEach((_l, target) => observer.observe(target))
  }

  // 6. Local offline full-text search (Cmd+K / Ctrl+K / "/")
  const trigger = document.getElementById('search-trigger')
  const backdrop = document.getElementById('search-backdrop')
  const input = document.getElementById('search-input')
  const resultsEl = document.getElementById('search-results')
  const emptyText = backdrop?.getAttribute('data-empty-text') || 'No results'

  let indexCache = null
  let selectedIdx = 0

  async function loadIndex() {
    if (indexCache) return indexCache
    const res = await fetch('/search-index.json')
    indexCache = await res.json()
    return indexCache
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function renderResults(query) {
    if (!resultsEl || !indexCache) return
    const q = query.trim().toLowerCase()
    const words = q.split(/\s+/).filter(Boolean)

    const pool = indexCache.filter((item) => item.locale === currentLocale)
    let ranked

    if (words.length === 0) {
      ranked = pool.slice(0, 8)
    } else {
      ranked = pool
        .map((item) => {
          const titleL = item.title.toLowerCase()
          const sectionL = item.section.toLowerCase()
          const headingsL = item.headings.join(' ').toLowerCase()
          const bodyL = item.body.toLowerCase()
          let score = 0
          for (const w of words) {
            if (titleL.includes(w)) score += 10
            else if (headingsL.includes(w)) score += 6
            else if (sectionL.includes(w)) score += 4
            else if (bodyL.includes(w)) score += 2
            else return null
          }
          return { item, score }
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
        .map((x) => x.item)
    }

    selectedIdx = 0
    if (ranked.length === 0) {
      resultsEl.innerHTML = `<p class="search-empty">${escapeHtml(emptyText)}</p>`
      return
    }

    resultsEl.innerHTML = ranked
      .map(
        (item, idx) => `
          <a class="search-result-item${idx === 0 ? ' is-selected' : ''}" href="${escapeHtml(item.url)}">
            <div class="search-result-head">
              <span class="search-result-title">${escapeHtml(item.title)}</span>
              <span class="search-result-section">${escapeHtml(item.section)}</span>
            </div>
            <span class="search-result-excerpt">${escapeHtml(item.excerpt)}</span>
          </a>
        `,
      )
      .join('')
  }

  function syncSelected() {
    if (!resultsEl) return
    const items = [...resultsEl.querySelectorAll('.search-result-item')]
    if (items.length === 0) return
    selectedIdx = (selectedIdx + items.length) % items.length
    items.forEach((el, idx) => el.classList.toggle('is-selected', idx === selectedIdx))
    items[selectedIdx]?.scrollIntoView({ block: 'nearest' })
  }

  async function openSearch() {
    if (!backdrop || !input) return
    backdrop.setAttribute('data-open', 'true')
    setDrawer(false)
    input.focus()
    input.select()
    await loadIndex()
    renderResults(input.value)
  }

  function closeSearch() {
    backdrop?.setAttribute('data-open', 'false')
  }

  trigger?.addEventListener('click', openSearch)
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeSearch()
  })

  input?.addEventListener('input', () => renderResults(input.value))
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      selectedIdx += 1
      syncSelected()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      selectedIdx -= 1
      syncSelected()
    } else if (e.key === 'Enter') {
      const active = resultsEl?.querySelector('.search-result-item.is-selected')
      if (active) {
        e.preventDefault()
        window.location.href = active.getAttribute('href') || '/'
      }
    }
  })

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (backdrop?.getAttribute('data-open') === 'true') closeSearch()
      else openSearch()
      return
    }
    if (
      e.key === '/' &&
      backdrop?.getAttribute('data-open') !== 'true' &&
      !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName || '')
    ) {
      e.preventDefault()
      openSearch()
      return
    }
    if (e.key === 'Escape') {
      closeSearch()
      setDrawer(false)
    }
  })
})()
