# DSH Checkpoint Rewind (Marketplace Detail)

Turn “back to step N” into one command (npm package `dsh-checkpoint-rewind`): unified **workspace, config, and session three-state checkpoints** for DeepSeek Harness. Captures side-effect-free snapshots before mutating tools run (preferring `git stash create` / `commit-tree`, falling back to hardlink-deduped incremental `copy` outside git), creates a guard checkpoint on `/rewind`, restores files and config after fail-closed approval, and forks a clean child session via `Session.readonlyView().fork` without touching original session history.

## Key Capabilities

- **Three-State Unified Snapshots**: Records workspace state, session cursor (`seq` + turn boundary), and config snapshot tagged by origin (`manual` / `auto` / `guard` / `mutation`).
- **Monotonic Short IDs & Read-Only Preview**: Assigns never-reused per-session short IDs (`/rewind 3`) and supports `/rewind preview <target>` with zero disk writes.
- **Settings Timeline & Selective Restore**: Built-in `Plugins → Checkpoints` panel with pairwise / side-by-side diffs and per-file selective restore (`--files`).
- **Undoable Rewinds**: Every approved `/rewind` first writes a `guard` checkpoint so you can undo the rewind cleanly via `/rewind <guard-id>`.

## Security Boundaries & Runtime

- **Zero Network, Fail-Closed Confirmation**: Declares `network:none`; aborts without touching files if confirmation is unavailable or denied (see [PRIVACY.md](../PRIVACY.md) and [SECURITY.md](../SECURITY.md)).
- **Non-Destructive Default**: Default `workspaceRestore: 'restore'` preserves files created after the checkpoint and never alters git `HEAD`, staging index, or reflog.
- **Compatibility**: Pure ESM with zero native dependencies; supports DSH `>=0.4.0-rc.1 <0.5.0-0` (aligned with `0.4.1-alpha.1` default PTC mode) and Node `^24.22.3 || >=26.13.1` (Apache-2.0).

## Quick Install

```bash
dsh plugin --profile web add dsh-checkpoint-rewind
```
