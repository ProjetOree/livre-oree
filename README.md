# Livre fondateur interactif d’Orée (`livre-oree`)

Projet autonome séparé du site principal `Construire Orée`, réunissant les quatre volumes d’Orée dans un moteur de lecture rapide, accessible, hors ligne et exportable vers liseuses.

- **URL publique :** `https://construire-oree.litique.net/livre/` (projet Cloudflare Pages `livre-oree` derrière le Worker proxy `livre-oree-proxy`)
- **Édition actuelle du livre :** `v0.23` (`4` volumes, `16` chapitres, `18 759` mots)
- **Version actuelle du moteur de lecture :** `v0.9.1`

## Fonctionnalités du moteur de lecture

### Lot 1 : Confort visuel, typographie inclusive et mémoire de lecture
- **Cinq thèmes** : `Clair`, `Papier chaud`, `Sombre`, `Haut contraste` et `Encre électronique` (plus détection automatique `prefers-contrast: more` et `update: slow`).
- **Typographie réglable** (`Aa`) : choix de police (`Fraunces`, `Hanken Grotesk`, `JetBrains Mono` et **Atkinson Hyperlegible Next** auto-hébergée, chargée uniquement à la demande : `0` octet par défaut), taille, interligne, espacement lettres/mots couplé, largeur de colonne et alignement (à gauche ou justifié avec césure française `hyphenate-limit-chars: 6 3 3`).
- **Mémoire exacte de lecture** : reprise au paragraphe (`data-b` + `IntersectionObserver`), bandeau « Reprendre ma lecture » sur l’accueil, repère `Lu`, progression par volume et temps restant estimé.
- **Pile de retour** (`← Revenir`, touche `b`) et **signalement contextuel de coquille** (`Coquille` dans la barre de sélection, lien e-mail borné sous `1 800` caractères ou GitHub).

### Lot 2 : Étude avancée, pérennité entre éditions et partage sans serveur
- **Ancrage résilient & surlignages non destructifs** : normalisation ortho-typographique française + recherche approchée `approx-string-match` (algorithme de Myers) + peinture via CSS Custom Highlight API (repli `<mark>` automatique et conservation des passages orphelins).
- **Repères du livre** (`/livre/reperes/` et tiroir d’aperçu rapide *Glimpse*) : `10` personnages, `14` notions, `10` visuels (2 simulateurs, 8 schémas), `25` tableaux et `3` parcours thématiques partageables (`#parcours=...`).
- **Assistance cognitive** : mode Zen, focus paragraphe, règle de lecture, concordancier interne (`Occurrences` via Pagefind) et raccourcis clavier (`j`/`k`, `m`, `b`, `z`, `?`, `/`) avec interrupteur de désactivation des touches simples (`Ctrl/Cmd+K` toujours actif).
- **Carnet `Mes notes`** (`/livre/mes-notes/`) : marque-pages nommés, notes libres, étiquettes, filtres, exports **Markdown**, **Obsidian**, **Readwise (CSV)**, **Zotero (RIS & CSL-JSON)**, **HTML autonome**, **PDF annoté** (`/livre/imprimer/?annoter=1`), sauvegarde/import `.json` et liens de relecture compressés (`CompressionStream('deflate-raw')` dans `#relecture=...`).
- **Comparateur d’éditions** (`/livre/editions/` + `/livre/diff-editions.json`) basé sur les tags Git `livre-v*`.

### Lot 3 : Hors ligne atomique et portabilité liseuses
- **PWA hors ligne atomique** : `manifest.webmanifest`, icônes PNG `180/192/512`, Service Worker vanille (`public/sw.js`), pré-cache versionné généré au build (`precache-manifest.json`, incluant `/livre/pagefind/`, excluant Atkinson et `/downloads/`), bandeau discret d’actualisation sans `skipWaiting` brutal.
- **EPUB 3.3 valide & KePub** : `scripts/build-epub.mjs` (`fflate`, `mimetype` non compressé en entrée #1, 1 XHTML par chapitre, notes popup `epub:type="footnote"`, UUID déterministe valide). Validé en CI par **EPUBCheck v5.2.1** (`0 fatals / 0 errors / 0 warnings`) et converti en `.kepub.epub` par **Kepubify v5.1.0**.
- **Page `/livre/liseuse/` sans JavaScript** : téléchargement direct de l’EPUB (`70 Ko`), lien Send to Kindle, guide Kobo/Tolino/reMarkable/Boox et guide hors ligne iPhone/iPad.
- **Catalogues OPDS 1.2 & 2.0** : `/livre/opds/v1.xml` et `/livre/opds/v2.json`.
- **Trois formats PDF** : A4 imprimable (avec signets), liseuse 6"/7" (`105 × 140 mm`) et tablette stylet 10"/11,8" (`156 × 208 mm` à marge lignée de `58 mm`). En-têtes Typst prêts dans `scripts/templates/`.

## Convention de double versioning

- **Édition du livre** (`src/data/livre.json`, tags Git `livre-v*`) : suit le contenu éditorial (ex. `v0.23`), indépendant du moteur de lecture.
- **Version du moteur de lecture** (`package.json`, tags Git `moteur-v*`) : suit uniquement le système qui affiche et exporte le livre (ex. `v0.9.1`), sans rapport avec la future marketplace Orée.

Les deux historiques sont affichés séparément dans `/livre/changelog/`.

## Architecture en trois couches

1. **Couche Domaine** (`src/models/` et `src/data/`) : zéro dépendance Astro, Svelte ou DOM (`simulations.ts`, `annotations.ts`, `volumes.json`, `glossaire.yaml`, `ecosysteme.json`, `parcours-roles.yaml`, `reperes.yaml`).
2. **Couche Éditoriale** (`src/content/livre/<volume>/*.mdx`) : 4 volumes, 16 chapitres Markdown propres.
3. **Couche Rendu** (`src/components/web/`, `src/layouts/`, `src/pages/`, `src/scripts/`, `src/styles/`).

## Commandes

```bash
npm install
npm test                  # Tests unitaires Vitest (simulations, text-anchor, annotations)
npm run dev               # Serveur local de développement
npm run build             # Astro + Pagefind + EPUB 3.3 + _headers + precache PWA + garde-fou
npm run epub              # Génère uniquement exports/ et dist/livre/downloads/*.epub
npm run pdf               # Génère les 3 PDFs (A4, 6", stylet 10") via Playwright Chromium
npm run export:manuscript # Prépare exports/manuscrit-oree-v023.md
npm run verify            # Audit complet (liens + ancres, CSP, mobile/tablette/desktop, Lots 1-3)
```

## Confidentialité et sécurité

- La note de conservation privée (`Correspondance.md`) ne doit **jamais** entrer dans ce dépôt ni dans `dist/`. `scripts/check-privacy-guard.mjs` s’exécute à chaque build.
- CSP stricte générée par Astro 7 (`SHA-256`, `font-src 'self'`, `worker-src 'self' blob:`, `'wasm-unsafe-eval'`, sans `'strict-dynamic'`) + en-têtes `frame-ancestors 'none'`, `no-cache` sur SW/manifeste et MIME OPDS/EPUB dans `public/_headers`.
- Zéro compte, zéro traceur, zéro appel réseau tiers.

## Déploiement

- **Cloudflare Pages** (`livre-oree`) : branche `main`, build `npm run build`, sortie `dist`, Web Analytics désactivé.
- **Note `diff-editions.json`** : le clone superficiel de Cloudflare Pages ne récupère pas les tags Git `livre-v*` ; avant la publication d’une `v0.24`, figer le diff ou ajouter la récupération des tags à la commande de build Pages.
- **Routage `/livre/`** : géré par le Worker proxy versionné dans `worker/livre-oree-proxy.js` (`worker/wrangler.jsonc`).
