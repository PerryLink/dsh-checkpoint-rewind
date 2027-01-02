# Changelog

## [Unreleased]

## [0.6.54] - 2027-01-02

- Docs: standardize the 11-language READMEs, market docs, and documentation gate.
- Release: patch version bump.

## [0.6.53] - 2026-12-27

- Compatibility: support DeepSeek Harness `0.4.0-rc.1` and Node `>=24.9.0 <25 || >=26.13.1`.

## [0.6.52] - 2026-12-26

- feat(rewind): emit checkpoint/restore event on workspace restore and add .gitattributes

## [0.6.51] - 2026-12-24

- Compatibility: align with DeepSeek Harness 0.4.0-alpha.1 (`dsh-v0.4.0-alpha.1`); refresh devDependencies/toolchain pins, append-only peer/engines clauses, and the five-language README verification stamps.

## [0.6.50] - 2026-12-23

- Maintenance release: sync the latest repository state, metadata and documentation.

## [0.6.49] - 2026-12-21

- Maintenance release: sync the latest repository state, metadata and documentation.

## [0.6.48] - 2026-12-20

- Add v2 modules, tests and main-entry wiring.


## [0.6.47] - 2026-12-18

- **修复发布锁文件**：同步 `package-lock.json` 至 DSH `0.3.0-rc.4` 依赖（含 `@deepseek-ai/cordis` 4.2.1 等）；上一版本 `0.6.46` 的发布工作流因 `npm ci` 锁文件与 `package.json` 不一致而失败、未发布 npm；本版为修正后的补发版本。

## [0.6.46] - 2026-12-18

- Compatibility: verify against DeepSeek Harness 0.3.0-rc.4 and refresh the README verification stamps; devDependencies/toolchain pins are aligned to 0.3.0-rc.4 (engines.dsh/peers only append >=0.3.0-0 <0.4.0-0 where the previous range did not already admit it).

## [0.6.45] - 2026-12-15

### Fixed

- Security, correctness, documentation, and DSH 0.3.x compatibility fixes from the 2026-12-14 audit; peer dependencies aligned to the 0.3 line.

### Fixed

- Docs: refresh the verified-host row in all five READMEs to `dsh-v0.3.0-rc.1` (2026-12-12) and update the stated npm pin to `0.3.0-rc.1` to match `package.json`. No code/API change.

## [0.6.44] - 2026-12-13

### Changed

- **Real screenshot hero.** The five READMEs now show `docs/assets/dsh-checkpoint-rewind-hero-real.png` — a real 1440×900 screenshot of the Settings → Checkpoints timeline captured in the DeepSeek Harness `dsh-v0.3.0-rc.1` Web UI (2026-12-13) with four real checkpoints (three manual, one auto) from a throwaway git workspace. `capture.json`/`screenshots.json` switch to `"real": true` and record the capture command, selectors and assertions; the previous dual-theme webp banners remain archived in `docs/assets/` as illustrative mockups. No code/API change.

## [0.6.43] - 2026-12-13

### Changed

- Image assets are now labelled as **Illustrative mockup** (frames rendered from real command output, not screenshots): README captions/alt text were corrected, and `capture.json`/`screenshots.json` record the illustrative flag. No code/API change.

## [0.6.42] - 2026-12-13

### Changed

- README language filenames switched from `README.<lang>.md` to `README-<lang>.md` so the npm package page selects `README.md` (npm takes the alphabetically last `README*` file). Five-language switch links, `package.json#files`, and packaging checks were updated accordingly. No code/API change.

## [0.6.41] - 2026-12-12

- Compatibility: verify against DeepSeek Harness 0.3.0-rc.1 and refresh the five-language README verification stamps; declared ranges are aligned to 0.3.0-rc.1 (engines.dsh/peers only gain >=0.3.0-0 <0.4.0-0 where the previous range did not already admit it).

## [0.6.40] - 2026-12-12

- Compatibility: verify against DeepSeek Harness 0.3.0-alpha.1 and refresh the five-language README verification stamps; declared ranges are aligned to 0.3.0-alpha.1 (engines.dsh/peers only gain >=0.3.0-0 <0.4.0-0 where the previous range did not already admit it).

## [0.6.39] - 2026-12-05

- Compatibility: declare DeepSeek Harness 0.2.3-alpha.4 support (>=0.2.3-0 <0.3.0-0 in engines.dsh and every @deepseek-ai/dsh-* peer range) and refresh README verification stamps.

### Changed

- **Migrate the runtime to the 0.2.3-alpha.4 Session API.** The removed default `SessionStore` export, `new SessionStore(new Context())` probe, `ctx.sessions.fork`, and `ctx.sessions.create` are gone. The ignorable-envelope probe now builds a detached `ArraySessionData` + `Session.fromData` session; session replay forks through `Session.readonlyView().fork(childId, { at })` (async, explicit child id, explicit boundary, `parentSession` kept) and falls back to `ctx.sessionData.create` with `isSeeded: true` for checkpoints without a closed boundary. Both paths publish through `prepare` → `data.flush()` → `enter` → `announce` inside a plugin-owned effect, so unload closes the data and detaches the child; the child id keeps the legacy `session-<n>` shape.
- Add `@deepseek-ai/dsh-session-store` and `@deepseek-ai/dsh-session-data` as peer + dev dependencies; the `SessionEventMap` declaration merge now targets `@deepseek-ai/dsh-session/types` (the module that owns the interface on this line; augmenting the package root would no longer reach `SessionEventType`).
- Test harness and composition: live test sessions use the persisted `ctx.sessionData` provider (fork sources must be service-backed), composition rows move to `dsh-session-store` + `dsh-session-data-persisted` + `dsh-session-projection` + `dsh-tool-registry-native`, and `cordis-plugin-loader`/`cordis-plugin-include` move to the 1.2.0-alpha.3 line used by the 0.2.3-alpha.4 host.

## [0.6.38] - 2026-11-22

### Changed

- Marketplace display metadata: icon, localized title/description, author.

## [0.6.37] - 2026-11-22

- Fix: register the checkpoints settings page into `settings.section` instead of the removed `settings.plugins.tab` slot, so the panel mounts on 0.2.3-alpha.1 while keeping the bundle on earlier lines.
- Compatibility: declare DeepSeek Harness 0.2.3-alpha.1 support (>=0.2.3-0 <0.3.0-0 in engines.dsh and every @deepseek-ai/dsh-* peer range) and refresh README verification stamps.

## [0.6.36] - 2026-11-18

### Changed

- **Align the dependency pins and declared host range with the 0.2.2-rc.4 line.** @deepseek-ai/dsh-* devDependencies move to 0.2.2-rc.4 (npm next), every @deepseek-ai/dsh-* peer range gains the append-only `>=0.2.2-0 <0.3.0` clause, and engines.dsh gains the same clause. No runtime behaviour changed.
- Gates: `check`, `typecheck:ci`, `test`, `test:integration`, `coverage`, `lint`, `check:readmes`, `verify:self-contained`, `check:lockfile`, `verify:artifacts` and `prepack` all exit 0 (Node 24.22.1). `pnpm-lock.yaml` was regenerated with `pnpm install --lockfile-only`, which also appended `0.2.2-rc.4` to the `minimumReleaseAgeExclude` list in `pnpm-workspace.yaml`. `@perrylink/dsh-plugin-doctor@0.4.4 --only R,K`: 14 pass, 4 warn, 0 fail.

## [0.6.34] - 2026-10-24

### Fixed

- **Ignore dependabot's `zod` bump until the host packages move past 4.4.3.** The npm-minor-patch group pulled `zod@4.6.7`; with the host's `4.4.3` still present, the two `ZodType` identities made `tsc` fail with TS2589/TS2322 in `index.mjs` and `lib/domain.mjs`. The runtime dependency is already pinned to `4.4.3`; the dependabot ignore keeps the grouped PR from re-proposing it.

## [0.6.33] - 2026-10-19

### Fixed

- **All-digit checkpoint id prefixes are addressable again.** `/rewind` lists `#<8-char id prefix>`; a prefix that happens to be all digits (e.g. `#43333482`) was parsed as a short number and rejected when no short matched. Numeric input now matches a short first, then falls back to the id-prefix branch when the input is at least 6 characters.

## [0.6.32] - 2026-10-19

### Fixed

- Restore the CI type gate for the 0.6.31 workspace-baseline change: the copy/git provider contexts now declare `forceCapture`, and `latestWorkspaceRecordFor` declares its `snapshotDir` parameter. No runtime behavior change.

## [0.6.31] - 2026-10-19

### Fixed

- **A new session no longer starts with a full copy-provider workspace copy (issue #35).** When the session has no checkpoint of its own, the dedup baseline now falls back to the most recent checkpoint for the same workspace and the same `snapshotDir`, so the copy provider can reuse unchanged files incrementally. A cross-session baseline is still forced to write a record (no dedup skip), and a baseline from a different snapshot directory is ignored.

## [0.6.30] - 2026-10-19

### Fixed

- **Snapshot commits no longer require a global git identity (issue #33).** `GIT_SPAWN_ENV` now supplies a fixed `dsh-checkpoint <checkpoint@dsh.local>` author/committer, so `git stash create` / `commit-tree` work on a clean machine with no `user.name`/`user.email`; the snapshots remain plugin-owned objects, not the user's commits.

## [0.6.29] - 2026-10-18

### Changed

- Add a 1280×720 hero and a 960×540, 4-second terminal GIF rendered from the build output; `screenshots.json` and `capture.json` describe it.

## [0.6.28] - 2026-10-18

### Fixed

- **Capture has a bounded budget (default 120 s, issue #36).** `captureCheckpoint` races `provider.snapshot` against `captureTimeoutMs`, aborts the provider signal on timeout, returns a structured failure, and never leaves the command blocked for the whole copy. `captureTimeoutMs` is validated and exposed in settings.

## [0.6.27] - 2026-10-18

### Fixed

- **A first copy snapshot that would exceed `maxSnapshotBytes` is refused before it commits.** The copy provider counts the bytes it is about to materialize and throws with the exact size; the `.tmp` directory is never renamed into a checkpoint. This turns the old "copy 27 GB then prune it" path into a bounded failure (issue #35).

## [0.6.26] - 2026-10-18

### Fixed

- **Snapshot commits are pinned under `refs/dsh-checkpoints/<sha>` (issue #24).** `git stash create` / `commit-tree` produce unreferenced commits, so `git gc --prune` could make `/rewind` fail later with an unrestorable object. `snapshot()` now creates a ref and `discard()` removes only that ref; the commit follows normal gc afterwards. `update-ref` is in the provider verb whitelist.

## [0.6.25] - 2026-10-17

### Fixed

- **A hung `userQuestions` confirmation no longer blocks `/rewind` forever (issue #29).** The ask races a bounded timeout (default 60 s); timeout fails closed and leaves the checkpoint intact. The timeout is test-overridable and covered by a 20 ms regression.
- Compatibility: `engines.dsh` -> `>=0.2.1-0 <0.3.0`; devDependencies to `0.2.1-rc.2`; add `@deepseek-ai/dsh-working-directory`.

All notable changes to dsh-checkpoint-rewind are documented here. The
format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
this project versions with [SemVer](https://semver.org/).

## [Unreleased]

### Added

- **Bounded session short numbers: `/rewind 3` now means the checkpoint numbered 3.** Checkpoint
  ids are 36-char UUIDs, so a digits-only address used to fall into the id-prefix matcher: with the
  default `maxSnapshots: 50` a `/rewind 3` hit "not found" about 96% of the time, and whenever some
  UUID did start with `3` it silently resolved to that *wrong* checkpoint. Every capture now stores
  a `short` number on the record, allocated from a per-session counter (scope = `sessionId`) that is
  **monotonic and never reused**: quota pruning and `/rewind clear` / `clear --all` delete records
  without freeing a number, because the counter lives in the `checkpoints` domain's global slot
  (records are authoritative, the slot is the never-reset watermark). The slot needed no domain
  version bump — `descriptorOf` now reports `hasGlobal`, and both storage backends read a medium with
  no global as "never written", so existing v1/v2 media open unchanged. On a host whose
  storage-domain predates the slot the plugin degrades to "highest stored number + 1" and warns
  loudly once. Digits-only input is never prefix-matched, so a number either hits exactly or fails
  loudly.
- `/rewind list brief` — one line per checkpoint, newest first, led by its number for phones and
  bridges (e.g. `#12 · [auto] · turn 3 step 2 · 8 files · 900 B · 2 min ago`).
- Records written before this change (no number field) are numbered in creation order the first time
  the session is listed, previewed or rewound, and the assignment is persisted; new checkpoints
  continue after it. Id-prefix addressing keeps working for them.

### Changed

- The detailed `/rewind list` output keeps its exact per-checkpoint format (8-char id first, same
  fields in the same order) and gains one footer line pointing at `list brief`; capture results,
  the confirm summary, `diff` headers and the guard line now show the short number alongside the id.
- `checkpointRecordSchema` (domain v2) gains optional `short`; the v1 compatibility superset accepts
  it too, so old and new records keep sharing one medium.


## [0.6.24] - 2026-10-10

### Changed

- The README now carries the terminal demo and an animated version of it: the same
  real run, shown assembling line by line. The static image stays as the primary
  one, because a crawler or an assistant can read a PNG and cannot read a GIF.

  Both frames are that plugin's own output — the card is generated by running its
  code over its own fixture, not drawn by hand.


## [0.6.23] - 2026-10-05

### Changed

- Raise the declared host floor to `0.1.6`, which is the line this package actually runs on. The peer band previously admitted `0.1.2-rc.1`, `0.1.5-alpha.1` and `0.1.5-rc.2`, but those lines are **incompatible at the host protocol level**, so the claim was false — and it was not merely theoretical: the Compat matrix failed on every pre-`0.1.6` leg while passing every leg from `0.1.6-alpha.2` on.
  
  Root cause, measured rather than inferred:
  
  - On `@deepseek-ai/dsh@0.1.2-rc.1` this package cannot activate: `typert-loader: ... invocation parameter codec is not backed by a zod v4 schema` → `plugin tree failed to load: 1 entry did not activate`. The same tarball loads on `0.1.6-alpha.2`.
  - The host source confirms the protocol changed between those lines: the `is not backed by a zod v4 schema` validator exists at `dsh-v0.1.2-rc.1`, `dsh-v0.1.5-alpha.1` and `dsh-v0.1.5-rc.2`, and is gone from `dsh-v0.1.6-alpha.2` onward.
  - Those lines are also **unreproducible from their own metadata**: `dsh@0.1.2-rc.1` declares `^0.1.2-rc.1` for its own sub-packages, so a fresh install drifts to newer sub-package code (measured: `dsh-app-boot` now demands a Cordis HMR service the old host does not provide).
  
  No plugin-side change can fix this. Narrowing the band corrects the declaration instead of continuing to advertise unsupported hosts. The Compat matrix drops the removed lines rather than testing hosts we do not claim.


## [0.6.22] - 2026-10-05

### Changed

- Correct the release date in the previous section, which was stamped with the literal string `undefined` by the release stamper. No content or behaviour change; the version is bumped only because npm will not republish an existing version.


## [Unreleased]

## [0.6.21] - 2026-10-05

undefined

## [0.6.20] - 2026-10-05

Adds the versioned five-language **interoperability declaration** to the READMEs: the plugin records, against DSH `0.2.0-rc.2`, every injection point it owns and why none of them collide with another plugin — no tool-name, service-key, slot, HTTP-route, patch-layer or global-mutation overlap, and, for each ordering-sensitive event it listens on, that the listener delegates through `next()` so a shared waterfall chain is never short-circuited. Verified by `dsh-plugin-doctor` K10-K14 (checkset `R0-R8+K1-K14+D0-D3,D9+CC1-CC5/3`). Documentation only; no behaviour change.

## [0.6.19] - 2026-10-04


### Changed

- Host pins move to `0.2.1-alpha.1`; re-verified against that host line. Every `@deepseek-ai/dsh-*` dev/test dependency now pins `0.2.1-alpha.1`, the `dshWorkshop.compatibility.dshVersions` timeline appends `0.2.1-alpha.1`, and the compatibility baseline in every README records the `dsh-v0.2.1-alpha.1` host. The declared host ranges (`engines.dsh` and the `peerDependencies` union) gain the `|| >=0.2.0-0 <0.3.0 || >=0.2.1-0 <0.3.0` clauses: the previous upper bound was `<0.2.0`, which under semver rejects every 0.2.x host, so the probe host itself was not installable. Nothing was narrowed — the `0.1.x` clauses are unchanged, in place and in order.

## [0.6.18] - 2026-09-25

### Changed

- Host pins move to `0.1.7-rc.2`; re-verified against that host line. Every `@deepseek-ai/dsh-*` dev/test dependency now pins `0.1.7-rc.2`, the `dshWorkshop.compatibility.dshVersions` timeline appends `0.1.7-rc.2`, and the compatibility baseline in every README records the `dsh-v0.1.7-rc.2` host. The declared host ranges (`engines.dsh` and the `peerDependencies` union) are deliberately **unchanged** — they already admit `0.1.7-rc.2`, and a range is what the manifest accepts, not what has been tested.

## [0.6.17] - 2026-09-24
### Changed

- Move the `@deepseek-ai/dsh-*` host pins to the published `0.1.7-rc.1` line and re-verify this plugin against that host line.
- `dshWorkshop.compatibility.dshVersions` records `0.1.7-rc.1`; the five-language README compatibility rows name `dsh-v0.1.7-rc.1`.

## [0.6.16] - 2026-09-23

### Changed

- The 21 `@deepseek-ai/dsh-*` dev/test pins move from `0.1.7-alpha.1` to `0.1.7-alpha.2`, so the suite executes the alpha.2 host packages instead of the alpha.1 ones it was still testing against. `pnpm-lock.yaml` carries zero `0.1.7-alpha.1` occurrences, and `pnpm-workspace.yaml` records the alpha.2 pins in `minimumReleaseAgeExclude`.
- Every declared host range gains the trailing clause `|| >=0.1.7-0 <0.2.0` on all 12 sites (`engines.dsh` plus 11 `peerDependencies`, including the three optional client peers). This is a correctness fix, not a tightening: under semver's prerelease rule a comparator set whose only prerelease comparators sit on earlier version tuples cannot admit a later alpha, so the previous band excluded `0.1.7-alpha.2`, the very host this release targets. The three existing segments are kept in place and order, nothing was narrowed, and the five READMEs that quote the range verbatim in their Harness row are updated in the same pass.
- `dshWorkshop.compatibility.dshVersions` records `0.1.7-alpha.2` alongside the older lines it already carried.
- `@deepseek-ai/cordis` moves to `^4.0.4` in `peerDependencies` and `devDependencies`, because every alpha.2 host package declares `~4.0.4`. Declaration alignment only: the published 4.0.3 and 4.0.4 tarballs carry the same 32 files with identical content in 31 of them, `package.json` being the only difference.
- `AGENTS.md`'s command block again names the pins the repository actually installs (`@deepseek-ai/dsh-*` at `0.1.7-alpha.2`, cordis `^4.0.4`, schemastery `^3.18.4`).
- The monthly Compat workflow smoke-tests `0.1.7-alpha.2` in place of `0.1.7-alpha.1`; `0.1.5-rc.2` and `0.1.6-alpha.2` stay in the matrix, so both settings generations remain exercised.

### Fixed

- The settings-schema assertion that the host treats `volatile` fields as references went red on the pin bump and was fixed without touching the assertion. `test/settings-schema.test.mjs` asserts the 0.1.7-alpha.1+ settings contract — the `Config` schema is callable and a `volatile` field resolves to a Volatile reference (`typeof value.enabled.get === 'function'`) — and it failed with `actual 'undefined'` because this repository's own `@deepseek-ai/schemastery` still resolved to 3.18.2, which has neither `.volatile()` nor Volatile references, while the alpha.2 host line declares `~3.18.4` (the npm lockfile had resolved the same `^3.18.2` range to 3.18.3, which is why the assertion is legitimate and only the resolved copy was stale). Converged on a single copy: an explicit floor `overrides: '@deepseek-ai/schemastery': 3.18.4` in `pnpm-workspace.yaml`, plus the caret `^3.18.2` to `^3.18.4` in `peerDependencies` and `devDependencies`, so exactly one schemastery copy (3.18.4) resolves. No assertion was deleted, skipped or weakened.

## [0.6.15] - 2026-09-22

### Changed

- **Adapted to DeepSeek Harness `dsh-v0.1.7-alpha.1`.** The host deleted the whole `@deepseek-ai/dsh-settings-file` package and inverted the `ctx.settings` contract: there is no plugin namespace-registration surface any more (`installSection` / `register` / `SettingsProvider` / `settings/updated` / `SettingsScope` are all gone), and `@deepseek-ai/dsh-settings` now ships `SettingsForms`, which projects each Loader entry's `runtime.Config` into the Settings form and persists edits on the profile patch. The plugin's configuration surface was migrated accordingly:
  - The exported `Config` schema is now the single source of truth and is shared with the Settings form (`lib/settings-schema.mjs`), replacing the previous "two isomorphic schemas kept in sync" arrangement. Every user-configurable field is marked `volatile()`, which is what makes it editable without remounting the plugin; the host commits edits into the `Volatile` references in place.
  - Reads go through `getLive()` / `resolveConfig()`, which unwrap `Volatile` references (detected with cosmokit's shared `Symbol.for('cosmokit.volatile.write')` protocol) and re-validate only when a reference's snapshot identity actually changed. On hosts without volatile support the same code path reads the plain snapshot as before.
  - `lib/settings-schema.mjs` now also marks `volatile()` with `.extra('volatile', true)` when the resolved schemastery predates the `.volatile()` method (3.18.2), so the module still imports on the older lines instead of throwing at import time.
  - `/rewind config <id>` writes back through `SettingsForms.replace(entryId, section)` on the new host (`persisted in the profile patch`) and keeps the namespace-scope write-back on hosts that still expose `settings.register`. When neither surface exists the existing in-process fallback still reports itself as non-durable rather than pretending to succeed.
  - Config bounds moved into the schema (`min`/`max`/`step(1)`), so the host rejects out-of-range and non-integer values **before** persisting them; `validateCheckpointSettings` stays as the pure cross-field validator called from `resolveConfig`. The host cookbook's `schema.check()` does not exist in the schemastery version this host ships (3.18.3), so no `.check()` was introduced.
- **Typert strict codecs collapsed to a single face.** `TypertCodec` no longer has a `schema` field — the runtime validator only accepts `create()` and throws `… has no create() factory` without it. The seven descriptors in `client/index.js` and `lib/wire.mjs`'s `strictCodec()` now carry only `create` (the `schema` property was dead code on the new host, not a second contract).
- **Message sources use a producer-owned `kind`.** The host removed the `kind: 'plugin'` catch-all from `MessageSourceMap` and the session-format v3→v4 row admission rejects `kind === 'plugin'` outright. The rewind notice injected into a replayed child session now declares `kind: 'dsh-checkpoint-rewind'` through a `MessageSourceMap` declaration merge in `types.d.ts`, with `{ form: 'notice', summary: 'rewind' }` in place of the undeclared `rewind-notice` form (the shape the host's own `tool-jobs` plugin uses).
- Dev/test dependencies now pin the `@deepseek-ai/dsh-*` alpha line (`0.1.7-alpha.1`) instead of `0.1.5-rc.2`, together with `@deepseek-ai/cordis@^4.0.3` (the first cordis that exports `Volatile`), `@deepseek-ai/cordis-plugin-include@^1.0.8` and `@deepseek-ai/cordis-plugin-loader@^1.0.4`. The tree resolves `@deepseek-ai/schemastery@3.18.3` (the first version with `volatile()`) and `@deepseek-ai/cosmokit@1.8.4` (the first with `Volatile`/`isVolatile`). `@deepseek-ai/dsh-code-runtime` was dropped from `devDependencies`: it existed only to satisfy a peer of `dsh-tools@0.1.5-rc.2`, and on the alpha line that peer moved to `@deepseek-ai/dsh-ptc-runtime`; the newly required peers `dsh-ptc-runtime`, `dsh-sandbox`, `dsh-sandbox-policy` and `dsh-workspace` were added instead. No peer range for consumers was tightened: `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0 || >=0.1.6-0 <0.2.0` already admits every line named above.
- `dshWorkshop.compatibility.dshVersions` records `0.1.7-alpha.1`, and the monthly Compat workflow matrix now smoke-tests `0.1.5-rc.2`, `0.1.6-alpha.2` and `0.1.7-alpha.1` (both settings generations stay covered).

### Fixed

- The real-Loader composition probe (`scripts/loader-runner.mjs`) again fails for the *right* reason on a rejected config. `dsh-v0.1.7-alpha.1`'s loader awaits its entry tasks with `Promise.allSettled` and therefore no longer rethrows a failed row (`Fiber.await()` still throws, `Tree.await()` no longer does), so an invalid plugin config left the composition "successfully" running with the row silently unmounted. The runner now finds the failed entry's fiber and rethrows its recorded error, keeping the invalid-config and default-export regression cases meaningful. The plugin's own behavior is unchanged: an illegal config still fails loudly while its fiber is being resolved.

## [0.6.13] - 2026-09-19

### Added

- `pnpm run check:lockfile` (`scripts/check-lockfile-drift.mjs`) fails fast when `package.json` and `pnpm-lock.yaml` disagree; the probe is read-only and the documented checks chain runs it alongside the other gates.

### Changed

- The release workflow now publishes through **npm trusted publishing** (OIDC) instead of the long-lived `NPM_TOKEN` secret: `setup-node` no longer sets `registry-url` (its empty `_authToken` line made the registry answer 404 on PUT), npm is upgraded to >= 11.5.1 before publishing, and the "NPM_TOKEN is not set -> skip" guard is gone so a missing publisher cannot turn a release into a silent no-op.
## [0.6.12] - 2026-09-18

### Changed

- **Fork-based session replay.** `/rewind …` with a session target now creates the replayed child session through the official `SessionStore.fork(source, boundary)` primitive whenever the checkpoint carries a turn boundary (previously the plugin hand-rolled a seeded `sessions.create()` call). The replayed child is now a real fork child: the host sets `isSeeded`, `inheritedEventCount`, `cwd` and `parentSession` itself, and the child's persistence shape is the fork shape instead of the hand-seeded shape. This is a one-time, read-compatible change: already-persisted replayed children (created by the previous hand-seeded path) keep loading normally — nothing needs migration, and the source session is untouched either way.
- Adapt the `checkpoint-rewind` settings namespace schema from zod to Schemastery (the host calls registered settings schemas as functions, and zod v4 instances are not callable — mounting the plugin alongside the Settings page crashed with `TypeError: schema is not a function`). Settings-page behavior is unchanged.
- Extend the `@deepseek-ai/dsh-*` peer ranges with the `>=0.1.6-0 <0.2.0` tuple clause and declare `manifestVersion: 1` plus the `engines.dsh` range — adaptation to DeepSeek Harness `dsh-v0.1.6-alpha.2`.

### Fixed

- The copy provider's `verifyByHash` resolver was consulted as a truthy value instead of being called at two gates: the hardlink-reuse decision (which silently disabled hardlink reuse for every default-config snapshot) and the preview unchanged-file judgment (which could count unchanged files as changed when hashing was off). Both gates now call the resolver; default-config snapshots reclaim hardlink reuse and preview counts are accurate.

## [0.6.11] - 2026-09-12

### Changed

- Rename the four translated READMEs to `README-<lang>.md`. npm selects the package-page readme as the first markdown file matching its `{README,README.*}` glob (`@npmcli/package-json`, publish path), and that glob order puts `README.<lang>.md` ahead of `README.md` — so npm was serving the Simplified-Chinese file for this package too (measured on 15/15 sampled packages of the family). The new names sit outside the glob, so the English source is served again. No content changed apart from the language-switcher link each translation holds to its siblings, and the repo readme gate still passes. Takes effect with the next release; an already-published version cannot gain a corrected readme retroactively.

- The release workflow now creates the GitHub Release itself, with the body taken from this version's CHANGELOG section. Until now a `v*` tag published to npm and stopped there, so every Release page had to be created by hand afterwards.
- Pin the `@deepseek-ai/dsh-*` dev/test dependencies to the published `0.1.5-rc.2` line and record `0.1.5-rc.2` in `dshWorkshop.compatibility.dshVersions`; the monthly Compat workflow now runs against `0.1.5-rc.2`. The peer range `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0` is unchanged, so no supported host line is dropped.

## [0.6.10] - 2026-09-10



### Changed

- Pin the `@deepseek-ai/dsh-*` dev/test dependencies to the published `0.1.5-rc.1` line and record `0.1.5-rc.1` in `dshWorkshop.compatibility.dshVersions`; the monthly Compat workflow now runs against `0.1.5-rc.1`. The peer range `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0` is unchanged, so no supported host line is dropped.

### Docs

- Refresh the five-language README compatibility baseline to `dsh-v0.1.5-rc.1` (verified 2026-09-10).

## [0.6.9] - 2026-09-09

### Changed

- Align the `@deepseek-ai/dsh-*` peer ranges to `>=0.1.2-rc.1 <0.2.0 || >=0.1.5-alpha.1 <0.2.0` and pin the dev/test dependencies to the published `0.1.5-alpha.1` line: adaptation to DeepSeek Harness `dsh-v0.1.5-alpha.1` (session format V3, `ctx.agent` removal, `Inbox` type-only interface); runtime behavior is unchanged for every supported host line.
- Record `0.1.5-alpha.1` in `dshWorkshop.compatibility.dshVersions`.

### Docs

- Refresh the five-language README compatibility baseline to `dsh-v0.1.5-alpha.1` (verified 2026-09-09).

## [0.6.8] - 2026-09-08

### Docs

- Repair GBK mojibake in the package.json description: the em dash was corrupted to the U+9225 U+003F marker pair; the description is restored to the clean pre-corruption text; no behavior change.


## [0.6.7] - 2026-09-07

### Docs

- Fix the DSH plugin badge URL: shields.io rejects the four-segment static badge form with "404 badge not found"; the label now uses the documented double-dash form (`dsh--plugin`), rendering identically; no behavior change.


## [0.6.6] - 2026-09-07

### Fixed

- Align the `@deepseek-ai/dsh-*` peer ranges to `>=0.1.2-rc.1 <0.2.0`: the older `>=0.1.0-rc.8 <0.2.0` band resolved to only the `0.1.0-rc.8` prerelease under registry-driven resolution and broke fresh tarball installs; no behavior change.

### Docs

- Refresh the five-language README support-version wording: the verified GitHub tag `dsh-v0.1.3-alpha.1` now leads the compatibility claim, while npm `0.1.2-rc.1` stays the published dependency-pin line (peers `>=0.1.2-rc.1 <0.2.0`); no behavior change.


## [0.6.5] - 2026-09-04

### Changed

- Align the devDependency pins to the published dsh `0.1.2-rc.1` line, bump the `dshWorkshop` compatibility list and the compat CI harness probes, and re-verify the adaptation claims; no behavior change.

## [0.6.4] - 2026-09-02

### Docs

- Sync the five-language READMEs to the 0.1.2-alpha.5 facts; no behavior change.

## [0.6.3] - 2026-09-02

### Changed

- Align the devDependency pins to the published dsh 0.1.2-alpha.5 line and re-verify the adaptation claims; no behavior change.

## [0.6.2] - 2026-09-01

- Drop the removed @deepseek-ai/dsh-client-runtime peer/inject entries and align devDeps pins to the published 0.1.2-alpha.2 line; no behavior change.
- Align devDeps pins to the published 0.1.2-alpha.3 line, widen the `dsh-commands`/`dsh-settings`/`dsh-system-prompt` peers to `>=0.1.0-rc.8 <0.2.0`, and align `cordis`/`schemastery` to `^4.0.2`/`^3.18.2`. The `test:integration` answerer now rides the `user-questions/request` waterfall (the rc-line `registerProvider` API is gone on the alpha line); the adaptive checkpoint gate stays closed on `0.1.2-alpha.3` (`Session.append` still cannot stamp the `ignorable` marker).
### Merged (from origin, previously unreleased in the changelog)

- fix(prune): scope newest-record exemption to live sessions and support `/rewind clear --all` (#11)
- fix(providers): consume liveConfig for snapshotDir, excludeGlobs, and verifyByHash (#12)
- feat(doctor): probe object existence and mark unrestorable checkpoints (#15; the doctor pass is defined and tested but not yet wired into the restore path)

## [0.6.1] - 2026-08-27

### Fixed

- Declare the web-client inject packages (`@deepseek-ai/dsh-client-connection`,
  `@deepseek-ai/dsh-client-locale`, `@deepseek-ai/dsh-client-runtime`,
  `@deepseek-ai/dsh-client-ui-settings`) as optional peerDependencies so the
  bundle composition is explicit and standalone installs stay clean.

## [0.6.0] - 2026-08-26

### Added

- Per-file side-by-side diff renderer seam. The Settings-page pairwise diff is extracted into a pluggable renderer contract (`lib/render.mjs`: diff data → render input, zero-dependency pure functions) with two built-in renderers — `pairwise` (the existing line-level text view, default) and `side-by-side` (per-file two-column rows + config add/remove line pairing). The client resolves the renderer from the new `diffRenderer` config (`pairwise` default; `side-by-side` opt-in) and falls back to `pairwise` for unknown ids, so the existing view can never regress.
- Selective file restore. `/rewind workspace <id> --files <a,b,…>` (and the bare `<id> --files …` form) restores only the selected files through the existing approval-gated restore transaction — never a new approval-bypass path. Unknown paths fail closed; the filter is incompatible with `workspaceRestore: reset-hard` and is gated by the new `selectiveRestore` config (default on).
- Per-file preview with byte sizes. The git/copy providers' `preview` now returns `entries` (`{path, bytes}` per overwritten file) and their `diffFiles` returns `entries` (`{path, status}`); the panel gains a read-only `restorePreview(id)` remote that feeds the client's per-file checkbox + size total (select/deselect all, then copy `/rewind workspace <id> --files …`).

### Changed

- `lib/wire.mjs` gains the `restorePreview` descriptor and per-file `entries` on the diff result; `lib/panel.mjs` exposes `diffRenderer`/`selectiveRestore` on the timeline snapshot. `lib/providers/definition.mjs` documents the extended `restore(…, files?)` signature and the new `entries` fields.

## [0.5.5] — 2026-08-23

### Changed

- Align the `@deepseek-ai/schemastery` peer (and dev) range to `^3.18.0` from the overly broad `>=3.0.0`, matching the harness's shipped schemastery (3.18.x) and the rest of the `@deepseek-ai/dsh-*` peer surface. No functional change.

## [0.5.4] — 2026-08-22

### Changed

- Upgrade to DeepSeek Harness rc.2 (`0.1.1-rc.2`): every `@deepseek-ai/dsh-*` dev dependency is pinned to `0.1.1-rc.2` and the workshop compatibility declaration lists `0.1.1-rc.2`; peers stay `>=0.1.0-rc.8 <0.2.0` because the plugin's required service surface (`commands`, `session`, `llm`, `tools`, `storage-domain`, `typert-protocol`) is unchanged from rc.8. The compat workflow's pinned harness and base/headless rows move to `0.1.1-rc.2`.
- Adapt the `checkpoints` session-projection unit to the rc.2 `ProjectionDefinition` contract: the wire schema moves from the top-level `schema` into `wire.viewSchema` (alongside `view`), and the persisted fold state is now validated by the required `stateSchema` (`z.record(checkpointWireSchema)`); `stateVersion` stays `0` (non-negative integer, now enforced at registration). `index.mjs` registers the unit unchanged — the shape change is confined to `lib/projection.mjs`.
- The checkpoint dedup reply no longer leaves the user guessing. When a manual `checkpoint` call is deduplicated (workspace tree identical to the latest snapshot), the message still says nothing new was captured, but now appends an explanation when one is warranted: if the dedup baseline is an automatic snapshot, it notes that the latest checkpoint (auto, seq) already records the exact workspace state — an auto snapshot may have just captured the same tree moments earlier, which previously made a successful dedup look like a failed capture; if the git provider sees untracked files, it notes that git snapshots only cover tracked files and suggests staging them with `git add` so future checkpoints include them. The hints are best-effort: a provider-side failure degrades silently to the plain message, and the copy provider (whole-directory snapshots, no untracked concept) never sees the git-only hint.
- The git provider exposes a new optional read-only method `untrackedFiles(workspace)` (`git ls-files --others --exclude-standard`, the same whitelist verb restore/preview already use) so consumers can surface the tracked-only coverage gap; restore and preview reuse the extracted implementation.
- Regression coverage: `test/index.test.mjs` pins the auto-snapshot hint (copy provider) and the untracked-files hint (real git repository, skip-guarded); `test/providers/git.test.mjs` pins the `untrackedFiles` method with a scripted runner (list + empty output).

### Fixed

- The checkpoint registry is no longer permanently unavailable when the plugin's `apply` finishes before the `storage-domain` row registers its service. `storageDomain` is an optional service (missing = graceful degradation), so the plugin does not inject it and used to capture it once with `ctx.get()` at apply time; sibling rows mount in service-availability order and `dsh-storage-domain`'s apply is asynchronous, so an early apply captured `undefined` and never re-checked — every capture silently failed and `checkpoints.json` stopped being written while logs stayed clean. The registry now resolves the service lazily at first use via a memoized getter (same pattern as `dsh-checkpoint-diff`'s `sessionQuery` handling): by the time the first tool call or command runs the composition is complete, and a genuinely missing storage stack still rejects with the same structured error naming the storage rows to add.
- Regression coverage: `test/storage-lazy.test.mjs` mounts the plugin before the storage service exists and pins that a first-use capture lands after the service appears (snapshot record written, `/rewind` list succeeds instead of returning the structured unavailable error).
- Checkpoint capture no longer silently fails on media created by 0.4.x. The storage layer (`@deepseek-ai/dsh-storage-json`) rejects a version mismatch with `version-mismatch` and has no migration, so after the 0.5.0 domain bump (v1 → v2) the plugin could not open an existing v1 medium: the registry stayed unavailable and every checkpoint/rewrite path failed while logs kept growing. The plugin now opens the domain dual-version like its consumers (`dsh-checkpoint-diff`): it tries the v2 spec first (fresh media are still created as v2) and falls back to a v1-compatible spec on `version-mismatch`/`malformed-medium`. The v1 fallback uses a tolerant record schema (v2 fields optional plus `forkSeq`), so 0.4.x records stay readable, new captures are stored in the v2 shape in the same medium, and both shapes coexist. A warning is logged when compatibility mode is active; the medium keeps its v1 header until it is recreated (no automatic migration in the storage layer).
- Regression coverage: `test/medium-compat.test.mjs` pins the v1-medium fallback (old records readable, new captures v2-shaped), the v2-medium path, fresh-medium v2 creation, and the tolerant schema accepting both record shapes.
- The `checkpoint` tool's `presentCall` returns a `ToolCallView` object card (`{card: 'generic', title: …}`) instead of a plain string. The host wraps presenter returns verbatim and the client rejects non-object views, so the string made any session containing a checkpoint call fail to load its history page (`invalid_type` at `events[i].view.view`) — long sessions became unopenable.
- Regression coverage: `test/index.test.mjs` pins the `presentCall` object-card shape (with and without a note).

## [0.5.3] — 2026-08-21

### Changed

- Upgrade to DeepSeek Harness rc.8: every `@deepseek-ai/dsh-*` peer is now `>=0.1.0-rc.8 <0.2.0` and every dev dependency is pinned to `0.1.0-rc.8`. The workshop compatibility declaration now lists `0.1.0-rc.8`.
- Adapt to the rc.8 `commands` service: `execute(agent, line, images, signal)` now takes an image list before the cancellation signal — the test helpers, the loader composition runner, and the compat workflow's pinned harness are updated to the four-argument call shape. Plugin handlers keep consuming `invocation.agent` / `rawInput` / `signal` unchanged.
- README (five languages), AGENTS.md and ARCHITECTURE.md now describe the rc.8 adaptive-gate status: rc.8 still ships no plugin event-registration surface and `Session.append` still drops the `ignorable` option, so the gate stays closed and the audit chain remains `command/run` + `command/done` plus the durable `checkpoints` domain.

### Fixed

- `checkpointPanel/timeline` accepts calls without a `limit` (issue #5): the wire descriptor now declares `acceptsUndefined: true` on the `limit` parameter. The Typert gateway's exact-args check only authorizes an omitted JSON field via that flag (or the `src-json` codec mode); a zod `.optional()` schema validates a provided value but never authorized the field's absence, so the client's initial `timeline({})` call was rejected before the service ran.
- Regression coverage: `test/panel.test.mjs` pins the `acceptsUndefined` descriptor contract.
- `checkpointPanel/timeline` and `checkpointPanel/diff` no longer fail with `Cannot read private member #deps` (issue #6): `CheckpointPanelService` stores its dependencies in a plain `_deps` property. Remote invocations resolve the service through cordis's traceable proxy, where `this` is a Proxy of the instance and private-brand checks on `#private` fields throw; plain data properties pass through the proxy's get trap untouched. Internal helper classes never resolved through `ctx.get()` are unaffected and keep their `#private` fields.
- Regression coverage: `test/panel.test.mjs` drives both panel methods through a `Proxy` of the service instance, reproducing the cordis traceable-proxy invocation shape.

## [0.5.2] — 2026-08-17

### Fixed

- `resolveSnapshotDir` no longer throws when `$DSH_HOME` is not exported (issue #4): the default copy-provider snapshot root falls back to `~/.dsh/dsh-checkpoint-rewind` — the same location dsh uses by default — instead of crashing the first snapshot capture. "Running under dsh" does not guarantee `$DSH_HOME` is exported, and the safety net must not break the capture path.
- Regression coverage: `test/workspace.test.mjs` pins every `resolveSnapshotDir` resolution mode, including the unset-`$DSH_HOME` fallback.

## [0.5.1] — 2026-08-17

### Fixed

- Profiles without a storage stack now boot: `storageDomain` became an optional service (`ctx.get`, graceful degradation) instead of a hard `inject`, so the plugin no longer leaves the profile hanging at `pending (waiting for service: storageDomain)`. Checkpoint/rewind commands return a structured error naming the exact rows to add (`@deepseek-ai/dsh-storage` + `@deepseek-ai/dsh-storage-json` with config `root` + `@deepseek-ai/dsh-storage-domain` with config `backend: json`), and the automatic snapshot/backfill/prune hooks degrade to log-only warnings.
- Regression coverage: `test/no-storage.test.mjs` mounts the plugin without `storageDomain` and asserts the graceful degradation (commands explain the fix, event hooks stay quiet).

### Changed

- Five-language READMEs and AGENTS.md document the optional storage stack and the composition snippet.

## [0.5.0] — 2026-08-16

### Added

- **Checkpoint settings-page timeline and pairwise diffs**: a settings
  panel (`client/` + `lib/panel.mjs` + `lib/wire.mjs` +
  `lib/settings-schema.mjs`) whose dual-source schema keys stay in sync
  (cordis.yml Schemastery ⇄ settings zod), with a timeline view of the
  session's checkpoints and pairwise diffs between snapshots.
- **Line-level LCS unified diff** (`lib/diff.mjs`): `@@` headers carry the
  1-based line number of each side's first changed line.
- **Seed-replay session rewind** (`lib/session.mjs`): session-boundary and
  replay-seed pure functions; rewinds restore through the official
  `sessions.create` seed replay.
- **Per-turn automatic snapshots** plus change-triggered snapshots.

### Changed

- Integration verification aligned with the 0.5.0 default behavior:
  `/rewind` lists four checkpoints, replay-ready target selection, and
  child-session notice wording.
- `package.json#test:integration` now points at the renamed
  `test/integration/rewind-headless.mjs`.

## [0.4.0] — 2026-08-15

### Added

- **`/rewind preview <target>`**: a read-only impact preview that lists the
  files a restore would overwrite and the files created after the checkpoint
  that would be left in place — no confirmation gate, no writes, no fork.
  The provider contract gains an optional `preview(workspace, ref)` method
  (git reuses the restore counting commands without executing `restore`;
  copy compares the manifest against the workspace, hashing content when
  `verifyByHash` is on). Addressing is shared with `/rewind`
  (`<id-prefix>`, `step <N>`, `latest`).
- **Glob semantics for `excludeGlobs`**: the copy provider now matches real
  glob patterns (`*` within a segment, `?` single char, `**` across
  segments) instead of exact segment names. Patterns without `/` still
  match a segment name at any depth (defaults unchanged); patterns with `/`
  match relative paths; a directory matching a pattern excludes its whole
  subtree (gitignore semantics). Implemented by the new dependency-free
  `lib/glob.mjs`.
- npm publish workflow (`.github/workflows/publish.yml`): pushes of `v*`
  tags run the test suite and `npm publish` with an `NPM_TOKEN` secret.
- `exports` now carries a `types` condition for Node16 module resolution.

### Fixed

- **copy provider ref traversal**: checkpoint `ref`s from the (human-
  editable) JSON storage backend are now validated as snapshot ids before
  being joined into snapshot-directory paths — a tampered `ref: ".."` can
  no longer read or write outside the snapshot root.
- **copy restore symbolic-link escape**: restoring through a destination
  path (or ancestor directory) that has become a symbolic link would have
  written workspace content outside the workspace; the snapshot source
  being swapped for a symbolic link would have read external content in.
  Both are now refused loudly, per-path, before any copy.
- **git provider ref injection**: snapshot `previousRef` and restore `ref`
  are validated as 40/64-hex object ids before being passed to git — a
  tampered record can no longer smuggle git options (`--output=…` and
  friends) into `diff`/`restore` invocations.
- **git subprocess hardening**: git commands now run with
  `GIT_TERMINAL_PROMPT=0` (credential/confirmation prompts can no longer
  hang the snapshot chain) and `GIT_OPTIONAL_LOCKS=0`.
- **copy snapshot TOCTOU tolerance**: a file that disappears (or becomes
  unreadable) between traversal and copy is now skipped with a warning
  instead of failing the whole snapshot, so one transient file no longer
  costs a step its checkpoint.
- `/rewind step 0` (and non-positive step numbers) now fail at parse time
  with a usage message instead of a misleading "step not ended" error.

## [0.3.0] — 2026-08-14

### Added

- **Pre-rewind guard checkpoint**: every approved rewind first captures the
  current workspace state (three-phase transaction: guard → restore → fork),
  making the rewind itself undoable (`rewind guard: <id>` in the result).
  Config `preRewindCheckpoint: warn | require | off` (default `warn`).
- **Command addressing**: `/rewind <id-prefix>` (case-insensitive unique
  prefix), `/rewind step <N>` (nearest checkpoint ≤ that step's end), and
  `/rewind latest`; the list renders 8-char short ids, relative ages, and an
  "N older checkpoints" footer. New `/rewind clear` command deletes the
  session's checkpoints after confirmation (files untouched).
- **Adaptive event gate v2**: a runtime probe on a detached, never-persisted
  session store detects hosts whose `append` stamps the `ignorable` envelope;
  on such hosts `checkpoint/*` events are appended with `ignorable: true`
  automatically (rc.6 keeps the gate closed and safe).
- **copy provider `verifyByHash`** option: content-hash comparison replaces
  the size+mtime quick check (closes the `touch -r`/`rsync -t` blind spot)
  and verifies restored content; manifests stay backward-compatible.
- Best-effort file-mode restore for the copy provider.
- `mutationTools` defaults now include `pwsh` and `terminal_send`.

### Changed

- **Incremental byte accounting**: `maxSnapshotBytes` now measures
  incremental storage cost (git: changed-blob bytes via explicit-parent
  `diff-tree`; copy: actually-copied bytes), and the byte quota is a soft
  quota — the newest checkpoint per session is always retained, so large
  workspaces no longer self-prune. The prune event's `reason` now reflects
  the rule that actually triggered the pruning.
- git restore is now **explicit-path and chunked** (never emits
  `git restore … -- .`), so files `git add`-ed after the checkpoint are
  reported and left in place instead of being deleted; `restored` counts
  only files actually restored; leftovers report staged-new files too.
- Config validation covers array elements (`mutationTools`/`excludeGlobs`)
  and the new `preRewindCheckpoint`/`verifyByHash` fields.
- The session-projection unit registers via `ctx.inject(['sessionProjections'])`.
- zod upgraded to v4 (deduplicated with the host's `dsh-storage-domain`).

### Fixed

- unborn-HEAD repositories now degrade to the copy provider instead of
  failing every snapshot (git availability probes are also cached per
  workspace).
- Single-arg `git diff-tree` on two-parent stash commits produced an empty
  combined diff (zero changed-file counts for unstaged-only changes); the
  change set now diffs against the snapshot's first parent explicitly.
- The approval confirmation channel now detects the no-open-turn situation
  up front and fails closed with an actionable message instead of surfacing
  the harness's raw exception.
- `npm test` now runs `test/**/*.test.mjs` — the provider suites were
  previously excluded by the `test/*.test.mjs` glob and never ran in CI.
- Approval-side open-turn detection, step-state cleanup after `step/end`,
  and a guard-capture fallback when the dedup baseline is unreadable.

## [0.2.0] — unreleased

### Added

- Fork children receive an injected rewind notice (`user/message`, plugin
  source) describing which checkpoint the files were restored to, so the
  resumed model does not continue from stale tool results.
- `repository` / `homepage` / `bugs` metadata and `SECURITY.md`.
- CI: unit tests + assembled-headless integration on Windows/Linux × Node 22/24.

## [0.1.0] — 2026-08-13

### Added

- Workspace checkpoints before every mutating tool execution
  (`fs/write-intent`, `fs/edit-intent`, `tools/pre-execute` pass-through).
- Provider seam: git (`stash create` / `commit-tree`, worktree-only restore)
  with copy fallback (incremental directory snapshots + hardlinks).
- `/rewind` command: list checkpoints; confirm, restore files, then fork the
  session at the checkpoint's turn boundary (two-phase transaction).
- Boundary backfill (`stepEndSeq` for ≤N step mapping, `forkSeq` for the
  fork), durable `checkpoints` storage domain, quota pruning
  (`maxSnapshots` / `maxSnapshotBytes` / `pruneOnTurnEnd`).
- Session-projection unit `checkpoints` (registered when
  `ctx.sessionProjections` exists) as the Web checkpoint-strip anchor.
- 60 unit tests + assembled-headless integration verification
  (copy and git flows, real Cordis services).
