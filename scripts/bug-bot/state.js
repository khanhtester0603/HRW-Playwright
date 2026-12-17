const {matchesCase} = require('./bug-identity')
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

const statuses = new Set(['creating', 'created', 'unknown', 'needs_review', 'logged', 'failed'])

function destinationKey({ origin, orgId, qcId }) {
  const fields = [origin, orgId, qcId]
  if (!fields.every(v => Number.isSafeInteger(v) || (typeof v === 'string' && v.trim()))) {
    throw new Error('Invalid destination in state')
  }
  return JSON.stringify(fields.map(String))
}

function entryKey(dir, entry) {
  if (entry.runId !== path.basename(dir) || typeof entry.key !== 'string' ||
      !entry.key.trim() || !statuses.has(entry.status)) {
    throw new Error('Invalid bug state')
  }
  return JSON.stringify([destinationKey(entry.dest), entry.key, entry.runId])
}

async function readRun(dir) {
  const files = await fs.readdir(dir)
  if (!files.includes('state.json')) {
    if (files.includes('.state-started')) throw new Error('Missing state.json')
    return new Map()
  }
  const state = JSON.parse(await fs.readFile(path.join(dir, 'state.json'), 'utf8'))
  if (state.version !== 1 || !Array.isArray(state.entries) || !state.entries.length) {
    throw new Error('Invalid state.json')
  }
  const entries = new Map()
  for (const entry of state.entries) {
    const key = entryKey(dir, entry)
    if (entries.has(key)) throw new Error('Duplicate state entry')
    entries.set(key, entry)
  }
  return entries
}

async function loadHistory(root, dest) {
  const target = destinationKey(dest)
  const history = []
  for (const run of await fs.readdir(root, { withFileTypes: true })) {
    if (!run.isDirectory()) continue
    const entries = await readRun(path.join(root, run.name))
    for (const entry of entries.values()) {
      if (destinationKey(entry.dest) === target) history.push(entry)
    }
  }
  return history
}

// Caller holds the writer lock across the entire read/modify/write cycle.
async function saveEntry(dir, entry) {
  const entries = await readRun(dir)
  entries.set(entryKey(dir, entry), entry)
  const data = JSON.stringify({ version: 1, entries: [...entries.values()] }, null, 2)
  const tmp = path.join(dir, '.state-' + randomUUID())
  await fs.writeFile(path.join(dir, '.state-started'), '', { flag: 'a', mode: 0o600 })
  try {
    await fs.writeFile(tmp, data, { flag: 'wx', mode: 0o600, flush: true })
    await fs.rename(tmp, path.join(dir, 'state.json'))
  } finally {
    await fs.rm(tmp, { force: true })
  }
}

function decide(bug, history, children) {
  const prior = history.filter(e => e.key === bug.key &&
    (!bug.dest || !e.dest || destinationKey(e.dest) === destinationKey(bug.dest)))
  // failed is reserved for confirmed non-creation.
  if (prior.some(e => e.status !== 'logged' && e.status !== 'failed')) return 'block'
  if (prior.some(e => e.status === 'logged' && e.runId === bug.runId)) return 'skip'
  const matches = children.filter(c => !c.deleted && matchesCase(c, bug.key))
  if (matches.some(c => typeof c.closed !== 'boolean')) return 'block'
  if (matches.some(c => !c.closed)) return 'skip'
  return matches.length ? 'recur' : 'create'
}

module.exports = { loadHistory, saveEntry, decide }
