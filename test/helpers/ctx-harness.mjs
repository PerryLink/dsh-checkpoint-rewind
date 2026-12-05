// test/helpers/ctx-harness.mjs — 组装测试用 Cordis 上下文（真 cordis + 真 SessionStore
// + 真 CommandRuntime + mock storageDomain / userQuestions / approval）。
//
// 语义对齐真 Cordis 的关键点：
// - 全部服务经 ctx.plugin 挂载（inject 解析、生命周期与真实装配一致）；
// - storageDomain 是 mock 领域 facility：内存表，实现 open(spec) → domain.table(name)
//   返回真实 KvTable 形状的 {get, put, delete, update, entries(): [K,V] 迭代器, keys, size}；
// - userQuestions/approval 按测试注入（默认两者缺失 → 确认门失败关闭）。
//
// 介质版本语义对齐真 json 后端（@deepseek-ai/dsh-storage-json 的 parse）：
// - mediumVersion 指定 = 介质已存在且盖该版本章：open 的 spec.version 不匹配时
//   抛 {code: 'version-mismatch'}（与后端 StorageError 同 code）；
// - mediumVersion 缺省 = 新介质：任意 spec 版本可创建，首次 open 后按该 spec 盖章。

import { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import SessionStore from '@deepseek-ai/dsh-session-store'
import PersistedSessionDataService from '@deepseek-ai/dsh-session-data-persisted'
import CommandRuntime from '@deepseek-ai/dsh-commands'
import path from 'node:path'
import { checkpointsDomainSpec } from '../../lib/domain.mjs'

/**
 * 构造 mock 存储领域 facility（'checkpoints' 单表内存实现）。
 * 返回的 `records` 是权威记录 Map（测试直接断言）。
 * @param {{mediumVersion?: number, seedGlobal?: {shortCounters?: Record<string, number>}}} [opts] - 介质版本注入 + 初始 global 槽。
 * @returns {{facility: {open: (spec: {name: string, version: number}) => Promise<object>}, records: Map<string, object>, opened: object[], specVersions: number[], globalOf: () => {shortCounters?: Record<string, number>} | null}}
 */
export function makeDomainFacility(opts = {}) {
  const { mediumVersion } = opts
  /** @type {Map<string, Map<string, object>>} */
  const store = new Map()
  /** @type {Map<string, object>} */
  const records = new Map()
  store.set(checkpointsDomainSpec.name, records)
  /** @type {object[]} */
  const opened = []
  /** @type {number[]} */
  const specVersions = []
  // 已存在介质的版本；undefined = 新介质（首个 spec 创建并盖章）。
  let sealedVersion = mediumVersion
  // 领域 global 槽（每会话短号计数水位）：与真后端同语义——介质里没有 global
  // 时读作 spec 的 initial，首次 set 才落盘；clear 删表记录不动它。
  /** @type {{shortCounters?: Record<string, number>} | null} */
  let globalValue = opts.seedGlobal ?? null
  /** @param {Map<string, object>} map */
  const makeTable = (map) => ({
    get: (/** @type {string} */ key) => map.get(key),
    put: async (/** @type {string} */ key, /** @type {object} */ value) => { map.set(key, value) },
    delete: async (/** @type {string} */ key) => map.delete(key),
    update: async (/** @type {string} */ key, /** @type {(current: object) => object} */ fn) => {
      const current = map.get(key)
      if (current === undefined) throw new Error('missing-key')
      map.set(key, fn(current))
    },
    entries: () => [...map.entries()][Symbol.iterator](),
    keys: () => [...map.keys()][Symbol.iterator](),
    size: () => map.size,
  })
  const facility = {
    /** @param {{name: string, version: number, global?: object, tables?: Record<string, unknown>}} spec */
    async open(spec) {
      if (spec.name !== checkpointsDomainSpec.name) throw new Error(`unexpected domain ${spec.name}`)
      if (sealedVersion !== undefined && spec.version !== sealedVersion) {
        throw Object.assign(
          new Error(`unit '${spec.name}': stored version ${sealedVersion} != expected ${spec.version}`),
          { code: 'version-mismatch' },
        )
      }
      if (sealedVersion === undefined) sealedVersion = spec.version
      const map = store.get(spec.name) ?? new Map()
      store.set(spec.name, map)
      const domain = {
        name: spec.name,
        table: (/** @type {string} */ name) => makeTable(map),
        // 未声明 global 的 spec 与真 DomainImpl 一样没有可用句柄（老宿主行模拟）。
        ...(spec.global === undefined ? {} : {
          global: {
            get: () => globalValue ?? globalValueOf(spec),
            set: async (/** @type {object} */ value) => { globalValue = value },
          },
        }),
        close: async () => {},
      }
      opened.push(domain)
      specVersions.push(spec.version)
      return domain
    },
  }
  return { facility, records, opened, specVersions, globalOf: () => globalValue }
}

/** @param {{global?: {initial?: object}}} spec */
function globalValueOf(spec) {
  return spec.global?.initial ?? null
}

/**
 * 建一个 live Session（0.2.3-alpha.4 的 5 步事务）：
 * sessionData.create → sessions.prepare → data.flush → enter → announce。
 * 本 harness 挂 PersistedSessionDataService（无 persistence 后端时不落盘），
 * 因此源会话是 service-backed 的，fork 等数据能力可用。
 * @param {Context} ctx - 组装根。
 * @param {string} id - 显式会话 id（新 API 不再允许省略）。
 * @param {import('@deepseek-ai/dsh-session').SessionHeaderMeta} [meta] - 创建元数据。
 * @returns {Promise<import('@deepseek-ai/dsh-session').Session>} live 会话。
 */
export async function createLiveSession(ctx, id, meta = {}) {
  const sessionId = SessionId(id)
  const sessionData = /** @type {import('@deepseek-ai/dsh-session-data').SessionDataService | undefined} */ (ctx.get('sessionData'))
  if (sessionData === undefined) {
    throw new Error('test harness requires the sessionData service (mount PersistedSessionDataService)')
  }
  const data = await sessionData.create(sessionId, meta, {})
  const session = ctx.sessions.prepare(data, { mode: 'create' })
  await data.flush()
  ctx.effect(function* () {
    const detach = ctx.sessions.enter(session)
    try {
      ctx.sessions.announce(session)
    } catch (error) {
      detach()
      throw error
    }
    yield async () => {
      await data.close().catch(() => {})
      detach()
    }
  }, `test: createLiveSession ${id}`)
  return session
}

/**
 * 组装完整测试上下文。
 * @param {{config?: object, userQuestions?: unknown, approval?: unknown, tools?: unknown, systemPrompt?: unknown, settings?: unknown, storageDomain?: boolean | 'late', cwd?: string, sessionId?: string, mediumVersion?: number, seedGlobal?: {shortCounters?: Record<string, number>}, seedRecords?: Record<string, object>}} [opts] - 组装选项。
 * @returns {Promise<{root: Context, dispose: () => Promise<void>, records: Map<string, object>, opened: object[], specVersions: number[], globalOf: () => {shortCounters?: Record<string, number>} | null, agent: any, session: import('@deepseek-ai/dsh-session').Session, makeSession: (cwd?: string) => Promise<{session: any, agent: any}>}>}
 */
export async function mountPlugin(opts = {}) {
  const root = new Context()
  /** @type {Awaited<ReturnType<typeof root.plugin>>[]} */
  const fibers = []
  /** @param {any} plugin @param {unknown} [config] */
  const mount = async (plugin, config) => {
    fibers.push(await root.plugin(plugin, config))
  }
  const { facility, records, opened, specVersions, globalOf } = makeDomainFacility({ mediumVersion: opts.mediumVersion, seedGlobal: opts.seedGlobal })
  // 预置介质记录（v1/v2 形状均可；测试直接放进权威 Map，open 后立即可见）。
  for (const [key, record] of Object.entries(opts.seedRecords ?? {})) {
    records.set(key, record)
  }
  // storageDomain: false 模拟未组合存储栈的宿主（插件必须照常挂载并降级）；
  // 'late' 模拟挂载时序竞态：插件 apply 完成后再提供服务（dsh-storage-domain 的
  // apply 异步，rewind 行不 inject 时可能抢先完成——注册表必须经惰性 getter
  // 在首次使用时解析到服务，见 test/storage-lazy.test.mjs）。
  if (opts.storageDomain !== false && opts.storageDomain !== 'late') root.provide(/** @type {any} */ ('storageDomain'), facility)
  if (opts.userQuestions !== undefined) root.provide(/** @type {any} */ ('userQuestions'), opts.userQuestions)
  if (opts.approval !== undefined) root.provide(/** @type {any} */ ('approval'), opts.approval)
  if (opts.tools !== undefined) root.provide(/** @type {any} */ ('tools'), opts.tools)
  if (opts.systemPrompt !== undefined) root.provide(/** @type {any} */ ('systemPrompt'), opts.systemPrompt)
  // settings 两代形态都由测试注入：旧宿主 = SettingsProvider 形状（register），
  // 新宿主（0.1.7+）= SettingsForms 形状（configure/describe/update/replace/mutate）。
  if (opts.settings !== undefined) root.provide(/** @type {any} */ ('settings'), opts.settings)
  await mount(SessionStore)
  // Session data 服务：持久化 provider 缺席时 create/fork 仍可用（不落盘），
  // 让重放路径的 fork 源是 service-backed 的（ArraySessionData 不能 fork）。
  await mount(PersistedSessionDataService)
  await mount(CommandRuntime)
  const plugin = await import('../../index.mjs')
  // 默认关闭自动间隔快照（openStep 的 step/start 会触发）：既有测试断言的是
  // 变更安全网/手动路径的精确记录数；autoCheckpoint 相关行为在专门测试中显式开启。
  const config = {
    autoCheckpoint: { enabled: false },
    ...(opts.config ?? {}),
  }
  await mount(Object.assign({}, plugin, {
    // Config 走 cordis 的 config 注入：plugin 函数形式在 plugin() 下用第 0 号 config。
    // 直接用默认导出的 apply 手动挂载等价于 config 全默认；此处传入自定义 config。
    apply: (/** @type {import('@deepseek-ai/cordis').Context} */ ctx) => plugin.apply(ctx, /** @type {any} */ (config)),
  }))
  // 'late'：插件 apply 完成后才提供 storageDomain——竞态窗口已过，首次使用必须仍能解析。
  if (opts.storageDomain === 'late') root.provide(/** @type {any} */ ('storageDomain'), facility)

  // 合成绝对路径（跨平台）：session 头校验要求绝对路径，Windows 风格 'C:/…'
  // 在 Linux 上只是相对路径。目录无需真实存在——快照 walk 读不到即得空快照。
  const cwd = opts.cwd ?? path.resolve('/work', 'proj')
  const session = await createLiveSession(root, opts.sessionId ?? 'session-under-test', { cwd })
  const agent = { id: session.id, session }
  let sessionSerial = 0
  return {
    root,
    records,
    opened,
    specVersions,
    globalOf,
    agent,
    session,
    makeSession: async (dir = cwd) => {
      const s = await createLiveSession(root, `session-${++sessionSerial}`, { cwd: dir })
      return { session: s, agent: { id: s.id, session: s } }
    },
    dispose: async () => {
      // Cordis 无 Context.dispose()：按逆序卸载各 plugin fiber（含插件自身 effect）。
      for (const fiber of fibers.reverse()) {
        await fiber.dispose()
      }
    },
  }
}

/**
 * 便捷断言辅助：等待插件内部领域操作链排空（命令执行前已自动排空，
 * 此处用于直接断言表内容前的稳定化）。
 * @returns {Promise<void>} 一个宏任务后完成。
 */
export async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

/** 会话测试替身（真实 Session 的公开面足够 openStep/closeStep 使用）。 */
/** @typedef {{snapshotEvents: () => readonly {type: string}[], append: (type: string, data: object) => {seq: number}}} SessionFacade */

/**
 * 向会话追加一个完整步骤骨架（turn/start、step/start；不含消息内容）。
 * @param {unknown} session - 真实 Session。
 * @param {number} turn - turn 号。
 * @param {number} step - step 号。
 */
export function openStep(session, turn, step) {
  const target = /** @type {SessionFacade} */ (session)
  const events = target.snapshotEvents()
  if (events.length === 0 || events.at(-1)?.type !== 'turn/start') {
    target.append('turn/start', { turn })
  }
  target.append('step/start', { turn, step })
}

/**
 * 关闭当前步骤/轮次。
 * @param {unknown} session - 真实 Session。
 * @param {number} turn - turn 号。
 * @param {number} step - step 号。
 * @param {boolean} [endTurn] - 同时关闭轮次。
 * @returns {number} 最后一个事件的 seq。
 */
export function closeStep(session, turn, step, endTurn = false) {
  const target = /** @type {SessionFacade} */ (session)
  const stepEnd = target.append('step/end', { turn, step })
  let seq = stepEnd.seq
  if (endTurn) {
    const turnEnd = target.append('turn/end', { turn, reason: { kind: 'completed' } })
    seq = turnEnd.seq
  }
  return seq
}

/**
 * 派发一次 fs/write-intent waterfall（模拟 dsh-tool-fs 的执行器路径）。
 * @param {Context} root - 挂载根。
 * @param {object} agent - {session}。
 * @param {string} toolName - 执行器工具名（write/edit/str_replace_editor）。
 * @returns {Promise<unknown>} 决策结果（无策略监听时 undefined）。
 */
export function dispatchWriteIntent(root, agent, toolName = 'write') {
  const exec = { agent, name: toolName, callId: `call-${Math.random().toString(36).slice(2)}`, signal: new AbortController().signal, arguments: {} }
  return /** @type {Promise<unknown>} */ (root.waterfall('fs/write-intent', /** @type {any} */ ({ key: 'target', path: 'x' }), exec, () => undefined))
}

/**
 * 派发一次 tools/pre-execute waterfall（模拟工具注册表策略管线）。
 * @param {Context} root - 挂载根。
 * @param {object} agent - {session}。
 * @param {string} toolName - 工具名。
 * @returns {Promise<unknown>} 决策结果。
 */
export function dispatchPreExecute(root, agent, toolName) {
  const exec = { agent, name: toolName, callId: `call-${Math.random().toString(36).slice(2)}`, signal: new AbortController().signal, arguments: {} }
  return /** @type {Promise<unknown>} */ (root.waterfall('tools/pre-execute', /** @type {any} */ (exec), () => 'allow'))
}
