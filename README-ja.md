# dsh-checkpoint-rewind

> DSH（DeepSeek CLI / DeepSeek Host）向けの統合チェックポイント＆安全リワインドプラグイン。ワークスペースファイル・設定・セッションカーソルを1つのスナップショットで保護し、fail-closed 確認ゲート・リワインド前ガード・選択的ファイル復元を提供します。

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · **日本語** · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

![dsh-checkpoint-rewind プレビュー](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## 概要

`dsh-checkpoint-rewind`（v0.6.53）は、ワークスペースのファイル状態、DSH 設定、セッションのメッセージカーソル（`seq` およびターン境界）を単一のチェックポイントとして管理するプラグインです。純粋な ESM・ネイティブ依存ゼロ・完全オフライン（`network:none`）で動作し、DSH `>=0.4.0-rc.1 <0.5.0-0`（`0.4.1-alpha.1` およびデフォルト PTC 対応）と緊密に連携します。

## クイックスタート

```bash
dsh plugin --profile web add dsh-checkpoint-rewind
```

インストール後、チャットで `/checkpoint` を実行して最初のスナップショットを作成し、`/rewind list` でセッション内の短縮 ID タイムラインを確認して `/rewind 3` のように安全に巻き戻せます。

## 主な機能

- **3 状態統合スナップショット**：ワークスペース（Git 環境では `git stash create` / `commit-tree`、非 Git 環境ではハードリンク重複排除 `copy`）、設定、セッションカーソル（`seq` とターン境界）を同時に記録します。
- **セッション単位の単調増加短縮 ID**：`/rewind 3` のように短い番号で直感的に対象を指定できます。
- **Fail-Closed 確認ゲート**：ワークスペースや設定を変更する前に `userQuestions` または `approval` で明示的な確認を必須とし、未承認時は一切書き換えません。
- **リワインド前の自動 `guard` チェックポイント**：`preRewindCheckpoint` が有効な場合、巻き戻し直前の状態を `guard` として自動保存し、`/rewind <guard-id>` でいつでも取り消せます。
- **公式セッションフォーク再生**：公式 API の `Session.readonlyView().fork` を用いて安全に会話履歴を分岐再生します。
- **Web 設定タイムライン＆差分ビュー**：`Plugins → Checkpoints` でタイムライン一覧、2 点間/並列 diff、および `--files` による選択的復元を利用できます。

## 動作の仕組み

![dsh-checkpoint-rewind ワークフロー](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. `/checkpoint` の実行または自動トリガー時に、`provider` に従ってワークスペースを取得し、設定スナップショットとセッションカーソルを同時に保存します。
2. スナップショットは `maxSnapshots` と `maxSnapshotBytes` の上限内で管理され、容量超過時は古い履歴を安全に整理します。
3. `/rewind` 実行時は変更範囲を算出し、`confirmVia` で確認を取得したうえで、`preRewindCheckpoint` による `guard` 保存後に復元を実行します。

## コマンド・ツール・UI

- `/checkpoint [note <text>|list|diff <a> <b>]`：メモ付きチェックポイントの作成、一覧表示、2 点間の差分表示。
- `/rewind [workspace|session|config|all] <target>`：指定スコープまたは全スコープを対象チェックポイントへ復元（`--files` による部分復元対応）。
- `/rewind list [brief]`：現在のセッションのチェックポイントタイムラインを表示。
- `/rewind preview <target>`：ディスクを変更せずに復元時の差分を事前確認。
- `/rewind diff <a> <b>`：任意の 2 つのチェックポイント間のファイル差分を表示。
- `/rewind clear [--all]`：現在または全セッションのチェックポイントを消去。
- **エージェントツール `checkpoint`**：大規模な変更前にモデルからチェックポイント作成・照会を実行可能。
- **Web UI**：`Plugins → Checkpoints` 画面でタイムライン・並列 diff・選択復元を操作。

## 設定

| 設定キー | 説明 |
| --- | --- |
| `enabled` | プラグインの有効／無効を切り替えます。 |
| `provider` | ワークスペーススナップショット方式（Git `stash create`/`commit-tree` またはハードリンク重複排除 `copy`）。 |
| `maxSnapshots` | 1 セッションあたり保持する最大チェックポイント数。 |
| `maxSnapshotBytes` | スナップショット保存領域の合計バイト上限。 |
| `confirmVia` | 復元前の確認チャネル（`userQuestions` / `approval`）。fail-closed で動作します。 |
| `preRewindCheckpoint` | リワインド実行前に `guard` チェックポイントを自動作成するかどうか。 |
| `workspaceRestore` | ワークスペース復元モードおよび未追跡ファイルの扱い。 |
| `autoCheckpoint.enabled` | 重要な操作の前に自動でチェックポイントを作成するかどうか。 |

詳細は `docs/MARKET-zh.md` および `docs/MARKET-en.md` を参照してください。

## セキュリティ境界・権限・既知の制限

- **ネットワーク権限ゼロ（`network:none`）**：すべてのスナップショットと差分計算はローカルで完結し、外部送信は一切行いません。
- **Fail-Closed 原則**：確認 UI が利用できない場合や拒否された場合は必ず中断し、無確認で上書きしません。
- **既知の制限**：`maxSnapshotBytes` を超える巨大ファイルやディレクトリは保護制限の対象となります。異なるファイルシステム間ではハードリンクが使えないため通常コピーへフォールバックします。

## 互換性

- **DSH ホスト**：`>=0.4.0-rc.1 <0.5.0-0`（`0.4.1-alpha.1` およびデフォルト PTC で検証済み）。
- **Node.js**：`^24.22.3 || >=26.13.1`。
- **依存関係**：純粋 ESM・ネイティブ依存なし（Windows / macOS / Linux 対応）。

## 拡張と応用

- 大規模リファクタリング前に `/checkpoint note "before-refactor"` を打っておくことで、失敗時に `/rewind <id>` で即座に復旧できます。
- `--files` オプションで特定ファイルのみを取り出し、他の作業を維持したまま部分復元できます。
- 誤って巻き戻した場合も `/rewind <guard-id>` で直前の状態へ戻せます。

## FAQ

**Q：Git リポジトリでないフォルダでも使えますか？**  
A：はい。自動的にハードリンク重複排除 `copy` プロバイダーへ切り替わり、同様にスナップショットと差分比較を行えます。

**Q：巻き戻し自体を取り消したい場合は？**  
A：`preRewindCheckpoint` が有効なら直前に `guard` チェックポイントが自動生成されるため、`/rewind <guard-id>` で元に戻せます。

## エコシステムと相互運用

`dsh-checkpoint-rewind` は PerryLink DSH プラグイン群の状態保護基盤として、自動レビューや一括編集プラグインと連携し、高リスク変更に対する共通の安全網を提供します。

## 開発とライセンス

- ローカル検証：`pnpm run check`（`verify-artifacts.mjs`、テスト、11 言語 README 同期チェック）。
- ライセンス：**Apache-2.0**（詳細は `LICENSE` を参照）。
