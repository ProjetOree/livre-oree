import { readFileSync } from "node:fs";
import { join } from "node:path";
import yaml from "js-yaml";

export interface TermeGlossaire {
  id: string;
  terme: string;
  categorie: string;
  resume: string;
  definition: string;
  ref: string;
}

export interface VolumeMeta {
  id: "manifeste" | "livre-fondateur" | "fonctionnement" | "cahier-de-recherche";
  numero: number;
  titre: string;
  sousTitre: string;
  badge: string;
  resume: string;
  couleur: string;
  premierChapitre: string;
}

export interface NoeudEcosysteme {
  id: string;
  label: string;
  roleCourt: string;
  persona: string;
  college: string;
  x: number;
  y: number;
  couleur: string;
  estCentre: boolean;
  description: string;
  engagement: string;
}

export interface FluxEcosysteme {
  de: string;
  vers: string;
  type: "valeur" | "decisions" | "entraide";
  label: string;
}

export interface DonneesEcosysteme {
  titre: string;
  sousTitre: string;
  noteStatut: string;
  noeuds: NoeudEcosysteme[];
  flux: FluxEcosysteme[];
}

export interface ChoixArbre {
  label: string;
  vers: string;
}

export interface EtapeArbre {
  question: string;
  choix: ChoixArbre[];
}

export interface ResultatArbre {
  role: string;
  couleur: string;
  resume: string;
  action: string;
  lien: string;
}

export interface DonneesArbreRoles {
  titre: string;
  sousTitre: string;
  depart: string;
  etapes: Record<string, EtapeArbre>;
  resultats: Record<string, ResultatArbre>;
}

const DATA_DIR = join(process.cwd(), "src", "data");

let cachedGlossaire: TermeGlossaire[] | null = null;
let cachedVolumes: VolumeMeta[] | null = null;

export function chargerVolumes(): VolumeMeta[] {
  if (cachedVolumes) return cachedVolumes;
  const raw = readFileSync(join(DATA_DIR, "volumes.json"), "utf-8");
  cachedVolumes = JSON.parse(raw) as VolumeMeta[];
  return cachedVolumes;
}

export function trouverVolume(id: string): VolumeMeta | undefined {
  return chargerVolumes().find((v) => v.id === id);
}

export function chargerGlossaire(): TermeGlossaire[] {
  if (cachedGlossaire) return cachedGlossaire;
  const raw = readFileSync(join(DATA_DIR, "glossaire.yaml"), "utf-8");
  const parsed = yaml.load(raw) as { termes: TermeGlossaire[] };
  cachedGlossaire = parsed.termes;
  return cachedGlossaire;
}

export function trouverTerme(id: string): TermeGlossaire | undefined {
  return chargerGlossaire().find((t) => t.id === id);
}

export function chargerEcosysteme(): DonneesEcosysteme {
  const raw = readFileSync(join(DATA_DIR, "ecosysteme.json"), "utf-8");
  return JSON.parse(raw) as DonneesEcosysteme;
}

export function chargerArbreRoles(): DonneesArbreRoles {
  const raw = readFileSync(join(DATA_DIR, "parcours-roles.yaml"), "utf-8");
  return yaml.load(raw) as DonneesArbreRoles;
}

export interface EntreeChangelog {
  version: string;
  date: string;
  statut: string;
  resume: string;
  changements: string[];
}

export interface DonneesChangelog {
  editions: EntreeChangelog[];
  moteur: EntreeChangelog[];
}

export function chargerChangelog(): DonneesChangelog {
  const raw = readFileSync(join(DATA_DIR, "changelog.json"), "utf-8");
  return JSON.parse(raw) as DonneesChangelog;
}
