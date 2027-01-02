# dsh-checkpoint-rewind

> DSH(DeepSeek CLI / DeepSeek Host)용 통합 상태 체크포인트 및 안전 되감기 플러그인. 워크스페이스 파일, 설정, 세션 커서를 한 번에 스냅샷하고 fail-closed 확인 게이트, 되감기 전 보호 체크포인트, 선택적 파일 복원을 지원합니다.

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · **한국어** · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

![dsh-checkpoint-rewind 미리보기](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## 개요

`dsh-checkpoint-rewind`(v0.6.53)는 워크스페이스 파일, DSH 설정, 세션 메시지 커서(`seq` 및 턴 경계)를 하나의 체크포인트로 묶어 번호 부여·미리보기·비교·복원을 수행합니다. 순수 ESM, 네이티브 의존성 없음, 완전 오프라인(`network:none`)으로 동작하며 DSH `>=0.4.0-rc.1 <0.5.0-0`(`0.4.1-alpha.1` 및 기본 PTC 정렬)을 지원합니다.

## 빠른 시작

```bash
dsh plugin --profile web add dsh-checkpoint-rewind
```

설치 후 대화창에서 `/checkpoint`로 첫 체크포인트를 만들고, `/rewind list`로 세션 단축 번호 타임라인을 확인한 뒤 `/rewind 3`처럼 원하는 시점으로 안전하게 되돌릴 수 있습니다.

## 핵심 기능

- **3-상태 통합 스냅샷**: 워크스페이스(Git 환경은 `git stash create` / `commit-tree`, 비-Git 환경은 하드링크 중복 제거 `copy`), 설정, 세션 커서(`seq` 및 턴 경계)를 동시에 저장합니다.
- **세션별 단조 증가 단축 ID**: `/rewind 3`처럼 짧은 번호로 빠르게 참조하고 복원할 수 있습니다.
- **Fail-Closed 확인 게이트**: 워크스페이스나 설정을 덮어쓰기 전에 `userQuestions` 또는 `approval`을 통한 명시적 승인을 요구하며, 승인 없이는 작업을 중단합니다.
- **되감기 전 자동 `guard` 체크포인트**: `preRewindCheckpoint`가 켜져 있으면 복원 직전 상태를 `guard` 체크포인트로 자동 보관해 `/rewind <guard-id>`로 되감기를 취소할 수 있습니다.
- **공식 세션 포크 재생**: 공식 `Session.readonlyView().fork` API로 기존 대화 기록을 안전하게 분기합니다.
- **Web 설정 타임라인 및 Diff 뷰**: `Plugins → Checkpoints` 화면에서 타임라인 탐색, 쌍별/나란히 비교, `--files` 선택적 파일 복원을 지원합니다.

## 동작 방식

![dsh-checkpoint-rewind 워크플로](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. `/checkpoint` 호출 또는 자동 트리거 시 `provider` 정책에 따라 워크스페이스 스냅샷을 생성하고 설정 및 세션 커서를 함께 기록합니다.
2. 저장된 스냅샷은 `maxSnapshots`와 `maxSnapshotBytes` 한도 내에서 관리되며, 초과 시 오래된 항목이 정리됩니다.
3. `/rewind` 실행 전 변경 범위를 계산해 `confirmVia` 게이트로 승인을 받고, `preRewindCheckpoint`로 `guard`를 저장한 뒤 복원을 수행합니다.

## 명령어, 도구 및 UI

- `/checkpoint [note <text>|list|diff <a> <b>]`: 메모가 포함된 체크포인트 생성, 목록 조회, 두 체크포인트 비교.
- `/rewind [workspace|session|config|all] <target>`: 선택한 범위 또는 전체를 대상 체크포인트로 복원(`--files` 선택 복원 지원).
- `/rewind list [brief]`: 현재 세션의 체크포인트 타임라인 출력.
- `/rewind preview <target>`: 디스크를 수정하지 않고 복원 시 변경될 내용을 미리보기.
- `/rewind diff <a> <b>`: 두 체크포인트 간 파일 차이 비교.
- `/rewind clear [--all]`: 현재 또는 전체 세션의 체크포인트 정리.
- **에이전트 도구 `checkpoint`**: 모델이 대규모 편집 전에 보호 지점을 생성하거나 상태를 조회할 때 사용합니다.
- **Web UI**: `Plugins → Checkpoints`에서 타임라인, 나란히 diff, 선택적 파일 복원을 제공합니다.

## 설정

| 설정 키 | 설명 |
| --- | --- |
| `enabled` | 체크포인트 및 되감기 플러그인 활성화 여부. |
| `provider` | 워크스페이스 스냅샷 백엔드(Git `stash create`/`commit-tree` 또는 하드링크 중복 제거 `copy`). |
| `maxSnapshots` | 세션당 유지할 최대 체크포인트 개수. |
| `maxSnapshotBytes` | 스냅샷 저장소 총 바이트 상한. |
| `confirmVia` | 복원 확인 채널(`userQuestions` 또는 `approval`, fail-closed 적용). |
| `preRewindCheckpoint` | 복원 직전 `guard` 체크포인트 자동 생성 여부. |
| `workspaceRestore` | 워크스페이스 복원 모드 및 추적되지 않은 파일 처리 정책. |
| `autoCheckpoint.enabled` | 주요 변경 전 자동 체크포인트 생성 여부. |

자세한 내용은 `docs/MARKET-zh.md` 및 `docs/MARKET-en.md`를 참고하세요.

## 보안 경계, 권한 및 알려진 제한 사항

- **네트워크 권한 없음(`network:none`)**: 모든 스냅샷과 diff 연산은 로컬에서만 실행되며 외부로 데이터를 전송하지 않습니다.
- **Fail-Closed 기본값**: 확인 채널을 사용할 수 없거나 사용자가 거부하면 즉시 중단하며 무확인 덮어쓰기를 수행하지 않습니다.
- **알려진 제한 사항**: `maxSnapshotBytes`를 초과하는 대용량 파일은 제한되며, 서로 다른 파일 시스템 간에는 하드링크 대신 일반 복사로 대체됩니다.

## 호환성

- **DSH 호스트**: `>=0.4.0-rc.1 <0.5.0-0`(`0.4.1-alpha.1` 및 기본 PTC 검증 완료).
- **Node.js**: `^24.22.3 || >=26.13.1`.
- **런타임**: 순수 ESM, 네이티브 의존성 없음(Windows / macOS / Linux).

## 확장 및 고급 활용

- 대규모 리팩터링 전에 `/checkpoint note "before-refactor"`를 남겨두면 문제 발생 시 `/rewind <id>`로 즉시 복구할 수 있습니다.
- `--files` 옵션으로 특정 파일만 선택 복원해 나머지 변경 사항을 유지할 수 있습니다.
- 잘못 되감은 경우 `/rewind <guard-id>`로 직전 상태로 바로 되돌릴 수 있습니다.

## FAQ

**Q: Git 저장소가 아닌 디렉터리에서도 동작하나요?**  
A: 네. 자동으로 하드링크 중복 제거 `copy` 프로바이더로 전환되어 동일하게 스냅샷과 diff를 지원합니다.

**Q: 되감기를 실행한 뒤 취소하고 싶다면 어떻게 하나요?**  
A: `preRewindCheckpoint`가 활성화되어 있으면 복원 직전 `guard` 체크포인트가 자동 저장되므로 `/rewind <guard-id>`로 취소할 수 있습니다.

## 생태계 및 상호운용성

`dsh-checkpoint-rewind`는 PerryLink DSH 플러그인 생태계의 상태 안전 계층으로, 코드 리뷰 및 자동화 플러그인과 함께 사용해 고위험 작업의 안전한 롤백을 보장합니다.

## 개발 및 라이선스

- 로컬 검증: `pnpm run check`(`verify-artifacts.mjs`, 테스트, 11개 언어 README 동기화 검사 포함).
- 라이선스: **Apache-2.0**(자세한 내용은 `LICENSE` 참조).
