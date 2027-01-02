# dsh-checkpoint-rewind

[![npm](https://img.shields.io/npm/v/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![CI](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-checkpoint-rewind/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-checkpoint-rewind/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![dshfind](https://dshfind.com/api/badge/PerryLink/dsh-checkpoint-rewind?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-checkpoint-rewind?ref=badge)

**Transforme “voltar ao passo N” em um único comando — checkpoints triplos de workspace, configuração e sessão, revertidos em uma única transação aprovada.**
*Checkpoints unificados para o DeepSeek Harness: snapshots triplos de sessão, workspace e configuração com reversão em um comando via `/checkpoint`, `/rewind`, snapshots automáticos por intervalo, linha do tempo em Configurações com diffs em pares e repetição oficial por fork de sessão.*

<!-- automd:compat -->
DSH `>=0.4.0-rc.1 <0.5.0-0` (verificado `v0.4.0-rc.1`) · Node `>=24.9.0 <25 || >=26.13.1` · Apache-2.0 · Plugin comunitário, sem afiliação com a DeepSeek · [简体中文](README.md) | [English](README-en.md) | [繁體中文](README-zh-TW.md) | [日本語](README-ja.md) | [한국어](README-ko.md) | [हिन्दी](README-hi.md) | [Español](README-es.md) | **Português** | [Français](README-fr.md) | [Deutsch](README-de.md) | [Русский](README-ru.md)
<!-- /automd:compat -->

<!-- automd:npm-downloads -->
> Downloads acumulados no npm: **26,510** (2026-08-14 a 2026-12-21, [API oficial](https://api.npmjs.org/downloads/point/2026-08-14:2026-12-21/dsh-checkpoint-rewind); contagem bruta do npm incl. CI/espelhos/bots)
<!-- /automd:npm-downloads -->

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

![Real screenshot of DeepSeek Harness Web UI Settings -> Checkpoints timeline](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## Visão geral

`dsh-checkpoint-rewind` captura **checkpoints unificados de três estados** — arquivos do workspace, configuração de plugins e cursor de sessão — para o DeepSeek Harness. Antes de ferramentas mutantes rodarem, ele tira snapshots sem efeitos colaterais (preferindo `git stash create` / `commit-tree`, recorrendo a cópias incrementais deduplicadas por hardlink `copy` fora de git). No `/rewind`, ele passa por uma porta de confirmação fail-closed, grava um checkpoint de proteção, restaura arquivos e configuração e cria um fork de nova sessão filha via `Session.readonlyView().fork` — mantendo intacto o histórico da sessão original.

## Início rápido

### 1. Instale o plugin

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

ESM puro sem etapa de build; inclui a aba de linha do tempo **Settings → Checkpoints** na interface Web.

### 2. Monte no seu perfil

A persistência de checkpoints depende do serviço `storageDomain` do host (já composto no perfil `web`):

```yaml
- insert:
    - id: checkpoint-rewind
      name: dsh-checkpoint-rewind
      config:
        provider: auto
        confirmVia: auto
```

### 3. Capture e pré-visualize uma reversão

```text
> /checkpoint note "refactor baseline"
> /rewind list brief
> /rewind preview 1
> /rewind 1
```

## Capacidades principais

- **Snapshots unificados de três estados**: Registra o estado do workspace (SHA de árvore git ou manifesto de cópia), cursor de sessão (`seq` + limite de turno) e snapshot de configuração, rotulados por origem (`manual`, `auto`, `guard`, `mutation`).
- **Quatro gatilhos de captura**: Listeners pré-mutação (`fs/write-intent`, `fs/edit-intent`, `tools/pre-execute`), snapshots automáticos por passo/intervalo (`autoCheckpoint`), `/checkpoint` manual ou ferramenta `checkpoint`, e checkpoints obrigatórios de proteção antes da reversão.
- **Números curtos monotônicos por sessão**: Cada checkpoint recebe um inteiro monotônico por sessão (`#1`, `#2`, …) que nunca é reutilizado após limpeza ou `/rewind clear`, eliminando ambiguidade com prefixos UUID.
- **Reversão com fork de sessão**: Usa `Session.readonlyView().fork` para reproduzir até o limite do checkpoint em uma nova sessão filha preservando a sessão original intacta.
- **Linha do tempo em Configurações e restauração seletiva**: A aba Web **Plugins → Checkpoints** renderiza diffs em pares ou lado a lado com caixas de seleção por arquivo (espelhando `/rewind … --files`).

## Como funciona

![dsh-checkpoint-rewind architecture: pre-mutation triggers, git/copy providers, confirmation gate, guard checkpoint, and three-state restore](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. Listeners de passagem prévia capturam snapshots do workspace via `ProviderRegistry` (objetos git não referenciados ou cópias incrementais com hardlink) e persistem metadados no domínio de armazenamento `checkpoints`.
2. `/rewind preview <target>` calcula em modo somente leitura os arquivos afetados e pós-checkpoint sem pedir confirmação nem alterar o disco.
3. `/rewind [workspace|session|config|all] <target>` impõe uma porta de confirmação fail-closed (`userQuestions` ou `approval`), grava um checkpoint de proteção, restaura arquivos e configuração e bifurca a sessão. Consulte [ARCHITECTURE.md](ARCHITECTURE.md) para os contratos completos.

## Comandos, ferramentas e interface

| Superfície | Tipo | Finalidade |
|---|---|---|
| `/checkpoint [note <text>\|list\|diff <a> <b>]` | Comando slash | Criar checkpoint triplo manual com nota opcional, listar ou comparar |
| `/rewind [workspace\|session\|config\|all] <target>` | Comando slash | Reversão aprovada por número curto, prefixo de id, `step <N>` ou `latest` (suporta `--files`) |
| `/rewind list [brief]` / `preview <target>` / `diff <a> <b>` / `clear [--all]` | Comando slash | Inspecionar números curtos, prévia de impacto somente leitura, diffs em pares ou limpar registros |
| `checkpoint` | Ferramenta de modelo | Permitir que o agente capture um checkpoint rotulado antes de alterações arriscadas |
| `Plugins → Checkpoints` | Aba de Configurações Web | Linha do tempo visual, diffs `pairwise` / `side-by-side` e restauração seletiva por arquivo |

## Configuração

A tabela abaixo cobre as 8 configurações mais comuns. Consulte [docs/configuration.md](docs/configuration.md) para todas as 20 chaves e padrões.

| Chave | Padrão | Descrição |
|---|---|---|
| `enabled` | `true` | Chave principal; `false` remove comandos, listeners e provedores |
| `provider` | `'auto'` | Backend de snapshot: `auto` (git quando disponível, senão copy), `git` ou `copy` |
| `maxSnapshots` | `50` | Máximo de checkpoints retidos por sessão (mais antigos podados primeiro) |
| `maxSnapshotBytes` | `536870912` (512 MiB) | Cota suave global de bytes incrementais (o mais recente de cada sessão ativa é sempre mantido) |
| `confirmVia` | `'auto'` | Canal de confirmação: `auto` (`userQuestions` primeiro), `userQuestions` ou `approval` |
| `preRewindCheckpoint` | `'warn'` | Política de checkpoint de proteção antes de restaurar: `warn`, `require` ou `off` |
| `workspaceRestore` | `'restore'` | Modo de restauração do workspace: `restore` (sobrescrita segura) ou `reset-hard` (opcional) |
| `autoCheckpoint.enabled` | `true` | Snapshots automáticos por intervalo em `step/start` |

## Limites de segurança, permissões e limitações conhecidas

- **Zero rede, confirmação fail-closed**: Declara `network:none`, `workspace:read/write`, `git:read/write`, `snapshot-storage:write`, `session-log:read` e `settings:write`. Se a confirmação estiver indisponível ou for recusada, nada é tocado. Consulte [PRIVACY.md](PRIVACY.md) e [SECURITY.md](SECURITY.md).
- **Padrão não destrutivo**: `workspaceRestore: 'restore'` sobrescreve apenas caminhos rastreados no snapshot, preserva arquivos criados após o checkpoint e nunca toca em `HEAD`, no índice git ou no reflog.
- **Janela de git GC**: Objetos de snapshot git não referenciados estão sujeitos ao `git gc` do host (`gc.pruneExpire`, padrão 2 semanas). A restauração testa `git cat-file -e` antes e falha explicitamente se tiverem sido podados.
- **Escopo da restauração seletiva**: `--files` requer `selectiveRestore: true` e `workspaceRestore: 'restore'` (incompatível com `reset-hard`).

## Compatibilidade

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0` (`Session.readonlyView().fork` oficial e projeção `checkpoints`).
- **Node.js**: `>=24.9.0 <25 || >=26.13.1`.
- **Cordis / Schemastery**: `@deepseek-ai/cordis ^4.0.5-alpha.1 || ~4.2.0-alpha.4`, `@deepseek-ai/schemastery ^3.18.5-alpha.1 || ~3.20.0-alpha.4`.
- **ESM puro**: Executa em Linux, macOS e Windows sem dependências nativas.

## Extensões e uso avançado

- **Opções de provedor ao vivo**: Alterações em `gitBin`, `snapshotDir`, `excludeGlobs` e `verifyByHash` são lidas ao vivo no uso sem reiniciar o perfil.
- **Desfaça qualquer reversão**: Cada `/rewind` aprovado grava um checkpoint de proteção pré-reversão (`rewind guard: <id>`); execute `/rewind <guard-id>` para desfazer o rollback.
- **Suíte de integração headless**: Execute `npm run test:integration` (`test/integration/rewind-headless.mjs`) para verificar ponta a ponta os provedores git e copy.

## Perguntas frequentes

**Isso substitui `git commit`?**
Não. `dsh-checkpoint-rewind` é uma rede de segurança granular por sessão usando objetos git não referenciados ou cópias incrementais sem tocar no histórico de commits; continue usando commits git normais para histórico de longo prazo.

**Por que `git reset --hard` não é o padrão?**
A sobrescrita segura (`restore`) protege arquivos criados após o checkpoint, bem como o índice e o reflog do git. Ative `workspaceRestore: 'reset-hard'` apenas se quiser remover explicitamente arquivos criados após o checkpoint.

**Posso voltar para um passo no meio de um turno?**
A restauração de arquivos tem granularidade de passo (`/rewind step <N>` seleciona o snapshot mais recente `<= N`), enquanto a repetição de sessão faz fork no limite de turno suportado pelo DeepSeek Harness.

## Ecossistema e interoperabilidade

- Combine com **[dsh-doublecheck](https://github.com/PerryLink/dsh-doublecheck)** para voltar a um checkpoint limpo sempre que uma porta de entrega apontar retrabalho.
- Combine com **[dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules)** para unir controle de políticas de comandos/arquivos com proteção de reversão instantânea.
- Veja [docs/family.md](docs/family.md) para o catálogo completo de 99 plugins PerryLink DSH.

## Desenvolvimento e licença

```sh
npm test
npm run check
```

Consulte [CHANGELOG.md](CHANGELOG.md), [ARCHITECTURE.md](ARCHITECTURE.md) e [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Licenciado sob [Apache-2.0](LICENSE).

<!-- automd:footer -->
<!-- /automd:footer -->
