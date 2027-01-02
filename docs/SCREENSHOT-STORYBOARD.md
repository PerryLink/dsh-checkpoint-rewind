# DSH Checkpoint Rewind — 实拍截图分镜脚本（Screenshot Storyboard）

> 仓库已包含既有实拍图与架构图（`docs/assets/dsh-checkpoint-rewind-hero-real.png`、`docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg`），本分镜保留全部既有资产不动，同时定义面向 DSH 0.4.x 的 3 镜标准复拍规格（`1440×900` PNG，落盘 `C:\dshcap\dsh-checkpoint-rewind\`）。

## 镜头规划

| 序号 | 输出文件名 | 展示场景 | 关键验证点 |
| --- | --- | --- | --- |
| 01 | `C:\dshcap\dsh-checkpoint-rewind\01-settings-timeline.png` | Web UI `Plugins → Checkpoints` 设置时间线 | 单调短号列表、来源标签（`manual`/`auto`/`guard`/`mutation`）、文件数与时间戳 |
| 02 | `C:\dshcap\dsh-checkpoint-rewind\02-pairwise-diff-selective.png` | 两两检查点双栏 diff 与逐文件勾选恢复视图 | `side-by-side` diff 高亮与 `--files` 选择性恢复按钮 |
| 03 | `C:\dshcap\dsh-checkpoint-rewind\03-rewind-preview-and-fork.png` | 会话内执行 `/rewind preview 1` 与确认回滚后输出 `rewind guard` 与新分叉子会话提示 | 只读影响清单、失败关闭确认门、守护检查点 ID 与原会话保留 |

## 资产保留规则

1. 既有 `docs/assets/` 下的实拍图与 SVG 全部保留不动，供 11 语 README 直接引用。
2. 复拍新图仅使用脱敏演示仓库，不暴露私有代码或敏感配置。
