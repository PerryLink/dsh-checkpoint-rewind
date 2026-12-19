/**
 * v2.0 P0 restore guards for `dsh-checkpoint-rewind`:
 * - SQLite / WAL / SHM anti-tearing boundary (non-auto-rollbackable).
 * - Git restore preflight guard (hard-block active merge/rebase/cherry-pick,
 *   warn on staged changes, surface unrestorable missing objects).
 * - Explicit hunk confirmation gate (no silent auto-hunk rollback on drift).
 * - Windows EPERM/EBUSY retry with exponential backoff.
 * - Doubly-linked Undo/Redo checkpoint chain.
 */

const SQLITE_FAMILY_RE = /(?:\.(?:db|sqlite|sqlite3)(?:-(?:wal|shm|journal))?)$/iu

/**
 * Returns true when a path belongs to the SQLite file family (must not be auto-rolled-back).
 * @param {string} relPath
 * @returns {boolean}
 */
export function isSqliteFamilyFile(relPath) {
  return SQLITE_FAMILY_RE.test(String(relPath).trim())
}

const BLOCKING_GIT_OPS = new Set(['merge', 'rebase', 'cherry-pick', 'revert', 'bisect'])

/**
 * @typedef {object} GitRestoreGuardState
 * @property {boolean} [unrestorable]
 * @property {string} [activeGitOperation]
 * @property {string[]} [stagedFiles]
 * @property {string[]} [targetFiles]
 */
/**
 * Preflight check before restoring workspace files.
 * Hard-blocks on active Git in-progress operations or missing/unrestorable objects;
 * emits explicit warnings for staged changes and SQLite files.
 * @param {GitRestoreGuardState} [state]
 * @returns {{ allowed: boolean, blockers: string[], warnings: string[], blockedSqliteFiles: string[] }}
 */
export function checkGitRestoreGuard(state) {
  const blockers = []
  const warnings = []
  if (state?.unrestorable === true) {
    blockers.push('[UNRESTORABLE: object missing] snapshot objects are missing or garbage-collected')
  }
  const activeOp = typeof state?.activeGitOperation === 'string'
    ? state.activeGitOperation.trim().toLowerCase()
    : ''
  if (activeOp && BLOCKING_GIT_OPS.has(activeOp)) {
    blockers.push(`active git ${activeOp} in progress; finish or abort it before rewinding`)
  }
  if (Array.isArray(state?.stagedFiles) && state.stagedFiles.length > 0) {
    warnings.push(`${state.stagedFiles.length} staged file(s) present; review before overwriting`)
  }
  const blockedSqliteFiles = (state?.targetFiles ?? []).filter(isSqliteFamilyFile)
  if (blockedSqliteFiles.length > 0) {
    warnings.push(`SQLite files excluded from auto-rollback to prevent tearing: ${blockedSqliteFiles.join(', ')}`)
  }
  return {
    allowed: blockers.length === 0,
    blockers,
    warnings,
    blockedSqliteFiles,
  }
}

/**
 * Enforce explicit user confirmation when out-of-band drift is detected
 * (forbids silent automatic hunk rollback).
 * @param {boolean} hasExternalDrift
 * @param {boolean} userConfirmed
 */
export function assertExplicitHunkConfirmation(hasExternalDrift, userConfirmed) {
  if (hasExternalDrift && !userConfirmed) {
    throw new Error('dsh-checkpoint-rewind: out-of-band edit drift detected; silent auto-hunk rollback is forbidden — confirm per file')
  }
}

const WINDOWS_LOCK_CODES = new Set(['EPERM', 'EBUSY', 'EACCES'])

/**
 * Retry a file operation on transient Windows EPERM/EBUSY lock errors.
 * @template T
 * @param {() => Promise<T>} fn
 * @param {{ maxRetries?: number, baseDelayMs?: number, sleep?: (ms: number) => Promise<void> }} [options]
 * @returns {Promise<T>}
 */
export async function retryOnWindowsFileLock(fn, options = {}) {
  const maxRetries = options.maxRetries ?? 4
  const baseDelayMs = options.baseDelayMs ?? 25
  const sleep = options.sleep ?? ((/** @type {number} */ ms) => new Promise(resolve => setTimeout(resolve, ms)))
  let attempt = 0
  for (;;) {
    try {
      return await fn()
    } catch (error) {
      const code = error !== null && typeof error === 'object' && 'code' in error
        ? /** @type {{ code?: unknown }} */ (error).code
        : undefined
      if (typeof code !== 'string' || !WINDOWS_LOCK_CODES.has(code) || attempt >= maxRetries) throw error
      await sleep(baseDelayMs * (2 ** attempt))
      attempt += 1
    }
  }
}

/** Reversible Undo/Redo checkpoint chain. */
export class UndoRedoChain {
  constructor() {
    /** @type {string[]} */
    this.entries = []
    /** @type {number} */
    this.cursor = -1
  }

  /** @param {string} checkpointId */
  push(checkpointId) {
    this.entries = this.entries.slice(0, this.cursor + 1)
    this.entries.push(checkpointId)
    this.cursor = this.entries.length - 1
  }

  /** @returns {string | null} */
  current() {
    return this.cursor >= 0 ? this.entries[this.cursor] : null
  }

  /** @returns {boolean} */
  canUndo() {
    return this.cursor > 0
  }

  /** @returns {boolean} */
  canRedo() {
    return this.cursor >= 0 && this.cursor < this.entries.length - 1
  }

  /** @returns {string | null} */
  undo() {
    if (!this.canUndo()) return null
    this.cursor -= 1
    return this.entries[this.cursor]
  }

  /** @returns {string | null} */
  redo() {
    if (!this.canRedo()) return null
    this.cursor += 1
    return this.entries[this.cursor]
  }
}
