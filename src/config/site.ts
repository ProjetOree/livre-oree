/**
 * Configuration centralisée du livre fondateur d'Orée.
 * Mettre à jour `siteUrl` si un domaine personnalisé est branché sur Cloudflare Pages.
 */
export const SITE_CONFIG = {
  title: "Livre fondateur d’Orée",
  version: "v0.21",
  versionSemver: "0.21.0-poc.1",
  siteUrl: "https://livre-oree.pages.dev",
  repoUrl: "https://github.com/ProjetOree/livre-oree",
  feedbackEmail: "bonjour@oree.example",
  pagesProjectName: "livre-oree",
} as const;
