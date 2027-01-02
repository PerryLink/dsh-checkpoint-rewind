# dsh-checkpoint-rewind

[![npm](https://img.shields.io/npm/v/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![CI](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-checkpoint-rewind/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-checkpoint-rewind/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![dshfind](https://dshfind.com/api/badge/PerryLink/dsh-checkpoint-rewind?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-checkpoint-rewind?ref=badge)

**Convierte “volver al paso N” en un solo comando: puntos de control tripartitos de espacio de trabajo, configuración y sesión, revertidos en una única transacción aprobada.**
*Puntos de control unificados para DeepSeek Harness: instantáneas tripartitas de sesión, espacio de trabajo y configuración con reversión de un solo paso mediante `/checkpoint`, `/rewind`, instantáneas automáticas por intervalo, línea de tiempo en Configuración con comparaciones por pares y repetición oficial mediante bifurcación de sesión.*

<!-- automd:compat -->
DSH `>=0.4.0-rc.1 <0.5.0-0` (verificado `v0.4.0-rc.1`) · Node `>=24.9.0 <25 || >=26.13.1` · Apache-2.0 · Complemento comunitario, sin afiliación con DeepSeek · [简体中文](README.md) | [English](README-en.md) | [繁體中文](README-zh-TW.md) | [日本語](README-ja.md) | [한국어](README-ko.md) | [हिन्दी](README-hi.md) | **Español** | [Português](README-pt.md) | [Français](README-fr.md) | [Deutsch](README-de.md) | [Русский](README-ru.md)
<!-- /automd:compat -->

<!-- automd:npm-downloads -->
> Descargas acumuladas en npm: **26,510** (2026-08-14 a 2026-12-21, [API oficial](https://api.npmjs.org/downloads/point/2026-08-14:2026-12-21/dsh-checkpoint-rewind); conteo bruto de npm incl. CI/espejos/bots)
<!-- /automd:npm-downloads -->

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

![Real screenshot of DeepSeek Harness Web UI Settings -> Checkpoints timeline](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## Descripción general

`dsh-checkpoint-rewind` captura **puntos de control unificados de tres estados** —archivos del espacio de trabajo, configuración de complementos y cursor de sesión— para DeepSeek Harness. Antes de que se ejecuten herramientas mutantes, toma instantáneas sin efectos secundarios (prefiriendo `git stash create` / `commit-tree`, y recurriendo a copias incrementales deduplicadas por enlaces duros `copy` fuera de git). Al ejecutar `/rewind`, pasa por una puerta de confirmación fail-closed, captura un punto de control de resguardo, restaura archivos y configuración, y bifurca una nueva sesión hija mediante `Session.readonlyView().fork`, dejando intacto el historial de la sesión original.

## Inicio rápido

### 1. Instala el complemento

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

ESM puro sin paso de compilación; incluye la pestaña de línea de tiempo **Settings → Checkpoints** en la interfaz web.

### 2. Monta el complemento en tu perfil

La persistencia de puntos de control depende del servicio `storageDomain` del host (ya compuesto en el perfil `web`):

```yaml
- insert:
    - id: checkpoint-rewind
      name: dsh-checkpoint-rewind
      config:
        provider: auto
        confirmVia: auto
```

### 3. Captura y previsualiza una reversión

```text
> /checkpoint note "refactor baseline"
> /rewind list brief
> /rewind preview 1
> /rewind 1
```

## Capacidades principales

- **Instantáneas unificadas de tres estados**: Registra el estado del espacio de trabajo (SHA de árbol git o manifiesto de copia), cursor de sesión (`seq` + límite de turno) e instantánea de configuración, etiquetados por origen (`manual`, `auto`, `guard`, `mutation`).
- **Cuatro disparadores de captura**: Escuchadores previos a mutación (`fs/write-intent`, `fs/edit-intent`, `tools/pre-execute`), instantáneas automáticas por paso/intervalo (`autoCheckpoint`), `/checkpoint` manual o herramienta `checkpoint`, y puntos de control de resguardo obligatorios antes de revertir.
- **Números cortos monotónicos por sesión**: Cada punto de control recibe un entero monotónico por sesión (`#1`, `#2`, …) que nunca se reutiliza tras podar o ejecutar `/rewind clear`, eliminando ambigüedades con prefijos UUID.
- **Reversión con bifurcación de sesión**: Usa `Session.readonlyView().fork` para reproducir hasta el límite del punto de control en una nueva sesión hija manteniendo intacta la sesión original.
- **Línea de tiempo en Configuración y restauración selectiva**: La pestaña web **Plugins → Checkpoints** muestra comparaciones por pares o lado a lado con casillas por archivo (equivalente a `/rewind … --files`).

## Cómo funciona

![dsh-checkpoint-rewind architecture: pre-mutation triggers, git/copy providers, confirmation gate, guard checkpoint, and three-state restore](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. Los escuchadores de paso previo capturan instantáneas del espacio de trabajo mediante `ProviderRegistry` (objetos git sin referencia o copias incrementales con enlaces duros) y guardan los metadatos en el dominio de almacenamiento `checkpoints`.
2. `/rewind preview <target>` calcula en solo lectura los archivos afectados y posteriores al punto de control sin solicitar confirmación ni modificar el disco.
3. `/rewind [workspace|session|config|all] <target>` aplica una puerta de confirmación fail-closed (`userQuestions` o `approval`), escribe un punto de control de resguardo, restaura archivos y configuración, y bifurca la sesión. Consulta [ARCHITECTURE.md](ARCHITECTURE.md) para ver los contratos completos.

## Comandos, herramientas e interfaz

| Superficie | Tipo | Propósito |
|---|---|---|
| `/checkpoint [note <text>\|list\|diff <a> <b>]` | Comando slash | Crear un punto de control tripartito manual con nota opcional, listar o comparar |
| `/rewind [workspace\|session\|config\|all] <target>` | Comando slash | Reversión aprobada por número corto, prefijo de id, `step <N>` o `latest` (admite `--files`) |
| `/rewind list [brief]` / `preview <target>` / `diff <a> <b>` / `clear [--all]` | Comando slash | Inspeccionar números cortos, vista previa de impacto en solo lectura, diffs por pares o limpiar registros |
| `checkpoint` | Herramienta de modelo | Permitir al agente capturar un punto de control etiquetado antes de cambios arriesgados |
| `Plugins → Checkpoints` | Pestaña de Configuración web | Línea de tiempo visual, diffs `pairwise` / `side-by-side` y restauración selectiva por archivo |

## Configuración

La tabla siguiente cubre los 8 ajustes más comunes. Consulta [docs/configuration.md](docs/configuration.md) para las 20 claves y valores predeterminados.

| Clave | Predeterminado | Descripción |
|---|---|---|
| `enabled` | `true` | Interruptor principal; `false` desactiva comandos, escuchadores y proveedores |
| `provider` | `'auto'` | Backend de instantáneas: `auto` (git si está disponible, si no copy), `git` o `copy` |
| `maxSnapshots` | `50` | Máximo de puntos de control retenidos por sesión (se podan primero los más antiguos) |
| `maxSnapshotBytes` | `536870912` (512 MiB) | Cuota blanda global de bytes incrementales (siempre se conserva el último de cada sesión activa) |
| `confirmVia` | `'auto'` | Canal de confirmación: `auto` (`userQuestions` primero), `userQuestions` o `approval` |
| `preRewindCheckpoint` | `'warn'` | Política de punto de control de resguardo antes de restaurar: `warn`, `require` u `off` |
| `workspaceRestore` | `'restore'` | Modo de restauración del espacio de trabajo: `restore` (sobrescritura segura) o `reset-hard` (opcional) |
| `autoCheckpoint.enabled` | `true` | Instantáneas automáticas por intervalo en `step/start` |

## Límites de seguridad, permisos y limitaciones conocidas

- **Cero red y confirmación fail-closed**: Declara `network:none`, `workspace:read/write`, `git:read/write`, `snapshot-storage:write`, `session-log:read` y `settings:write`. Si la confirmación no está disponible o se rechaza, no se modifica nada. Consulta [PRIVACY.md](PRIVACY.md) y [SECURITY.md](SECURITY.md).
- **Valor predeterminado no destructivo**: `workspaceRestore: 'restore'` sobrescribe solo las rutas rastreadas por la instantánea, conserva los archivos creados después del punto de control y nunca toca `HEAD`, el índice de git ni el reflog.
- **Ventana de git GC**: Los objetos de instantánea git sin referencia están sujetos a `git gc` del host (`gc.pruneExpire`, 2 semanas por defecto). La restauración comprueba primero `git cat-file -e` y falla de forma explícita si fueron podados.
- **Alcance de restauración selectiva**: `--files` requiere `selectiveRestore: true` y `workspaceRestore: 'restore'` (incompatible con `reset-hard`).

## Compatibilidad

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0` (proyección oficial `Session.readonlyView().fork` y `checkpoints`).
- **Node.js**: `>=24.9.0 <25 || >=26.13.1`.
- **Cordis / Schemastery**: `@deepseek-ai/cordis ^4.0.5-alpha.1 || ~4.2.0-alpha.4`, `@deepseek-ai/schemastery ^3.18.5-alpha.1 || ~3.20.0-alpha.4`.
- **ESM puro**: Funciona en Linux, macOS y Windows sin dependencias nativas.

## Extensiones y uso avanzado

- **Opciones de proveedor en vivo**: Los cambios en `gitBin`, `snapshotDir`, `excludeGlobs` y `verifyByHash` se leen en vivo al usarse sin reiniciar el perfil.
- **Deshacer cualquier reversión**: Cada `/rewind` aprobado registra un punto de control de resguardo previo (`rewind guard: <id>`); ejecuta `/rewind <guard-id>` para deshacer la reversión.
- **Suite de integración headless**: Ejecuta `npm run test:integration` (`test/integration/rewind-headless.mjs`) para verificar de extremo a extremo los proveedores git y copy.

## Preguntas frecuentes

**¿Esto reemplaza a `git commit`?**
No. `dsh-checkpoint-rewind` es una red de seguridad granular por sesión que utiliza objetos git sin referencia o copias incrementales sin tocar el historial de commits; sigue usando commits normales de git para el historial a largo plazo.

**¿Por qué `git reset --hard` no es el valor predeterminado?**
La sobrescritura segura (`restore`) protege los archivos creados después del punto de control, así como el índice y el reflog de git. Activa `workspaceRestore: 'reset-hard'` solo si deseas eliminar explícitamente los archivos posteriores al punto de control.

**¿Puedo revertir a un paso intermedio dentro de un turno?**
La restauración de archivos tiene granularidad de paso (`/rewind step <N>` selecciona la última instantánea `<= N`), mientras que la reproducción de sesión se bifurca en el límite de turno soportado por DeepSeek Harness.

## Ecosistema e interoperabilidad

- Combínalo con **[dsh-doublecheck](https://github.com/PerryLink/dsh-doublecheck)** para volver a un punto de control limpio cuando una puerta de entrega señale retrabajo.
- Combínalo con **[dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules)** para unir el control de políticas de comandos/archivos con protección de reversión instantánea.
- Consulta [docs/family.md](docs/family.md) para ver el catálogo completo de 99 complementos PerryLink DSH.

## Desarrollo y licencia

```sh
npm test
npm run check
```

Consulta [CHANGELOG.md](CHANGELOG.md), [ARCHITECTURE.md](ARCHITECTURE.md) y [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Licenciado bajo [Apache-2.0](LICENSE).

<!-- automd:footer -->
<!-- /automd:footer -->
