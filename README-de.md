# dsh-checkpoint-rewind

> Einheitliches Checkpoint- und sicheres Rewind-Plugin für DSH (DeepSeek CLI / DeepSeek Host) — sichert Workspace-Dateien, Konfiguration und Sitzungs-Cursor in einem Snapshot mit Fail-Closed-Bestätigung, automatischem Guard-Checkpoint und selektiver Wiederherstellung.

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · **Deutsch** · [Русский](README-ru.md)

![dsh-checkpoint-rewind Vorschau](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## Überblick

`dsh-checkpoint-rewind` (v0.6.53) fasst Workspace-Dateien, DSH-Konfiguration und den Sitzungs-Cursor (`seq` samt Turn-Grenze) zu nummerierten, vergleichbaren und sicher wiederherstellbaren Checkpoints zusammen. Das Plugin ist reines ESM ohne native Abhängigkeiten, arbeitet vollständig offline (`network:none`) und unterstützt DSH `>=0.4.0-rc.1 <0.5.0-0` (abgestimmt auf `0.4.1-alpha.1` und Standard-PTC).

## Schnellstart

```bash
dsh plugin --profile web add dsh-checkpoint-rewind
```

Erstellen Sie nach der Installation per `/checkpoint` den ersten Snapshot, prüfen Sie mit `/rewind list` die Sitzungs-Zeitachse und springen Sie mit `/rewind 3` sicher zurück.

## Kernfunktionen

- **3-Zustände-Snapshots**: Erfasst gleichzeitig Workspace (`git stash create` / `commit-tree` in Git-Repos oder Hardlink-dedupliziertes `copy` außerhalb von Git), Konfiguration und Sitzungs-Cursor (`seq` + Turn-Grenze).
- **Monotone Kurz-IDs pro Sitzung**: Schneller Zugriff über kurze Nummern wie `/rewind 3`.
- **Fail-Closed-Bestätigung**: Vor jeder potenziell destruktiven Wiederherstellung ist eine explizite Freigabe über `userQuestions` oder `approval` erforderlich; ohne Freigabe wird abgebrochen.
- **Automatischer `guard`-Checkpoint vor Rewind**: Bei aktivem `preRewindCheckpoint` wird vor jedem Zurückspulen ein `guard`-Punkt gespeichert, sodass `/rewind <guard-id>` das Zurückspulen rückgängig macht.
- **Offizielles Session-Fork-Replay**: Nutzt `Session.readonlyView().fork`, um Gesprächsverläufe sauber abzuzweigen.
- **Web-Zeitleiste & Side-by-Side-Diff**: Unter `Plugins → Checkpoints` stehen Zeitleiste, paarweiser/Side-by-Side-Diff sowie selektive Datei-Wiederherstellung per `--files` bereit.

## Funktionsweise

![dsh-checkpoint-rewind Ablauf](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. Beim Aufruf von `/checkpoint` oder per Auto-Auslöser speichert der gewählte `provider` den Workspace zusammen mit Konfigurations-Snapshot und Sitzungs-Cursor.
2. `maxSnapshots` und `maxSnapshotBytes` begrenzen Anzahl und Speicherverbrauch und räumen ältere Einträge kontrolliert auf.
3. Vor einem `/rewind` werden Änderungen berechnet, über `confirmVia` bestätigt, optional ein `guard`-Checkpoint (`preRewindCheckpoint`) angelegt und anschließend der gewählte Bereich wiederhergestellt.

## Befehle, Werkzeuge & Oberfläche

- `/checkpoint [note <text>|list|diff <a> <b>]`: Erstellt einen kommentierten Checkpoint, listet Stände auf oder vergleicht zwei Checkpoints.
- `/rewind [workspace|session|config|all] <target>`: Stellt Workspace, Sitzung, Konfiguration oder alles auf `<target>` wieder her (mit `--files` für einzelne Dateien).
- `/rewind list [brief]`: Zeigt die Checkpoint-Zeitleiste der aktuellen Sitzung.
- `/rewind preview <target>`: Zeigt geplante Änderungen ohne Schreibzugriff an.
- `/rewind diff <a> <b>`: Vergleicht Dateien zwischen zwei Checkpoints.
- `/rewind clear [--all]`: Entfernt Checkpoints der aktuellen oder aller Sitzungen.
- **Agent-Tool `checkpoint`**: Ermöglicht dem Modell, vor größeren Umbauten Schutzpunkte anzulegen oder abzufragen.
- **Web-UI**: `Plugins → Checkpoints` für Zeitleiste, Side-by-Side-Diff und selektive Wiederherstellung.

## Konfiguration

| Schlüssel | Beschreibung |
| --- | --- |
| `enabled` | Aktiviert oder deaktiviert das Checkpoint- und Rewind-Plugin. |
| `provider` | Snapshot-Backend für den Workspace (Git `stash create`/`commit-tree` oder Hardlink-`copy`). |
| `maxSnapshots` | Maximale Anzahl gespeicherter Checkpoints pro Sitzung. |
| `maxSnapshotBytes` | Gesamtspeicherlimit in Bytes für Snapshots. |
| `confirmVia` | Bestätigungskanal (`userQuestions` oder `approval`) nach Fail-Closed-Prinzip. |
| `preRewindCheckpoint` | Legt vor jedem Rewind automatisch einen `guard`-Checkpoint an. |
| `workspaceRestore` | Steuert den Wiederherstellungsmodus und den Umgang mit unversionierten Dateien. |
| `autoCheckpoint.enabled` | Aktiviert automatische Checkpoints vor kritischen Aktionen. |

Weitere Hinweise finden sich in `docs/MARKET-zh.md` und `docs/MARKET-en.md`.

## Sicherheitsgrenzen, Berechtigungen & bekannte Einschränkungen

- **Kein Netzwerkzugriff (`network:none`)**: Sämtliche Snapshots und Diffs bleiben lokal.
- **Fail-Closed-Standard**: Fehlt die Bestätigung oder wird abgelehnt, erfolgt kein Überschreiben.
- **Bekannte Einschränkungen**: Dateien oberhalb von `maxSnapshotBytes` unterliegen dem Kapazitätsschutz; über Dateisystemgrenzen hinweg fällt `copy` von Hardlinks auf Vollkopien zurück.

## Kompatibilität

- **DSH-Host**: `>=0.4.0-rc.1 <0.5.0-0` (abgestimmt auf `0.4.1-alpha.1` und Standard-PTC).
- **Node.js**: `^24.22.3 || >=26.13.1`.
- **Laufzeit**: Reines ESM, null native Abhängigkeiten (Windows / macOS / Linux).

## Erweitert & Erweiterbarkeit

- Setzen Sie vor größeren Änderungen einen benannten Punkt mit `/checkpoint note "before-refactor"`.
- Nutzen Sie `--files`, um nur gezielte Dateien zurückzuholen, ohne übrige Änderungen zu verlieren.
- Ein versehentliches Zurückspulen lässt sich sofort per `/rewind <guard-id>` rückgängig machen.

## FAQ

**F: Funktioniert das Plugin auch ohne Git-Repository?**  
A: Ja, es wechselt automatisch auf das Hardlink-deduplizierte `copy`-Backend.

**F: Wie mache ich ein Rewind rückgängig?**  
A: Bei aktiviertem `preRewindCheckpoint` wird vorab automatisch ein `guard`-Checkpoint erzeugt; `/rewind <guard-id>` stellt den vorherigen Stand wieder her.

## Ökosystem & Interoperabilität

`dsh-checkpoint-rewind` dient im PerryLink-DSH-Ökosystem als gemeinsame Zustandssicherung für Code-Review-, Refactoring- und Automatisierungs-Plugins.

## Entwicklung & Lizenz

- Lokale Prüfung: `pnpm run check` (inkl. `verify-artifacts.mjs`, Tests und 11-Sprachen-README-Sync).
- Lizenz: **Apache-2.0** (siehe `LICENSE`).
