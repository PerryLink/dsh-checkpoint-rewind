import test from 'node:test'
import assert from 'node:assert/strict'
import {
  UndoRedoChain,
  assertExplicitHunkConfirmation,
  checkGitRestoreGuard,
  isSqliteFamilyFile,
  retryOnWindowsFileLock,
} from '../lib/restore-guard.mjs'

test('isSqliteFamilyFile flags .db, -wal, -shm, and .sqlite files', () => {
  assert.equal(isSqliteFamilyFile('data/app.db'), true)
  assert.equal(isSqliteFamilyFile('data/app.db-wal'), true)
  assert.equal(isSqliteFamilyFile('data/app.db-shm'), true)
  assert.equal(isSqliteFamilyFile('src/index.ts'), false)
})

test('checkGitRestoreGuard blocks active rebase/merge and unrestorable snapshots', () => {
  const blocked = checkGitRestoreGuard({
    activeGitOperation: 'rebase',
    unrestorable: true,
    stagedFiles: ['a.ts'],
    targetFiles: ['a.ts', 'state.db-wal'],
  })
  assert.equal(blocked.allowed, false)
  assert.equal(blocked.blockers.length, 2)
  assert.deepEqual(blocked.blockedSqliteFiles, ['state.db-wal'])
})

test('assertExplicitHunkConfirmation rejects silent auto-hunk rollback on drift', () => {
  assert.throws(() => assertExplicitHunkConfirmation(true, false), /forbidden/i)
  assert.doesNotThrow(() => assertExplicitHunkConfirmation(true, true))
})

test('retryOnWindowsFileLock retries EBUSY/EPERM then succeeds', async () => {
  let tries = 0
  const result = await retryOnWindowsFileLock(async () => {
    tries += 1
    if (tries < 3) {
      throw Object.assign(new Error('locked'), { code: 'EBUSY' })
    }
    return 'ok'
  }, { sleep: async () => {} })
  assert.equal(result, 'ok')
  assert.equal(tries, 3)
})

test('UndoRedoChain navigates checkpoints bidirectionally', () => {
  const chain = new UndoRedoChain()
  chain.push('cp-1')
  chain.push('cp-2')
  chain.push('cp-3')
  assert.equal(chain.undo(), 'cp-2')
  assert.equal(chain.undo(), 'cp-1')
  assert.equal(chain.redo(), 'cp-2')
  chain.push('cp-4')
  assert.equal(chain.canRedo(), false)
  assert.equal(chain.current(), 'cp-4')
})
