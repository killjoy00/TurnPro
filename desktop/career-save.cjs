const { readFileSync, renameSync, rmSync, statSync, writeFileSync } = require('node:fs')

const MAX_SAVE_BYTES = 2_048_000

function readCareerSave(path) {
  try {
    if (statSync(path).size > MAX_SAVE_BYTES) return undefined
    return readFileSync(path, 'utf8')
  } catch (error) {
    return error.code === 'ENOENT' ? null : undefined
  }
}

function writeCareerSave(path, data) {
  if (typeof data !== 'string' || Buffer.byteLength(data) > MAX_SAVE_BYTES) return false
  const pending = path + '.next'
  try {
    writeFileSync(pending, data, { encoding: 'utf8', mode: 0o600, flush: true })
    renameSync(pending, path)
    return true
  } catch {
    try { rmSync(pending, { force: true }) } catch { /* A later write can replace the staging file. */ }
    return false
  }
}

module.exports = { readCareerSave, writeCareerSave }
