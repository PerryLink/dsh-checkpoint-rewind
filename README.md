# dsh-checkpoint-rewind

[![npm](https://img.shields.io/npm/v/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![CI](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-checkpoint-rewind/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-checkpoint-rewind/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![dshfind](https://dshfind.com/api/badge/PerryLink/dsh-checkpoint-rewind?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-checkpoint-rewind?ref=badge)

**把「回到第 N 步」变成一条命令——工作区、配置、会话三态检查点，经确认后一次回滚。**
*Unified checkpoints for DeepSeek Harness: session, workspace, and config three-state snapshots with one-shot rollback via `/checkpoint`, `/rewind`, auto-interval snapshots, a Settings timeline with pairwise diffs, and official session-fork replay.*

<!-- automd:compat -->
DSH `>=0.4.0-rc.1 <0.5.0-0`（已对齐 `0.4.1-alpha.1` 与 PTC 默认模式）· Node `^24.22.3 || >=26.13.1` · Apache-2.0 · 最近核验 `dsh-v0.4.1-alpha.1`（2026-12-29）· 社区插件，与 DeepSeek 官方无关 · **简体中文** | [English](README-en.md) | [繁體中文](README-zh-TW.md) | [日本語](README-ja.md) | [한국어](README-ko.md) | [हिन्दी](README-hi.md) | [Español](README-es.md) | [Português](README-pt.md) | [Français](README-fr.md) | [Deutsch](README-de.md) | [Русский](README-ru.md)
<!-- /automd:compat -->

<!-- automd:npm-downloads -->
> npm 累计下载量：**26,510**（2026-08-14 至 2026-12-21，[官方 API 核验](https://api.npmjs.org/downloads/point/2026-08-14:2026-12-21/dsh-checkpoint-rewind)；npm 官方口径，含 CI/镜像/爬虫）
<!-- /automd:npm-downloads -->

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

![DeepSeek Harness Web UI 设置 -> 检查点时间线真实截图](docs/assets/dsh-checkpoint-rewind-hero-real.png)


### 装完后第一句试试

> 输入 `/checkpoint note "refactor baseline"` 打一个三态检查点，随后用 `/rewind list brief` 或 `/rewind preview 1` 预览回滚影响范围。

## 简介

`dsh-checkpoint-rewind` 为 DeepSeek Harness 提供**工作区、配置与会话三态统一检查点**。每次变更工具执行前自动捕获无副作用快照（优先使用 `git stash create` / `commit-tree`，非 git 目录自动降级为带硬链接复用的增量 `copy`）；执行 `/rewind` 时先通过确认门并自动创建守护检查点，再按序恢复文件、写回配置，并通过官方 `Session.readonlyView().fork` 原语分叉出新子会话——原会话历史完整保留。

## 快速上手

### 1. 安装插件

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

纯 ESM 发布，无构建步骤；内置 Web 设置页 `Checkpoints` 时间线面板。

### 2. 配置存储栈并挂载

检查点持久化依赖宿主的 `storageDomain` 服务（`web` profile 已默认组合；bare profile 可在 patch 中补齐）：

```yaml
- insert:
    - id: checkpoint-rewind
      name: dsh-checkpoint-rewind
      config:
        provider: auto
        confirmVia: auto
```

### 3. 捕获与预览回滚

```text
> /checkpoint note "refactor baseline"
> /rewind list brief
> /rewind preview 1
> /rewind 1
```


### 从 DSH Desktop 市场安装

所有 PerryLink 插件均可在 DSH Desktop 内置市场中浏览：**市场 → 来源 → 添加来源 → 粘贴** `https://perrylink-dsh-catalog.perrylink.workers.dev/catalog-source.json` **→ 选中**。安装仍需通过市场的 npm 身份校验与你的确认。

## 核心能力

- **三态统一快照**：每个检查点同时记录工作区状态（git tree SHA 或增量副本清单）、会话事件游标（`seq` + 轮次边界）与配置快照，并标记来源（`manual` / `auto` / `guard` / `mutation`）。
- **四类触发时机**：支持变更前自动捕获（`fs/write-intent`、`fs/edit-intent`、`tools/pre-execute`）、每步/定时间隔自动快照（`autoCheckpoint`）、手动 `/checkpoint` 或 `checkpoint` 工具，以及回滚前强制守护检查点。
- **单调会话短号**：每个检查点分配从 `1` 开始的每会话单调短号（如 `/rewind 3`），清理或修剪绝不复用编号，避免与 UUID 前缀冲突。
- **Fork 化会话回退**：调用官方 `Session.readonlyView().fork` 从检查点边界分叉新子会话，原会话记录零破坏。
- **Settings 时间线与逐文件恢复**：在 Web UI **Plugins → Checkpoints** 标签页提供两两检查点逐行/双栏 diff 与逐文件勾选恢复（对应 `/rewind … --files`）。

## 工作原理

![dsh-checkpoint-rewind 架构流图：变更前触发、git/copy 双 provider、确认门、守护检查点与三态恢复](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. 监听器以 `prepend` 直通方式在变更前与步骤边界捕获快照，经 `ProviderRegistry` 路由至无副作用 git 对象或增量硬链接副本，元数据持久化到 `checkpoints` 存储域。
2. `/rewind preview <target>` 只读计算受影响文件与新增文件清单，不触发确认门也不写入磁盘。
3. `/rewind [workspace|session|config|all] <target>` 通过 `userQuestions` / `approval` 失败关闭确认门后，先生成守护检查点，再依次恢复工作区、配置并 fork 会话。完整契约见 [ARCHITECTURE.md](ARCHITECTURE.md)。

## 命令、工具与界面

| 入口 | 类型 | 用途 |
|---|---|---|
| `/checkpoint [note <text>\|list\|diff <a> <b>]` | 斜杠命令 | 手动创建带备注的三态检查点，或查看列表与差异 |
| `/rewind [workspace\|session\|config\|all] <target>` | 斜杠命令 | 经确认后按短号、id 前缀、`step <N>` 或 `latest` 回滚；支持 `--files` 逐文件恢复 |
| `/rewind list [brief]` / `preview <target>` / `diff <a> <b>` / `clear [--all]` | 斜杠命令 | 查看短号列表、只读影响预览、两两 diff 或清理检查点记录 |
| `checkpoint` | 模型工具 | 供 Agent 在高风险改动前主动捕获带备注的手动检查点 |
| `Plugins → Checkpoints` | Web 设置面板 | 可视化时间线、两两 diff（`pairwise` / `side-by-side`）与逐文件选择恢复 |

## 配置

下表列出最常用的 8 项核心配置；全部 20 项完整参数与默认值见 [docs/configuration.md](docs/configuration.md)。

| 键 | 默认值 | 说明 |
|---|---|---|
| `enabled` | `true` | 总开关；为 `false` 时完全移除命令、监听器与 provider |
| `provider` | `'auto'` | 快照 provider：`auto`（有 git 则 git，否则 copy）· `git` · `copy` |
| `maxSnapshots` | `50` | 每个会话保留的检查点数（最旧优先清理） |
| `maxSnapshotBytes` | `536870912`（512 MiB） | 全局增量字节软配额（每个存活会话的最新一条总是保留） |
| `confirmVia` | `'auto'` | 确认通道：`auto`（优先 `userQuestions`）· `userQuestions` · `approval` |
| `preRewindCheckpoint` | `'warn'` | 恢复前的守护检查点策略：`warn` · `require` · `off` |
| `workspaceRestore` | `'restore'` | 工作区回滚：`restore`（安全覆盖）· `reset-hard`（需显式开启） |
| `autoCheckpoint.enabled` | `true` | `step/start` 上的自动间隔快照开关 |

## 安全边界、权限与已知限制

- **零网络、失败关闭确认**：声明 `network:none`、`workspace:read/write`、`git:read/write`、`snapshot-storage:write`、`session-log:read`、`settings:write`。若确认通道不可用或用户拒绝，直接中止且不触碰任何文件。详情见 [PRIVACY.md](PRIVACY.md) 与 [SECURITY.md](SECURITY.md)。
- **默认不删除新文件**：默认 `workspaceRestore: 'restore'` 仅覆盖检查点内文件，保留检查点之后新建的文件；绝不自动修改 git `HEAD`、暂存区或 reflog。
- **Git GC 生命周期**：git provider 生成未引用快照对象，受宿主 `git gc`（默认 `gc.pruneExpire` 为 2 周）约束；恢复前会执行 `git cat-file -e` 预检，对象已清理时显式报错。
- **选择性恢复约束**：`--files` 仅在 `selectiveRestore: true` 且 `workspaceRestore: 'restore'` 时可用，不兼容 `reset-hard`。

## 兼容性

- **DeepSeek Harness**：`>=0.4.0-rc.1 <0.5.0-0`（适配官方 `Session.readonlyView().fork` 与 `checkpoints` 会话投影）。
- **Node.js**：`^24.22.3 || >=26.13.1`。
- **Cordis / Schemastery**：`@deepseek-ai/cordis ^4.0.5-alpha.1 || ~4.2.0-alpha.4`、`@deepseek-ai/schemastery ^3.18.5-alpha.1 || ~3.20.0-alpha.4`。
- **纯 ESM**：支持 Linux、macOS 与 Windows，零原生依赖。

## 扩展与进阶

- **实时配置热读**：修改 `gitBin`、`snapshotDir`、`excludeGlobs`、`verifyByHash` 后无需重启即可在下次快照生效。
- **撤销一次回滚**：每次经批准的 `/rewind` 都会先落盘一条 `guard` 检查点并打印 `rewind guard: <id>`，运行 `/rewind <guard-id>` 即可无缝撤销回滚。
- **端到端集成测试**：仓库自带 `npm run test:integration`（`test/integration/rewind-headless.mjs`），覆盖 git 与 copy 两种 provider 的完整多轮修改与回滚断言。

## FAQ

**这会取代日常的 `git commit` 吗？**
不会。`dsh-checkpoint-rewind` 面向单次 Agent 会话内的细粒度试错与回滚，使用未引用 git 对象或增量副本，绝不污染提交历史；长期版本管理仍应使用常规 `git commit`。

**为什么默认不执行 `git reset --hard`？**
默认安全模式（`restore`）只覆盖检查点追踪的文件，保留后续新建文件和暂存区，防止误操作导致不可逆数据丢失。如需强制清理新建文件，可显式配置 `workspaceRestore: 'reset-hard'`。

**能回滚到单个回合中间的某一步吗？**
文件恢复精确到单步（`/rewind step <N>` 匹配 `<= N` 的最近快照）；会话重放则按 DeepSeek Harness 的回合边界原语 fork 生成新子会话。

## 生态与互操作

- 搭配 **[dsh-doublecheck](https://github.com/PerryLink/dsh-doublecheck)**：交付门禁亮红灯需要返工时，可用 `/rewind` 快速回退到改动前的基线检查点。
- 搭配 **[dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules)**：规则拦截与自动快照互补，为高风险终端和写文件操作提供双保险。
- 完整 99 个 PerryLink DSH 插件清单见 [docs/family.md](docs/family.md)。

## 开发与许可证

```sh
npm test
npm run check
```

变更记录见 [CHANGELOG.md](CHANGELOG.md)，架构说明见 [ARCHITECTURE.md](ARCHITECTURE.md)，第三方许可声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本项目采用 [Apache-2.0](LICENSE) 许可证开源。

<!-- automd:footer -->
<!-- /automd:footer -->
