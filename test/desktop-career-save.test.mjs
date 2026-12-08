import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import save from '../desktop/career-save.cjs'

test('desktop saves write a complete career and preserve it when an update cannot be written', () => {
  const root = mkdtempSync(join(tmpdir(), 'turnpro-career-'))
  const path = join(root, 'club-save.json')
  try {
    assert.equal(save.readCareerSave(path), null)
    assert.equal(save.writeCareerSave(path, 'first'), true)
    assert.equal(save.readCareerSave(path), 'first')
    mkdirSync(path + '.next')
    assert.equal(save.writeCareerSave(path, 'unsuccessful'), false)
    assert.equal(save.readCareerSave(path), 'first')
    rmSync(path + '.next', { recursive: true })
    assert.equal(save.writeCareerSave(path, 'x'.repeat(2_048_001)), false)
    assert.equal(save.readCareerSave(path), 'first')
    assert.equal(save.writeCareerSave(path, 'second'), true)
    assert.equal(save.readCareerSave(path), 'second')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
