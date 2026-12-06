import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createClub } from '../src/club.ts'
import { VENUES } from '../src/venue-profiles.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const capture = process.env.TURN_PRO_VISUAL_DIR
if (capture) await mkdir(capture, { recursive: true })

const browser = await chromium.launch()
const errors = []
const newPage = async options => {
  const page = await browser.newPage(options)
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(game)
  return page
}
const venue = (page, sport, host) => Promise.all([
  page.waitForFunction(expected => document.querySelector('#venue-name').textContent === expected, VENUES[host].names[sport]),
  page.waitForFunction(expected => document.querySelector('.court').dataset.venue === expected, host),
])
const choose = async (page, host) => {
  await page.locator('#match-tools > summary').click()
  await page.getByLabel('Venue', { exact: true }).selectOption(host)
}
const positions = page => page.locator('#markers .marker[data-athlete]').evaluateAll(markers =>
  markers.map(marker => [marker.dataset.athlete, marker.style.left, marker.style.top]))
const frame = page => page.locator('#court-lines').evaluate(canvas => canvas.toDataURL())
const screenshot = (page, name) => capture && page.screenshot({ path: join(capture, `venue-${name}.png`) })
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth === innerWidth)

try {
  const page = await newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: 'Skip for now' }).click()
  const showcases = { basketball: 'Forge', soccer: 'Breakers', hockey: 'Rovers', football: 'Comets' }
  for (const [sport, showcase] of Object.entries(showcases)) {
    await page.locator('#sport').selectOption(sport)
    if (sport === 'basketball') await page.locator('#actions [data-kind="drive"][data-target=""]').click()
    const start = await positions(page)
    assert.ok(start.length >= 10, sport)
    const clock = await page.locator('.turn-clock').innerText()
    const orders = await page.locator('#orders').innerText()
    if (sport === 'basketball') assert.match(orders, /drive/i)
    const frames = new Set()
    for (const host of Object.keys(VENUES)) {
      await choose(page, host)
      await venue(page, sport, host)
      assert.deepEqual(await positions(page), start, `${sport} ${host} positions`)
      assert.equal(await page.locator('.turn-clock').innerText(), clock)
      assert.equal(await page.locator('#orders').innerText(), orders)
      frames.add(await frame(page))
    }
    assert.equal(frames.size, 4, sport)
    await choose(page, showcase)
    await screenshot(page, `${sport}-${showcase.toLowerCase()}`)

    if (sport === 'basketball') {
      await page.getByRole('button', { name: 'Focus view' }).click()
      assert.equal(await page.locator('.court').getAttribute('data-camera'), 'focus')
      const focused = await frame(page)
      await choose(page, 'Breakers')
      assert.equal(await page.locator('.court').getAttribute('data-camera'), 'focus')
      assert.notEqual(await frame(page), focused)
      await page.locator('#commit').click()
      await page.locator('#skip-playback').waitFor()
      assert.equal(await page.locator('#venue-picker').evaluate(select => select.inert), true)
      await page.locator('#skip-playback').click()
      await venue(page, sport, 'Breakers')
      assert.match(await page.locator('.turn-clock').innerText(), /Turn 2/i)
      assert.equal(await page.locator('.court').getAttribute('data-camera'), null)
      assert.equal(await page.locator('.resolved-ball, [data-stride]').count(), 0)
    }
  }
  await choose(page, 'Rovers')
  await page.locator('#sport').selectOption('soccer')
  await venue(page, 'soccer', 'Rovers')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('.court').clientWidth < 390)
  await venue(page, 'soccer', 'Rovers')
  assert.ok(await noOverflow(page))
  await screenshot(page, 'soccer-rovers-phone')

  const entrance = await newPage({viewport:{width:1280,height:800},reducedMotion:'no-preference'})
  const fresh = createClub('all')
  await entrance.evaluate(state=>localStorage.setItem('turn-pro-club-v1',JSON.stringify(state)),fresh)
  await entrance.reload()
  await entrance.getByRole('button',{name:'Club season'}).click()
  await entrance.getByRole('button',{name:'Play fixture'}).click()
  const intro = entrance.locator('.venue-sequence[data-sequence="intro"]')
  await intro.waitFor()
  assert.match(await intro.innerText(),/Week 1 · League fixture/)
  assert.match(await intro.innerText(),/Comets Fieldhouse/)
  await screenshot(entrance,'fixture-intro')
  await entrance.locator('#lineup button').first().click()
  assert.equal(await intro.count(),0)
  assert.match(await entrance.locator('.turn-clock').innerText(),/Turn 1/i)
  await entrance.reload()
  await entrance.getByRole('button',{name:'Continue saved fixture'}).click()
  assert.equal(await intro.count(),0)
  const career = await newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const club = createClub('all')
  club.results.push([1, 0])
  club.league.otherResults.push([0, 0])
  await career.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), club)
  await career.reload()
  await career.getByRole('button', { name: 'Club season' }).click()
  assert.match(await career.locator('.fixture-venue').innerText(), /Away · Furnace Ground/)
  await career.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name: 'Schedule' }).click()
  assert.match(await career.locator('.current-fixture').innerText(), /Away · Furnace Ground/)
  assert.ok(await noOverflow(career))
  await screenshot(career, 'career-schedule-phone')
  await career.getByRole('button', { name: 'Play fixture' }).click()
  await venue(career, 'soccer', 'Forge')
  assert.equal(await career.locator('.venue-sequence[data-sequence]').count(),0)
  assert.equal(await career.locator('[data-venue-reaction]').count(),0)
  assert.equal(await career.locator('#venue-choice').getAttribute('hidden'), '')
  await career.locator('#commit').click()
  await career.waitForFunction(() => document.querySelector('.turn-clock').textContent.includes('Turn 2'))
  assert.equal(await career.locator('#skip-playback').isVisible(), false)
  const resolved = await positions(career)
  await career.reload()
  await career.getByRole('button', { name: 'Continue saved fixture' }).click()
  await venue(career, 'soccer', 'Forge')
  assert.deepEqual(await positions(career), resolved)
  assert.ok(await noOverflow(career))
  await screenshot(career, 'career-away-phone')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
console.log('Four hosts per sport, unchanged planning and replay, and a saved road fixture passed.')
