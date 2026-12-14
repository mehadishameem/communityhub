/**
 * Opens every page of the demo site, as each role, in both languages, on a small phone, a large
 * phone, a tablet and a laptop, and fails if any text is squeezed (a column only a few letters
 * wide, so words run down the screen) or spills off the right edge. Screenshots of pages with a
 * problem are saved.
 *
 *   BASE=http://localhost:4173 ENGINE=webkit node e2e/screen-check.mjs
 *
 * ENGINE is chromium (Chrome, Edge, Samsung Internet), webkit (Safari on iPhone, iPad and Mac) or
 * firefox. CI runs all three on every pull request.
 */
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium, webkit, firefox, devices } = createRequire(import.meta.url)('playwright')

const BASE = process.env.BASE ?? 'http://localhost:4173'
const ENGINE = process.env.ENGINE ?? 'webkit'
const OUT = process.env.OUT ?? 'e2e-shots'
const C = '/c/gunaighor'
const LONG = 'মোহাম্মদআব্দুলকরিমচৌধুরীমিয়াসাহেব Abdulkarimchowdhurymiahshaheb'

// A path starting with ! is outside the community (the platform's own pages).
const visitor = ['!/', '!/start', '', '/contributions', '/finances', '/donate', '/contact', '/blood', '/login', '/forgot']
const member = ['/me', '/me/card', '/me/account', '/blood', '/finances']
const money = ['/admin', '/admin/dues', '/admin/approvals', '/admin/gifts', '/admin/gifts?view=pledges', '/admin/gifts?new=1', '/admin/expenses', '/admin/expenses?new=1', '/admin/reports', '/admin/history', '/admin/account', '/admin/more']
const committee = [...money, '/admin/members', '/admin/members?new=1', '/admin/notices', '/admin/blood', '/admin/team', '/admin/settings']
const roles = [
  { name: 'visitor', session: null, pages: visitor },
  { name: 'member', session: { name: 'Farhana Yasmin', role: 'member', memberId: 'm6', community: 'gunaighor' }, pages: member },
  { name: 'treasurer', session: { name: 'Motalib', role: 'treasurer', community: 'gunaighor' }, pages: money },
  { name: 'admin', session: { name: 'Admin', role: 'admin', community: 'gunaighor' }, pages: committee },
  { name: 'creator', session: { name: 'Shameem', role: 'owner', community: 'gunaighor' }, pages: [...committee, '/admin/platform'] },
]
const screens = [
  { name: 'small-phone', device: 'iPhone SE' },
  { name: 'large-phone', device: 'Pixel 7' },
  { name: 'tablet', device: 'iPad Mini' },
  { name: 'laptop', device: 'Desktop Chrome', viewport: { width: 1366, height: 768 } },
]

/** Runs inside the page: lists text that is squeezed or runs off the screen. */
function findProblems() {
  const W = window.innerWidth
  const problems = []
  const clipped = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const o = getComputedStyle(e).overflowX
      if (o === 'auto' || o === 'scroll' || o === 'hidden') return true
    }
    return false
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.trim()
    if (text.length < 4) continue
    const el = n.parentElement
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('[aria-hidden="true"], .sr-only')) continue
    const range = document.createRange()
    range.selectNodeContents(n)
    const rects = [...range.getClientRects()].filter((r) => r.width > 0)
    if (!rects.length) continue
    const box = range.getBoundingClientRect()
    const size = parseFloat(cs.fontSize) || 16
    // Squeezed: many lines in a box only a few letters wide.
    if (rects.length >= 4 && box.width < size * 4) problems.push(`squeezed (${Math.round(box.width)}px wide, ${rects.length} lines): "${text.slice(0, 40)}"`)
    // Off the right edge of the screen, and not inside something that scrolls sideways.
    if (box.right > W + 2 && !clipped(el) && cs.position !== 'fixed') problems.push(`off screen (${Math.round(box.right)} > ${W}): "${text.slice(0, 40)}"`)
  }
  if (document.documentElement.scrollWidth > W + 2) {
    // Name the outermost elements that stick out, so the cause is easy to find.
    const wide = [...document.querySelectorAll('body *')]
      .filter((el) => el.getBoundingClientRect().right > W + 2 && !clipped(el) && !(el.parentElement && el.parentElement.getBoundingClientRect().right > W + 2))
      .slice(0, 3)
      .map((el) => `<${el.tagName.toLowerCase()} class="${(el.getAttribute('class') || '').slice(0, 80)}">`)
    problems.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${W}) because of ${wide.join(', ') || 'an unknown element'}`)
  }
  return [...new Set(problems)].slice(0, 10)
}

const engine = { chromium, webkit, firefox }[ENGINE]
if (!engine) throw new Error(`Unknown ENGINE ${ENGINE}`)
const browser = await engine.launch()
mkdirSync(OUT, { recursive: true })
let failures = 0
let checked = 0
for (const screen of screens) {
  for (const lang of ['bn', 'en']) {
    const d = { ...devices[screen.device], ...(screen.viewport ? { viewport: screen.viewport } : {}) }
    // Firefox has no phone mode; it gets the same screen size and touch-free settings.
    if (ENGINE === 'firefox') delete d.isMobile
    delete d.defaultBrowserType
    const ctx = await browser.newContext(d)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => { console.log(`  page error: ${e.message}`); failures++ })
    await page.goto(BASE + C)
    await page.waitForTimeout(1500)
    await page.evaluate((l) => localStorage.setItem('communityhub-lang', l), lang)
    // Very long names in every list a committee member reads.
    await page.evaluate(async (n) => {
      const post = (u, body) => fetch('/api/v1/communities/gunaighor' + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      await post('/members', { name: n, phone: '01712345678', village: n, status: 'pending' })
      await post('/blood/donors', { name: n, phone: '01712345679', village: n, bloodGroup: 'A+' })
      await post('/donations', { donorName: n, amount: 50000, method: 'mobile', txnRef: 'ABCDEFGHIJKLMNOPQRST', phone: '01712345670' })
    }, LONG)
    for (const role of roles) {
      await page.evaluate((s) => (s ? localStorage.setItem('communityhub-session', JSON.stringify(s)) : localStorage.removeItem('communityhub-session')), role.session)
      for (const path of role.pages) {
        await page.goto(path.startsWith('!') ? BASE + path.slice(1) : BASE + C + path)
        await page.waitForTimeout(700)
        const problems = await page.evaluate(findProblems)
        checked++
        if (problems.length) {
          failures++
          const file = `${OUT}/${ENGINE}_${screen.name}_${lang}_${role.name}${(path || '/home').replace(/[/?=!]+/g, '_')}.png`
          await page.screenshot({ path: file, fullPage: true })
          console.log(`✗ ${ENGINE} · ${screen.name} · ${lang} · ${role.name} · ${path || '/'}`)
          for (const p of problems) console.log(`    ${p}`)
        }
      }
    }
    await ctx.close()
  }
}
await browser.close()
console.log(`${ENGINE}: checked ${checked} page views (${screens.map((x) => x.name).join(', ')}; Bangla and English; ${roles.map((r) => r.name).join(', ')}). ${failures ? failures + ' with problems' : 'No problems.'}`)
process.exit(failures ? 1 : 0)
