/**
 * Modèle pur des surlignages et annotations locales du lecteur.
 *
 * Couche Domaine strictement isolée : zéro dépendance à Astro, Svelte, DOM ou localStorage.
 * Réutilisable dans les tests Vitest, le moteur client de lecture et un futur export externe.
 *
 * Confidentialité : les annotations restent 100 % côté client (localStorage).
 * Le lecteur choisit explicitement s'il exporte (.md / .json) ou partage (e-mail / Issue Git).
 */

export type CouleurSurlignage = "ambre" | "sauge" | "terracotta" | "bordeaux";

export const COULEURS_SURLIGNAGE: readonly {
  id: CouleurSurlignage;
  label: string;
  hex: string;
}[] = Object.freeze([
  { id: "ambre", label: "Ambre", hex: "#c88a56" },
  { id: "sauge", label: "Sauge", hex: "#4a6a4f" },
  { id: "terracotta", label: "Terre cuite", hex: "#9e472a" },
  { id: "bordeaux", label: "Bordeaux", hex: "#6b2d3e" },
]);

export interface Annotation {
  id: string;
  slug: string;
  titreChapitre: string;
  urlChapitre: string;
  edition: string;
  citation: string;
  contexteAvant: string;
  contexteApres: string;
  couleur: CouleurSurlignage;
  note: string;
  creeLe: string;
  modifieLe: string;
}

export interface ExportAnnotationsV1 {
  format: "oree-annotations";
  schemaVersion: 1;
  exporteLe: string;
  edition?: string;
  moteur?: string;
  total: number;
  annotations: Annotation[];
}

export interface NouvellesDonneesAnnotation {
  slug: string;
  titreChapitre: string;
  urlChapitre: string;
  edition: string;
  citation: string;
  contexteAvant?: string;
  contexteApres?: string;
  couleur?: CouleurSurlignage;
  note?: string;
  id?: string;
  maintenant?: string;
}

const VALID_COLORS = new Set<CouleurSurlignage>(["ambre", "sauge", "terracotta", "bordeaux"]);

export function estCouleurValide(val: unknown): val is CouleurSurlignage {
  return typeof val === "string" && VALID_COLORS.has(val as CouleurSurlignage);
}

export function normaliserCitation(texte: string): string {
  return texte.replace(/\s+/g, " ").replace(/\s*#\s*$/, "").trim();
}

export function genererIdAnnotation(maintenant = new Date()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ann-${maintenant.getTime().toString(36)}-${rand}`;
}

export function creerAnnotation(input: NouvellesDonneesAnnotation): Annotation {
  const ts = input.maintenant ?? new Date().toISOString();
  const citation = normaliserCitation(input.citation);
  if (citation.length < 3) {
    throw new Error("La citation sélectionnée est trop courte.");
  }
  const couleur = estCouleurValide(input.couleur) ? input.couleur : "ambre";
  return {
    id: input.id ?? genererIdAnnotation(new Date(ts)),
    slug: input.slug,
    titreChapitre: input.titreChapitre.trim(),
    urlChapitre: input.urlChapitre.trim(),
    edition: input.edition.trim(),
    citation,
    contexteAvant: (input.contexteAvant ?? "").slice(-40),
    contexteApres: (input.contexteApres ?? "").slice(0, 40),
    couleur,
    note: (input.note ?? "").trim(),
    creeLe: ts,
    modifieLe: ts,
  };
}

export function filtrerAnnotationsParChapitre(
  annotations: readonly Annotation[],
  slug: string,
): Annotation[] {
  return annotations.filter((a) => a.slug === slug);
}

export function trierAnnotations(annotations: readonly Annotation[]): Annotation[] {
  return [...annotations].sort((a, b) => b.modifieLe.localeCompare(a.modifieLe));
}

function encodeFragmentPart(str: string): string {
  // La spec W3C Text Fragment exige l'encodage de `-` et `,` pour éviter toute confusion avec les délimiteurs.
  return encodeURIComponent(str).replace(/-/g, "%2D");
}

/**
 * Construit un lien W3C Text Fragment (`#:~:text=...`) ouvrant le passage surligné
 * dans Chrome, Edge, Safari et Firefox récents.
 */
export function genererLienTextFragment(
  urlChapitre: string,
  citation: string,
  contexteAvant = "",
  contexteApres = "",
): string {
  const base = urlChapitre.split("#")[0];
  const propre = normaliserCitation(citation);
  if (!propre) return base;

  let fragment: string;
  if (propre.length <= 120) {
    const start = encodeFragmentPart(propre);
    const prefix = contexteAvant.trim().split(/\s+/).slice(-3).join(" ");
    const suffix = contexteApres.trim().split(/\s+/).slice(0, 3).join(" ");
    if (prefix && suffix) {
      fragment = `${encodeFragmentPart(prefix)}-,${start},-${encodeFragmentPart(suffix)}`;
    } else if (prefix) {
      fragment = `${encodeFragmentPart(prefix)}-,${start}`;
    } else {
      fragment = start;
    }
  } else {
    const mots = propre.split(/\s+/);
    const debut = mots.slice(0, 6).join(" ");
    const fin = mots.slice(-6).join(" ");
    fragment = `${encodeFragmentPart(debut)},${encodeFragmentPart(fin)}`;
  }

  return `${base}#:~:text=${fragment}`;
}

export function formaterDateFr(iso: string): string {
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function labelCouleur(couleur: CouleurSurlignage): string {
  return COULEURS_SURLIGNAGE.find((c) => c.id === couleur)?.label ?? couleur;
}

/**
 * Exporte un carnet de lecture en Markdown propre et lisible (Obsidian, Notion, e-mail, GitHub).
 */
export function exporterMarkdown(
  annotations: readonly Annotation[],
  meta: { edition?: string; moteur?: string; dateExport?: string } = {},
): string {
  const dateExport = meta.dateExport ?? new Date().toISOString();
  if (annotations.length === 0) {
    return "# Mes notes — Livre fondateur d’Orée\n\nAucun surlignage ni annotation enregistré.\n";
  }

  const parChapitre = new Map<string, Annotation[]>();
  for (const ann of annotations) {
    const cle = ann.slug || "autres";
    const liste = parChapitre.get(cle) ?? [];
    liste.push(ann);
    parChapitre.set(cle, liste);
  }

  const lignes: string[] = [
    "# Mes notes — Livre fondateur d’Orée",
    "",
    `> Exporté le ${formaterDateFr(dateExport)} · ${annotations.length} note${annotations.length > 1 ? "s" : ""}` +
      (meta.edition ? ` · Édition ${meta.edition}` : "") +
      (meta.moteur ? ` · Moteur v${meta.moteur}` : ""),
    "",
  ];

  for (const [, liste] of parChapitre) {
    const premier = liste[0];
    lignes.push(`## ${premier.titreChapitre || premier.slug}`);
    lignes.push("");
    for (const ann of liste) {
      const lien = genererLienTextFragment(
        ann.urlChapitre,
        ann.citation,
        ann.contexteAvant,
        ann.contexteApres,
      );
      lignes.push(`> ${ann.citation}`);
      lignes.push("");
      if (ann.note) {
        lignes.push(`**Annotation** *(${labelCouleur(ann.couleur)})* : ${ann.note}`);
      } else {
        lignes.push(`*Surlignage ${labelCouleur(ann.couleur)}*`);
      }
      lignes.push(`— [Ouvrir le passage](${lien}) · ${formaterDateFr(ann.modifieLe)}`);
      lignes.push("");
    }
  }

  return lignes.join("\n").trim() + "\n";
}

export function exporterJson(
  annotations: readonly Annotation[],
  meta: { edition?: string; moteur?: string; dateExport?: string } = {},
): string {
  const payload: ExportAnnotationsV1 = {
    format: "oree-annotations",
    schemaVersion: 1,
    exporteLe: meta.dateExport ?? new Date().toISOString(),
    edition: meta.edition,
    moteur: meta.moteur,
    total: annotations.length,
    annotations: [...annotations],
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Valide et importe une sauvegarde JSON (accepte l'enveloppe `oree-annotations` v1
 * ou un tableau brut d'annotations valides). Rejette proprement les entrées invalides.
 */
export function importerJson(raw: string): { ok: true; annotations: Annotation[] } | { ok: false; erreur: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, erreur: "Le fichier n’est pas un JSON valide." };
  }

  let items: unknown;
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    "annotations" in parsed &&
    Array.isArray((parsed as { annotations: unknown }).annotations)
  ) {
    items = (parsed as { annotations: unknown[] }).annotations;
  } else {
    return { ok: false, erreur: "Structure JSON non reconnue (attendu : oree-annotations v1)." };
  }

  const valides: Annotation[] = [];
  for (const item of items as unknown[]) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.slug !== "string" ||
      typeof obj.citation !== "string" ||
      normaliserCitation(obj.citation).length < 3
    ) {
      continue;
    }
    const ts = typeof obj.creeLe === "string" ? obj.creeLe : new Date().toISOString();
    valides.push({
      id: typeof obj.id === "string" && obj.id.trim() ? obj.id : genererIdAnnotation(),
      slug: obj.slug,
      titreChapitre: typeof obj.titreChapitre === "string" ? obj.titreChapitre : obj.slug,
      urlChapitre: typeof obj.urlChapitre === "string" ? obj.urlChapitre : "",
      edition: typeof obj.edition === "string" ? obj.edition : "",
      citation: normaliserCitation(obj.citation),
      contexteAvant: typeof obj.contexteAvant === "string" ? obj.contexteAvant.slice(-40) : "",
      contexteApres: typeof obj.contexteApres === "string" ? obj.contexteApres.slice(0, 40) : "",
      couleur: estCouleurValide(obj.couleur) ? obj.couleur : "ambre",
      note: typeof obj.note === "string" ? obj.note.trim() : "",
      creeLe: ts,
      modifieLe: typeof obj.modifieLe === "string" ? obj.modifieLe : ts,
    });
  }

  if (valides.length === 0) {
    return { ok: false, erreur: "Aucune annotation valide trouvée dans ce fichier." };
  }

  return { ok: true, annotations: valides };
}

/**
 * Fusionne un import avec les notes existantes sans créer de doublon (par id, puis couple slug+citation).
 */
export function fusionnerAnnotations(
  existantes: readonly Annotation[],
  ajoutees: readonly Annotation[],
): { liste: Annotation[]; nombreAjoutees: number } {
  const byId = new Map<string, Annotation>();
  const byKey = new Set<string>();
  for (const a of existantes) {
    byId.set(a.id, a);
    byKey.add(`${a.slug}::${a.citation}`);
  }
  let nombreAjoutees = 0;
  for (const a of ajoutees) {
    const key = `${a.slug}::${a.citation}`;
    if (byId.has(a.id) || byKey.has(key)) continue;
    byId.set(a.id, a);
    byKey.add(key);
    nombreAjoutees += 1;
  }
  return { liste: trierAnnotations([...byId.values()]), nombreAjoutees };
}

const MAX_SHARE_BODY = 1600;

function tronquerPourUrl(texte: string): { corps: string; tronque: boolean } {
  if (texte.length <= MAX_SHARE_BODY) return { corps: texte, tronque: false };
  return {
    corps:
      texte.slice(0, MAX_SHARE_BODY) +
      "\n\n[… Suite tronquée pour tenir dans l’URL — copiez ou joignez l’export Markdown complet depuis « Mes notes ».]",
    tronque: true,
  };
}

export function construireUrlIssueGitHub(
  repoUrl: string,
  annotations: readonly Annotation[],
  edition: string,
): { url: string; tronque: boolean } {
  const md = exporterMarkdown(annotations, { edition });
  const { corps, tronque } = tronquerPourUrl(md);
  const title = encodeURIComponent(
    `[Notes lecteur · ${edition}] ${annotations.length} passage${annotations.length > 1 ? "s" : ""} annoté${annotations.length > 1 ? "s" : ""}`,
  );
  const body = encodeURIComponent(corps);
  return { url: `${repoUrl}/issues/new?title=${title}&body=${body}`, tronque };
}

export function construireUrlMailto(
  email: string,
  annotations: readonly Annotation[],
  edition: string,
): { url: string; tronque: boolean } {
  const md = exporterMarkdown(annotations, { edition });
  const { corps, tronque } = tronquerPourUrl(md);
  const subject = encodeURIComponent(
    `[Livre d’Orée ${edition}] Mes surlignages et annotations (${annotations.length})`,
  );
  const body = encodeURIComponent(corps);
  return { url: `mailto:${email}?subject=${subject}&body=${body}`, tronque };
}
