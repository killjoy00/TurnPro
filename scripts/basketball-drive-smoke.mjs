import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createMatch, resolveTurn } from '../src/basketball.ts'
import { planTurn } from '../src/opponent.ts'

const capture = process.env.TURN_PRO_VISUAL_DIR
if (capture) await mkdir(capture, { recursive: true })
const save = (page, name) => capture && page.screenshot({ path: join(capture, name + '.png') })
const browser = await chromium.launch()
const game = new URL('../dist/turn-pro.html', import.meta.url).href
const courtPosition = page => page.locator('#markers [data-athlete="0-0"]').getAttribute('style')
const waitTurn = (page, turn) => page.waitForFunction(next => document.querySelector('.turn-clock')?.textContent.includes(`Turn ${next} /`), turn)

try {
  const viewport = { width: 1280, height: 800 }
  const page = await browser.newPage({ viewport, reducedMotion: 'no-preference' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(game)
  const startingPosition = await courtPosition(page)
  assert.match(await page.locator('#court-title').innerText(), /Full court/i)
  assert.match(await page.locator('.turn-clock').innerText(), /P1 · Inbound/)
  assert.match(await page.locator('#possession').innerText(), /←/)
  assert.equal(await page.locator('.hooper').count(), 10)
  assert.equal(await page.locator('#orders .empty').count(), 3)
  assert.ok(await page.locator('.hooper').first().evaluate(canvas =>
    canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      .some((alpha, index) => index % 4 === 3 && alpha === 255)))
  assert.equal(await page.locator('.match-tools').getAttribute('open'), null)
  assert.ok(await page.locator('.marker[data-carrier="true"]').isVisible())
  assert.equal(await page.locator('.hooper-portrait').count(), 1)
  const resolve = await page.getByRole('button', { name: 'Resolve turn' }).boundingBox()
  assert.ok(resolve && resolve.y >= 0 && resolve.y + resolve.height <= viewport.height)
  assert.ok((await page.locator('.court').boundingBox()).y + (await page.locator('.court').boundingBox()).height < viewport.height)
  assert.ok((await page.locator('.court').boundingBox()).width > 700)
  await save(page, 'deck-basketball-open')
  const middle = page.getByRole('button', { name: /Queue Drive middle on court/ })
  await middle.hover()
  assert.equal(await courtPosition(page), startingPosition)
  assert.match(await page.locator('#budget').innerText(), /0 \/ 3/)
  await middle.click()
  assert.match(await page.locator('#orders').innerText(), /Drive middle/)
  assert.equal(await page.locator('#orders .empty').count(), 2)
  assert.match(await page.locator('#possession').innerText(), /Reed/)
  assert.match(await page.locator('.stamina-value').innerText(), /100/)
  await page.getByRole('button', { name: 'Resolve turn' }).click()
  await page.locator('.drive-contact').waitFor()
  assert.match(await page.locator('.drive-contact').innerText(), /Quinn.*0 ft/is)
  assert.ok(await page.locator('.court-signal[data-cue="contact"]').isVisible())
  assert.ok(await page.locator('[data-athlete="0-0"][data-pose="recoil"]').isVisible())
  await save(page, 'deck-basketball-blocked')
  assert.equal(await courtPosition(page), startingPosition)
  await waitTurn(page, 2)
  assert.match(await page.locator('#summary').innerText(), /Drive stopped by Quinn · 0 ft traveled · −6 STA/)
  assert.match(await page.locator('.stamina-value').innerText(), /94/)
  assert.match(await page.locator('.drive-comparison').first().innerText(), /Projected.*Actual 0 ft \/ 6 STA/)
  assert.equal(await courtPosition(page), startingPosition)

  await page.getByLabel('Playback speed').selectOption('2')
  await page.getByRole('button', { name: /Queue Drive right on court/ }).click()
  await page.getByRole('button', { name: 'Resolve turn' }).click()
  const skip = page.getByRole('button', { name: 'Skip playback' })
  await skip.waitFor()
  await skip.press('Enter')
  await waitTurn(page, 3)
  assert.match(await page.locator('.turn-clock').innerText(), /Fast break/)
  await save(page, 'deck-basketball-transition')
  assert.notEqual(await courtPosition(page), startingPosition)
  assert.equal(await page.locator('.resolved-ball, .drive-contact').count(), 0)

  await page.getByLabel('Playback speed').selectOption('1')
  await page.locator('#actions [data-kind="drive"][data-target=""]').click()
  await page.getByRole('button', { name: 'Resolve turn' }).click()
  await page.locator('#markers [data-athlete="0-0"].dribbling').waitFor()
  await page.setViewportSize({ width: 1150, height: 795 })
  await waitTurn(page, 4)
  assert.equal(await page.locator('.resolved-ball, .drive-contact').count(), 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1150)
  assert.deepEqual(errors, [])
  await page.close()

  const touch = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  await touch.goto(game)
  let state = createMatch(2026)
  for (let turn = 1; turn <= 3; turn++) {
    const old = await courtPosition(touch)
    const auto = touch.locator('#actions [data-kind="drive"][data-target=""]')
    await auto.tap()
    await touch.getByRole('button', { name: 'Resolve turn' }).tap()
    state = resolveTurn(state, [[{ athlete: state.holder, kind: 'drive' }], planTurn(state, 1)]).match
    await waitTurn(touch, turn + 1)
    const reed = state.athletes.find(player => player.id === '0-0')
    const coordinates = (await courtPosition(touch)).match(/[\d.]+/g).map(Number)
    const { width, height } = await touch.locator('.court').evaluate(court => ({ width: court.clientWidth, height: court.clientHeight }))
    const paddingTop = Math.min(65, height * .135)
    const paddingBottom = Math.min(23, height * .055)
    const breadth = Math.min(width * .927, (height - paddingTop - paddingBottom) * (94 / 50))
    const across = breadth / width
    const down = breadth / (94 / 50) / height
    assert.ok(Math.abs(coordinates[0] - ((1 - across) / 2 + reed.position.y / 94 * across) * 100) < .001)
    assert.ok(Math.abs(coordinates[1] - ((1 - down + (paddingTop - paddingBottom) / height) / 2 + reed.position.x / 50 * down) * 100) < .001)
    assert.notEqual(await courtPosition(touch), old)
    assert.match(await touch.locator('#possession').innerText(), /Reed/)
    assert.equal(await touch.locator('#skip-playback').isVisible(), false)
    assert.match(await touch.locator('.stamina-value').innerText(), new RegExp(String(reed.stamina)))
  }
  assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth), 844)
  console.log('Basketball routes, blocked contact, unchanged preview, deck-size, touch and three-drive recovery passed.')
} finally {
  await browser.close()
}
