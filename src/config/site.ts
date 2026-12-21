/**
 * Configuration navigateur-compatible du livre fondateur d'Orée.
 * Les versions (édition du livre vs moteur de lecture) vivent côté serveur
 * dans `src/lib/versions.ts` afin de ne jamais embarquer `package.json` côté client.
 */
export const BASE_PATH = "/livre";

export const SITE_CONFIG = {
  title: "Livre fondateur d’Orée",
  basePath: BASE_PATH,
  originUrl: "https://construire-oree.litique.net",
  siteUrl: "https://construire-oree.litique.net/livre",
  repoUrl: "https://github.com/ProjetOree/livre-oree",
  feedbackEmail: "bonjour@oree.example",
  pagesProjectName: "livre-oree",
} as const;

export function withBase(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (clean === "/") return `${BASE_PATH}/`;
  return `${BASE_PATH}${clean}`;
}
