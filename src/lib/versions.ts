import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface MetaLivre {
  edition: string;
  editionSemver: string;
  dateEdition: string;
  statutEditorial: string;
  hypothesesEconomiques: string;
}

const ROOT = process.cwd();

/**
 * Source unique côté serveur séparant strictement :
 * - l'édition éditoriale du livre (`src/data/livre.json`, tags Git `livre-v*`),
 * - la version technique du moteur de lecture (`package.json`, tags Git `moteur-v*`),
 *   indépendante de la future marketplace Orée (inexistante au Point Zéro).
 */
export function chargerVersions(): { livre: MetaLivre; moteur: string } {
  const livre = JSON.parse(
    readFileSync(join(ROOT, "src", "data", "livre.json"), "utf-8"),
  ) as MetaLivre;
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf-8")) as {
    version: string;
  };
  return { livre, moteur: pkg.version };
}
