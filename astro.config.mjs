// @ts-check
import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import svelte from "@astrojs/svelte";
import { unified } from "@astrojs/markdown-remark";
import remarkPolytypo from "remark-polytypo";
import rehypeBlockIds from "./src/lib/rehype-block-ids.mjs";

/**
 * Configuration Astro 7 natif pour le livre fondateur interactif d'Orée.
 *
 * Déployé en projet Cloudflare Pages séparé (`livre-oree.pages.dev`) et monté
 * sous `https://construire-oree.litique.net/livre/` via un Worker proxy dédié.
 * `outDir: "./dist/livre"` permet au même build de fonctionner nativement sur
 * `/livre/` à la fois sur Pages (et previews PR) et derrière le domaine principal.
 */
export default defineConfig({
  site: "https://construire-oree.litique.net/livre",
  base: "/livre",
  outDir: "./dist/livre",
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
      rehypePlugins: [rehypeBlockIds],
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
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
      ],
      scriptDirective: {
        resources: ["'self'", "'wasm-unsafe-eval'"],
        hashes: [],
      },
      styleDirective: {
        resources: ["'self'", "'unsafe-inline'"],
      },
    },
  },
});
