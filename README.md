# Livre fondateur interactif d’Orée (`livre-oree`)

Projet autonome séparé du hub principal `Construire Orée`, implémentant l’architecture recommandée par la recherche approfondie fin 2026 :

- **URL publique finale :** `https://construire-oree.litique.net/livre/` (routée par le Worker proxy `livre-oree-proxy` vers le projet Cloudflare Pages séparé `livre-oree.pages.dev`)
- **Surlignages & annotations locales :** 4 couleurs, notes personnelles, carnet `/livre/mes-notes/`, export `.md` / `.json`, import sans doublon, partage par lien Text Fragment, e-mail ou Issue GitHub (100 % `localStorage`, zéro compte, zéro serveur, zéro traceur).
- **Moteur éditorial :** Astro 7 natif (`base: "/livre"`, `outDir: "./dist/livre"`) + Content Collections typées (Zod 4) + MDX
- **Typographie française automatique :** `remark-polytypo` exécuté via `@astrojs/markdown-remark` (`markdown.processor: unified()`) — contournant volontairement le moteur Rust Sätteri pour conserver les espaces fines insécables et guillemets français
- **Interactivité paresseuse :** îlots **Svelte 5** (runes `$state` / `$derived`) hydratés uniquement via `client:visible` ; **0 Ko de runtime framework** sur les chapitres purement narratifs
- **Recherche française :** **Pagefind** chargé à la demande dans un `<dialog>` natif
- **Sécurité :** `security.csp` natif Astro 7 (empreintes SHA-256, sans `'strict-dynamic'`) + en-tête `frame-ancestors 'none'` dans `public/_headers`
- **Double pipeline d’export :**
  1. Agile : route `/imprimer` (`noindex`, `data-pagefind-ignore`) + Playwright Chromium (`outline: true, tagged: true`)
  2. Édition majeure v1.0 : `scripts/export-manuscript.mjs` → Pandoc 3.15 → Typst 0.15.1 (PDF/A + PDF/UA-1) et EPUB3

## Convention de double versioning

- **Édition du livre** (`src/data/livre.json`, tags Git `livre-v*`) : suit le contenu éditorial (ex. `v0.21` → `v0.22` → `v1.0`), archivé sur Zenodo / DOI.
- **Version du moteur de lecture** (`package.json`, tags Git `moteur-v*`) : suit le système qui affiche et exporte le livre (Astro, Svelte 5, Pagefind, scripts PDF/EPUB — ex. `v0.2.0`), sans rapport avec la future marketplace Orée.

Les deux historiques sont affichés séparément dans `/livre/changelog/` (`src/data/changelog.json`).

## Convention de double versioning

- **Édition du livre** (`src/data/livre.json`, tags Git `livre-v*`) : suit le contenu éditorial (ex. `v0.21` → `v0.22` → `v1.0`), archivé sur Zenodo / DOI.
- **Version du moteur de lecture** (`package.json`, tags Git `moteur-v*`) : suit le système qui affiche et exporte le livre (Astro, Svelte 5, Pagefind, scripts PDF/EPUB — ex. `v0.2.0`), sans rapport avec la future marketplace Orée.

Les deux historiques sont affichés séparément dans `/livre/changelog/` (`src/data/changelog.json`).

## Architecture en trois couches strictement cloisonnées

1. **Couche Domaine** (`src/models/` et `src/data/`) — zéro dépendance Astro, Svelte ou DOM.
   - `src/models/remuneration.ts` : modèle économique pur Flux 1 (aligné sur le *Blueprint Technique & Fiscal d’Orée*, §3), testé par Vitest.
   - `src/data/glossaire.yaml` : définitions canoniques (source unique des popovers, de `/glossaire` et de l’annexe PDF).
   - `src/data/ecosysteme.json` : graphe déclaratif de la Canopée et des collèges SCIC.
   - `src/data/comparateur.json` : comparateur des circuits de vente.
   - `src/data/parcours-roles.yaml` : arbre de décision « Quel rôle pour moi ? ».
2. **Couche Éditoriale** (`src/content/livre/*.mdx`) — prose Markdown propre ponctuée de balises déclaratives stables.
3. **Couche Rendu** (`src/components/web/`, `src/components/print/`, `src/layouts/`, `src/styles/`).

## Commandes

```bash
npm install
npm test                  # Tests unitaires Vitest du modèle économique pur
npm run dev               # Serveur local de développement
npm run build             # Build Astro + index Pagefind + garde-fou confidentialité
npm run preview           # Tester le site compilé (incl. recherche Pagefind)
npm run pdf               # Générer exports/oree-livre-v021.pdf via Playwright Chromium
npm run export:manuscript # Préparer exports/manuscrit-oree-v021.md (Pandoc/Typst/EPUB3)
```

## Routage sous `construire-oree.litique.net/livre/`

Le projet Cloudflare Pages `livre-oree` reste totalement séparé du hub `Construire Orée`. Un Worker proxy minimal versionné dans [`worker/livre-oree-proxy.js`](worker/livre-oree-proxy.js) ([`worker/wrangler.jsonc`](worker/wrangler.jsonc)) intercepte uniquement :

- `construire-oree.litique.net/livre` (redirection `301` → `/livre/`)
- `construire-oree.litique.net/livre/*` (proxy `GET`/`HEAD` vers `https://livre-oree.pages.dev/livre/*` avec conservation des en-têtes CSP, cache et `X-Robots-Tag`)

> Note : le CNAME `construire-oree.litique.net` sur la zone `litique.net` doit rester en mode **Proxied** pour que les Workers Routes s’exécutent. Si la zone active *Web Analytics (auto-inject)* ou *JS Detections*, la CSP stricte du livre les bloque automatiquement afin de préserver l’engagement zéro traceur.

## Isolation stricte de la note de conservation privée

La note de conservation privée ne doit **jamais** entrer dans ce dépôt (ni branche, ni brouillon `draft: true`). Elle vit dans un dépôt Git privé physiquement séparé et est compilée localement. Le script `scripts/check-privacy-guard.mjs` s’exécute automatiquement après chaque build pour bloquer toute fuite éventuelle dans `dist/`.

## Déploiement sur Cloudflare Pages

Le dépôt est prêt pour **Cloudflare Pages** (`.node-version`, `wrangler.jsonc`, `public/_headers` et page `404.astro`).

### Option A — Intégration Git recommandée (previews automatiques par PR)

1. Créer le dépôt séparé sur GitHub (ex. `ProjetOree/livre-oree`) et pousser la branche `main`.
2. Dans **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, sélectionner ce dépôt.
3. Renseigner les paramètres de build :
   - **Framework preset :** `Astro`
   - **Production branch :** `main`
   - **Build command :** `npm run build` *(lance `astro build`, l’indexation `pagefind` et le garde-fou de confidentialité)*
   - **Build output directory :** `dist`
4. Désactiver Cloudflare Web Analytics (zéro traceur).
5. Mettre à jour `siteUrl` dans `src/config/site.ts` et `site` dans `astro.config.mjs` si l’URL `*.pages.dev` ou un domaine personnalisé diffère.

### Option B — Déploiement direct via Wrangler

```bash
npm run build
npx wrangler pages deploy dist --project-name=livre-oree
```

## Stratégie d’hébergement (0 € à ~0,93 €/mois)

- **Phase Point Zéro :** Cloudflare Pages (0 €, aperçus automatiques par PR).
- **Production souveraine UE (option future) :** `statichost.eu` Hobby (0 €, zéro log IP) ou Bunny.net Edge Storage + CDN (~0,93 €/mois, Edge Rules CSP complètes).
