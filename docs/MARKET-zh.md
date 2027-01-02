# DSH Checkpoint Rewind（市场详情）

把「回到第 N 步」变成一条命令（npm 包名 `dsh-checkpoint-rewind`）：面向 DeepSeek Harness 的**工作区、配置、会话三态统一检查点与一键回滚插件**。变更工具执行前自动捕获无副作用快照（优先 `git stash create` / `commit-tree`，非 git 目录自动降级为硬链接复用增量 `copy`），经确认后生成守护检查点，一次恢复文件与配置并通过官方 `Session.readonlyView().fork` 分叉出新子会话，原会话历史完整保留。

## 核心能力

- **三态统一快照**：同步记录工作区状态、会话事件游标（`seq` + 轮次边界）与配置快照，并标记来源（`manual` / `auto` / `guard` / `mutation`）。
- **单调短号与只读预览**：每个检查点分配永不复用的单调短号（如 `/rewind 3`），支持 `/rewind preview <target>` 只读计算影响文件清单。
- **Web 设置时间线与逐文件恢复**：在 `Plugins → Checkpoints` 面板提供两两检查点逐行/双栏 diff 与 `--files` 逐文件勾选恢复。
- **可撤销的回滚**：每次经批准的 `/rewind` 都会先落盘一条 `guard` 检查点，支持 `/rewind <guard-id>` 无缝撤销。

## 安全边界与运行前提

- **零网络、失败关闭确认**：声明 `network:none`，若确认通道不可用或用户拒绝，直接中止且不触碰任何文件（详见 [PRIVACY.md](../PRIVACY.md) 与 [SECURITY.md](../SECURITY.md)）。
- **默认安全覆盖**：默认 `workspaceRestore: 'restore'` 仅覆盖检查点内文件，保留检查点之后新建的文件，绝不自动改写 git `HEAD`、暂存区或 reflog。
- **兼容与运行**：纯 ESM 零原生依赖，适配 DSH `>=0.4.0-rc.1 <0.5.0-0`（已对齐 `0.4.1-alpha.1` 默认 PTC 模式）、Node `^24.22.3 || >=26.13.1`（Apache-2.0）。

## 快速安装

```bash
dsh plugin --profile web add dsh-checkpoint-rewind
```
