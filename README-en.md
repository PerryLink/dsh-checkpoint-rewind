# dsh-checkpoint-rewind

[![npm](https://img.shields.io/npm/v/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![CI](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-checkpoint-rewind/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-checkpoint-rewind/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![dshfind](https://dshfind.com/api/badge/PerryLink/dsh-checkpoint-rewind?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-checkpoint-rewind?ref=badge)

**Turn “back to step N” into one command — three-state workspace, config, and session checkpoints, rolled back in one approved transaction.**
*Unified checkpoints for DeepSeek Harness: session, workspace, and config three-state snapshots with one-shot rollback via `/checkpoint`, `/rewind`, auto-interval snapshots, a Settings timeline with pairwise diffs, and official session-fork replay.*

<!-- automd:compat -->
DSH `>=0.4.0-rc.1 <0.5.0-0` (verified `v0.4.0-rc.1`) · Node `>=24.9.0 <25 || >=26.13.1` · Apache-2.0 · Community plugin, unaffiliated with DeepSeek · [简体中文](README.md) | **English** | [繁體中文](README-zh-TW.md) | [日本語](README-ja.md) | [한국어](README-ko.md) | [हिन्दी](README-hi.md) | [Español](README-es.md) | [Português](README-pt.md) | [Français](README-fr.md) | [Deutsch](README-de.md) | [Русский](README-ru.md)
<!-- /automd:compat -->

<!-- automd:npm-downloads -->
> npm total downloads: **26,510** (2026-08-14 to 2026-12-21, [official API](https://api.npmjs.org/downloads/point/2026-08-14:2026-12-21/dsh-checkpoint-rewind); raw npm count incl. CI/mirrors/bots)
<!-- /automd:npm-downloads -->

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

![Real screenshot of DeepSeek Harness Web UI Settings -> Checkpoints timeline](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## Overview

`dsh-checkpoint-rewind` captures **three-state unified checkpoints**—workspace files, plugin configuration, and session cursor—for DeepSeek Harness. Before mutating tools run, it takes side-effect-free snapshots (preferring `git stash create` / `commit-tree`, falling back to hardlink-deduped incremental `copy` outside git). On `/rewind`, it passes a fail-closed confirmation gate, captures a guard checkpoint, restores files and config, and forks a new child session via `Session.readonlyView().fork`—leaving the original session history untouched.

## Quick Start

### 1. Install the plugin

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

Pure ESM with zero build step; includes the Web UI **Settings → Checkpoints** timeline tab.

### 2. Mount in your profile

Checkpoint persistence relies on the host `storageDomain` service (already composed in the `web` profile):

```yaml
- insert:
    - id: checkpoint-rewind
      name: dsh-checkpoint-rewind
      config:
        provider: auto
        confirmVia: auto
```

### 3. Capture and preview a rollback

```text
> /checkpoint note "refactor baseline"
> /rewind list brief
> /rewind preview 1
> /rewind 1
```

## Core Capabilities

- **Three-State Unified Snapshots**: Records workspace state (git tree SHA or copy manifest), session cursor (`seq` + turn boundary), and config snapshot, tagged by source (`manual`, `auto`, `guard`, `mutation`).
- **Four Capture Triggers**: Pre-mutation listeners (`fs/write-intent`, `fs/edit-intent`, `tools/pre-execute`), automatic step/interval snapshots (`autoCheckpoint`), manual `/checkpoint` or `checkpoint` tool, and mandatory pre-rewind guard checkpoints.
- **Monotonic Per-Session Short Numbers**: Every checkpoint receives a monotonic per-session integer (`#1`, `#2`, …) that is never reused after pruning or `/rewind clear`, eliminating ambiguity with UUID prefixes.
- **Forked Session Rewind**: Uses `Session.readonlyView().fork` to replay up to the checkpoint boundary into a new child session while keeping the original session intact.
- **Settings Timeline & Selective Restore**: Web UI **Plugins → Checkpoints** tab renders pairwise or side-by-side diffs with per-file checkboxes (mirroring `/rewind … --files`).

## How It Works

![dsh-checkpoint-rewind architecture: pre-mutation triggers, git/copy providers, confirmation gate, guard checkpoint, and three-state restore](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. Prepend pass-through listeners capture workspace snapshots via `ProviderRegistry` (unreferenced git objects or incremental hardlink copies) and persist metadata in the `checkpoints` storage domain.
2. `/rewind preview <target>` computes affected and post-checkpoint files read-only without prompting or modifying disk.
3. `/rewind [workspace|session|config|all] <target>` enforces a fail-closed confirmation gate (`userQuestions` or `approval`), writes a guard checkpoint, restores files and config, and forks the session. See [ARCHITECTURE.md](ARCHITECTURE.md) for full contracts.

## Commands, Tools & UI

| Surface | Kind | Purpose |
|---|---|---|
| `/checkpoint [note <text>\|list\|diff <a> <b>]` | Slash command | Create a manual three-state checkpoint with an optional note, list, or diff |
| `/rewind [workspace\|session\|config\|all] <target>` | Slash command | Approved rollback by short number, id prefix, `step <N>`, or `latest` (supports `--files`) |
| `/rewind list [brief]` / `preview <target>` / `diff <a> <b>` / `clear [--all]` | Slash command | Inspect short numbers, read-only impact preview, pairwise diffs, or clear records |
| `checkpoint` | Model tool | Allow the agent to capture a labeled checkpoint before risky changes |
| `Plugins → Checkpoints` | Web Settings tab | Visual timeline, `pairwise` / `side-by-side` diffs, and per-file selective restore |

## Configuration

The table below covers the 8 most common settings. See [docs/configuration.md](docs/configuration.md) for all 20 keys and defaults.

| Key | Default | Description |
|---|---|---|
| `enabled` | `true` | Master toggle; `false` removes commands, listeners, and providers |
| `provider` | `'auto'` | Snapshot backend: `auto` (git when available, else copy), `git`, or `copy` |
| `maxSnapshots` | `50` | Maximum checkpoints retained per session (oldest pruned first) |
| `maxSnapshotBytes` | `536870912` (512 MiB) | Global incremental byte soft quota (latest per live session always kept) |
| `confirmVia` | `'auto'` | Confirmation channel: `auto` (`userQuestions` first), `userQuestions`, or `approval` |
| `preRewindCheckpoint` | `'warn'` | Guard checkpoint policy before restoring: `warn`, `require`, or `off` |
| `workspaceRestore` | `'restore'` | Workspace restore mode: `restore` (safe overwrite) or `reset-hard` (opt-in) |
| `autoCheckpoint.enabled` | `true` | Automatic interval snapshots on `step/start` |

## Security Boundaries, Permissions & Known Limitations

- **Zero Network, Fail-Closed Confirmation**: Declares `network:none`, `workspace:read/write`, `git:read/write`, `snapshot-storage:write`, `session-log:read`, and `settings:write`. If confirmation is unavailable or declined, nothing is touched. See [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).
- **Non-Destructive Default**: `workspaceRestore: 'restore'` overwrites only tracked snapshot paths, preserves files created after the checkpoint, and never touches `HEAD`, the git index, or reflog.
- **Git GC Window**: Unreferenced git snapshot objects are subject to host `git gc` (`gc.pruneExpire`, default 2 weeks). Restore probes `git cat-file -e` first and fails loudly if pruned.
- **Selective Restore Scope**: `--files` requires `selectiveRestore: true` and `workspaceRestore: 'restore'` (incompatible with `reset-hard`).

## Compatibility

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0` (official `Session.readonlyView().fork` and `checkpoints` projection).
- **Node.js**: `>=24.9.0 <25 || >=26.13.1`.
- **Cordis / Schemastery**: `@deepseek-ai/cordis ^4.0.5-alpha.1 || ~4.2.0-alpha.4`, `@deepseek-ai/schemastery ^3.18.5-alpha.1 || ~3.20.0-alpha.4`.
- **Pure ESM**: Runs on Linux, macOS, and Windows with zero native dependencies.

## Extensions & Advanced Usage

- **Live Provider Options**: Changes to `gitBin`, `snapshotDir`, `excludeGlobs`, and `verifyByHash` are read live on use without restarting the profile.
- **Undo Any Rewind**: Every approved `/rewind` records a pre-rewind guard checkpoint (`rewind guard: <id>`); run `/rewind <guard-id>` to revert the rollback.
- **Headless Integration Suite**: Run `npm run test:integration` (`test/integration/rewind-headless.mjs`) to verify both git and copy providers end to end.

## FAQ

**Does this replace `git commit`?**
No. `dsh-checkpoint-rewind` is a fine-grained session safety net using unreferenced git objects or incremental copies without touching commit history; keep using regular git commits for long-term history.

**Why isn't `git reset --hard` the default?**
Safe overwrite (`restore`) protects files created after the checkpoint as well as your git index and reflog. Opt into `workspaceRestore: 'reset-hard'` only if you explicitly want post-checkpoint files removed.

**Can I rewind to a mid-turn step?**
File restore is step-granular (`/rewind step <N>` selects the latest snapshot `<= N`), while session replay forks at the turn boundary supported by DeepSeek Harness.

## Ecosystem & Interoperability

- Pair with **[dsh-doublecheck](https://github.com/PerryLink/dsh-doublecheck)** to jump back to a clean baseline checkpoint whenever a delivery gate flags rework.
- Pair with **[dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules)** to combine command/file policy gating with instant rollback protection.
- See [docs/family.md](docs/family.md) for the full 99-plugin PerryLink DSH catalog.

## Development & License

```sh
npm test
npm run check
```

See [CHANGELOG.md](CHANGELOG.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Licensed under [Apache-2.0](LICENSE).

<!-- automd:footer -->
<!-- /automd:footer -->
