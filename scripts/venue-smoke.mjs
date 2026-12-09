import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createClub, nextFixture, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { openingCast } from '../src/broadcast-cast.ts'
import { FULL_COURT } from '../src/basketball.ts'
import * as soccer from '../src/soccer.ts'
import { RINK } from '../src/hockey.ts'
import { FIELD } from '../src/football.ts'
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
const surfaces = {
  basketball: [FULL_COURT.width, FULL_COURT.length],
  soccer: [soccer.PITCH.width, soccer.PITCH.length],
  hockey: [RINK.width, RINK.height],
  football: [FIELD.width, FIELD.height],
}
const sampleSurface = (page, sport) => page.locator('#court-lines').evaluate((canvas, [width, height]) => {
  const context = canvas.getContext('2d')
  const projection = context.getTransform()
  return [[.24, .14], [.24, .29], [.73, .83]].map(([x, y]) => {
    const sample = new DOMPoint(x * width, y * height).matrixTransform(projection)
    return Array.from(context.getImageData(Math.round(sample.x), Math.round(sample.y), 1, 1).data)
  })
}, surfaces[sport])

function cupClosingTurn() {
  let club = createClub('all')
  while (nextFixture(club)?.stage !== 'cup') {
    const active = beginClubFixture(club)
    club = settleFixture(active, [0, 0], openClubFixture(active).match.athletes)
  }
  let active = beginClubFixture(club)
  const session = openClubFixture(active)
  let match = session.match
  while (match.turn < soccer.TURN_LIMIT) {
    const home = session.opponent(match, 0)
    const turn = soccer.resolveTurn(match, [home, []])
    active = saveClubTurn(active, home, turn.match, undefined, [], turn.events)
    match = turn.match
  }
  assert.ok(match.score[0] > match.score[1] + 1)
  return active
}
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
    const surfaceSamples = new Set()
    for (const host of Object.keys(VENUES)) {
      await choose(page, host)
      await venue(page, sport, host)
      assert.deepEqual(await positions(page), start, `${sport} ${host} positions`)
      assert.equal(await page.locator('.turn-clock').innerText(), clock)
      assert.equal(await page.locator('#orders').innerText(), orders)
      frames.add(await frame(page))
      surfaceSamples.add(JSON.stringify(await sampleSurface(page, sport)))
    }
    assert.equal(frames.size, 4, sport)
    assert.equal(surfaceSamples.size, 4, `${sport} light colors must change on the actual playing surface`)
    await choose(page, showcase)
    await screenshot(page, `${sport}-${showcase.toLowerCase()}`)
    if (capture && sport !== 'basketball') {
      await page.getByRole('button', { name: 'Focus view' }).click()
      await screenshot(page, `${sport}-${showcase.toLowerCase()}-surface-focus`)
      await page.getByRole('button', { name: 'Focus view' }).click()
    }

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
  await entrance.waitForFunction(() => Number(getComputedStyle(document.querySelector('.venue-sequence')).opacity) >= .99)
  assert.match(await intro.innerText(),/Week 1 · League fixture/)
  assert.match(await intro.innerText(),/Comets Fieldhouse/)
  const opening = openClubFixture(beginClubFixture(fresh)).match
  assert.deepEqual(await intro.locator('.venue-sequence-starter').allTextContents(),
    openingCast(opening).map(athlete => `#${athlete.number} ${athlete.name} · ${athlete.role}`))
  await screenshot(entrance,'fixture-intro')
  await entrance.locator('#lineup button').first().click()
  assert.equal(await intro.count(),0)
  assert.match(await entrance.locator('.turn-clock').innerText(),/Turn 1/i)
  await entrance.reload()
  await entrance.getByRole('button',{name:'Continue saved fixture'}).click()
  assert.equal(await intro.count(),0)
  for (const sport of ['soccer', 'hockey', 'football']) {
    const visit = await newPage({ viewport: sport === 'soccer' ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      reducedMotion: 'no-preference' })
    const clubState = createClub(sport)
    await visit.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), clubState)
    await visit.reload()
    await visit.getByRole('button', { name: 'Club season', exact: true }).click()
    await visit.getByRole('button', { name: 'Play fixture', exact: true }).click()
    const card = visit.locator('.venue-sequence[data-sequence="intro"]')
    await card.waitFor()
    await visit.locator(`[data-venue-ambient="${sport}"]`).waitFor()
    await visit.waitForFunction(() => Number(getComputedStyle(document.querySelector('.venue-sequence')).opacity) >= .99)
    assert.ok(await card.evaluate(node => node.getBoundingClientRect().top >= 0 && node.getBoundingClientRect().bottom <= innerHeight))
    const cast = openingCast(openClubFixture(beginClubFixture(clubState)).match)
    assert.deepEqual(await card.locator('.venue-sequence-starter').allTextContents(),
      cast.map(athlete => `#${athlete.number} ${athlete.name} · ${athlete.role}`))
    await screenshot(visit, `fixture-intro-${sport}`)
    await visit.getByRole('button', { name: 'Dismiss broadcast' }).click()
    assert.equal(await card.count(), 0)
    assert.ok(await noOverflow(visit))
    await visit.close()
  }
  await entrance.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), cupClosingTurn())
  await entrance.reload()
  await entrance.getByRole('button', { name: 'Continue saved fixture' }).click()
  await entrance.locator('#commit').click()
  const trophy = entrance.locator('.venue-sequence[data-sequence="final"]')
  await trophy.waitFor()
  await entrance.waitForFunction(() => Number(getComputedStyle(document.querySelector('.venue-sequence')).opacity) >= .99)
  assert.match(await trophy.innerText(), /Comets lift the cup/)
  await screenshot(entrance, 'fixture-earned-soccer-cup')
  const savedCup = await entrance.evaluate(() => JSON.parse(localStorage.getItem('turn-pro-club-v1')))
  assert.ok(savedCup.results.at(-1)[0] > savedCup.results.at(-1)[1])
  assert.equal(savedCup.pending, null)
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
  assert.equal(await career.locator('[data-venue-ambient]').count(),0)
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
console.log('Four hosts per sport, four real introductions, an earned cup, reduced motion and road-fixture restoration passed.')
