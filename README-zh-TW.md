# dsh-checkpoint-rewind

> 面向 DSH（DeepSeek CLI / DeepSeek Host）的統一狀態檢查點與安全回溯外掛——一次快照同步保護工作區檔案、設定檔與會話游標，支援 fail-closed 確認閘門、回溯前自動保護點與選擇性檔案還原。

[简体中文](README.md) · [English](README-en.md) · **繁體中文** · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

![dsh-checkpoint-rewind 介面預覽](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## 簡介

`dsh-checkpoint-rewind`（v0.6.53）將工作區檔案、DSH 設定與會話訊息游標（`seq` 與輪次邊界）統一封裝為可編號、可預覽、可對比、可還原的檢查點。外掛以純 ESM 實作、零原生相依、完全離線運作（`network:none`），與 DSH `>=0.4.0-rc.1 <0.5.0-0`（已對齊 `0.4.1-alpha.1` 與預設 PTC）深度整合。

## 快速上手

```bash
dsh plugin --profile web add dsh-checkpoint-rewind
```

安裝完成後，在對話中輸入 `/checkpoint` 建立第一個檢查點，或輸入 `/rewind list` 查看目前會話的短編號時間軸，再以 `/rewind 3` 安全回到指定節點。

## 核心能力

- **三態統一快照**：單次檢查點同步記錄工作區（優先使用 `git stash create` / `commit-tree`，非 Git 目錄自動降級為硬連結去重的 `copy` 提供者）、設定狀態與會話游標（`seq` 與輪次邊界）。
- **單調遞增短編號**：每個會話維護獨立短編號（例如 `/rewind 3`），便於快速定位與口述回溯。
- **Fail-Closed 確認閘門**：執行破壞性工作區或設定還原前，必須經由 `userQuestions` 或 `approval` 明確確認；未獲核准一律中止，不靜默覆寫。
- **回溯前自動保護點**：啟用 `preRewindCheckpoint` 時，回溯前會先建立 `guard` 檢查點，隨時可用 `/rewind <guard-id>` 撤銷剛才的回溯。
- **官方會話分叉重播**：透過官方 `Session.readonlyView().fork` 安全分叉歷史對話，避免直接竄改既有訊息紀錄。
- **Web 設定時間軸與差異檢視**：在 `Plugins → Checkpoints` 頁面提供時間軸瀏覽、兩兩比對與並排 diff，並支援 `--files` 選擇性檔案還原。

## 工作原理

![dsh-checkpoint-rewind 工作流程](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. 呼叫 `/checkpoint` 或觸發自動檢查點時，依 `provider` 策略擷取工作區快照，同步封存目前設定快照與會話游標位置。
2. 快照資料受 `maxSnapshots` 與 `maxSnapshotBytes` 上限約束，超額時依 LRU/容量規則自動清理舊節點。
3. 執行 `/rewind` 前先計算影響範圍，視 `confirmVia` 彈出確認閘門；核准後依 `preRewindCheckpoint` 建立 `guard` 檢查點，再執行工作區、設定或會話分叉還原。

## 命令、工具與界面

- `/checkpoint [note <text>|list|diff <a> <b>]`：建立帶備註的檢查點、列出清單或比對任意兩個檢查點差異。
- `/rewind [workspace|session|config|all] <target>`：依指定維度或全部維度回溯至目標檢查點，支援 `--files` 僅還原特定檔案。
- `/rewind list [brief]`：檢視目前會話的檢查點時間軸。
- `/rewind preview <target>`：預覽回溯將變更的檔案與設定差異，不修改磁碟。
- `/rewind diff <a> <b>`：對比兩個檢查點的檔案差異。
- `/rewind clear [--all]`：清理目前會話或全部會話的檢查點快取。
- **代理工具 `checkpoint`**：供模型在執行大型重構前自動建立保護節點或查詢檢查點狀態。
- **Web UI**：在 DSH Web 端 `Plugins → Checkpoints` 檢視時間軸、兩兩/並排差異與觸發選擇性還原。

## 設定

| 設定鍵 | 說明 |
| --- | --- |
| `enabled` | 啟用或停用檢查點與回溯外掛。 |
| `provider` | 工作區快照後端（自動偵測 Git `stash create`/`commit-tree`，或使用硬連結去重 `copy`）。 |
| `maxSnapshots` | 單一會話保留的最大檢查點數量上限。 |
| `maxSnapshotBytes` | 快照儲存空間總位元組上限，避免磁碟膨脹。 |
| `confirmVia` | 回溯確認管道（如 `userQuestions` 或 `approval`），預設採 fail-closed 策略。 |
| `preRewindCheckpoint` | 回溯前是否自動建立 `guard` 保護點，以便一鍵反悔。 |
| `workspaceRestore` | 控制工作區還原模式與未追蹤檔案處理邊界。 |
| `autoCheckpoint.enabled` | 是否在關鍵操作前自動建立檢查點。 |

詳細設定說明請參閱 `docs/MARKET-zh.md` 與 `docs/MARKET-en.md`。

## 安全邊界、權限與已知限制

- **零網路權限（`network:none`）**：所有快照與差異計算完全在本機執行，不向任何外部服務上傳程式碼或設定。
- **Fail-Closed 預設**：確認介面不可用或使用者拒絕時，嚴格中止寫入，不降級為無確認覆寫。
- **已知限制**：超大二進位檔案或超過 `maxSnapshotBytes` 的目錄會被略過或觸發容量保護；非 Git 目錄在跨檔案系統時無法使用硬連結，將退回完整複製。

## 兼容性

- **DSH 主機版本**：`>=0.4.0-rc.1 <0.5.0-0`（已驗證對齊 `0.4.1-alpha.1` 與預設 PTC）。
- **Node.js 版本**：`^24.22.3 || >=26.13.1`。
- **相依與架構**：純 ESM、零原生編譯相依，跨 Windows / macOS / Linux 一致運作。

## 擴展與進階

- 可搭配工作流程腳本在批次編輯前先執行 `/checkpoint note "before-refactor"`，失敗時直接 `/rewind <id>`。
- 透過 `--files` 旗標僅取回單一檔案或子目錄版本，而不回滾整個專案樹。
- 若誤回溯，立即執行 `/rewind <guard-id>` 即可還原回溯前一刻的完整狀態。

## FAQ

**Q：沒有初始化 Git 倉庫也能用嗎？**  
A：可以。外掛會自動切換至硬連結去重的 `copy` 提供者，照常建立工作區快照與差異比對。

**Q：回溯後發現還原過頭怎麼辦？**  
A：只要保留 `preRewindCheckpoint` 開啟，每次回溯前都會自動產生 `guard` 檢查點，執行 `/rewind <guard-id>` 即可撤銷。

## 生態與互操作

`dsh-checkpoint-rewind` 屬於 PerryLink DSH 插件生態的狀態安全基礎元件，可與程式碼審查、批次重構與工作區自動化插件無縫協作，在任何高風險修改前提供統一的保護與撤銷能力。

## 開發與許可證

- 本機驗證：`pnpm run check`（含產物校驗 `verify-artifacts.mjs`、單元測試與 11 語 README 同步檢查）。
- 授權條款：**Apache-2.0**（詳見 `LICENSE`）。
