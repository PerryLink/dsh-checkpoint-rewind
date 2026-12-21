# `dsh-checkpoint-rewind` 完整配置参考

本页列出 `dsh-checkpoint-rewind` 的全部 20 个配置项。主 [README.md](../README.md) 仅保留最常用的 8 项核心配置。

> Provider 选项（`gitBin`、`snapshotDir`、`excludeGlobs`、`verifyByHash`）在使用时从实时配置读取，修改 `cordis.yml` 后无需重启即生效。

| 键 | 默认值 | 说明 |
|---|---|---|
| `enabled` | `true` | 总开关；为 `false` 时完全移除命令、监听器与 provider |
| `provider` | `'auto'` | 快照 provider：`auto`（有 git 则 git，否则 copy）· `git` · `copy` |
| `gitBin` | `'git'` | Git 可执行文件路径 |
| `snapshotDir` | `$DSH_HOME/dsh-checkpoint-rewind` | copy provider 快照根目录（未设置 `$DSH_HOME` 时回退 `~/.dsh/dsh-checkpoint-rewind`） |
| `maxSnapshots` | `50` | 每个会话保留的检查点数（最旧优先清理） |
| `maxSnapshotBytes` | `536870912`（512 MiB） | 全局增量字节软配额（每个存活会话的最新一条总是保留） |
| `pruneOnTurnEnd` | `true` | 轮次结束时执行配额清理 |
| `mutationTools` | `['bash','write','edit','str_replace_editor','pwsh','terminal_send']` | 在 `tools/pre-execute` 上视为变更型的工具名列表 |
| `excludeGlobs` | `['node_modules','.git','.dsh','dist','build']` | copy provider 跳过的 glob 模式 |
| `confirmVia` | `'auto'` | 确认通道：`auto`（优先 `userQuestions`）· `userQuestions` · `approval` |
| `listLimit` | `10` | 无参 `/rewind` 显示的检查点条数 |
| `preRewindCheckpoint` | `'warn'` | 恢复前的守护检查点策略：`warn` · `require` · `off` |
| `verifyByHash` | `false` | copy provider 的内容哈希比对与恢复校验 |
| `autoCheckpoint.enabled` | `true` | `step/start` 上的自动间隔快照开关 |
| `autoCheckpoint.intervalMinutes` | `0` | 自动快照间隔（分钟）；`0` 表示每步捕获 |
| `workspaceRestore` | `'restore'` | 工作区回滚模式：`restore`（安全覆盖）· `reset-hard`（需显式开启） |
| `diffRenderer` | `'pairwise'` | 设置页差异渲染器：`pairwise`（行级文本）· `side-by-side`（逐文件双栏） |
| `selectiveRestore` | `true` | 逐文件选择性恢复（`/rewind … --files`）及面板逐文件复选框 |
| `promptSection` | `true` | 注入一句角色陈述式提示词段落 |
| `checkpointTool` | `true` | 注册 `checkpoint` 模型工具 |
