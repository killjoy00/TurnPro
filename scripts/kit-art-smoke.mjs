import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createClub, nextFixture, nextSeason, settleFixture } from '../src/club.ts'
import { beginClubFixture, openClubFixture, saveClubTurn } from '../src/club-fixture.ts'
import { RIVALS, SPORTS, SPORT_NAMES } from '../src/league.ts'
import * as football from '../src/football.ts'

const game = new URL('../dist/turn-pro.html', import.meta.url).href
const capture = process.env.TURN_PRO_VISUAL_DIR
if (capture) await mkdir(capture, { recursive: true })
const browser = await chromium.launch()

function fixtureAgainst(sport, rival) {
  let club = createClub(sport)
  while (nextFixture(club).rival !== rival) {
    const start = beginClubFixture(club)
    club = settleFixture(start, [0, 0], openClubFixture(start).match.athletes)
  }
  return beginClubFixture(club)
}

function awayFootball() {
  let fixture = fixtureAgainst('football', 'Forge')
  while (fixture.pending) {
    const { match, opponent } = openClubFixture(fixture)
    if (match.offense === 1) return fixture
    const reply = opponent(match, 1)
    const turn = football.resolveTurn(match, [[], reply])
    fixture = saveClubTurn(fixture, [], turn.match, match.formation, reply, turn.events)
  }
  throw new Error('Expected the visiting offense to take the field.')
}

function laterClass() {
  let club = createClub('basketball')
  while (club.season < 3) {
    while (nextFixture(club)) {
      const fixture = beginClubFixture(club)
      club = settleFixture(fixture, [2, 0], openClubFixture(fixture).match.athletes)
    }
    club = nextSeason(club, 'basketball')
  }
  return club
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(game)
  const gallery = []
  const keeperBodies = { soccer: new Set(), hockey: new Set() }
  for (const sport of SPORTS) {
    for (const { rival } of RIVALS) {
      await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), fixtureAgainst(sport, rival))
      await page.reload()
      await page.getByRole('button', { name: 'Continue saved fixture' }).click()
      await page.locator(`#markers canvas[data-uniform="${rival}"]`).first().waitFor()
      const canvases = page.locator('#markers canvas[data-silhouette]')
      assert.ok(await canvases.count() >= 10)
      assert.ok(await canvases.evaluateAll(nodes =>
        new Set(nodes.map(node => node.dataset.silhouette)).size >= 3), sport)
      const namedRival = { basketball: ['1-0', 9], soccer: ['1-9', 11], hockey: ['1-0', 10] }[sport]
      if (namedRival && rival === 'Forge') {
        const [actor, portrait] = namedRival
        await page.locator(`#markers [data-athlete="${actor}"] canvas[data-portrait="${portrait}"]`).waitFor()
      }
      if (sport === 'soccer' || sport === 'hockey') {
        const slot = sport === 'soccer' ? 0 : 5
        const homeKeeper = page.locator(`#markers [data-athlete="0-${slot}"] canvas[data-sprite="keeper-stance"]`)
        const visitingKeeper = page.locator(`#markers [data-athlete="1-${slot}"] canvas[data-sprite="keeper-stance"]`)
        await homeKeeper.waitFor()
        await visitingKeeper.waitFor()
        assert.equal(await homeKeeper.getAttribute('data-keeper-body'), 'long')
        const body = await visitingKeeper.getAttribute('data-keeper-body')
        keeperBodies[sport].add('long').add(body)
        const photo = await visitingKeeper.getAttribute('data-portrait')
        if (capture && rival === 'Forge') {
          await page.locator('#match-tools summary').click()
          await page.getByLabel('Find athlete').selectOption(`1-${slot}`)
          await page.getByRole('button', { name: 'Focus view' }).click()
          assert.equal(await visitingKeeper.getAttribute('data-keeper-body'), body)
          await page.locator(`.hooper-portrait[data-portrait="${photo}"]`).waitFor()
          await page.screenshot({ path: join(capture, `kits-${sport}-keeper-focus.png`) })
          await page.locator('#camera-focus').click()
        }
      }
      const images = await canvases.evaluateAll((nodes, makeGallery) => nodes.filter(node => node.dataset.art === 'illustrated').map(node => {
        let src = node.toDataURL()
        if (makeGallery) {
          const { width, height } = node
          const { data } = node.getContext('2d').getImageData(0, 0, width, height)
          let left = width, right = 0, top = height, bottom = 0
          for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] < 55) continue
            left = Math.min(left, x)
            right = Math.max(right, x)
            top = Math.min(top, y)
            bottom = Math.max(bottom, y)
          }
          if (right > left && bottom > top) {
            const cropped = document.createElement('canvas')
            cropped.width = right - left + 1
            cropped.height = bottom - top + 1
            cropped.getContext('2d').drawImage(node, left, top, cropped.width, cropped.height,
              0, 0, cropped.width, cropped.height)
            src = cropped.toDataURL()
          }
        }
        return { uniform: node.dataset.uniform, name: node.closest('[data-athlete]').title, src }
      }), Boolean(capture))
      const visitors = images.filter(image => image.uniform === rival)
      const home = images.filter(image => image.uniform === 'Comets')
      assert.equal(visitors.length, home.length, `${sport} ${rival}`)
      assert.ok(visitors.length >= 5)
      assert.notEqual(visitors[0].src, home[0].src)
      const tag = page.locator('.surface-jersey.away:not(.named)').first()
      assert.equal(await tag.evaluate(node => getComputedStyle(node).borderTopColor),
        { Forge: 'rgb(251, 174, 105)', Breakers: 'rgb(196, 226, 250)', Rovers: 'rgb(242, 222, 148)' }[rival])
      if (rival === 'Forge') gallery.push({ sport: SPORT_NAMES[sport], club: 'Comets', images: home.slice(0, 3) })
      gallery.push({ sport: SPORT_NAMES[sport], club: rival, images: visitors.slice(0, 3) })
      if (rival === 'Breakers' && capture) {
        await page.screenshot({ path: join(capture, `kits-${sport}-overview.png`) })
        await page.getByRole('button', { name: 'Focus view' }).click()
        await page.screenshot({ path: join(capture, `kits-${sport}-focus.png`) })
      }
    }
  }
  assert.deepEqual([...keeperBodies.soccer].sort(), ['long', 'wide'])
  assert.deepEqual([...keeperBodies.hockey].sort(), ['long', 'wide'])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('.court').clientWidth < 390)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  if (capture) await page.screenshot({ path: join(capture, 'kits-phone-football.png') })
  await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), awayFootball())
  await page.reload()
  await page.getByRole('button', { name: 'Continue saved fixture' }).click()
  await page.locator('#markers [data-athlete="1-o-1"] canvas[data-portrait="12"]').waitFor()
  await page.locator('#match-tools summary').click()
  await page.getByLabel('Find athlete').selectOption('1-o-1')
  await page.locator('.hooper-portrait[data-portrait="12"]').waitFor()
  if (capture) await page.screenshot({ path: join(capture, 'kits-named-football-rival.png') })
  await page.evaluate(state => localStorage.setItem('turn-pro-club-v1', JSON.stringify(state)), laterClass())
  await page.reload()
  await page.getByRole('button', { name: 'Club season', exact: true }).click()
  await page.getByRole('navigation', { name: 'Club sections' }).getByRole('button', { name: 'Recruitment' }).click()
  await page.locator('.recruits .scout-card canvas[data-portrait]').first().waitFor()
  const portraits = await page.locator('.recruits .scout-card canvas').evaluateAll(nodes => nodes.map(node => Number(node.dataset.portrait)))
  assert.deepEqual([...portraits].sort(), [17, 18, 19, 20])
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  if (capture) {
    await page.screenshot({ path: join(capture, 'kits-later-prospect-class.png') })
    const board = await browser.newPage({ viewport: { width: 1140, height: 974 } })
    await board.setContent(`<!doctype html><meta charset="utf-8"><style>
      * { box-sizing: border-box } body { margin: 20px; background: #111d2d; color: #e0ebf0; font: 15px system-ui }
      h1 { margin: 0 0 12px; font-size: 24px } section { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px }
      article { background: linear-gradient(#23394d, #172838); border: 1px solid #55748b; border-radius: 5px; padding: 7px }
      article header { display: flex; justify-content: space-between; gap: 4px }
      article small { color: #bcdae1 } figure { display: flex; align-items: end; margin: 6px 0 0; height: 155px; gap: 5px }
      img { width: calc((100% - 10px) / 3); height: 100%; object-fit: contain; object-position: center bottom }
    </style><h1>Turn Pro club uniforms</h1><section></section>`)
    await board.evaluate(sets => {
      document.querySelector('section').replaceChildren(...sets.map(({ club, sport, images }) => {
        const article = document.createElement('article')
        const header = document.createElement('header')
        const name = document.createElement('b')
        const label = document.createElement('small')
        name.textContent = club
        label.textContent = sport
        header.append(name, label)
        const figure = document.createElement('figure')
        figure.append(...images.map(({ src, name }) => {
          const image = new Image()
          image.src = src
          image.alt = name
          return image
        }))
        article.append(header, figure)
        return article
      }))
    }, gallery)
    await board.evaluate(() => Promise.all([...document.images].map(img => img.decode())))
    await board.screenshot({ path: join(capture, 'kits-four-sport-gallery.png') })
  }
  assert.deepEqual(errors, [])
  console.log('All 16 uniforms, keeper body and equipment families, named rivals, later prospect portraits and phone layout passed.')
} finally {
  await browser.close()
}
