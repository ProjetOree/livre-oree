// @ts-check
import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import svelte from "@astrojs/svelte";
import { unified } from "@astrojs/markdown-remark";
import remarkPolytypo from "remark-polytypo";

/**
 * Configuration Astro 7 natif pour le livre fondateur interactif d'Orée.
 *
 * Points clés issus de l'architecture validée :
 * - Pas de Starlight : liberté typographique « beau livre » + notes marginales.
 * - Astro 7 utilisant Sätteri (Rust) par défaut, on réactive explicitement
 *   le processeur JavaScript unified() via @astrojs/markdown-remark afin
 *   d'exécuter remark-polytypo (typographie française : guillemets, espaces fines).
 * - security.csp génère automatiquement les empreintes SHA-256 des îlots Svelte 5
 *   sans recourir à 'strict-dynamic' (incompatible avec l'hydratation Astro).
 *   La directive frame-ancestors 'none' est servie en en-tête HTTP dans public/_headers.
 */
export default defineConfig({
  site: "https://livre-oree.pages.dev",
  vite: {
    build: {
      // Évite l'inlining des petits sous-ensembles .woff2 en data: URI afin de conserver font-src 'self' strict.
      assetsInlineLimit: 0,
    },
  },
  integrations: [
    mdx({
      extendMarkdownConfig: true,
    }),
    svelte(),
  ],
  markdown: {
    syntaxHighlight: "prism",
    processor: unified({
      remarkPlugins: [
        [
          remarkPolytypo,
          {
            locale: "fr-FR",
            dialect: "mdx",
          },
        ],
      ],
    }),
  },
  security: {
    csp: {
      algorithm: "SHA-256",
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
      ],
      scriptDirective: {
        resources: ["'self'"],
        hashes: [
          // Permet le micro-script synchrone d'initialisation de thème/profil (CLS nul) si haché automatiquement par Astro
        ],
      },
      styleDirective: {
        resources: ["'self'", "'unsafe-inline'"],
      },
    },
  },
});
