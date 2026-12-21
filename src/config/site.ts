/**
 * Configuration centralisée du livre fondateur d'Orée.
 * Le livre est monté sous `/livre` sur `https://construire-oree.litique.net/livre`.
 */
export const BASE_PATH = "/livre";

export const SITE_CONFIG = {
  title: "Livre fondateur d’Orée",
  version: "v0.21",
  versionSemver: "0.21.0-poc.2",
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
