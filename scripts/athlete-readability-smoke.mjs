import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createClub } from '../src/club.ts'
import { beginClubFixture } from '../src/club-fixture.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const capture = process.env.TURN_PRO_VISUAL_DIR
if (capture) await mkdir(capture, { recursive: true })
const save = (page, name) => capture && page.screenshot({ path: join(capture, name + '.png') })
const browser = await chromium.launch()

try {
  const clubPage = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await clubPage.goto(game)
  await clubPage.evaluate(club => localStorage.setItem('turn-pro-club-v1', JSON.stringify(club)), createClub('basketball'))
  await clubPage.reload()
  await clubPage.getByRole('button', { name: 'Club season' }).click()
  const artLoaded = canvas => canvas.width === 128
  await clubPage.waitForFunction(() => document.querySelector('.club-athlete-portrait')?.width === 128)
  const clubPortrait = await clubPage.locator('.club-athlete-portrait').evaluate(canvas => canvas.toDataURL())
  if (capture) await clubPage.locator('.club-athlete-portrait').scrollIntoViewIfNeeded()
  await save(clubPage, 'deck-club-reed')
  await clubPage.close()
  for (const [sport, crowded] of Object.entries({
    basketball: { x: 25, y: 10 },
    soccer: { x: 94, y: 34 },
    hockey: { x: 91, y: 24 },
    football: null,
  })) {
    const fixture = beginClubFixture(createClub(sport))
    const match = fixture.pending.start.match
    const ball = match.athletes.find(player => player.id === match.holder)
    const near = match.athletes.find(player => player.team === 0 && player !== ball)
    const defending = match.athletes.find(player => player.team === 1)
    if (crowded) {
      ball.position = crowded
      near.position = { x: crowded.x + .85, y: crowded.y + .7 }
      defending.position = { x: crowded.x + .5, y: crowded.y + 1.5 }
    }
    for (const [label, viewport] of Object.entries({
      deck: { width: 1280, height: 800 },
      desktop: { width: 1600, height: 900 },
      touch: { width: 390, height: 844 },
    })) {
      const touch = label === 'touch'
      const page = await browser.newPage({ viewport, hasTouch: touch, reducedMotion: 'reduce' })
      const controller = sport === 'basketball' && label === 'deck'
      if (controller) await page.addInitScript(() => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false }))
        const pad = { connected: true, index: 0, mapping: 'standard', buttons, axes: [0, 0] }
        Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
        window.pressTestButton = async button => {
          const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          await frame()
          buttons[button].pressed = true
          await frame()
          buttons[button].pressed = false
          await frame()
        }
      })
      const setup = await page.goto(game)
      assert.ok(setup === null || setup.ok())
      await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), fixture)
      await page.reload()
      await page.getByRole('button', { name: 'Continue saved fixture' }).click()
      const jersey = (id) => page.locator(`[data-tag-for="${id}"]`)
      assert.equal(await page.locator('.surface-jersey').count(), match.athletes.length)
      const rectangles = await page.locator('.surface-jersey').evaluateAll(labels =>
        labels.map(tag => { const r = tag.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom] }))
      for (let index = 0; index < rectangles.length; index++) {
        const a = rectangles[index]
        assert.ok(rectangles.slice(index + 1).every(b => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]),
          `${sport}/${label}: jersey labels overlap`)
      }
      const before = await page.locator('#markers [data-athlete]').evaluateAll(elements =>
        elements.map(element => [element.style.left, element.style.top]))
      if (label !== 'phone') await page.waitForFunction(() => {
        const commit = document.querySelector('#commit').getBoundingClientRect()
        return commit.top >= 0 && commit.bottom <= innerHeight
      })
      await save(page, `${label}-${sport}-crowded`)
      if (sport === 'basketball' && label === 'deck') {
        await page.getByRole('button', { name: 'Shoot plays' }).click()
        assert.match(await page.locator('#actions [data-kind="shoot"]').innerText(), /pt.*ft.*(?:open|contested)/)
        assert.ok(await page.getByRole('button', { name: 'Queue Shoot on court' }).isVisible())
      }
      const compact = page.getByRole('button', { name: 'Compact view' })
      await compact.click()
      assert.equal(await compact.getAttribute('aria-pressed'), 'true')
      assert.deepEqual(await page.locator('#markers [data-athlete]').evaluateAll(elements =>
        elements.map(element => [element.style.left, element.style.top])), before)
      await (touch ? jersey(near.id).tap() : jersey(near.id).click())
      assert.equal(await page.locator(`#markers [data-athlete="${near.id}"]`).getAttribute('aria-pressed'), 'true')
      await page.locator('#match-tools summary').click()
      await page.getByRole('combobox', { name: 'Find athlete' }).selectOption(defending.id)
      assert.equal(await page.locator(`#markers [data-athlete="${defending.id}"]`).getAttribute('aria-pressed'), 'true')
      assert.equal(await page.locator('#match-tools').getAttribute('open'), null)
      await page.locator('#match-tools summary').click()
      await page.getByRole('combobox', { name: 'Find athlete' }).selectOption(ball.id)
      assert.match(await page.locator('.surface-jersey.named').filter({ hasText: ball.name }).first().innerText(), new RegExp(ball.name))
      if (label === 'deck' && ball.name === 'Reed') {
        await page.locator('.hooper-portrait').evaluate(artLoaded).then(loaded => assert.ok(loaded))
        const portrait = await page.locator('.hooper-portrait').evaluate(canvas => canvas.toDataURL())
        assert.equal(portrait, clubPortrait)
      }
      if (controller) {
        await page.bringToFront()
        await page.locator('#match-tools summary').click()
        const picker = page.getByRole('combobox', { name: 'Find athlete' })
        await picker.focus()
        const press = button => page.evaluate(index => window.pressTestButton(index), button)
        await press(0)
        await press(13)
        await press(0)
        assert.equal(await page.locator(`#markers [data-athlete="${near.id}"]`).getAttribute('aria-pressed'), 'true')
      }
      if (sport === 'football') {
        const target = page.getByRole('button', { name: 'View passes to Ito' })
        assert.equal(await page.locator('[data-pass-target]').count(), 4)
        await (touch ? target.tap() : target.click())
        const calls = page.locator('#actions [data-command]')
        assert.deepEqual(await calls.evaluateAll(buttons => buttons.map(button => [button.dataset.target, button.dataset.kind])), [
          ['0-o-9', 'quick-pass'], ['0-o-9', 'deep-pass'], ['0-o-9', 'play-action'],
        ])
        await calls.last().click()
        assert.match(await page.locator('#orders').innerText(), /Play-action to Ito/)
        await save(page, `${label}-football-receiver`)
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width)
      await page.close()
    }
  }

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  await phone.goto(game)
  await phone.getByRole('button', { name: 'Skip for now' }).tap()
  await phone.locator('#sport').selectOption('soccer')
  await phone.locator('#match-tools summary').tap()
  await phone.getByRole('combobox', { name: /orders per side/i }).selectOption('4')
  await phone.getByRole('button', { name: 'New match' }).tap()
  await phone.getByRole('button', { name: 'Pass plays' }).tap()
  await phone.locator('#markers .court-choice').first().tap()
  for (const role of ['Adeyemi', 'Vale', 'Ito']) {
    await phone.locator('#lineup').getByRole('button', { name: new RegExp(role) }).tap()
    await phone.locator('#actions .option').first().tap()
  }
  assert.equal(await phone.locator('#orders .order-slot:not(.empty)').count(), 4)
  assert.match(await phone.locator('#orders').innerText(), /STA/)
  const orders = phone.locator('#orders .order-slot')
  const slots = await orders.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top))
  assert.deepEqual(slots, [slots[0], slots[0], slots[2], slots[2]])
  assert.ok(slots[2] > slots[0])
  await phone.evaluate(() => scrollTo(0, 0))
  assert.ok(await phone.locator('#commit').evaluate(button => button.getBoundingClientRect().bottom <= innerHeight))
  await phone.locator('#orders').scrollIntoViewIfNeeded()
  await save(phone, 'touch-soccer-four-orders')
  await phone.getByRole('button', { name: 'Commit turn' }).tap()
  assert.match(await phone.locator('.turn-clock').innerText(), /Turn 2/i)
  await phone.close()
  console.log('Crowded formations, independent jerseys and selection, identical Reed portraits, and a four-order touch turn passed.')
} finally {
  await browser.close()
}
