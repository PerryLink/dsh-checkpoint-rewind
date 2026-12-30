// index.mjs — dsh-checkpoint-rewind 插件入口（唯一 host 面文件）。
//
// 功能：DSH 一体化 checkpoint —— 会话 + 工作区 + 配置三态统一快照与一键回滚
// （Claude Code Checkpoints 对标 + 官方会话可重放能力的差异化）。
// - 快照：每次变更型工具执行前（fs/write-intent、fs/edit-intent、tools/pre-execute
//   的变更工具子集，均为 prepend 直通监听）捕获工作区状态；step/start 的自动
//   间隔快照（autoCheckpoint，配置可关）；/checkpoint 命令与 checkpoint 工具的手动
//   快照（可带备注）；回退前的保护快照。provider seam：git（stash create /
//   commit-tree 未引用对象，不动工作树/索引/历史）优先，copy 兜底。配额记账
//   是增量字节（保留数量 maxSnapshots + 总大小 maxSnapshotBytes 双界）。
// - 三态记录：{id, time, seq=会话事件游标, tree=工作区 git tree SHA,
//   config=配置快照, note=备注, kind=manual|auto|guard|mutation}。
// - /rewind：无参列出最近检查点；<id 前缀> / step <N> / latest 寻址；
//   workspace|session|config|all <目标> 三态独立或一体回滚；preview 只读影响面；
//   diff <a> <b> 两两对比；clear 清空。回滚前展示三态 diff 摘要并过确认门
//   （userQuestions/approval，失败关闭），然后：保护检查点 → 工作区恢复
//   （restore 安全覆盖 / reset-hard CC 对标模式）→ 配置还原（持久写回设置面）
//   → 会话回退（官方 fork / sessionData 重放：以事件游标
//   为界 seed 出全新子会话，原会话不破坏）。
// - 记录存 ctx.storageDomain 域 'checkpoints'；checkpoint/* 会话事件经自适应门
//   append（宿主收录该类型或支持 ignorable 信封才写，见 lib/gate.mjs）。
// - Schema 配置：Config 的 volatile 字段即设置页表单（0.1.7-alpha.1 起宿主把
//   每个 Loader 条目的 Config 投影成表单并在 profile patch 上持久化），cordis.yml
//   为基；设置页 Plugins → Checkpoints 标签页展示时间线与两两
//   diff（lib/panel.mjs + typert.host.mjs + client/）。
//
// 只消费公开服务：sessions / commands（inject 声明）；storageDomain /
// userQuestions / approval / sessionProjections / settings / tools /
// systemPrompt 按需可选查找（缺失 = 失败关闭或优雅降级——storageDomain 缺失时
// 插件照常挂载，checkpoint/rewind 路径返回结构化错误并提示组合方式，绝不
// 把 profile 卡在 pending）。

import { randomUUID } from 'node:crypto'
import { KNOWN_SESSION_EVENT_TYPES, SessionId, SessionLogOffset, SessionSeq, checkSessionLog } from '@deepseek-ai/dsh-session'
import { Session } from '@deepseek-ai/dsh-session-store'
import { ArraySessionData } from '@deepseek-ai/dsh-session-data'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { defineTool } from '@deepseek-ai/dsh-tools'
import {
  AUTO_TRIGGER,
  CHECKPOINT_COMMAND,
  CHECKPOINT_KINDS,
  CHECKPOINT_TOOL,
  COMMAND_NAME,
  CONFIRM_CHANNELS,
  DEFAULTS,
  DIFF_RENDERER_MODES,
  LIMITS,
  MANUAL_TRIGGER,
  PLUGIN_NAME,
  PRE_REWIND_MODES,
  PRE_REWIND_TRIGGER,
  PRUNE_REASONS,
  PROMPT_SECTION_NAME,
  PROMPT_SECTION_ORDER,
  PROVIDERS,
  PROVIDER_MODES,
  REWIND_OUTCOMES,
  REWIND_TARGETS,
  SESSION_EVENTS,
  WORKSPACE_RESTORE_MODES,
} from './lib/constants.mjs'
import {
  ambiguousCheckpoint,
  badConfig,
  checkpointNotFound,
  diffUnavailable,
  messageOf,
  providerUnavailable,
  rewindDenied,
  registryUnavailable,
} from './lib/errors.mjs'
import { workspaceKeyOf, resolveSnapshotDir } from './lib/workspace.mjs'
import { checkpointsDomainSpec, checkpointsDomainSpecV1 } from './lib/domain.mjs'
import {
  addressOf,
  formatCheckpointBriefList,
  formatCheckpointDiff,
  formatCheckpointList,
  formatPreviewResult,
  formatRewindSummary,
  isNumericAddress,
  isShortNumber,
  nearestCheckpointAtOrBefore,
  parseCheckpointInput,
  parseRewindInput,
  parseShortNumber,
  planShortNumbers,
  prunePlan,
  resolveRecordByPrefix,
  sortOldestFirst,
  stepEndSeqOf,
} from './lib/checkpoints.mjs'
import { configDiff, configLinesOf, diffLines, stableStringify, unifiedDiffLines } from './lib/diff.mjs'
import { replaySeedOf, sessionBoundaryAt, sessionDelta } from './lib/session.mjs'
import { confirmRewind, makeEventGate, maybeAppendSessionEvent } from './lib/gate.mjs'
import { checkpointsProjectionDefinition } from './lib/projection.mjs'
import { SnapshotProviderRegistry } from './lib/providers/registry.mjs'
import { makeGitProvider } from './lib/providers/git.mjs'
import { makeCopyProvider } from './lib/providers/copy.mjs'
import { checkpointSettingsNamespace, checkpointSettingsSchema, checkpointLegacySettingsSchema, validateCheckpointSettings } from './lib/settings-schema.mjs'
import { CheckpointPanelService } from './lib/panel.mjs'

export const name = PLUGIN_NAME

// Consumer — 只消费公开服务：sessions / commands（inject 硬依赖）；storageDomain /
// userQuestions / approval / settings / tools / systemPrompt / sessionProjections 可选查找。
/** 必需服务：缺失即加载失败（响亮）。storageDomain 是可选能力，见 apply 内的降级路径。 */
export const inject = ['sessions', 'commands']

/**
 * 会话事件快照（跨宿主行兼容）：0.1.2-alpha.5 起 Session.events getter 更名为
 * snapshotEvents()；peer 下限（>=0.1.0-rc.8）的老宿主仍只有 .events。
 * @param {import('@deepseek-ai/dsh-session').Session | null | undefined} session - 宿主 Session。
 * @returns {readonly import('@deepseek-ai/dsh-session').SessionEvent[]} 事件快照（缺失会话/老宿主无 events 时为空数组）。
 */
function sessionEvents(session) {
  if (session === undefined || session === null) return []
  if (typeof session.snapshotEvents === 'function') return session.snapshotEvents()
  // 老宿主行：Session 上只有 .events getter（类型面已无该字段，运行时探测）。
  return /** @type {{ events?: import('@deepseek-ai/dsh-session').SessionEvent[] }} */ (session).events ?? []
}

/**
 * 宿主 append 是否盖章 ignorable 信封（运行时能力探测）。
 * 在 ArraySessionData + Session.fromData 构造的 detached 会话上探测（绝不
 * 接入宿主持久化，探测会话不落盘）：追加一条带 { ignorable: true } 的探测
 * 事件并回读信封标记。0.2.3-alpha.4 的 append 第三参是 SurfaceIntent（无
 * ignorable 键）→ 标记缺失 → false（门保持关闭）；支持 ignorable 信封的宿主
 * → true（checkpoint/* 以 ignorable 落盘）。
 * 探测留下的 detached Session/SessionData 不持有宿主句柄、定时器或监听器，
 * 返回后即成为 GC 垃圾，无需（也没有 API 可）显式收尾。
 * @param {import('@deepseek-ai/dsh-session-data').SessionDataService} [sessionData] -
 *   宿主当前挂载的 sessionData 服务：detached 数据只绑定它做 state 读取（append 不落盘，
 *   本探测也不读 state）；缺失时 0.3.0+ 的二参构造无法成立 → 失败关闭（false）。
 * @returns {boolean} 宿主支持 ignorable 信封。
 */
export function probeIgnorableAppend(sessionData) {
  try {
    if (sessionData === undefined) return false
    const id = SessionId('probe')
    // snapshot 模式校验：header/seed 缺省时合成最小 header（isSeeded: false、
    // 空日志），与旧 probe 的 store.create() 构造等价。
    const data = new ArraySessionData(checkSessionLog(id, undefined, undefined, undefined, 'snapshot'), sessionData)
    const session = Session.fromData(data, { mode: 'create' })
    // append 的类型签名只有 (type, data) 两参；探测信封需要第三参（宿主若支持
    // ignorable 信封会盖章）。运行时按实际宿主能力处理，类型上放开第三参。
    /** @type {(type: string, data: object, envelope: { ignorable: boolean }) => unknown} */
    const appendProbe = /** @type {any} */ (session.append).bind(session)
    const event = appendProbe(SESSION_EVENTS.SNAPSHOT, {
      id: 'probe',
      sessionId: 'probe',
      cwd: '/',
      seq: 0,
      time: 0,
      provider: PROVIDERS.COPY,
      kind: 'manual',
      triggerTool: 'probe',
      turn: 1,
      step: 1,
      files: 0,
      bytes: 0,
      ref: 'probe',
    }, { ignorable: true })
    return /** @type {{ ignorable?: boolean }} */ (event)?.ignorable === true
  } catch {
    return false
  }
}

/**
 * 插件配置的纯值形态（cordis.yml 字面值 / 检查点 config 快照；全部可覆盖，
 * 无硬编码 tunable）。权威 schema 是 lib/settings-schema.mjs 的
 * checkpointSettingsSchema（cordis.yml 与设置页同源，见该文件头部）。
 * @typedef {object} CheckpointConfig
 * @property {boolean} [enabled] 整体开关；false 时不注册任何东西。
 * @property {'auto'|'git'|'copy'} [provider] 快照 provider 解析模式。
 * @property {string} [gitBin] git 可执行路径（默认 'git'）。
 * @property {string} [snapshotDir] copy provider 快照根目录；空 = $DSH_HOME/dsh-checkpoint-rewind。
 * @property {number} [maxSnapshots] 每会话保留的检查点上限（默认 50；有界存储·数量界）。
 * @property {number} [maxSnapshotBytes] 全部检查点增量字节总配额（默认 512 MiB；有界存储·大小界；软配额，每会话最新一条总是保留）。
 * @property {number} [captureTimeoutMs] 单次快照捕获预算（默认 120000；超时返回 failed 并中止可中止的 provider）。
 * @property {boolean} [pruneOnTurnEnd] turn 结束时执行配额清理（默认 true）。
 * @property {string[]} [mutationTools] tools/pre-execute 上视为变更型的工具名。
 * @property {string[]} [excludeGlobs] copy provider 遍历排除的目录/文件名。
 * @property {'auto'|'userQuestions'|'approval'} [confirmVia] 回退确认通道（auto 优先 userQuestions）。
 * @property {number} [listLimit] /rewind 无参列出的最近检查点数（默认 10）。
 * @property {'warn'|'require'|'off'} [preRewindCheckpoint] 回退前的保护检查点策略（默认 warn）。
 * @property {boolean} [verifyByHash] copy provider 内容哈希校验（默认 false）。
 * @property {{enabled: boolean, intervalMinutes: number}} [autoCheckpoint]
 *   自动间隔快照：step/start 时检查；intervalMinutes=0 每步；enabled=false 关闭（默认开、每步）。
 * @property {'restore'|'reset-hard'} [workspaceRestore] 工作区回滚实现（默认 restore 安全覆盖；
 *   reset-hard = git reset --hard <快照提交>，CC 对标，默认关）。
 * @property {'pairwise'|'side-by-side'} [diffRenderer] 设置页两两 diff 的渲染器（默认 pairwise
 *   行级文本；side-by-side = per-file 并排）。
 * @property {boolean} [selectiveRestore] 逐文件勾选 + 选择性恢复（/rewind … --files）开关（默认 true）。
 * @property {boolean} [promptSection] 注入一句角色陈述式短提示词段落（默认 true）。
 * @property {boolean} [checkpointTool] 注册 checkpoint 模型工具（默认 true）。
 */
// Service Definition — 插件公共契约：Config schema（lib/settings-schema.mjs 的
// checkpointSettingsSchema）声明全部可配置面，即本插件对外公开的服务/配置契约。
// 0.1.7-alpha.1 起它就是设置页表单 schema：只有标了 volatile 的字段进表单，
// 宿主在 profile patch 上持久化并就地更新引用（读值一律 getLive()）。
export const Config = checkpointSettingsSchema

/**
 * 读取一个配置字段：0.1.7-alpha.1 宿主把 volatile 字段解析为 Volatile 引用
 * （值由宿主就地更新），旧宿主与直接调用是普通值——两种形态都归一为纯值。
 * @param {unknown} value - 字段原值（可能是 Volatile 引用）。
 * @returns {any} 纯值（Volatile 时取当前快照）。
 */
function readConfigField(value) {
  return typeof (/** @type {any} */ (value))?.get === 'function' ? /** @type {any} */ (value).get() : value
}

/**
 * cosmokit 的共享 volatile 写协议符号（与它的 isVolatile 同判据）。按符号探测
 * 而非鸭子类型，跨 ESM/CJS 副本的引用也认得出来。
 */
const VOLATILE_WRITE = Symbol.for('cosmokit.volatile.write')

/**
 * 收集配置对象里的 volatile 引用（宿主把可热改字段解析成 Volatile 包装；
 * 旧宿主 / 直接调用没有引用，返回空数组）。判据与 cosmokit 的 volatileEntries
 * 一致：引用即叶子，不再下钻它的快照。
 * @param {unknown} value - apply 收到的配置。
 * @returns {Array<{get: () => unknown}>} 引用列表。
 */
function collectVolatileRefs(value) {
  /** @type {Array<{get: () => unknown}>} */
  const found = []
  /** @param {unknown} node */
  const visit = (node) => {
    if (typeof node !== 'object' || node === null) return
    if (VOLATILE_WRITE in node) {
      found.push(/** @type {{get: () => unknown}} */ (/** @type {unknown} */ (node)))
      return
    }
    for (const child of Object.values(node)) visit(child)
  }
  visit(value)
  return found
}

/**
 * 显式补齐默认 + 加载期校验（非法配置响亮失败）。
 * @param {Partial<CheckpointConfig>|undefined} config - cordis loader 传入的配置（volatile 字段自动解包）。
 * @returns {Required<CheckpointConfig>} 校验后的配置。
 */
export function resolveConfig(config = {}) {
  /** @type {any} */
  const raw = config
  const resolved = {
    enabled: readConfigField(raw.enabled) ?? DEFAULTS.ENABLED,
    provider: readConfigField(raw.provider) ?? DEFAULTS.PROVIDER,
    gitBin: readConfigField(raw.gitBin) ?? DEFAULTS.GIT_BIN,
    snapshotDir: readConfigField(raw.snapshotDir) ?? DEFAULTS.SNAPSHOT_DIR,
    maxSnapshots: readConfigField(raw.maxSnapshots) ?? DEFAULTS.MAX_SNAPSHOTS,
    maxSnapshotBytes: readConfigField(raw.maxSnapshotBytes) ?? DEFAULTS.MAX_SNAPSHOT_BYTES,
    captureTimeoutMs: readConfigField(raw.captureTimeoutMs) ?? DEFAULTS.CAPTURE_TIMEOUT_MS,
    pruneOnTurnEnd: readConfigField(raw.pruneOnTurnEnd) ?? DEFAULTS.PRUNE_ON_TURN_END,
    mutationTools: readConfigField(raw.mutationTools) ?? [...DEFAULTS.MUTATION_TOOLS],
    excludeGlobs: readConfigField(raw.excludeGlobs) ?? [...DEFAULTS.EXCLUDE_GLOBS],
    confirmVia: readConfigField(raw.confirmVia) ?? DEFAULTS.CONFIRM_VIA,
    listLimit: readConfigField(raw.listLimit) ?? DEFAULTS.LIST_LIMIT,
    preRewindCheckpoint: readConfigField(raw.preRewindCheckpoint) ?? DEFAULTS.PRE_REWIND_CHECKPOINT,
    verifyByHash: readConfigField(raw.verifyByHash) ?? DEFAULTS.VERIFY_BY_HASH,
    autoCheckpoint: {
      enabled: readConfigField(raw.autoCheckpoint?.enabled) ?? DEFAULTS.AUTO_CHECKPOINT_ENABLED,
      intervalMinutes: readConfigField(raw.autoCheckpoint?.intervalMinutes) ?? DEFAULTS.AUTO_CHECKPOINT_INTERVAL_MINUTES,
    },
    workspaceRestore: readConfigField(raw.workspaceRestore) ?? DEFAULTS.WORKSPACE_RESTORE,
    diffRenderer: readConfigField(raw.diffRenderer) ?? DEFAULTS.DIFF_RENDERER,
    selectiveRestore: readConfigField(raw.selectiveRestore) ?? DEFAULTS.SELECTIVE_RESTORE,
    promptSection: readConfigField(raw.promptSection) ?? DEFAULTS.PROMPT_SECTION,
    checkpointTool: readConfigField(raw.checkpointTool) ?? DEFAULTS.CHECKPOINT_TOOL,
  }
  if (resolved.enabled === false) return resolved
  if (!Object.values(PROVIDER_MODES).includes(resolved.provider)) {
    throw badConfig(`provider ${JSON.stringify(resolved.provider)} must be one of auto|git|copy`)
  }
  if (!Object.values(CONFIRM_CHANNELS).includes(resolved.confirmVia)) {
    throw badConfig(`confirmVia ${JSON.stringify(resolved.confirmVia)} must be one of auto|userQuestions|approval`)
  }
  if (!Object.values(PRE_REWIND_MODES).includes(resolved.preRewindCheckpoint)) {
    throw badConfig(`preRewindCheckpoint ${JSON.stringify(resolved.preRewindCheckpoint)} must be one of warn|require|off`)
  }
  if (!Object.values(WORKSPACE_RESTORE_MODES).includes(resolved.workspaceRestore)) {
    throw badConfig(`workspaceRestore ${JSON.stringify(resolved.workspaceRestore)} must be one of restore|reset-hard`)
  }
  if (!Object.values(DIFF_RENDERER_MODES).includes(resolved.diffRenderer)) {
    throw badConfig(`diffRenderer ${JSON.stringify(resolved.diffRenderer)} must be one of pairwise|side-by-side`)
  }
  if (typeof resolved.selectiveRestore !== 'boolean') {
    throw badConfig('selectiveRestore must be a boolean')
  }
  if (typeof resolved.gitBin !== 'string' || resolved.gitBin.length === 0) {
    throw badConfig('gitBin must be a non-empty string')
  }
  if (!Number.isInteger(resolved.maxSnapshots) || resolved.maxSnapshots < LIMITS.MIN_MAX_SNAPSHOTS) {
    throw badConfig(`maxSnapshots must be an integer ≥ ${LIMITS.MIN_MAX_SNAPSHOTS}`)
  }
  if (!Number.isFinite(resolved.maxSnapshotBytes) || resolved.maxSnapshotBytes < LIMITS.MIN_MAX_SNAPSHOT_BYTES) {
    throw badConfig(`maxSnapshotBytes must be ≥ ${LIMITS.MIN_MAX_SNAPSHOT_BYTES}`)
  }
  if (!Number.isInteger(resolved.captureTimeoutMs) || resolved.captureTimeoutMs < LIMITS.MIN_CAPTURE_TIMEOUT_MS) {
    throw badConfig(`captureTimeoutMs must be an integer ≥ ${LIMITS.MIN_CAPTURE_TIMEOUT_MS}`)
  }
  if (!Number.isInteger(resolved.listLimit) || resolved.listLimit < LIMITS.MIN_LIST_LIMIT || resolved.listLimit > LIMITS.MAX_LIST_LIMIT) {
    throw badConfig(`listLimit must be an integer in [${LIMITS.MIN_LIST_LIMIT}, ${LIMITS.MAX_LIST_LIMIT}]`)
  }
  if (typeof resolved.verifyByHash !== 'boolean') {
    throw badConfig('verifyByHash must be a boolean')
  }
  if (typeof resolved.autoCheckpoint.enabled !== 'boolean') {
    throw badConfig('autoCheckpoint.enabled must be a boolean')
  }
  if (!Number.isInteger(resolved.autoCheckpoint.intervalMinutes)
    || resolved.autoCheckpoint.intervalMinutes < LIMITS.MIN_AUTO_INTERVAL_MINUTES
    || resolved.autoCheckpoint.intervalMinutes > LIMITS.MAX_AUTO_INTERVAL_MINUTES) {
    throw badConfig(`autoCheckpoint.intervalMinutes must be an integer in [${LIMITS.MIN_AUTO_INTERVAL_MINUTES}, ${LIMITS.MAX_AUTO_INTERVAL_MINUTES}] (0 = every step)`)
  }
  if (typeof resolved.promptSection !== 'boolean' || typeof resolved.checkpointTool !== 'boolean') {
    throw badConfig('promptSection and checkpointTool must be booleans')
  }
  if (!Array.isArray(resolved.mutationTools) || resolved.mutationTools.some(tool => typeof tool !== 'string' || tool.length === 0)) {
    throw badConfig('mutationTools must be an array of non-empty strings')
  }
  if (!Array.isArray(resolved.excludeGlobs) || resolved.excludeGlobs.some(glob => typeof glob !== 'string' || glob.length === 0)) {
    throw badConfig('excludeGlobs must be an array of non-empty strings')
  }
  return resolved
}

/**
 * 插件挂载。enabled:false 时不注册任何东西；非法配置在加载期响亮抛错。
 * @param {import('@deepseek-ai/cordis').Context} ctx - Cordis 上下文。
 * @param {Partial<CheckpointConfig>} [config] - 插件配置。
 */
export async function apply(ctx, config = {}) {
  if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted) return
  const resolved = resolveConfig(config)
  if (resolved.enabled === false) return

  const logger = ctx.logger(PLUGIN_NAME)
  /** @type {(message: string) => void} */
  const warn = (message) => logger.warn(message)
  const eventGate = makeEventGate(KNOWN_SESSION_EVENT_TYPES, probeIgnorableAppend(ctx.get('sessionData')))
  /** @type {(session: import('@deepseek-ai/dsh-session').Session, type: string, data: object) => void} */
  const appendEvent = (session, type, data) => maybeAppendSessionEvent(session, type, data, eventGate, warn)

  // --- 有效配置：cordis.yml（resolved）为基。0.1.7-alpha.1 宿主把 Config 的
  // volatile 字段解析为 Volatile 引用，设置页编辑时**就地更新引用**（不重挂
  // 插件），因此读值一律走 getLive()：引用快照身份变化时才重新解析校验；普通值
  // 宿主（旧行 / 直接调用）恒为 apply 传入的快照。旧宿主（<= 0.1.6-alpha.2）仍有
  // settings 命名空间注册面，其解析值是活配置（watch 即时生效，卸载回落 entry）。
  let liveConfig = resolved
  /** @type {any | undefined} */
  let legacySettingsScope
  /** @type {any | undefined} */
  let settingsForms
  const liveListeners = new Set()
  /** @type {(next: typeof resolved) => void} */
  const setLive = (next) => {
    liveConfig = next
    for (const listener of liveListeners) listener()
  }
  /** @type {(listener: () => void) => () => boolean} */
  const onLiveChange = (listener) => {
    liveListeners.add(listener)
    return () => liveListeners.delete(listener)
  }
  const volatileRefs = collectVolatileRefs(config)
  /** @type {unknown[]} */
  let volatileValues = volatileRefs.map(ref => ref.get())
  /** @type {() => Required<CheckpointConfig>} */
  const getLive = () => {
    // 旧宿主的命名空间注册面是权威活配置（存在时不再看 volatile 引用）。
    if (volatileRefs.length === 0 || legacySettingsScope !== undefined) return liveConfig
    const current = volatileRefs.map(ref => ref.get())
    if (current.some((value, index) => value !== volatileValues[index])) {
      volatileValues = current
      setLive(resolveConfig(config))
    }
    return liveConfig
  }
  ctx.inject(['settings'], /** @param {any} sctx */ (sctx) => {
    if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted || sctx?.fiber?.isDisposed || sctx?.fiber?.signal?.aborted) return
    const settings = sctx.settings
    // 旧宿主（<= 0.1.6-alpha.2）：settings 命名空间注册面。必须传「未标 volatile」
    // 的同形 schema——旧 provider 把 schema 当函数调用并 deepFreeze 结果，标了
    // volatile 的字段在那里只会解析成解不开的引用（语义校验与设置页 wire 都会坏）。
    if (typeof settings?.register === 'function') {
      const scope = settings.register(checkpointSettingsNamespace(), checkpointLegacySettingsSchema, {
        base: resolved,
        expose: true,
        applies: 'live',
        validate: validateCheckpointSettings,
      })
      legacySettingsScope = scope
      setLive(scope.get())
      const unwatch = scope.watch(/** @param {typeof resolved} next */ (next) => setLive(next))
      sctx.effect(() => () => {
        unwatch()
        if (legacySettingsScope === scope) legacySettingsScope = undefined
        setLive(resolved)
      }, `${PLUGIN_NAME}.settings`)
      return
    }
    // 新宿主（>= 0.1.7-alpha.1）：Config 的 volatile 字段就是设置页表单，宿主在
    // profile patch 上持久化并就地更新引用——本插件不再注册、不再 watch（getLive()
    // 读到的就是当前值）。只记住服务，供 /rewind config 的持久写回寻址。
    settingsForms = settings
  })

  // --- provider seam：两个 provider 经 registry 注册（注册即 effect，卸载撤销）。
  // Service Provider — provider seam：git/copy 两个快照 provider 经
  // SnapshotProviderRegistry 注册（registry.register 返回 disposer，卸载撤销）。
  const registry = new SnapshotProviderRegistry()
  const unregGit = registry.register(makeGitProvider({ gitBin: () => getLive().gitBin }))
  /** @type {string | undefined} */
  let snapshotDirCache
  const getSnapshotDir = () => {
    if (snapshotDirCache === undefined) snapshotDirCache = resolveSnapshotDir(getLive().snapshotDir)
    return snapshotDirCache
  }
  onLiveChange(() => {
    snapshotDirCache = undefined
  })
  const unregCopy = registry.register(makeCopyProvider({
    snapshotDir: getSnapshotDir,
    excludeGlobs: () => getLive().excludeGlobs,
    verifyByHash: () => getLive().verifyByHash,
    maxSnapshotBytes: () => getLive().maxSnapshotBytes,
  }))
  ctx.effect(() => () => {
    unregGit()
    unregCopy()
  }, `${PLUGIN_NAME}.providers`)

  // --- 检查点注册表：ctx.storageDomain 域 'checkpoints'（异步打开，命令/快照路径 await）。
  // storageDomain 是可选服务：宿主未组合存储栈时插件照常挂载，绝不把 profile
  // 卡在 pending——checkpoint/rewind 路径按消费方各自处理拒绝（命令返回结构化
  // 错误并说明组合方法，自动快照/补记/清理只记日志），失败大声、优雅降级。
  // 域双版本：0.5.x 是 v2 生产者（kind/config 必填）；0.4.x 时代的介质是 v1
  // （可选 forkSeq）。后端对版本不匹配抛 version-mismatch 且无迁移，先按 v2
  // 打开（介质不存在则创建 v2），失败回退 v1 容错 spec：旧记录照常可读，
  // 新记录按 v2 形状写入同一介质（消费方 dsh-checkpoint-diff 同为双版本容错）。
  // 惰性解析 + 记忆化：sibling 行按服务可用顺序挂载，dsh-storage-domain 的 apply
  // 是异步的（先开池/介质再注册服务），apply 时一次性 ctx.get() 会抢先取到
  // undefined 且永不重查——注册表从此永久不可用（一切捕获静默失败）。首次使用
  // 时再解析：届时组合必然已完成；storage 栈真缺失时首次使用即 reject 并给出
  // 组合指引（与 dsh-checkpoint-diff 对 sessionQuery 的惰性 getter 处理一致）。
  /** @type {Promise<import('@deepseek-ai/dsh-storage-domain').KvTable<string, import('./lib/checkpoints.mjs').CheckpointRecord>> | undefined} */
  let tablePromise
  /** 已打开的领域句柄（短号计数的 global 槽从这里取；打开前为 undefined）。 */
  /** @type {any} */
  let openedDomain
  const isFiberLive = () => {
    const fiber = /** @type {{ fiber?: { isLive?: boolean, isDisposed?: boolean } }} */ (ctx).fiber
    return !fiber || (fiber.isLive !== false && !fiber.isDisposed)
  }
  const getTablePromise = () => {
    if (tablePromise !== undefined) return tablePromise
    const storageDomain = ctx.get('storageDomain')
    if (storageDomain === undefined) {
      return Promise.reject(registryUnavailable(
        'the storageDomain service is not composed in this profile — add the storage stack rows '
        + '(@deepseek-ai/dsh-storage + @deepseek-ai/dsh-storage-json with config.root + '
        + '@deepseek-ai/dsh-storage-domain with config.backend: json) to enable checkpoints',
      ))
    }
    const pending = (async () => {
      let lastError
      for (const spec of [checkpointsDomainSpec, checkpointsDomainSpecV1]) {
        for (let attempt = 0; attempt < 4; attempt += 1) {
          try {
            const domain = await storageDomain.open(spec)
            if (!isFiberLive()) {
              void domain.close().catch(() => {})
              throw registryUnavailable('checkpoint plugin fiber was disposed while opening storageDomain')
            }
            openedDomain = domain
            ctx.effect(() => () => { void domain.close() }, `${PLUGIN_NAME}.domain.close`)
            if (spec === checkpointsDomainSpecV1) {
              logger.warn('checkpoints medium is domain v1 (rewind 0.4.x era): opened in compatibility mode — existing records stay readable and new records use the v2 shape; the storage layer has no automatic migration, so the medium keeps its v1 header until it is recreated')
            }
            // v1 容错表的记录可能是 0.4.x 形状（缺 kind/config）：消费侧按
            // CheckpointRecord 读取、对缺失字段做运行时防御（与双版本容错 spec 一致）。
            return /** @type {import('@deepseek-ai/dsh-storage-domain').KvTable<string, import('./lib/checkpoints.mjs').CheckpointRecord>} */ (domain.table('checkpoints'))
          } catch (error) {
            lastError = error
            const code = /** @type {{ code?: string }} */ (error)?.code
            // 0.4.1 HMR 期间旧 fiber 关闭尚未落完时可能瞬时返回 already-open：短退避重试，避免永久毒化缓存。
            if (code === 'already-open' && attempt < 3 && isFiberLive()) {
              await new Promise((resolve) => setTimeout(resolve, 80 * (attempt + 1)))
              continue
            }
            // version-mismatch / malformed-medium 是后端 StorageError（code 稳定）：
            // 介质属于另一版本 → 换 spec 重试；其余错误直接失败。
            if (code === 'version-mismatch' || code === 'malformed-medium') break
            throw error
          }
        }
      }
      throw lastError
    })()
    tablePromise = pending
    pending.catch(() => {
      if (tablePromise === pending) tablePromise = undefined
    })
    return pending
  }

  // 领域写操作链：快照落盘、边界补记、清理按序执行；命令执行前先 await 排空。
  let ops = Promise.resolve()
  /** @template T @param {() => Promise<T>} fn @returns {Promise<T>} */
  const schedule = (fn) => {
    const run = ops.then(fn, fn)
    ops = run.then(() => undefined, () => undefined)
    return run
  }

  // --- 每会话短号（/rewind <number> 的精确寻址目标）：单调、持久、永不复用。
  // 分配结果写在记录自身的 short 字段上（prune 掉旧记录也不会撞号），计数水位
  // 另存于领域 global 槽（clear/clear --all 删表记录却删不到它，因此新号继续
  // 递增）。两者互为兜底：水位丢失时退回"现存记录最大号"，记录被清空时由水位
  // 兜住。作用域 = 会话（sessionId）：每个会话独立编号、会话内全局唯一（工作区
  // 是寻址面的子集，见 mineFor）。
  /** @type {boolean} */
  let warnedNoCounterSlot = false
  /**
   * 领域 global 槽句柄（老宿主/老后端的 spec 不含 global 时返回 undefined）。
   * @returns {{get: () => {shortCounters?: Record<string, number>}, set: (value: object) => Promise<void>}|undefined} global 句柄或 undefined。
   */
  const shortCounterSlot = () => {
    const domain = openedDomain
    if (domain === undefined) return undefined
    try {
      return domain.global
    } catch {
      // 老宿主的 DomainImpl 对未声明 global 的 spec 抛 "declares no global"。
      return undefined
    }
  }

  /**
   * 该会话已持久化的短号高水位（0 = 尚无）。
   * @param {string} sessionId - 会话 id。
   * @returns {number} 高水位。
   */
  const shortWatermarkOf = (sessionId) => {
    const slot = shortCounterSlot()
    if (slot === undefined) {
      if (!warnedNoCounterSlot) {
        warnedNoCounterSlot = true
        warn('storage domain has no global slot (older host row): checkpoint short numbers fall back to the highest stored number and can restart after /rewind clear')
      }
      return 0
    }
    const value = slot.get()?.shortCounters?.[sessionId]
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0
  }

  /**
   * 抬高该会话的短号水位（只增不减；水位是防复用兜底，记录上的 short 是权威）。
   * @param {string} sessionId - 会话 id。
   * @param {number} value - 新的水位。
   * @returns {Promise<void>} 完成。
   */
  const raiseShortWatermark = async (sessionId, value) => {
    const slot = shortCounterSlot()
    if (slot === undefined) return
    const current = slot.get() ?? {}
    const counters = { ...current.shortCounters }
    const existing = counters[sessionId]
    if (Number.isInteger(existing) && existing >= value) return
    counters[sessionId] = value
    await slot.set({ ...current, shortCounters: counters })
  }

  /**
   * 短号对账（旧记录兼容 + 分配前置）：给该会话没有 short 字段的记录按创建序
   * （time, seq）补号并持久化，起点 = max(水位, 现存最大号)，绝不撞号、绝不回收。
   * 幂等：全部记录都有号时零写入。直接写表（不排 schedule——本函数在已排空的
   * 命令路径、或已在 schedule 作业内的捕获路径里被调用，再排链会自锁）。
   * @param {import('@deepseek-ai/dsh-storage-domain').KvTable<string, import('./lib/checkpoints.mjs').CheckpointRecord>} table - 检查点表。
   * @param {string} sessionId - 会话 id。
   * @returns {Promise<number>} 对账后的高水位。
   */
  async function ensureShortNumbers(table, sessionId) {
    const mine = [...table.entries()]
      .filter(([, record]) => record.sessionId === sessionId)
      .map(([, record]) => record)
    const watermark = shortWatermarkOf(sessionId)
    const plan = planShortNumbers(mine, watermark)
    for (const assignment of plan.assignments) {
      const current = table.get(assignment.id)
      if (current === undefined) continue
      await table.put(assignment.id, { ...current, short: assignment.short })
    }
    if (plan.high !== watermark) await raiseShortWatermark(sessionId, plan.high)
    return plan.high
  }

  // --- 每会话运行时状态（turn/step 跟踪 + 每步去重窗 + 捕获互斥 + 自动间隔时钟）。
  const stateBySession = new WeakMap()
  /** @param {import('@deepseek-ai/dsh-session').Session} session */
  const ensureState = (session) => {
    let state = stateBySession.get(session)
    if (state === undefined) {
      state = {
        turn: undefined,
        step: undefined,
        snapshotKey: undefined,
        inFlight: undefined,
        autoInFlight: undefined,
        lastAutoAt: undefined,
      }
      stateBySession.set(session, state)
    }
    return state
  }

  // --- 会话事件：turn/step 跟踪 + 自动间隔快照 + 边界补记 + turn 结束清理。
  ctx.on('session/event', (session, event) => {
    if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted) return
    switch (event.type) {
      case 'turn/start': {
        const state = ensureState(session)
        state.turn = event.data.turn
        state.step = undefined
        break
      }
      case 'step/start': {
        const state = ensureState(session)
        state.turn = event.data.turn
        state.step = event.data.step
        void autoCheckpointOnStep(session)
        break
      }
      case 'step/end': {
        const state = ensureState(session)
        state.step = undefined // 步骤闭合后不再是当前步骤
        backfillStepEnd(session, event.data.turn, event.data.step, event.seq)
        break
      }
      case 'turn/end': {
        const state = ensureState(session)
        state.turn = undefined
        state.step = undefined
        if (getLive().pruneOnTurnEnd) pruneAll(session, PRUNE_REASONS.TURN_END)
        break
      }
      default:
        break
    }
  })

  /**
   * 当前开放 turn/step。事件跟踪失效（插件晚于会话挂载）时回退折叠日志尾部；
   * 已闭合的 step/turn 一律返回 undefined（没有可关联的边界）。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @returns {{turn: number, step: number}|undefined} 开放步骤或 undefined。
   */
  function currentStepOf(session) {
    const state = ensureState(session)
    if (state.turn !== undefined && state.step !== undefined) {
      return { turn: state.turn, step: state.step }
    }
    let turn
    let step
    let turnEnded = false
    let stepEnded = true
    for (const event of sessionEvents(session)) {
      if (event.type === 'turn/start') {
        turn = event.data.turn
        step = undefined
        turnEnded = false
        stepEnded = true
      } else if (event.type === 'turn/end') {
        turnEnded = true
      } else if (event.type === 'step/start') {
        turn = event.data.turn
        step = event.data.step
        stepEnded = false
      } else if (event.type === 'step/end') {
        stepEnded = true
      }
    }
    if (turnEnded || stepEnded || turn === undefined || step === undefined) return undefined
    return { turn, step }
  }

  /**
   * 最近一个出现过的 turn/step（开放或已闭合；手动/保护检查点的定位用）。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @returns {{turn: number, step: number}|undefined} 最近位置或 undefined。
   */
  function latestStepOf(session) {
    let turn
    let step
    for (const event of sessionEvents(session)) {
      if (event.type === 'turn/start') {
        turn = event.data.turn
        step = undefined
      } else if (event.type === 'step/start') {
        turn = event.data.turn
        step = event.data.step
      }
    }
    if (turn === undefined || step === undefined) return undefined
    return { turn, step }
  }

  /**
   * 该会话最近一条检查点（去重基准：同 provider 才可比）。
   * @param {import('@deepseek-ai/dsh-storage-domain').KvTable<string, import('./types.d.ts').CheckpointRecord>} table - 检查点表。
   * @param {string} sessionId - 会话 id。
   * @param {string} cwd - 工作区绝对路径。
   * @returns {import('./types.d.ts').CheckpointRecord|undefined} 最近记录。
   */
  function latestRecordFor(table, sessionId, cwd) {
    const key = workspaceKeyOf(cwd)
    const mine = [...table.entries()]
      .filter(([, record]) => record.sessionId === sessionId && workspaceKeyOf(record.cwd) === key)
      .map(([, record]) => record)
    return sortOldestFirst(mine).at(-1)
  }

  /**
   * 同一工作区最近一条检查点（跨会话）。新会话没有自己的基线时用它做增量
   * 基线，避免每个会话第一次 capture 都整树复制（issue #35）。
   * @param {import('@deepseek-ai/dsh-storage-domain').KvTable<string, import('./types.d.ts').CheckpointRecord>} table
   * @param {string} cwd
   * @param {string} snapshotDir
   * @returns {import('./types.d.ts').CheckpointRecord|undefined}
   */
  function latestWorkspaceRecordFor(table, cwd, snapshotDir) {
    const key = workspaceKeyOf(cwd)
    const all = [...table.entries()]
      .filter(([, record]) => workspaceKeyOf(record.cwd) === key && (record.config?.snapshotDir ?? '') === snapshotDir)
      .map(([, record]) => record)
    return sortOldestFirst(all).at(-1)
  }

  /**
   * 配置快照（普通 JSON 深拷贝，进入检查点记录）。
   * @param {Required<CheckpointConfig>} config - 有效配置。
   * @returns {Record<string, unknown>} 深拷贝快照。
   */
  const snapshotConfigOf = (config) => /** @type {Record<string, unknown>} */ (structuredClone(config))

  /**
   * 统一捕获：工作区快照 + 三态记录落盘。返回 {record}（成功）/ {deduped}
   * （与上一检查点内容一致）/ {failed: message}（已警告）。绝不抛出。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @param {{kind: import('./types.d.ts').CheckpointRecord['kind'], triggerTool: string, note?: string, retryWithoutBaseline?: boolean}} opts - 捕获参数。
   * @returns {Promise<{record?: import('./types.d.ts').CheckpointRecord, deduped?: boolean, detail?: string, failed?: string}|undefined>} 捕获结果；会话无 cwd 时为 undefined。
   */
  async function captureCheckpoint(session, opts) {
    const cwd = session.header?.cwd
    if (typeof cwd !== 'string' || cwd.length === 0) {
      warn('checkpoint skipped: session has no cwd')
      return undefined
    }
    const pos = currentStepOf(session) ?? latestStepOf(session)
    if (pos === undefined) {
      logger.debug(`checkpoint skipped: session has no turn/step history yet (trigger ${opts.triggerTool})`)
      return undefined
    }
    try {
      const cursor = session.seq
      const boundary = sessionBoundaryAt(sessionEvents(session), cursor)
      const table = await getTablePromise()
      const provider = await registry.resolve(getLive().provider, { cwd, key: workspaceKeyOf(cwd) })
      const ownPrevious = latestRecordFor(table, session.id, cwd)
      const previous = ownPrevious ?? latestWorkspaceRecordFor(table, cwd, getLive().snapshotDir)
      const previousRef = previous !== undefined && previous.provider === provider.name ? previous.ref : undefined
      const forceCapture = ownPrevious === undefined && previousRef !== undefined
      let result
      const controller = new AbortController()
      const fiberSignal = ctx.fiber && ctx.fiber.signal
      const onFiberAbort = () => {
        if (!controller.signal.aborted) {
          controller.abort(fiberSignal?.reason ?? new Error('dsh-checkpoint-rewind plugin unloaded'))
        }
      }
      if (fiberSignal) {
        if (fiberSignal.aborted) {
          onFiberAbort()
        } else {
          fiberSignal.addEventListener('abort', onFiberAbort, { once: true })
        }
      }
      let timedOut = false
      let timer
      const captureTimeoutMs = getLive().captureTimeoutMs ?? DEFAULTS.CAPTURE_TIMEOUT_MS
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true
          controller.abort()
          reject(new Error(`checkpoint capture timed out after ${captureTimeoutMs} ms`))
        }, captureTimeoutMs)
      })
      try {
        result = await Promise.race([
          provider.snapshot(
            { cwd, key: workspaceKeyOf(cwd) },
            { triggerTool: opts.triggerTool, previousRef, signal: controller.signal, forceCapture },
          ),
          timeout,
        ])
      } catch (error) {
        if (timedOut || fiberSignal?.aborted) throw error
        // 保护检查点不能依赖上一检查点的存储完整性（去重基线不可读时整条
        // 捕获会失败）：退化为无基线重捕，保证回退仍可撤回。
        if (opts.retryWithoutBaseline !== true || previousRef === undefined) throw error
        logger.warn(`checkpoint dedup baseline unreadable (${messageOf(error)}), capturing without dedup`)
        result = await provider.snapshot({ cwd, key: workspaceKeyOf(cwd) }, { triggerTool: opts.triggerTool, signal: controller.signal })
      } finally {
        if (timer !== undefined) clearTimeout(timer)
        if (fiberSignal) fiberSignal.removeEventListener('abort', onFiberAbort)
      }
      if (result === null) {
        logger.debug(`checkpoint deduped: workspace unchanged (trigger ${opts.triggerTool})`)
        const detail = await dedupDetailOf(provider, previous, { cwd, key: workspaceKeyOf(cwd) })
        return { deduped: true, detail }
      }
      const note = typeof opts.note === 'string' && opts.note.trim().length > 0
        ? opts.note.trim().slice(0, LIMITS.MAX_NOTE_LENGTH)
        : undefined
      const id = randomUUID()
      const fields = {
        sessionId: session.id,
        cwd,
        seq: cursor,
        time: Date.now(),
        provider: provider.name,
        kind: opts.kind,
        triggerTool: opts.triggerTool,
        turn: pos.turn,
        step: pos.step,
        files: result.files,
        bytes: result.bytes,
        ref: result.ref,
        tree: result.tree ?? null,
        config: snapshotConfigOf(getLive()),
        ...(note === undefined ? {} : { note }),
        ...(typeof boundary === 'number' ? { sessionBoundary: boundary } : {}),
      }
      // 短号分配与记录落盘放在同一个 schedule 作业里：计数水的读-改-写绝不能被
      // 并发捕获（自动快照与变更安全网各有一条链）交错，否则两条记录会同号。
      const record = await schedule(async () => {
        const short = (await ensureShortNumbers(table, session.id)) + 1
        const withShort = { id, short, ...fields }
        await table.put(id, withShort)
        await raiseShortWatermark(session.id, short)
        return withShort
      })
      if (record.bytes > getLive().maxSnapshotBytes) {
        warn(`checkpoint ${record.id} alone exceeds maxSnapshotBytes (${record.bytes} > ${getLive().maxSnapshotBytes}); the per-session newest-retained floor keeps it, older checkpoints will be pruned`)
      }
      appendEvent(session, SESSION_EVENTS.SNAPSHOT, record)
      logger.info(`checkpoint #${record.short} ${record.id} captured (${record.kind}, ${record.provider}, turn ${record.turn} step ${record.step}, cursor seq ${record.seq}, ${record.files} files, ${record.bytes} bytes, trigger ${record.triggerTool})`)
      await pruneAll(session)
      return { record }
    } catch (error) {
      warn(`checkpoint capture failed (trigger ${opts.triggerTool}): ${messageOf(error)}`)
      return { failed: messageOf(error) }
    }
  }

  /**
   * 去重时的补充说明（尽力而为；任何失败静默降级为空串，绝不阻断去重路径）：
   * - git provider 存在未跟踪文件时提示纳管（git 快照只覆盖已跟踪文件，
   *   未跟踪文件即使有改动也不会被捕获，用户需要 `git add` 纳入索引）；
   * - 去重基准是自动快照时说明该状态已被自动快照记录（手动调用紧随自动
   *   快照之后时会看到这条，避免"调用成功却无新记录"的困惑）。
   * @param {import('./lib/providers/definition.mjs').SnapshotProvider} provider - 已解析的快照 provider。
   * @param {import('./types.d.ts').CheckpointRecord|undefined} previous - 去重基准记录（latestRecordFor 结果）。
   * @param {{cwd: string, key: string}} workspace - 工作区。
   * @returns {Promise<string>} 补充说明（多行或空串）。
   */
  async function dedupDetailOf(provider, previous, workspace) {
    const lines = []
    try {
      if (typeof provider.untrackedFiles === 'function') {
        const untracked = await provider.untrackedFiles(workspace)
        if (untracked.length > 0) {
          lines.push(`${untracked.length} untracked file(s) are not covered by git snapshots — stage them with \`git add\` to include them in future checkpoints`)
        }
      }
    } catch (error) {
      logger.debug(`checkpoint dedup hint: untracked scan failed (${messageOf(error)})`)
    }
    if (previous !== undefined && previous.triggerTool === 'auto') {
      lines.push(`the latest checkpoint (#${addressOf(previous)}, auto, seq ${previous.seq}) already records this exact workspace state`)
    }
    return lines.join('\n')
  }

  /**
   * 去重结果文本：基础句 + 可选补充说明（多行）。
   * @param {string|undefined} detail - dedupDetailOf 的补充说明。
   * @returns {string} 去重说明文本。
   */
  function dedupedCheckpointText(detail) {
    const base = 'checkpoint: workspace unchanged since the last checkpoint — nothing new was captured'
    return typeof detail === 'string' && detail.length > 0 ? `${base}\n${detail}` : base
  }

  /**
   * 变更前快照（安全网）：每 (session, turn, step) 最多一次；并发意图共享
   * 同一次捕获。失败只记日志，绝不阻断工具执行（快照是安全网，不是策略）。
   * @param {import('@deepseek-ai/dsh-session').Session|null|undefined} session - 会话。
   * @param {string} triggerTool - 触发工具名。
   * @returns {Promise<void>} 完成（含失败）。
   */
  async function snapshotForMutation(session, triggerTool) {
    if (session === null || session === undefined) return
    const pos = currentStepOf(session)
    if (pos === undefined) return // 不在开放步骤内：没有可关联的边界。
    const state = ensureState(session)
    const windowKey = `${pos.turn}:${pos.step}`
    if (state.snapshotKey === windowKey) return
    if (state.inFlight !== undefined) {
      await state.inFlight.catch(() => {})
      return // 并发意图：共享同一捕获（成功与否都不重试本步骤）。
    }
    const run = (async () => {
      try {
        await captureCheckpoint(session, { kind: CHECKPOINT_KINDS.MUTATION, triggerTool })
      } finally {
        state.inFlight = undefined
        state.snapshotKey = windowKey
      }
    })()
    state.inFlight = run
    await run
  }

  /**
   * 自动间隔快照（step/start 触发）：autoCheckpoint.enabled 开启时，每步或按
   * intervalMinutes 间隔捕获。与变更安全网互不阻塞（独立串行链）；失败不重试
   * 本步（下一间隔再试）。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @returns {Promise<void>} 完成。
   */
  async function autoCheckpointOnStep(session) {
    const auto = getLive().autoCheckpoint
    if (auto.enabled !== true) return
    const state = ensureState(session)
    const now = Date.now()
    if (auto.intervalMinutes > 0 && state.lastAutoAt !== undefined
      && now - state.lastAutoAt < auto.intervalMinutes * 60000) {
      return
    }
    if (state.autoInFlight !== undefined) {
      await state.autoInFlight.catch(() => {})
      return
    }
    const run = (async () => {
      const result = await captureCheckpoint(session, { kind: CHECKPOINT_KINDS.AUTO, triggerTool: AUTO_TRIGGER })
      if (result?.failed === undefined) state.lastAutoAt = Date.now()
    })()
    state.autoInFlight = run
    try {
      await run
    } finally {
      state.autoInFlight = undefined
    }
  }

  /**
   * pre-rewind 保护检查点：确认通过后、恢复之前捕获当前三态，让本次回退
   * 可撤回（/rewind <guard-id> 即可撤销）。命令运行于轮次之间，定位用
   * latestStepOf（最近出现的 turn/step），不要求开放步骤。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @returns {Promise<{record?: import('./types.d.ts').CheckpointRecord, deduped?: boolean, detail?: string, failed?: string}|undefined>} 捕获结果；跳过/去重为 undefined。
   */
  async function captureRewindGuard(session) {
    if (getLive().preRewindCheckpoint === PRE_REWIND_MODES.OFF) return undefined
    if (latestStepOf(session) === undefined) return undefined // 无轮次历史：没有检查点可回退，无需保护
    const result = await captureCheckpoint(session, {
      kind: CHECKPOINT_KINDS.GUARD,
      triggerTool: PRE_REWIND_TRIGGER,
      retryWithoutBaseline: true,
    })
    // 保护检查点失败必须上抛（require → 中止；warn → 降级继续），
    // 与"保护失败只警告"的语义区分由 handleRewind 的 catch 承担。
    if (result?.failed !== undefined) throw new Error(result.failed)
    if (result === undefined || result.record === undefined) return undefined
    return result
  }

  /**
   * step/end 补记：该 step 内未关联的检查点获得 stepEndSeq（"回到第 N 步"映射）。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @param {number} turn - step 所在轮次。
   * @param {number} step - 步骤号。
   * @param {number} endSeq - step/end 事件 seq。
   * @returns {void}
   */
  function backfillStepEnd(session, turn, step, endSeq) {
    schedule(async () => {
      const table = await getTablePromise()
      for (const [key, record] of table.entries()) {
        if (record.sessionId !== session.id || record.turn !== turn || record.step !== step || record.stepEndSeq !== undefined) continue
        await table.put(key, { ...record, stepEndSeq: endSeq })
        appendEvent(session, SESSION_EVENTS.BOUND, { id: record.id, turn, step, stepEndSeq: endSeq })
      }
    }).catch(error => warn(`checkpoint step/end backfill failed: ${messageOf(error)}`))
  }

  /**
   * 删除记录及其 provider 存储（先记录后 discard，逐条隔离失败）。
   * @param {Array<{key: string, value: import('./types.d.ts').CheckpointRecord}>} entries - 全表快照条目。
   * @param {string[]} ids - 待删记录 id。
   * @returns {Promise<void>} 完成（单条失败已警告）。
   */
  async function removeRecords(entries, ids) {
    for (const id of ids) {
      const record = entries.find(entry => entry.key === id)?.value
      try {
        const table = await getTablePromise()
        await table.delete(id)
      } catch (error) {
        warn(`checkpoint ${id} record deletion failed: ${messageOf(error)}`)
        continue
      }
      if (record === undefined) continue
      const provider = registry.get(record.provider)
      if (provider === undefined) continue
      try {
        await provider.discard({ cwd: record.cwd, key: workspaceKeyOf(record.cwd) }, record.ref)
      } catch (error) {
        warn(`checkpoint ${id} storage discard failed (record removed; files may linger until cleanup): ${messageOf(error)}`)
      }
    }
  }

  /**
   * 配额清理（有界存储）：每会话保留最近 maxSnapshots，全局增量字节不超
   * maxSnapshotBytes（软配额，每会话最新一条总是保留），最旧优先。
   * @param {import('@deepseek-ai/dsh-session').Session} triggerSession - 触发会话（事件归属）。
   * @param {string} [reason] - 覆盖触发原因（turn/end 用）；缺省按计划实际规则。
   * @returns {Promise<void>} 完成。
   */
  function pruneAll(triggerSession, reason) {
    return schedule(async () => {
      const table = await getTablePromise()
      const entries = [...table.entries()].map(([key, value]) => ({ key, value }))
      let liveSessionIds
      // alpha.2 的 SessionStore 公开面没有 entries()/list() 遍历器；运行时按能力
      // 探测（宿主侧有 store 快照遍历），类型上放开为可选能力。
      /** @type {import('@deepseek-ai/dsh-session').SessionStore & { entries?: () => Iterable<[string, unknown]>; list?: () => Array<import('@deepseek-ai/dsh-session').Session> }} */
      const sessionsStore = ctx.sessions
      try {
        if (typeof sessionsStore.entries === 'function') {
          liveSessionIds = new Set([...sessionsStore.entries()].map(([id]) => id))
        } else if (typeof sessionsStore.list === 'function') {
          liveSessionIds = new Set(sessionsStore.list().map(s => s.id))
        }
      } catch {
        // fallback
      }
      const plan = prunePlan(entries, {
        maxSnapshots: getLive().maxSnapshots,
        maxSnapshotBytes: getLive().maxSnapshotBytes,
        ...(liveSessionIds !== undefined ? { liveSessionIds } : {}),
      })
      if (plan.ids.length === 0) return
      await removeRecords(entries, plan.ids)
      const eventReason = reason ?? (plan.byRule.maxSnapshots.length > 0 ? PRUNE_REASONS.MAX_SNAPSHOTS : PRUNE_REASONS.MAX_SNAPSHOT_BYTES)
      appendEvent(triggerSession, SESSION_EVENTS.PRUNE, { ids: plan.ids, reason: eventReason })
      logger.info(`pruned ${plan.ids.length} checkpoint(s) (${eventReason})`)
    }).catch(error => warn(`checkpoint prune failed: ${messageOf(error)}`))
  }

  // --- 变更前快照监听：fs seam（所有经 ctx.fs 的写入/编辑）——prepend 直通，
  // 不占据决策槽（策略插件仍作唯一决策方）。
  /**
   * 从事件 actor 解析会话（actor 为 null/非对象时返回 undefined）。
   * @param {{agent?: {session?: import('@deepseek-ai/dsh-session').Session}}|null|undefined} actor - 事件 actor。
   * @returns {import('@deepseek-ai/dsh-session').Session|undefined} actor 的会话。
   */
  const sessionOfActor = (actor) => {
    if (actor === null || typeof actor !== 'object') return undefined
    return /** @type {{agent?: {session?: import('@deepseek-ai/dsh-session').Session}}} */ (actor).agent?.session
  }
  /**
   * 变更前快照旁路：先快照再 next() 直通（绝不占据决策槽）。
   * @template T
   * @param {import('@deepseek-ai/dsh-session').Session|undefined} session - actor 会话。
   * @param {string} trigger - 触发工具/事件名。
   * @param {() => Promise<T>} next - 瀑布下一环。
   * @returns {Promise<T>} next 的结果。
   */
  const snapshotPassThrough = async (session, trigger, next) => {
    if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted) return next()
    await snapshotForMutation(session, trigger)
    return next()
  }
  ctx.on('fs/write-intent', (target, actor, next) => snapshotPassThrough(sessionOfActor(actor), 'fs/write-intent', next), { prepend: true })
  ctx.on('fs/edit-intent', (target, actor, next) => snapshotPassThrough(sessionOfActor(actor), 'fs/edit-intent', next), { prepend: true })
  ctx.on('tools/pre-execute', (exec, next) => {
    if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted) return next()
    if (getLive().mutationTools.includes(exec?.name)) {
      return snapshotPassThrough(exec?.agent?.session, exec.name, next)
    }
    return next()
  }, { prepend: true })

  // --- 会话投影单元 'checkpoints'（可选能力：宿主装配注册表时经 inject 注册，
  // 无注册表的 headless 组装不受影响；注册随插件 fiber 卸载撤销）。
  ctx.inject(['sessionProjections'], (projectionCtx) => {
    if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted || projectionCtx?.fiber?.isDisposed || projectionCtx?.fiber?.signal?.aborted) return
    projectionCtx.sessionProjections.register(checkpointsProjectionDefinition)
  })

  // --- 提示词段落：一句角色陈述开头、保持短小（对齐官方 Minimal persona 风格）。
  // promptSection 配置可关；设置页修改即时生效（段落重新注册）。
  ctx.inject(['systemPrompt'], (promptCtx) => {
    if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted || promptCtx?.fiber?.isDisposed || promptCtx?.fiber?.signal?.aborted) return
    /** @type {(() => void) | undefined} */
    let dispose
    const update = () => {
      dispose?.()
      dispose = undefined
      if (getLive().promptSection === true) {
        dispose = promptCtx.systemPrompt.section({
          name: PROMPT_SECTION_NAME,
          order: PROMPT_SECTION_ORDER,
          text: 'Checkpoint keeper: I create unified workspace/session/config checkpoints with /checkpoint or the checkpoint tool, and restore one or all three states with /rewind (approval-gated, with a diff summary first).',
        })
      }
    }
    const unwatch = onLiveChange(update)
    update()
    promptCtx.effect(() => () => {
      unwatch()
      dispose?.()
      dispose = undefined
    }, `${PLUGIN_NAME}.prompt-section`)
  })

  // --- 设置页面板 wire 服务（checkpointPanel Remote：时间线 + 两两 diff；只读）。
  await ctx.plugin(CheckpointPanelService, {
    getTable: getTablePromise,
    ops,
    registry,
    getLive,
  })
  if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted) return

  // --- /rewind 命令（三态回滚）。
  ctx.commands.register({
    name: COMMAND_NAME,
    description: 'List checkpoints, compare two, or restore the workspace files, session context, and/or plugin config to one (Claude Code Checkpoints equivalent).',
    input: { hint: '[workspace|session|config|all] <id-prefix | number | step <N> | latest> | diff <a> <b> | preview <target> | list [brief] | clear' },
    async handler(invocation) {
      return handleRewind(invocation)
    },
  })

  // --- /checkpoint 命令（手动检查点）。
  ctx.commands.register({
    name: CHECKPOINT_COMMAND,
    description: 'Capture a manual unified checkpoint (workspace + session cursor + config snapshot), list checkpoints, or compare two.',
    input: { hint: '[note <text> | list | diff <a> <b>]' },
    async handler(invocation) {
      return handleCheckpoint(invocation)
    },
  })

  // --- checkpoint 模型工具（可选能力：tools 服务装配时注册；配置可关）。
  ctx.inject(['tools'], (toolsCtx) => {
    if (ctx?.fiber?.isDisposed || ctx?.fiber?.signal?.aborted || toolsCtx?.fiber?.isDisposed || toolsCtx?.fiber?.signal?.aborted) return
    /** @type {(() => unknown) | undefined} */
    let dispose
    const update = () => {
      // 配置热更新会重复调用 update：先释放上一次注册，否则宿主报
      // `tool "checkpoint" is already registered`（issue #46）。
      dispose?.()
      dispose = undefined
      if (getLive().checkpointTool === true) {
        dispose = toolsCtx.effect(() => toolsCtx.tools.register(defineTool({
          name: CHECKPOINT_TOOL,
          description: 'Capture a manual unified checkpoint of the current session: workspace files (git snapshot), session event cursor, and plugin configuration, with an optional note. Use /rewind later to restore…',
          parameters: {
            note: { type: 'string', description: 'Optional short note describing why this checkpoint exists (max 500 chars).' },
          },
          output: {
            schema: { type: 'string' },
            render: (_args, value) => [{ type: 'text', text: value }],
          },
          isConcurrencySafe: () => false,
          async execute(args, exec) {
            const session = exec?.agent?.session
            if (session === null || session === undefined) {
              return 'checkpoint: no active session to checkpoint'
            }
            const result = await captureCheckpoint(session, {
              kind: CHECKPOINT_KINDS.MANUAL,
              triggerTool: MANUAL_TRIGGER,
              note: typeof args?.note === 'string' ? args.note : undefined,
            })
            if (result === undefined) return 'checkpoint: session has no workspace or no turn/step history yet'
            if (result.deduped === true) return dedupedCheckpointText(result.detail)
            if (result.failed !== undefined) return `checkpoint: capture failed (${result.failed}) — no checkpoint was created`
            const record = result.record
            if (record === undefined) return 'checkpoint: capture produced no record'
            return [
              `checkpoint: captured #${record.short} (id ${record.id})`,
              `kind: manual · provider: ${record.provider} · turn ${record.turn} step ${record.step}`,
              `session cursor: seq ${record.seq} · workspace tree: ${record.tree ?? 'n/a (copy)'}`,
              `config snapshot: ${Object.keys(record.config ?? {}).length} key(s)`,
              ...(record.note !== undefined ? [`note: ${record.note}`] : []),
              `restore with /rewind ${record.short} (all three states) or /rewind workspace|session|config ${record.short}`,
            ].join('\n')
          },
          presentCall: (args) => ({ card: 'generic', title: `Capture a manual checkpoint${typeof args?.note === 'string' && args.note.length > 0 ? ` (“${args.note}”)` : ''}` }),
        })), `${PLUGIN_NAME}.checkpoint-tool`)
      }
    }
    const unwatch = onLiveChange(update)
    update()
    toolsCtx.effect(() => () => {
      unwatch()
      dispose?.()
      dispose = undefined
    }, `${PLUGIN_NAME}.checkpoint-tool.watch`)
  })

  /**
   * 本会话本工作区的检查点记录（读取前先与短号对账：升级后的第一次
   * `/rewind 3` 必须能命中升级前就已存在的快照）。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @param {string} cwd - 已校验的工作区。
   * @returns {Promise<import('./types.d.ts').CheckpointRecord[]>} 记录数组。
   */
  async function mineFor(session, cwd) {
    const table = await getTablePromise()
    try {
      await ensureShortNumbers(table, session.id)
    } catch (error) {
      // 补号失败不阻断列表/寻址（id 前缀寻址仍然可用），但绝不静默。
      warn(`checkpoint short numbers could not be reconciled (records without one are addressable by id only): ${messageOf(error)}`)
    }
    return [...table.entries()]
      .filter(([, record]) => record.sessionId === session.id && workspaceKeyOf(record.cwd) === workspaceKeyOf(cwd))
      .map(([, record]) => record)
  }

  /**
   * 寻址解析：latest / step <N> / id 前缀 → 目标记录或错误文本。
   * @param {import('./types.d.ts').CheckpointRecord[]} mine - 本会话本工作区的检查点记录。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @param {{kind: 'id', input: string} | {kind: 'latest'} | {kind: 'step', step: number}} parsed - parseRewindInput 的目标形态。
   * @returns {{record: import('./types.d.ts').CheckpointRecord} | {error: string}} 命中或错误文本。
   */
  function resolveRewindTarget(mine, session, parsed) {
    if (parsed.kind === 'latest') {
      const record = sortOldestFirst(mine).at(-1)
      if (record === undefined) return { error: 'rewind: no checkpoints yet' }
      return { record }
    }
    if (parsed.kind === 'step') {
      const seq = stepEndSeqOf(sessionEvents(session), parsed.step)
      if (seq === undefined) {
        return {
          error: `rewind: step ${parsed.step} has not ended or does not exist (steps restart per turn; run /rewind to list checkpoints)`,
        }
      }
      const record = nearestCheckpointAtOrBefore(mine, seq)
      if (record === undefined) return { error: `rewind: no checkpoint at or before step ${parsed.step}` }
      return { record }
    }
    // 调用方已保证 kind ∈ {latest, step, id}。
    const resolvedId = resolveRecordByPrefix(mine, parsed.input)
    if (resolvedId.record !== undefined) return { record: resolvedId.record }
    if (resolvedId.notFound === true) {
      const err = checkpointNotFound(parsed.input)
      return { error: `rewind: ${err.message}` }
    }
    const err = ambiguousCheckpoint(parsed.input, resolvedId.ambiguous ?? [])
    return { error: `rewind: ${err.message}` }
  }

  /**
   * 两两对比（/rewind diff 与 /checkpoint diff 共用）。
   * @param {import('./types.d.ts').CheckpointRecord[]} records - 同会话同工作区的记录。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @param {string} a - 旧检查点 id 或前缀。
   * @param {string} b - 新检查点 id 或前缀。
   * @param {string} command - 'rewind' | 'checkpoint'（错误前缀）。
   * @returns {Promise<import('@deepseek-ai/dsh-commands').CommandResult>} 命令结果。
   */
  async function handleDiff(records, session, a, b, command) {
    const ra = resolveRecordByPrefix(records, a)
    const rb = resolveRecordByPrefix(records, b)
    if (ra.notFound === true || rb.notFound === true) {
      const err = checkpointNotFound(ra.notFound === true ? a : b)
      return { kind: 'error', text: `${command}: ${err.message}` }
    }
    if (ra.ambiguous !== undefined || rb.ambiguous !== undefined) {
      const err = ambiguousCheckpoint(ra.ambiguous !== undefined ? a : b, (ra.ambiguous ?? rb.ambiguous) ?? [])
      return { kind: 'error', text: `${command}: ${err.message}` }
    }
    const from = ra.record
    const to = rb.record
    if (from === undefined || to === undefined) {
      return { kind: 'error', text: `${command}: checkpoint not found` }
    }
    if (from.provider !== to.provider) {
      const err = diffUnavailable(`checkpoints use different providers (${from.provider} vs ${to.provider})`)
      return { kind: 'error', text: `${command}: ${err.message}` }
    }
    const provider = registry.get(from.provider)
    if (provider === undefined || typeof provider.diffFiles !== 'function') {
      const err = diffUnavailable(`provider ${from.provider} does not support pairwise diff`)
      return { kind: 'error', text: `${command}: ${err.message}` }
    }
    const sessionCwd = session.header?.cwd
    if (typeof sessionCwd !== 'string' || sessionCwd.length === 0) {
      return { kind: 'error', text: `${command}: session has no workspace cwd` }
    }
    try {
      const files = await provider.diffFiles({ cwd: sessionCwd, key: workspaceKeyOf(sessionCwd) }, from.ref, to.ref)
      const names = files.names.slice(0, LIMITS.MAX_DIFF_FILES)
      const text = formatCheckpointDiff(from, to, {
        files: { changed: files.changed, added: files.added, removed: files.removed, names, truncated: files.names.length > names.length },
        configDiff: configDiff(from.config, to.config),
        session: sessionDelta(from, to),
        note: typeof to.note === 'string' && to.note.length > 0 ? to.note : (typeof from.note === 'string' && from.note.length > 0 ? from.note : ''),
      })
      return { kind: 'success', text }
    } catch (error) {
      const message = messageOf(error)
      logger.error(`checkpoint diff failed (${from.id} → ${to.id}): ${message}`)
      return { kind: 'error', text: `${command}: diff failed (${message})` }
    }
  }

  /**
   * /rewind preview：只读影响面预览——不写文件、不经确认门、不 fork，
   * 只报告该检查点恢复将覆盖/保留哪些文件（确认前知情权）。
   * @param {import('./types.d.ts').CheckpointRecord[]} mine - 本会话本工作区的检查点记录。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @param {string} cwd - 已校验的工作区。
   * @param {string} target - preview 之后的原始寻址文本。
   * @returns {Promise<import('@deepseek-ai/dsh-commands').CommandResult>} 命令结果。
   */
  async function handlePreview(mine, session, cwd, target) {
    const parsed = parseRewindInput(target)
    if (parsed.kind !== 'latest' && parsed.kind !== 'step' && parsed.kind !== 'id') {
      return {
        kind: 'error',
        text: `rewind: ${parsed.kind === 'invalid' ? parsed.message : 'usage: /rewind preview <id-prefix | number | step <N> | latest>'}`,
      }
    }
    const hit = resolveRewindTarget(mine, session, parsed)
    if ('error' in hit) {
      return { kind: 'error', text: hit.error }
    }
    const record = hit.record
    const provider = registry.get(record.provider)
    if (provider === undefined || typeof provider.preview !== 'function') {
      return {
        kind: 'error',
        text: `rewind: preview is not supported by the ${record.provider} provider for checkpoint ${record.id}`,
      }
    }
    try {
      const preview = await provider.preview({ cwd, key: workspaceKeyOf(cwd) }, record.ref)
      logger.info(`rewind preview: checkpoint ${record.id} (${record.provider}) → ${preview.restore} overwrite / ${preview.unchanged} unchanged / ${preview.leftovers.length} leftovers`)
      return { kind: 'success', text: formatPreviewResult(record, preview) }
    } catch (error) {
      const message = messageOf(error)
      logger.error(`rewind preview failed (checkpoint ${record.id}, provider ${record.provider}): ${message}`)
      return { kind: 'error', text: `rewind: preview failed for checkpoint ${record.id} (${message}). No files were changed.` }
    }
  }

  /**
   * 三态回滚影响摘要（确认门 detail 与结果文本共用）。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @param {import('./types.d.ts').CheckpointRecord} record - 目标检查点。
   * @param {string} cwd - 已校验的工作区。
   * @param {{workspace: boolean, session: boolean, config: boolean}} targets - 回滚目标。
   * @returns {Promise<{mode?: 'restore'|'reset-hard', workspace?: import('./lib/providers/definition.mjs').PreviewResult, workspaceError?: string, config?: {changed: boolean, lines: number, text: string}, session?: {cursor: number, boundary?: number, currentCursor: number, replayable: boolean}}>} 影响摘要。
   */
  async function buildRewindImpact(session, record, cwd, targets) {
    const impact = {}
    if (targets.workspace) {
      const provider = registry.get(record.provider)
      const mode = getLive().workspaceRestore === WORKSPACE_RESTORE_MODES.RESET_HARD && typeof provider?.resetHard === 'function'
        ? WORKSPACE_RESTORE_MODES.RESET_HARD
        : WORKSPACE_RESTORE_MODES.RESTORE
      impact.mode = mode
      if (typeof provider?.preview === 'function') {
        try {
          impact.workspace = await provider.preview({ cwd, key: workspaceKeyOf(cwd) }, record.ref)
        } catch (error) {
          impact.workspaceError = messageOf(error)
        }
      }
    }
    if (targets.config) {
      impact.config = configDiff(record.config, snapshotConfigOf(getLive()))
    }
    if (targets.session) {
      impact.session = {
        cursor: record.seq,
        boundary: typeof record.sessionBoundary === 'number' ? record.sessionBoundary : undefined,
        currentCursor: session.seq,
        replayable: typeof record.sessionBoundary === 'number' || record.seq === 0,
      }
    }
    return impact
  }

  /**
   * 影响摘要 → 文本（确认 detail + 回退结果前缀）。
   * @param {import('./types.d.ts').CheckpointRecord} record - 目标检查点。
   * @param {Awaited<ReturnType<typeof buildRewindImpact>>} impact - buildRewindImpact 产物。
   * @returns {string} 多行文本。
   */
  function formatImpact(record, impact) {
    const lines = []
    if (impact.workspace !== undefined) {
      const mode = impact.mode === WORKSPACE_RESTORE_MODES.RESET_HARD
        ? 'git reset --hard (branch head moves to the snapshot commit; pre-snapshot history stays recoverable via reflog)'
        : 'safe overwrite (files created after the checkpoint are left in place)'
      lines.push(`workspace: ${impact.workspace.restore} file(s) will be overwritten via ${mode}`)
      lines.push(`  (${impact.workspace.unchanged} unchanged, ${impact.workspace.leftovers.length} created-after kept)`)
    } else if (impact.workspaceError !== undefined) {
      lines.push(`workspace impact preview failed: ${impact.workspaceError}`)
    }
    if (impact.config !== undefined) {
      lines.push(impact.config.changed
        ? `config: ${impact.config.lines} line(s) differ from the checkpoint snapshot`
        : 'config: current config already matches the checkpoint snapshot')
    }
    if (impact.session !== undefined) {
      lines.push(typeof impact.session.boundary === 'number'
        ? `session: a new child session will replay events up to seq ${impact.session.boundary} (end of the turn before this checkpoint); this session keeps its full history`
        : 'session: a fresh child session with empty context will be created (checkpoint captured before any closed turn)')
      lines.push(`  (current cursor seq ${impact.session.currentCursor} → checkpoint cursor seq ${impact.session.cursor})`)
    }
    return lines.join('\n')
  }

  /** 目标集合 → 确认文案（一体/单态措辞）。 */
  /** @param {{workspace: boolean, session: boolean, config: boolean}} targets */
  function confirmTextsFor(targets) {
    const count = (targets.workspace ? 1 : 0) + (targets.session ? 1 : 0) + (targets.config ? 1 : 0)
    if (count >= 2) {
      return {
        question: 'Restore the workspace, session context, and/or configuration to this checkpoint?',
        approveLabel: 'Restore',
        approveDescription: 'Apply every selected state of this checkpoint after the diff summary above.',
      }
    }
    if (targets.workspace) {
      return {
        question: 'Restore the workspace files to this checkpoint?',
        approveLabel: 'Restore files',
        approveDescription: 'Overwrite workspace files with the checkpoint content (guard checkpoint captured first).',
      }
    }
    if (targets.session) {
      return {
        question: 'Replay the session context from this checkpoint?',
        approveLabel: 'Replay session',
        approveDescription: 'Create a new child session seeded with events up to the checkpoint boundary; this session is untouched.',
      }
    }
    return {
      question: 'Restore the plugin configuration to this checkpoint snapshot?',
      approveLabel: 'Restore config',
      approveDescription: 'Write the checkpoint config snapshot back to the settings namespace (persisted).',
    }
  }

  /**
   * 配置还原（持久写回），两代宿主各有写回面：
   * - 旧宿主：settings 命名空间 scope.replace（写持久文档的该 ns 段）；
   * - 0.1.7-alpha.1+：SettingsForms.replace(条目 id, 段) —— 写 profile patch 的
   *   用户层，宿主随即就地更新 Config 的 volatile 引用。写回必须持久：volatile
   *   引用的值只由宿主更新，插件手上没有可写的进程内通道，所以「无写回面」时
   *   如实返回非持久（绝不静默假装成功）。
   * @param {object} snapshot - 检查点 config 快照。
   * @returns {Promise<{durable: boolean, note: string}>} 还原说明。
   */
  async function restoreConfig(snapshot) {
    if (legacySettingsScope !== undefined) {
      await legacySettingsScope.replace(snapshot)
      return { durable: true, note: 'config restored through the settings namespace (persisted in the settings document)' }
    }
    if (settingsForms !== undefined) {
      await settingsForms.replace(checkpointSettingsNamespace(), snapshot)
      return { durable: true, note: 'config restored through the settings forms (persisted in the profile patch)' }
    }
    const next = { ...resolved, ...snapshot }
    validateCheckpointSettings(next)
    setLive(next)
    return { durable: false, note: 'no settings service attached: config restored in-process only (a harness restart reloads cordis.yml defaults)' }
  }

  /** 重放子会话的本地序号（新 API 无 store 自增 id，沿用旧 `session-<n>` 形状）。 */
  let replayChildSerial = 0

  /**
   * 会话回退：官方重放 —— 以检查点边界为界 seed 出全新子会话。边界存在时
   * 走 Session.readonlyView().fork（0.2.3-alpha.4 的 fork 原语：边界前缀
   * 深拷贝，fork 自行设定 isSeeded / inheritedEventCount / cwd）。无边界
   * （空种子全新子会话）时走 ctx.sessionData.create + prepare：显式
   * `inheritedEventCount: seed.length` + `meta.isSeeded: true`（两者必须同批
   * ——宿主对 seeded 构造校验三条），并由本插件显式写入 parentSession。
   * 两条路径都经 prepare → data.flush() → enter → announce 发布进 store（新
   * API 必须显式 childId、fork 是异步的）。原会话完整保留（非破坏，CC 差异化）。
   * @param {import('@deepseek-ai/dsh-session').Session} source - 源会话。
   * @param {import('./types.d.ts').CheckpointRecord} record - 目标检查点。
   * @returns {Promise<import('@deepseek-ai/dsh-session').Session>} 子会话。
   */
  async function replaySession(source, record) {
    const boundary = typeof record.sessionBoundary === 'number' ? record.sessionBoundary : undefined
    // 新 API 没有 store 自增 id：沿用旧宿主的 `session-<n>` 形状，跳过 store
    // 里已存在的会话（旧 store 的 mint 循环同语义）。
    let childId
    do childId = SessionId(`session-${++replayChildSerial}`)
    while (ctx.sessions.get(childId) !== undefined)
    /** @type {import('@deepseek-ai/dsh-session-data').SessionData} */
    let childData
    if (boundary !== undefined) {
      // 官方 fork：boundary 是现有事件 seq，按 SessionSeq 品牌构造（运行时即
      // 原数字）。显式写入 parentSession，保持旧宿主 fork 的来源链。
      childData = await source.readonlyView().fork(childId, {
        at: SessionSeq(boundary),
        meta: { parentSession: source.id },
      })
    } else {
      // 无闭合边界（空种子全新子会话）：prepare 只构造，data 必须由 sessionData
      // 服务创建（组合里没有该服务时失败关闭，由阶段 3 报告 partial）。
      const sessionData = /** @type {import('@deepseek-ai/dsh-session-data').SessionDataService | undefined} */ (ctx.get('sessionData'))
      if (sessionData === undefined) {
        throw new Error('the sessionData service is not composed in this profile: cannot create the replay child session')
      }
      const seed = replaySeedOf(sessionEvents(source), boundary)
      const meta = {
        ...(typeof source.header?.cwd === 'string' && source.header.cwd.length > 0 ? { cwd: source.header.cwd } : {}),
        parentSession: source.id,
        isSeeded: true,
      }
      childData = await sessionData.create(childId, meta, {
        seed,
        inheritedEventCount: SessionLogOffset(seed.length),
      })
    }
    // 与官方 create 等价的生命周期事务：prepare → flush → enter → announce，
    // enter/close 的所有权放进 effect（插件卸载时关闭 data 并从 store 移除）。
    const child = ctx.sessions.prepare(childData, { mode: 'create' })
    try {
      await childData.flush()
    } catch (error) {
      // flush 失败时 data 还没交给 store/effect：在这里释放写句柄，避免泄漏。
      await childData.close().catch(() => {})
      throw error
    }
    ctx.effect(function* () {
      const detach = ctx.sessions.enter(child)
      try {
        ctx.sessions.announce(child)
      } catch (error) {
        detach()
        throw error
      }
      yield async () => {
        await childData.close().catch(() => {})
        detach()
      }
    }, `${PLUGIN_NAME}: replay child session`)
    return child
  }

  /**
   * 向重放子会话注入一条回退通知：说明哪些状态已恢复、之后的结果可能失效。
   * 通知是持久的 user/message（plugin source），派生历史会投影它。
   * @param {import('@deepseek-ai/dsh-session').Session} child - 重放子会话。
   * @param {import('./types.d.ts').CheckpointRecord} record - 检查点记录。
   * @param {{workspace?: unknown, config?: unknown, workspaceNote?: string, configNote?: string}} segments - 各态恢复标记与备注（值只作真值判断）。
   * @param {{record?: import('./types.d.ts').CheckpointRecord}|undefined} guard - pre-rewind 保护检查点。
   */
  function injectReplayNotice(child, record, segments, guard) {
    const text = [
      `Checkpoint rewind: this session was replayed from checkpoint ${record.id} (turn ${record.turn} step ${record.step}).`,
      segments.workspace
        ? `Workspace files were restored to that checkpoint's git tree (${record.tree ?? 'copy snapshot'}); ${segments.workspaceNote ?? ''}`.trim()
        : 'Workspace files were NOT changed by this rewind.',
      segments.config
        ? `Plugin configuration was restored to the checkpoint's config snapshot; ${segments.configNote ?? ''}`.trim()
        : '',
      guard?.record !== undefined
        ? `This rewind captured a guard checkpoint ${guard.record.id} in the original session; restore it there to undo this rewind.`
        : '',
      'Tool results recorded after that point may no longer reflect the workspace or configuration; re-check the state before continuing.',
    ].filter(line => line.length > 0).join('\n')
    try {
      child.append('user/message', createUserMessage({
        content: [{ type: 'text', text }],
        // 0.1.7-alpha.1 删除了 `kind: 'plugin'` catch-all（且 v3→v4 物理行准入
        // 拒绝它），生产者必须声明自己的 kind：见 types.d.ts 的 MessageSourceMap
        // 声明合并（形态对齐宿主 tool-jobs）。notice 表单由宿主按一行摘要渲染。
        source: { kind: 'dsh-checkpoint-rewind', form: 'notice', summary: 'rewind' },
      }), { surfaceOp: 'append' })
    } catch (error) {
      // 通知是锦上添花：append 失败绝不能把一次成功的回退变成失败。
      logger.warn(`rewind notice injection into child session ${child.id} failed: ${messageOf(error)}`)
    }
  }

  /**
   * /rewind 命令处理器（三态回滚事务：保护检查点 → 工作区 → 配置 → 会话重放）。
   * @param {import('@deepseek-ai/dsh-commands').CommandInvocation} invocation - 命令调用。
   * @returns {Promise<import('@deepseek-ai/dsh-commands').CommandResult>} 命令结果。
   */
  async function handleRewind(invocation) {
    const { agent, rawInput, signal } = invocation
    const session = agent?.session
    if (session === null || session === undefined) {
      return { kind: 'error', text: 'rewind: no active session' }
    }
    const cwd = session.header?.cwd
    if (typeof cwd !== 'string' || cwd.length === 0) {
      return { kind: 'error', text: 'rewind: session has no workspace cwd' }
    }
    try {
      await ops
      // 注册表可用性校验（首次使用惰性解析）；表本身由 mineFor 经同一 getter 取。
      await getTablePromise()
    } catch (error) {
      const err = registryUnavailable(messageOf(error))
      logger.error(err.message)
      return { kind: 'error', text: `rewind: ${err.message}` }
    }
    const mine = await mineFor(session, cwd)

    const parsed = parseRewindInput(rawInput)
    if (parsed.kind === 'invalid') {
      return { kind: 'error', text: `rewind: ${parsed.message}` }
    }
    if (parsed.kind === 'list') {
      const newest = sortOldestFirst(mine).slice(-getLive().listLimit)
      const renderOpts = { now: Date.now(), total: mine.length, command: 'rewind' }
      return {
        kind: 'success',
        text: parsed.brief === true
          ? formatCheckpointBriefList(newest, renderOpts)
          : formatCheckpointList(newest, renderOpts),
      }
    }
    if (parsed.kind === 'clear') {
      return handleClear(mine, session, agent, signal, parsed.all)
    }
    if (parsed.kind === 'preview') {
      return handlePreview(mine, session, cwd, parsed.target)
    }
    if (parsed.kind === 'diff') {
      return handleDiff(mine, session, parsed.a, parsed.b, 'rewind')
    }

    // 三态目标：显式 target / 缺省（id/latest/step）= 一体回滚。
    // 显式 target 的内层支持完整寻址语法（workspace|session|config|all
    // <id | step N | latest>）：内层再解析一次得到寻址形态。
    let target
    let targets
    if (parsed.kind === 'target') {
      const inner = parseRewindInput(parsed.input)
      if (inner.kind === 'invalid') {
        return { kind: 'error', text: `rewind: ${inner.message}` }
      }
      if (inner.kind !== 'id' && inner.kind !== 'latest' && inner.kind !== 'step') {
        return { kind: 'error', text: 'rewind: usage: /rewind [workspace|session|config|all] <id-prefix | number | step <N> | latest>' }
      }
      const hit = resolveRewindTarget(mine, session, inner)
      if ('error' in hit) return { kind: 'error', text: hit.error }
      target = hit
      targets = parsed.target === REWIND_TARGETS.ALL
        ? { workspace: true, session: true, config: true }
        : {
          workspace: parsed.target === REWIND_TARGETS.WORKSPACE,
          session: parsed.target === REWIND_TARGETS.SESSION,
          config: parsed.target === REWIND_TARGETS.CONFIG,
        }
    } else {
      const hit = resolveRewindTarget(mine, session, parsed)
      if ('error' in hit) return { kind: 'error', text: hit.error }
      target = hit
      targets = { workspace: true, session: true, config: true }
    }
    const record = target.record

    // 选择性恢复（--files）：只允许 workspace 目标、必须启用开关、且与
    // reset-hard 互斥（reset-hard 整体移动分支头，无法按文件过滤）。失败关闭。
    if (parsed.files !== undefined) {
      if (!targets.workspace) {
        return { kind: 'error', text: 'rewind: --files applies only to a workspace restore (use /rewind workspace <id> --files …)' }
      }
      if (getLive().selectiveRestore !== true) {
        return { kind: 'error', text: 'rewind: selective restore is disabled (selectiveRestore: false); remove --files or enable it' }
      }
      if (getLive().workspaceRestore === WORKSPACE_RESTORE_MODES.RESET_HARD) {
        return { kind: 'error', text: 'rewind: --files selective restore is incompatible with workspaceRestore: reset-hard (use workspaceRestore: restore)' }
      }
    }

    // 回滚前影响摘要（三态各自 diff，确认前知情权）。
    let impact
    try {
      impact = await buildRewindImpact(session, record, cwd, targets)
    } catch (error) {
      const message = messageOf(error)
      logger.error(`rewind impact preview failed (checkpoint ${record.id}): ${message}`)
      return { kind: 'error', text: `rewind: failed to preview the rollback impact (${message}). Nothing was changed.` }
    }
    const summary = [
      formatRewindSummary(record),
      '',
      'impact:',
      formatImpact(record, impact),
      ...(parsed.files !== undefined
        ? ['', `selective restore: only ${parsed.files.length} file(s) will be overwritten:`, ...parsed.files.map(file => `  ${file}`)]
        : []),
    ].join('\n')

    // 确认门：任何覆盖/回滚写操作必须先经 ask 语义，无回答者失败关闭。
    const texts = confirmTextsFor(targets)
    const verdict = await confirmRewind({ ctx, confirmVia: getLive().confirmVia, summary, ...texts }, agent, signal)
    if (!verdict.allowed) {
      appendEvent(session, SESSION_EVENTS.REWIND, {
        checkpointId: record.id, sessionId: session.id, outcome: REWIND_OUTCOMES.DENIED,
        target: parsed.kind === 'target' ? parsed.target : REWIND_TARGETS.ALL, error: verdict.reason,
      })
      logger.info(`rewind denied: checkpoint ${record.id} (${verdict.channel}: ${verdict.reason})`)
      const err = rewindDenied(verdict.reason ?? 'denied')
      return { kind: 'error', text: `rewind: ${err.message}` }
    }
    logger.info(`rewind approved (${verdict.channel}): checkpoint ${record.id}, targets ${JSON.stringify(targets)}, phase 0.5 = pre-rewind guard`)

    // 阶段 0.5：保护当前状态 —— 先捕获 pre-rewind 检查点，让本次回退可撤回。
    let guard
    try {
      guard = await captureRewindGuard(session)
    } catch (error) {
      const message = messageOf(error)
      if (getLive().preRewindCheckpoint === PRE_REWIND_MODES.REQUIRE) {
        appendEvent(session, SESSION_EVENTS.REWIND, {
          checkpointId: record.id, sessionId: session.id, outcome: REWIND_OUTCOMES.FAILED,
          target: parsed.kind === 'target' ? parsed.target : REWIND_TARGETS.ALL,
          error: `pre-rewind checkpoint failed: ${message}`,
        })
        logger.error(`rewind aborted (pre-rewind checkpoint required): ${message}`)
        return {
          kind: 'error',
          text: `rewind: aborted — the pre-rewind guard checkpoint could not be captured (${message}). Nothing was changed.`,
        }
      }
      logger.warn(`pre-rewind guard checkpoint failed (continuing without reversibility): ${message}`)
    }
    const guardLine = guard?.record !== undefined
      ? `\nrewind guard: ${guard.record.id} (checkpoint #${addressOf(guard.record)}; run "/rewind ${addressOf(guard.record)}" to undo this rewind)`
      : ''

    // 阶段 1：工作区恢复（restore 安全覆盖 / reset-hard CC 对标）。
    /** @type {{workspace?: {restored: number, mode: 'restore'|'reset-hard'}, config?: {durable: boolean, note: string} | {error: string}, session?: {childSessionId?: string, seedLength?: import('@deepseek-ai/dsh-session').SessionLogOffset, error?: string}}} */
    const segments = {}
    const notes = []
    if (targets.workspace) {
      const provider = registry.get(record.provider)
      if (provider === undefined) {
        const err = providerUnavailable(record.provider, 'provider no longer registered')
        appendEvent(session, SESSION_EVENTS.REWIND, {
          checkpointId: record.id, sessionId: session.id, outcome: REWIND_OUTCOMES.FAILED,
          target: parsed.kind === 'target' ? parsed.target : REWIND_TARGETS.ALL, error: err.message,
        })
        logger.error(`rewind phase 1 failed: ${err.message}`)
        return { kind: 'error', text: `rewind: ${err.message} — nothing was changed` }
      }
      const useResetHard = impact.mode === WORKSPACE_RESTORE_MODES.RESET_HARD && typeof provider.resetHard === 'function'
      const resetHard = useResetHard && typeof provider.resetHard === 'function' ? provider.resetHard : undefined
      let restore
      try {
        restore = resetHard !== undefined
          ? await resetHard({ cwd, key: workspaceKeyOf(cwd) }, record.ref, signal)
          : await provider.restore({ cwd, key: workspaceKeyOf(cwd) }, record.ref, signal, parsed.files)
      } catch (error) {
        const message = messageOf(error)
        appendEvent(session, SESSION_EVENTS.REWIND, {
          checkpointId: record.id, sessionId: session.id, outcome: REWIND_OUTCOMES.FAILED,
          target: parsed.kind === 'target' ? parsed.target : REWIND_TARGETS.ALL, error: message,
        })
        logger.error(`rewind phase 1 failed (checkpoint ${record.id}, provider ${record.provider}): ${message}`)
        return {
          kind: 'error',
          text: `rewind: failed to restore files from checkpoint ${record.id} (${message}). No session was replayed, no config was restored, and the checkpoint was kept; the workspace may be partially restored.${guardLine}`,
        }
      }
      segments.workspace = { restored: restore.restored, mode: useResetHard ? WORKSPACE_RESTORE_MODES.RESET_HARD : WORKSPACE_RESTORE_MODES.RESTORE }
      notes.push(...(restore.notes ?? []))
      logger.info(`rewind phase 1 ok: ${segments.workspace.mode} restored ${restore.restored} file(s) from checkpoint ${record.id} (${record.provider})`)
      try {
        ctx.emit?.('checkpoint/restore', {
          checkpointId: record.id,
          workspaceKey: workspaceKeyOf(cwd),
          cwd,
          provider: record.provider,
          mode: segments.workspace.mode,
          restored: restore.restored,
          paths: Array.isArray(parsed.files) ? parsed.files : [],
        })
      } catch (emitError) {
        logger.warn(`checkpoint/restore listener threw: ${messageOf(emitError)}`)
      }
    }

    // 阶段 2：配置还原（settings 命名空间写回；失败不阻断会话回退，报告 partial）。
    if (targets.config) {
      try {
        const restored = await restoreConfig(record.config ?? {})
        segments.config = restored
        logger.info(`rewind phase 2 ok: config restored (${restored.durable ? 'persisted' : 'in-process only'}) from checkpoint ${record.id}`)
      } catch (error) {
        const message = messageOf(error)
        segments.config = { error: message }
        logger.error(`rewind phase 2 failed (checkpoint ${record.id}): ${message}`)
      }
    }

    // 阶段 3：会话回退（seed 重放新子会话；失败仅报告，原会话不受影响）。
    if (targets.session) {
      try {
        const child = await replaySession(session, record)
        segments.session = { childSessionId: child.id, seedLength: child.inheritedEventCount }
        injectReplayNotice(child, record, segments, guard)
        logger.info(`rewind phase 3 ok: replayed session ${child.id} from checkpoint ${record.id} (boundary ${record.sessionBoundary ?? 'none'})`)
      } catch (error) {
        const message = messageOf(error)
        segments.session = { error: message }
        logger.error(`rewind phase 3 failed (checkpoint ${record.id}): ${message}`)
      }
    }

    const workspaceFailed = segments.workspace === undefined && targets.workspace
    const configError = segments.config !== undefined && 'error' in segments.config ? segments.config.error : undefined
    const sessionError = segments.session?.error
    const configFailed = configError !== undefined
    const sessionFailed = sessionError !== undefined
    const outcome = workspaceFailed || configFailed || sessionFailed
      ? (workspaceFailed ? REWIND_OUTCOMES.FAILED : REWIND_OUTCOMES.PARTIAL)
      : REWIND_OUTCOMES.RESTORED
    appendEvent(session, SESSION_EVENTS.REWIND, {
      checkpointId: record.id, sessionId: session.id, outcome,
      target: parsed.kind === 'target' ? parsed.target : REWIND_TARGETS.ALL,
      workspace: segments.workspace !== undefined ? { restored: segments.workspace.restored, mode: segments.workspace.mode } : undefined,
      config: segments.config !== undefined
        ? ('error' in segments.config
          ? { durable: false, error: segments.config.error }
          : { durable: segments.config.durable })
        : undefined,
      session: segments.session !== undefined ? { childSessionId: segments.session.childSessionId, error: segments.session.error } : undefined,
      preCheckpointId: guard?.record?.id,
    })

    const resultLines = []
    if (segments.workspace !== undefined) {
      resultLines.push(`workspace: restored ${segments.workspace.restored} file(s) via ${segments.workspace.mode === WORKSPACE_RESTORE_MODES.RESET_HARD ? 'git reset --hard' : 'safe overwrite'} (provider ${record.provider})`)
    }
    if (segments.config !== undefined) {
      resultLines.push('error' in segments.config
        ? `config: restore failed (${segments.config.error})`
        : `config: ${segments.config.note}`)
    }
    if (segments.session !== undefined) {
      resultLines.push(segments.session.error !== undefined
        ? `session: replay failed (${segments.session.error}); your current session is intact`
        : `session: replayed as child session ${segments.session.childSessionId} (open it to continue from before the checkpoint turn; this session keeps its later history)`)
    }
    const errors = []
    if (configFailed) errors.push(`config restore failed: ${configError}`)
    if (sessionFailed) errors.push(`session replay failed: ${sessionError}`)
    if (errors.length > 0) {
      resultLines.push(`rewind: ${outcome === REWIND_OUTCOMES.FAILED ? 'failed' : 'completed with errors'} — ${errors.join('; ')}`)
    }
    resultLines.push(...notes)
    if (outcome === REWIND_OUTCOMES.FAILED || outcome === REWIND_OUTCOMES.PARTIAL) {
      return { kind: 'error', text: `rewind: ${resultLines.join('\n')}${guardLine}` }
    }
    return { kind: 'success', text: `rewind: ${resultLines.join('\n')}${guardLine}` }
  }

  /**
   * /checkpoint 命令处理器：手动检查点 / 列表 / 两两对比。
   * @param {import('@deepseek-ai/dsh-commands').CommandInvocation} invocation - 命令调用。
   * @returns {Promise<import('@deepseek-ai/dsh-commands').CommandResult>} 命令结果。
   */
  async function handleCheckpoint(invocation) {
    const session = invocation.agent?.session
    if (session === null || session === undefined) {
      return { kind: 'error', text: 'checkpoint: no active session' }
    }
    const parsed = parseCheckpointInput(invocation.rawInput)
    if (parsed.kind === 'invalid') {
      return { kind: 'error', text: `checkpoint: ${parsed.message}` }
    }
    if (parsed.kind === 'list' || parsed.kind === 'diff') {
      const cwd = session.header?.cwd
      if (typeof cwd !== 'string' || cwd.length === 0) {
        return { kind: 'error', text: 'checkpoint: session has no workspace cwd' }
      }
      try {
        await ops
        const mine = await mineFor(session, cwd)
        if (parsed.kind === 'list') {
          const newest = sortOldestFirst(mine).slice(-getLive().listLimit)
          return { kind: 'success', text: formatCheckpointList(newest, { now: Date.now(), total: mine.length, command: 'checkpoint' }) }
        }
        return handleDiff(mine, session, parsed.a, parsed.b, 'checkpoint')
      } catch (error) {
        const err = registryUnavailable(messageOf(error))
        logger.error(err.message)
        return { kind: 'error', text: `checkpoint: ${err.message}` }
      }
    }
    const result = await captureCheckpoint(session, {
      kind: CHECKPOINT_KINDS.MANUAL,
      triggerTool: MANUAL_TRIGGER,
      note: parsed.note,
    })
    if (result === undefined) {
      return { kind: 'error', text: 'checkpoint: session has no workspace or no turn/step history yet' }
    }
    if (result.deduped === true) {
      return { kind: 'success', text: dedupedCheckpointText(result.detail) }
    }
    if (result.failed !== undefined) {
      return { kind: 'error', text: `checkpoint: capture failed (${result.failed}) — no checkpoint was created` }
    }
    const record = result.record
    if (record === undefined) {
      return { kind: 'error', text: 'checkpoint: capture produced no record' }
    }
    return {
      kind: 'success',
      text: [
        `checkpoint: captured #${record.short} (id ${record.id})`,
        `kind: manual · provider: ${record.provider} · turn ${record.turn} step ${record.step}`,
        `session cursor: seq ${record.seq} · workspace tree: ${record.tree ?? 'n/a (copy)'}`,
        `config snapshot: ${Object.keys(record.config ?? {}).length} key(s)`,
        ...(record.note !== undefined ? [`note: ${record.note}`] : []),
        `restore with /rewind ${record.short} (all three states) or /rewind workspace|session|config ${record.short}`,
      ].join('\n'),
    }
  }

  /**
   * /rewind clear：删除本会话本工作区的全部检查点（记录 + provider 存储），
   * 经同一确认门（自定义问题与标签），绝不触碰工作区文件。
   * @param {import('./types.d.ts').CheckpointRecord[]} mine - 本会话记录。
   * @param {import('@deepseek-ai/dsh-session').Session} session - 会话。
   * @param {import('@deepseek-ai/dsh-agent').Agent} agent - 命令所属 agent（确认门路由与审计归属）。
   * @param {AbortSignal} signal - 取消信号。
   * @param {boolean} [all] - 是否跨全部会话清理。
   * @returns {Promise<import('@deepseek-ai/dsh-commands').CommandResult>} 命令结果。
   */
  async function handleClear(mine, session, agent, signal, all = false) {
    let targets = mine
    if (all) {
      const table = await getTablePromise()
      targets = [...table.entries()].map(([, record]) => record)
    }
    if (targets.length === 0) {
      return { kind: 'success', text: `rewind: no checkpoints to clear${all ? ' across all sessions' : ''}` }
    }
    const scopeDesc = all ? 'across ALL sessions and workspaces' : 'for this session and workspace'
    const verdict = await confirmRewind({
      ctx,
      confirmVia: getLive().confirmVia,
      summary: `${targets.length} checkpoint(s) ${scopeDesc} will be deleted (snapshot storage discarded; workspace files are NOT touched).`,
      question: `Delete all checkpoints ${all ? 'across ALL sessions' : 'for this session'}?`,
      approveLabel: 'Delete',
      approveDescription: 'Remove every checkpoint record and discard their snapshot storage.',
    }, agent, signal)
    if (!verdict.allowed) {
      appendEvent(session, SESSION_EVENTS.REWIND, {
        checkpointId: 'clear', sessionId: session.id, outcome: REWIND_OUTCOMES.DENIED, error: verdict.reason,
      })
      logger.info(`rewind clear denied (${verdict.channel}: ${verdict.reason})`)
      return { kind: 'error', text: `rewind: clear cancelled: ${verdict.reason}` }
    }
    const entries = targets.map(record => ({ key: record.id, value: record }))
    await removeRecords(entries, targets.map(record => record.id))
    appendEvent(session, SESSION_EVENTS.PRUNE, { ids: targets.map(record => record.id), reason: PRUNE_REASONS.CLEAR })
    logger.info(`rewind clear: removed ${targets.length} checkpoint(s)`)
    return { kind: 'success', text: `rewind: cleared ${targets.length} checkpoint(s) (snapshot storage discarded)` }
  }
}

export {
  // 复用/测试面：provider seam、纯函数与词汇。
  SnapshotProviderRegistry,
  makeGitProvider,
  makeCopyProvider,
  prunePlan,
  nearestCheckpointAtOrBefore,
  parseRewindInput,
  parseCheckpointInput,
  resolveRecordByPrefix,
  planShortNumbers,
  isShortNumber,
  isNumericAddress,
  parseShortNumber,
  addressOf,
  stepEndSeqOf,
  formatCheckpointList,
  formatCheckpointBriefList,
  formatCheckpointDiff,
  formatPreviewResult,
  formatRewindSummary,
  confirmRewind,
  makeEventGate,
  maybeAppendSessionEvent,
  resolveSnapshotDir,
  workspaceKeyOf,
  sessionBoundaryAt,
  replaySeedOf,
  sessionDelta,
  stableStringify,
  configLinesOf,
  unifiedDiffLines,
  diffLines,
  configDiff,
  checkpointsDomainSpec,
  checkpointsDomainSpecV1,
  checkpointsProjectionDefinition,
  checkpointSettingsNamespace,
  checkpointSettingsSchema,
  checkpointLegacySettingsSchema,
  validateCheckpointSettings,
  CheckpointPanelService,
}
export {
  isSqliteFamilyFile,
  checkGitRestoreGuard,
  assertExplicitHunkConfirmation,
  retryOnWindowsFileLock,
  UndoRedoChain,
} from './lib/restore-guard.mjs'
