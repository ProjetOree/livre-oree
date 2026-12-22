/**
 * Modèle pur des surlignages, marque-pages nommés et notes libres locales.
 *
 * Couche Domaine strictement isolée : zéro dépendance à Astro, Svelte, DOM ou localStorage.
 * Rétrocompatible avec les sauvegardes v1 (`oree-annotations-v1`).
 */

export type CouleurSurlignage = "ambre" | "sauge" | "terracotta" | "bordeaux";
export type TypeAnnotation = "surlignage" | "marque-page" | "note-libre";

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
  type?: TypeAnnotation;
  titre?: string;
  tags?: string[];
  blockId?: string;
  startOffset?: number;
  endOffset?: number;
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

export interface ExportMeta {
  edition?: string;
  moteur?: string;
  dateExport?: string;
  auteur?: string;
}

export interface NouvellesDonneesAnnotation {
  type?: TypeAnnotation;
  titre?: string;
  tags?: string[] | string;
  blockId?: string;
  startOffset?: number;
  endOffset?: number;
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
const VALID_TYPES = new Set<TypeAnnotation>(["surlignage", "marque-page", "note-libre"]);

export function estCouleurValide(val: unknown): val is CouleurSurlignage {
  return typeof val === "string" && VALID_COLORS.has(val as CouleurSurlignage);
}

export function estTypeValide(val: unknown): val is TypeAnnotation {
  return typeof val === "string" && VALID_TYPES.has(val as TypeAnnotation);
}

export function typeAnnotation(ann: Annotation): TypeAnnotation {
  return estTypeValide(ann.type) ? ann.type : "surlignage";
}

export function normaliserCitation(texte: string): string {
  return texte.replace(/\s+/g, " ").replace(/\s*#\s*$/, "").trim();
}

export function normaliserTags(raw: string[] | string | undefined): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(/[,;]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const propre = String(item).trim().replace(/^#+/, "").replace(/\s+/g, " ").trim().slice(0, 32);
    if (!propre) continue;
    const key = propre.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(propre);
  }
  return out.slice(0, 12);
}

export function collecterTags(annotations: readonly Annotation[]): string[] {
  const seen = new Map<string, string>();
  for (const ann of annotations) {
    for (const tag of ann.tags ?? []) {
      const key = tag.toLowerCase();
      if (!seen.has(key)) seen.set(key, tag);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "fr"));
}

export function genererIdAnnotation(maintenant = new Date()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ann-${maintenant.getTime().toString(36)}-${rand}`;
}

export function creerAnnotation(input: NouvellesDonneesAnnotation): Annotation {
  const ts = input.maintenant ?? new Date().toISOString();
  const type = estTypeValide(input.type) ? input.type : "surlignage";
  const citation = normaliserCitation(input.citation);
  if (type !== "note-libre" && citation.length < 3) {
    throw new Error("La citation sélectionnée est trop courte.");
  }
  const couleur = estCouleurValide(input.couleur) ? input.couleur : "ambre";
  const tags = normaliserTags(input.tags);
  const titre = input.titre?.trim().slice(0, 120);
  return {
    id: input.id ?? genererIdAnnotation(new Date(ts)),
    type,
    ...(titre ? { titre } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(input.blockId ? { blockId: input.blockId } : {}),
    ...(typeof input.startOffset === "number" ? { startOffset: input.startOffset } : {}),
    ...(typeof input.endOffset === "number" ? { endOffset: input.endOffset } : {}),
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
  return encodeURIComponent(str).replace(/-/g, "%2D");
}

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

export function labelType(type: TypeAnnotation): string {
  if (type === "marque-page") return "Marque-page";
  if (type === "note-libre") return "Note libre";
  return "Surlignage";
}

function grouperParChapitre(annotations: readonly Annotation[]): Map<string, Annotation[]> {
  const parChapitre = new Map<string, Annotation[]>();
  for (const ann of annotations) {
    const cle = ann.slug || "autres";
    const liste = parChapitre.get(cle) ?? [];
    liste.push(ann);
    parChapitre.set(cle, liste);
  }
  return parChapitre;
}

export function exporterMarkdown(
  annotations: readonly Annotation[],
  meta: ExportMeta = {},
): string {
  const dateExport = meta.dateExport ?? new Date().toISOString();
  if (annotations.length === 0) {
    return "# Mes notes (Orée)\n\nAucun surlignage ni annotation enregistré.\n";
  }

  const parChapitre = grouperParChapitre(annotations);
  const lignes: string[] = [
    "# Mes notes (Orée)",
    "",
    `> Exporté le ${formaterDateFr(dateExport)} · ${annotations.length} entrée${annotations.length > 1 ? "s" : ""}` +
      (meta.edition ? ` · Édition ${meta.edition}` : "") +
      (meta.moteur ? ` · Moteur v${meta.moteur}` : ""),
    "",
  ];

  for (const [, liste] of parChapitre) {
    const premier = liste[0];
    lignes.push(`## ${premier.titreChapitre || premier.slug}`);
    lignes.push("");
    for (const ann of liste) {
      const t = typeAnnotation(ann);
      if (ann.titre) {
        lignes.push(`### ${ann.titre}`);
        lignes.push("");
      }
      if (t !== "note-libre" && ann.citation) {
        lignes.push(`> ${ann.citation}`);
        lignes.push("");
      }
      const tagStr = ann.tags && ann.tags.length > 0 ? ` · #${ann.tags.join(" #")}` : "";
      if (t === "marque-page") {
        lignes.push(`**Marque-page**${ann.note ? ` : ${ann.note}` : ""}${tagStr}`);
      } else if (t === "note-libre") {
        lignes.push(`**Note libre**${ann.note ? ` : ${ann.note}` : ""}${tagStr}`);
      } else if (ann.note) {
        lignes.push(`**Annotation** *(${labelCouleur(ann.couleur)})* : ${ann.note}${tagStr}`);
      } else {
        lignes.push(`*Surlignage ${labelCouleur(ann.couleur)}*${tagStr}`);
      }
      if (ann.urlChapitre) {
        const lien =
          t === "note-libre"
            ? ann.urlChapitre
            : genererLienTextFragment(ann.urlChapitre, ann.citation, ann.contexteAvant, ann.contexteApres);
        lignes.push(`[Ouvrir le passage](${lien}) · ${formaterDateFr(ann.modifieLe)}`);
      }
      lignes.push("");
    }
  }

  return lignes.join("\n").trim() + "\n";
}

export function exporterObsidian(
  annotations: readonly Annotation[],
  meta: ExportMeta = {},
): string {
  const dateExport = (meta.dateExport ?? new Date().toISOString()).slice(0, 10);
  const tousTags = collecterTags(annotations);
  const fm = [
    "---",
    'title: "Notes de lecture : Orée"',
    `edition: "${meta.edition ?? "v0.23"}"`,
    meta.moteur ? `moteur: "${meta.moteur}"` : null,
    `date: ${dateExport}`,
    `total: ${annotations.length}`,
    `tags: [${["oree", "lecture", ...tousTags.map((t) => t.toLowerCase().replace(/\s+/g, "-"))].join(", ")}]`,
    'source: "https://construire-oree.litique.net/livre"',
    "---",
    "",
  ]
    .filter((l): l is string => l !== null)
    .join("\n");
  return fm + exporterMarkdown(annotations, meta);
}

function escapeCsvCell(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

/**
 * Export CSV conforme aux en-têtes officiels d'import Readwise :
 * Highlight,Title,Author,URL,Note,Location,Date
 */
export function exporterReadwiseCsv(
  annotations: readonly Annotation[],
  meta: ExportMeta = {},
): string {
  const header = "Highlight,Title,Author,URL,Note,Location,Date";
  const rows = annotations
    .filter((a) => Boolean(a.citation || a.note))
    .map((a) => {
      const t = typeAnnotation(a);
      const highlight = t === "note-libre" ? a.note : a.citation;
      const note =
        t === "note-libre"
          ? a.titre ?? ""
          : [a.titre ? `[${a.titre}]` : "", a.note, a.tags?.length ? a.tags.map((x) => `#${x}`).join(" ") : ""]
              .filter(Boolean)
              .join(" ");
      const url = a.urlChapitre
        ? genererLienTextFragment(a.urlChapitre, a.citation, a.contexteAvant, a.contexteApres)
        : "https://construire-oree.litique.net/livre/";
      const cols = [
        highlight,
        a.titreChapitre || `Orée ${meta.edition ?? ""}`.trim(),
        meta.auteur ?? "Projet Orée",
        url,
        note,
        a.blockId ?? "",
        a.modifieLe.slice(0, 10),
      ];
      return cols.map((c) => escapeCsvCell(String(c ?? ""))).join(",");
    });
  return [header, ...rows].join("\n") + "\n";
}

export function exporterZoteroRis(
  annotations: readonly Annotation[],
  meta: ExportMeta = {},
): string {
  const dateExport = (meta.dateExport ?? new Date().toISOString()).slice(0, 10).replace(/-/g, "/");
  const blocs: string[] = [];
  if (annotations.length === 0) {
    return [
      "TY  - BOOK",
      "AU  - Projet Orée",
      "TI  - Vivre de ce que l'on aime faire",
      `ET  - ${meta.edition ?? "v0.23"}`,
      `DA  - ${dateExport}`,
      "UR  - https://construire-oree.litique.net/livre/",
      "ER  - ",
    ].join("\n") + "\n";
  }
  for (const a of annotations) {
    const lignes = [
      "TY  - BOOK",
      `AU  - ${meta.auteur ?? "Projet Orée"}`,
      `TI  - ${a.titre || a.titreChapitre || "Orée"}`,
      `T2  - Vivre de ce que l'on aime faire (${a.edition || meta.edition || "v0.23"})`,
      `DA  - ${a.modifieLe.slice(0, 10).replace(/-/g, "/")}`,
      a.urlChapitre ? `UR  - ${a.urlChapitre}` : "",
    ].filter(Boolean);
    for (const tag of a.tags ?? []) lignes.push(`KW  - ${tag}`);
    const noteBody = [a.citation ? `« ${a.citation} »` : "", a.note].filter(Boolean).join(" | ");
    if (noteBody) lignes.push(`N1  - ${noteBody.replace(/\r?\n/g, " ")}`);
    lignes.push("ER  - ");
    blocs.push(lignes.join("\n"));
  }
  return blocs.join("\n\n") + "\n";
}

export function exporterZoteroCslJson(
  annotations: readonly Annotation[],
  meta: ExportMeta = {},
): string {
  const items = annotations.map((a) => ({
    id: a.id,
    type: "chapter",
    title: a.titre || a.titreChapitre || "Orée",
    "container-title": `Orée : Vivre de ce que l’on aime faire (${a.edition || meta.edition || "v0.23"})`,
    author: [{ literal: meta.auteur ?? "Projet Orée" }],
    URL: a.urlChapitre || "https://construire-oree.litique.net/livre/",
    issued: {
      "date-parts": [a.modifieLe.slice(0, 10).split("-").map((n) => Number(n) || 0)],
    },
    note: [a.citation ? `« ${a.citation} »` : "", a.note, a.tags?.length ? `Tags : ${a.tags.join(", ")}` : ""]
      .filter(Boolean)
      .join("\n"),
  }));
  return JSON.stringify(items, null, 2) + "\n";
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function exporterHtmlAutonome(
  annotations: readonly Annotation[],
  meta: ExportMeta = {},
): string {
  const dateExport = formaterDateFr(meta.dateExport ?? new Date().toISOString());
  const parChapitre = grouperParChapitre(annotations);
  const sections: string[] = [];

  for (const [, liste] of parChapitre) {
    const titreChap = escapeHtml(liste[0].titreChapitre || liste[0].slug);
    const items = liste.map((a) => {
      const t = typeAnnotation(a);
      const col = escapeHtml(a.couleur);
      const tagsHtml =
        a.tags && a.tags.length > 0
          ? `<p class="tags">${a.tags.map((tag) => `<span>#${escapeHtml(tag)}</span>`).join(" ")}</p>`
          : "";
      const head = a.titre ? `<h3>${escapeHtml(a.titre)}</h3>` : "";
      const quote = t !== "note-libre" && a.citation ? `<blockquote>${escapeHtml(a.citation)}</blockquote>` : "";
      const note = a.note ? `<p class="note">${escapeHtml(a.note)}</p>` : "";
      return `<article class="card c-${col}"><div class="meta">${escapeHtml(labelType(t))} · ${escapeHtml(labelCouleur(a.couleur))} · ${escapeHtml(formaterDateFr(a.modifieLe))}</div>${head}${quote}${note}${tagsHtml}</article>`;
    });
    sections.push(`<section><h2>${titreChap}</h2>${items.join("")}</section>`);
  }

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mes notes : Orée (${escapeHtml(meta.edition ?? "v0.23")})</title>
<style>
body{margin:0;padding:2rem 1.2rem;background:#faf8f5;color:#2c2825;font:16px/1.6 system-ui,-apple-system,sans-serif}
main{max-width:48rem;margin:0 auto}
h1{font-family:Georgia,serif;color:#182b22;margin:0 0 .35rem}
.sub{color:#5d5148;margin:0 0 2rem;font-size:.92rem}
h2{font-family:Georgia,serif;color:#182b22;border-bottom:1px solid #d8d0c6;padding-bottom:.3rem;margin:2rem 0 1rem}
.card{background:#fff;border:1px solid #d8d0c6;border-left:4px solid #b5743c;border-radius:8px;padding:1rem;margin-bottom:1rem}
.c-sauge{border-left-color:#4a6a4f}.c-terracotta{border-left-color:#9e472a}.c-bordeaux{border-left-color:#6b2d3e}
.meta{font-size:.78rem;color:#5d5148;margin-bottom:.4rem}
h3{margin:.2rem 0 .4rem;font-size:1.02rem;color:#182b22}
blockquote{margin:.4rem 0;padding:.45rem .8rem;background:#f5efe2;border-radius:4px;font-family:Georgia,serif}
.note{margin:.5rem 0 0;white-space:pre-wrap}
.tags{margin:.5rem 0 0;font-size:.82rem;color:#5d5148}
.tags span{background:#f2ece1;border-radius:999px;padding:.1rem .45rem;margin-right:.25rem}
@media print{body{background:#fff;padding:0}}
</style>
</head>
<body><main>
<h1>Mes notes : Orée</h1>
<p class="sub">${annotations.length} entrée${annotations.length > 1 ? "s" : ""} · Édition ${escapeHtml(meta.edition ?? "v0.23")} · Exporté le ${escapeHtml(dateExport)}</p>
${sections.length > 0 ? sections.join("") : "<p>Aucune note enregistrée.</p>"}
</main></body></html>
`;
}

export function exporterJson(
  annotations: readonly Annotation[],
  meta: ExportMeta = {},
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

export function importerJson(raw: string): { ok: true; annotations: Annotation[] } | { ok: false; erreur: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, erreur: "Le fichier n’est pas un format JSON valide." };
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
    return { ok: false, erreur: "Structure non reconnue." };
  }

  const valides: Annotation[] = [];
  for (const item of items as unknown[]) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const type = estTypeValide(obj.type) ? obj.type : "surlignage";
    const citationRaw = typeof obj.citation === "string" ? normaliserCitation(obj.citation) : "";
    const noteRaw = typeof obj.note === "string" ? obj.note.trim() : "";
    if (typeof obj.slug !== "string") continue;
    if (type !== "note-libre" && citationRaw.length < 3) continue;
    if (type === "note-libre" && !noteRaw && !obj.titre) continue;
    const ts = typeof obj.creeLe === "string" ? obj.creeLe : new Date().toISOString();
    const tags = Array.isArray(obj.tags) ? normaliserTags(obj.tags as string[]) : [];
    const titre = typeof obj.titre === "string" && obj.titre.trim() ? obj.titre.trim().slice(0, 120) : undefined;
    valides.push({
      id: typeof obj.id === "string" && obj.id.trim() ? obj.id : genererIdAnnotation(),
      type,
      ...(titre ? { titre } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      ...(typeof obj.blockId === "string" && obj.blockId ? { blockId: obj.blockId } : {}),
      ...(typeof obj.startOffset === "number" ? { startOffset: obj.startOffset } : {}),
      ...(typeof obj.endOffset === "number" ? { endOffset: obj.endOffset } : {}),
      slug: obj.slug,
      titreChapitre: typeof obj.titreChapitre === "string" ? obj.titreChapitre : obj.slug,
      urlChapitre: typeof obj.urlChapitre === "string" ? obj.urlChapitre : "",
      edition: typeof obj.edition === "string" ? obj.edition : "",
      citation: citationRaw,
      contexteAvant: typeof obj.contexteAvant === "string" ? obj.contexteAvant.slice(-40) : "",
      contexteApres: typeof obj.contexteApres === "string" ? obj.contexteApres.slice(0, 40) : "",
      couleur: estCouleurValide(obj.couleur) ? obj.couleur : "ambre",
      note: noteRaw,
      creeLe: ts,
      modifieLe: typeof obj.modifieLe === "string" ? obj.modifieLe : ts,
    });
  }

  if (valides.length === 0) {
    return { ok: false, erreur: "Aucune note valide trouvée dans ce fichier." };
  }

  return { ok: true, annotations: valides };
}

export function fusionnerAnnotations(
  existantes: readonly Annotation[],
  ajoutees: readonly Annotation[],
): { liste: Annotation[]; nombreAjoutees: number } {
  const byId = new Map<string, Annotation>();
  const byKey = new Set<string>();
  for (const a of existantes) {
    byId.set(a.id, a);
    byKey.add(`${typeAnnotation(a)}::${a.slug}::${a.citation}::${a.titre ?? ""}`);
  }
  let nombreAjoutees = 0;
  for (const a of ajoutees) {
    const key = `${typeAnnotation(a)}::${a.slug}::${a.citation}::${a.titre ?? ""}`;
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
      "\n\n[… Suite tronquée pour tenir dans l’URL : copiez ou joignez l’export complet depuis « Mes notes ».]",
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
