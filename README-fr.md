# dsh-checkpoint-rewind

> Plugin unifié de points de contrôle et de retour arrière sécurisé pour DSH (DeepSeek CLI / DeepSeek Host) — capture simultanément l'espace de travail, la configuration et le curseur de session avec porte de confirmation fail-closed, point de garde automatique et restauration sélective.

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · **Français** · [Deutsch](README-de.md) · [Русский](README-ru.md)

![Aperçu de dsh-checkpoint-rewind](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## Présentation

`dsh-checkpoint-rewind` (v0.6.53) regroupe les fichiers de l'espace de travail, la configuration DSH et le curseur de session (`seq` et frontière de tour) dans un point de contrôle unique, numéroté, prévisualisable et restaurable. Écrit en ESM pur sans dépendances natives et entièrement hors ligne (`network:none`), il cible DSH `>=0.4.0-rc.1 <0.5.0-0` (aligné sur `0.4.1-alpha.1` et PTC par défaut).

## Démarrage rapide

```bash
dsh plugin --profile web add dsh-checkpoint-rewind
```

Après l'installation, lancez `/checkpoint` pour enregistrer un premier instantané, `/rewind list` pour consulter la chronologie numérotée de la session, puis `/rewind 3` pour revenir en toute sécurité à l'état souhaité.

## Capacités clés

- **Instantanés unifiés 3 états** : capture simultanément l'espace de travail (`git stash create` / `commit-tree` sous Git, ou fournisseur `copy` dédupliqué par liens physiques hors Git), la configuration et le curseur de session (`seq` et frontière de tour).
- **Identifiants courts monotones par session** : référence rapide telle que `/rewind 3`.
- **Porte de confirmation Fail-Closed** : exige une validation explicite via `userQuestions` ou `approval` avant toute restauration destructive ; en cas de refus ou d'indisponibilité, l'opération s'interrompt sans écraser de fichiers.
- **Point de garde automatique (`guard`)** : avec `preRewindCheckpoint`, un instantané `guard` est créé juste avant chaque retour arrière afin de pouvoir l'annuler via `/rewind <guard-id>`.
- **Fork officiel de session** : s'appuie sur `Session.readonlyView().fork` pour rejouer proprement l'historique sans altérer le fil existant.
- **Chronologie Web et diff côte à côte** : l'onglet `Plugins → Checkpoints` offre la navigation chronologique, les comparaisons par paires ou côte à côte et la restauration sélective via `--files`.

## Fonctionnement

![Flux de dsh-checkpoint-rewind](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. Lors d'un appel `/checkpoint` ou d'un déclenchement automatique, le fournisseur configuré (`provider`) capture l'espace de travail en même temps que la configuration et le curseur de session.
2. Les instantanés respectent les quotas `maxSnapshots` et `maxSnapshotBytes` avec purge maîtrisée des entrées les plus anciennes.
3. Avant d'appliquer `/rewind`, le plugin calcule les différences, sollicite la confirmation via `confirmVia`, crée le point `guard` si `preRewindCheckpoint` est actif, puis restaure la portée demandée.

## Commandes, outils et interface

- `/checkpoint [note <text>|list|diff <a> <b>]` : crée un point de contrôle annoté, liste l'historique ou compare deux instantanés.
- `/rewind [workspace|session|config|all] <target>` : restaure l'espace de travail, la session, la configuration ou l'ensemble vers `<target>` (avec `--files` pour cibler certains fichiers).
- `/rewind list [brief]` : affiche la chronologie de la session courante.
- `/rewind preview <target>` : prévisualise les changements sans modifier le disque.
- `/rewind diff <a> <b>` : affiche les différences de fichiers entre deux points de contrôle.
- `/rewind clear [--all]` : nettoie les points de contrôle de la session ou de toutes les sessions.
- **Outil agent `checkpoint`** : permet au modèle de créer ou consulter des points de contrôle avant une refactorisation importante.
- **Interface Web** : `Plugins → Checkpoints` pour parcourir la chronologie, comparer côte à côte et restaurer sélectivement.

## Configuration

| Clé | Description |
| --- | --- |
| `enabled` | Active ou désactive le plugin de points de contrôle et de retour arrière. |
| `provider` | Moteur d'instantané de l'espace de travail (Git `stash create`/`commit-tree` ou `copy` par liens physiques). |
| `maxSnapshots` | Nombre maximal de points de contrôle conservés par session. |
| `maxSnapshotBytes` | Plafond global en octets pour le stockage des instantanés. |
| `confirmVia` | Canal de confirmation (`userQuestions` ou `approval`) appliqué en mode fail-closed. |
| `preRewindCheckpoint` | Crée automatiquement un point de garde `guard` avant chaque retour arrière. |
| `workspaceRestore` | Définit le mode de restauration de l'espace de travail et la gestion des fichiers non suivis. |
| `autoCheckpoint.enabled` | Active la création automatique de points de contrôle avant les opérations critiques. |

Consultez `docs/MARKET-zh.md` et `docs/MARKET-en.md` pour davantage de détails.

## Limites de sécurité, permissions et restrictions connues

- **Aucun accès réseau (`network:none`)** : tous les instantanés et diffs sont calculés localement.
- **Sécurité Fail-Closed** : aucune écriture silencieuse si l'interface de confirmation est absente ou refusée.
- **Restrictions connues** : les fichiers dépassant `maxSnapshotBytes` sont protégés contre l'inclusion ; hors Git et entre systèmes de fichiers distincts, la copie complète remplace les liens physiques.

## Compatibilité

- **Hôte DSH** : `>=0.4.0-rc.1 <0.5.0-0` (validé avec `0.4.1-alpha.1` et PTC par défaut).
- **Node.js** : `^24.22.3 || >=26.13.1`.
- **Architecture** : ESM pur, zéro dépendance native (Windows / macOS / Linux).

## Avancé et extensibilité

- Marquez vos étapes sensibles avec `/checkpoint note "before-refactor"` avant une modification de masse.
- Utilisez `--files` pour ne restaurer qu'un fichier ou sous-dossier précis sans perdre le reste de votre travail.
- En cas de retour arrière involontaire, exécutez `/rewind <guard-id>` pour revenir immédiatement à l'état précédent.

## FAQ

**Q : Le plugin fonctionne-t-il sans dépôt Git ?**  
R : Oui, il bascule automatiquement sur le fournisseur `copy` dédupliqué par liens physiques.

**Q : Comment annuler un retour arrière ?**  
R : Avec `preRewindCheckpoint` activé, un point `guard` est créé avant chaque restauration ; lancez simplement `/rewind <guard-id>`.

## Écosystème et interopérabilité

`dsh-checkpoint-rewind` constitue la couche de sécurité d'état de l'écosystème PerryLink DSH et s'intègre naturellement avec les plugins de revue de code et d'automatisation de l'espace de travail.

## Développement et licence

- Vérification locale : `pnpm run check` (`verify-artifacts.mjs`, tests et vérification de synchronisation des 11 README).
- Licence : **Apache-2.0** (voir `LICENSE`).
