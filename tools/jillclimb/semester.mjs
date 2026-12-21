// Optional local integration test. Serve the current Vite build on loopback.
// Use the caller's installed Playwright and browser, without downloading either.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { preview } from 'vite'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_DIR ? resolve(process.env.PLAYWRIGHT_DIR) : 'playwright')
const server = await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const base = 'http://127.0.0.1:' + server.httpServer.address().port + server.config.base

async function semester(browser, mode) {
  const page = await browser.newPage({viewport:{width:1430,height:920}})
  try {
    const errors = []
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*', r=>r.request().url().startsWith(base)?r.continue():r.abort())
    await page.clock.install({time:new Date('2026-01-01T00:00:00Z')})
    await page.clock.pauseAt(new Date('2026-01-01T00:00:02Z'))
    await page.goto(base+'?seed=loop-lantern')
    await page.getByText('Runtime live',{exact:true}).waitFor({timeout:15000})
    await page.clock.runFor(850)
    const follow=page.locator('#follow')
    await page.locator('#follow:enabled').waitFor({timeout:7500})
    assert.equal(await follow.locator('option').count(),11)
    if (mode) await follow.evaluate((el,value)=>{
      el.value=value
      el.dispatchEvent(new Event('change'))
    },mode)
    const rows=[]
    const subjects=new Set()
    for (let i=0;i<12;i++) {
      // Advance every animation frame. A single large jump gets clamped by Phaser.
      for(let sec=0;sec<10;sec++) await page.clock.runFor(1000)
      assert.equal(await follow.inputValue(),mode)
      const ms=Number(await page.locator('#runtime-status').getAttribute('data-sim-time'))
      const subject=(await page.locator('#focus-caption').textContent()).split(' · ')[0]
      subjects.add(subject)
      const fields=await page.locator('#phase-chip,#semester-day,#house-scores,#active-agents,#chain-queue').allTextContents()
      rows.push([ms,...fields])
      console.log(mode || 'player',ms,fields[0],fields[1],subject)
    }
    assert.deepEqual(errors,[])
    assert.equal(new Set(rows.map(row=>row[1])).size,4)
    assert.equal(rows.at(-1)[2],'2')
    if (mode) assert.ok(subjects.size >= 6)
    return rows
  } finally { await page.close() }
}

try {
  const browser = await chromium.launch()
  try {
    const player = await semester(browser,'')
    const tour = await semester(browser,'tour')
    assert.deepEqual(tour,player)
    console.log('All 12 observations matched through the first semester rollover.')
  } finally { await browser.close() }
} finally { await server.close() }
