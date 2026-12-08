import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const evidence = process.env.TURN_PRO_REPLAY_DIR
if (evidence) await mkdir(evidence, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (destination, ...ports) {
      if (this instanceof DynamicsCompressorNode && destination === this.context.destination) {
        const analyser = this.context.createAnalyser()
        const stream = this.context.createMediaStreamDestination()
        connect.call(this, analyser)
        connect.call(analyser, stream)
        globalThis.mixMonitor = { analyser, stream }
      }
      return connect.call(this, destination, ...ports)
    }
  })
  await page.goto(new URL('../dist/turn-pro.html', import.meta.url).href)
  const settings = () => page.getByRole('button', { name: 'Controls', exact: true }).click()
  const close = () => page.getByRole('button', { name: 'Close', exact: true }).click()
  await settings()
  await page.getByLabel('Sound effects').selectOption('0')
  await page.getByLabel('Arena ambience').selectOption('100')
  await page.getByLabel('Career music').selectOption('75')
  await close()
  const listen = (name, passes = 10) => page.evaluate(async ({ capture, passes }) => {
    const { analyser, stream } = globalThis.mixMonitor
    const chunks = []
    const recorder = capture ? new MediaRecorder(stream.stream, { mimeType: 'audio/webm;codecs=opus' }) : undefined
    const recorded = recorder && new Promise(resolve => {
      recorder.ondataavailable = event => chunks.push(event.data)
      recorder.onstop = async () => resolve([...new Uint8Array(await new Blob(chunks).arrayBuffer())])
      recorder.start()
    })
    let square = 0
    const samples = new Float32Array(analyser.fftSize)
    for (let index = 0; index < passes; index++) {
      await new Promise(resolve => setTimeout(resolve, 90))
      analyser.getFloatTimeDomainData(samples)
      square += samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length
    }
    recorder?.stop()
    return { rms: Math.sqrt(square / passes), bytes: await recorded }
  }, { capture: Boolean(evidence && name), passes })
  for (const sport of ['basketball', 'soccer', 'hockey', 'football']) {
    await page.locator('#sport').selectOption(sport)
    const { rms, bytes } = await listen(sport)
    assert.ok(rms > .002 && rms < .12, `${sport} ambience RMS ${rms}`)
    if (bytes) await writeFile(join(evidence, `audio-arena-${sport}.webm`), new Uint8Array(bytes))
  }
  await page.getByRole('button', { name: 'Club season', exact: true }).click()
  const career = await listen('career', 30)
  assert.ok(career.rms > .002 && career.rms < .12)
  if (career.bytes) await writeFile(join(evidence, 'audio-career.webm'), new Uint8Array(career.bytes))
  await settings()
  await page.getByLabel('Career music').selectOption('0')
  const silence = await listen()
  assert.ok(silence.rms < .008, `career music off RMS ${silence.rms}`)
  await page.getByLabel('Sound effects').selectOption('100')
  await close()
  await page.getByRole('button', { name: 'Quick match', exact: true }).click()
  await page.locator('#sport').selectOption('hockey')
  await page.locator('#match-tools > summary').click()
  await page.getByRole('button', { name: 'Practice a bank breakout', exact: true }).click()
  const steps = await page.locator('#practice-checklist li').count()
  for (let index = 0; index < steps; index++) {
    await page.getByRole('button', { name: 'Find next order' }).click()
    await page.keyboard.press('Enter')
  }
  const recording = listen('bank-breakout', 45)
  await page.locator('#commit').click()
  await page.locator('.timeline').first().getByText(/banks the puck along the boards/).waitFor()
  const mixed = await recording
  assert.ok(mixed.rms > .006 && mixed.rms < .17)
  if (mixed.bytes) await writeFile(join(evidence, 'audio-hockey-bank-breakout.webm'), new Uint8Array(mixed.bytes))
  await settings()
  await page.getByLabel('Sound effects').selectOption('0')
  await close()
  await page.reload()
  await settings()
  assert.equal(await page.getByLabel('Sound effects').inputValue(), '0')
  assert.equal(await page.getByLabel('Arena ambience').inputValue(), '100')
  assert.equal(await page.getByLabel('Career music').inputValue(), '0')
  await page.getByLabel('Match sound').selectOption('off')
  await listen()
  assert.ok((await listen()).rms < .001, 'master mute should stop the arena bed')
  assert.deepEqual(errors, [])
  console.log('Four arena beds, career music, independent levels, mute and reload passed with recorded browser audio.')
} finally {
  await browser.close()
}
