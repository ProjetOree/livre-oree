import { readFileSync } from "node:fs";
import { join } from "node:path";
import yaml from "js-yaml";
import { chargerGlossaire } from "./data-loader";

export interface RepereOccurrence {
  slug: string;
  titre: string;
  volume: string;
  count: number;
}

export interface ReperePersonnage {
  id: string;
  nom: string;
  role: string;
  description: string;
  total: number;
  chapitres: RepereOccurrence[];
}

export interface RepereNotion {
  id: string;
  terme: string;
  categorie: string;
  resume: string;
  total: number;
  chapitres: RepereOccurrence[];
}

export interface RepereVisuel {
  id: string;
  type: "schema" | "simulateur";
  titre: string;
  resume: string;
  slug: string;
  ancre: string;
}

export interface RepereTableau {
  slug: string;
  chapitreTitre: string;
  titre: string;
  ancre: string;
  lignes: number;
}

export interface ParcoursPreset {
  id: string;
  titre: string;
  description: string;
  etapes: { slug: string; titre: string }[];
}

export interface IndexReperes {
  personnages: ReperePersonnage[];
  notions: RepereNotion[];
  visuels: RepereVisuel[];
  tableaux: RepereTableau[];
  parcours: ParcoursPreset[];
}

interface RawYaml {
  personnages: { id: string; nom: string; role: string; description: string; mots: string[] }[];
  visuels: RepereVisuel[];
  parcours: ParcoursPreset[];
}

function nettoyerMdx(raw: string): string {
  return raw
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
    .replace(/^(import|export)\s.+$/gm, "")
    .replace(/<[^>]+>/g, " ");
}

function slugifyTitre(texte: string): string {
  // Reproduit exactement le comportement de github-slugger utilisé par Astro/Remark :
  // conserve les accents Unicode, retire la ponctuation (y compris ’ et •) et remplace chaque espace par -.
  return texte
    .replace(/[`*_~]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s/g, "-");
}

function compterMot(texte: string, mot: string): number {
  const esc = mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Frontière Unicode sûre pour les lettres accentuées françaises
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, "giu");
  return (texte.match(re) ?? []).length;
}

function extraireTableaux(raw: string, slug: string, chapitreTitre: string): RepereTableau[] {
  const corps = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const lignes = corps.split(/\r?\n/);
  const out: RepereTableau[] = [];
  const vus = new Map<string, number>();
  let dernierTitre = chapitreTitre;
  let dernierAncre = slugifyTitre(chapitreTitre);
  let i = 0;

  while (i < lignes.length) {
    const l = lignes[i].trim();
    const hMatch = /^#{2,3}\s+(.+)$/.exec(l);
    if (hMatch) {
      dernierTitre = hMatch[1].trim();
      const base = slugifyTitre(dernierTitre);
      const n = vus.get(base) ?? 0;
      vus.set(base, n + 1);
      dernierAncre = n === 0 ? base : `${base}-${n}`;
      i++;
      continue;
    }
    if (l.startsWith("|") && i + 1 < lignes.length && /^\s*\|[\s:-]+\|/.test(lignes[i + 1])) {
      let rows = 0;
      let j = i + 2;
      while (j < lignes.length && lignes[j].trim().startsWith("|")) {
        rows++;
        j++;
      }
      out.push({
        slug,
        chapitreTitre,
        titre: dernierTitre,
        ancre: dernierAncre,
        lignes: rows,
      });
      i = j;
      continue;
    }
    i++;
  }
  return out;
}

export function construireIndexReperes(
  chapitres: { slug: string; titre: string; volume: string }[],
): IndexReperes {
  const yamlPath = join(process.cwd(), "src", "data", "reperes.yaml");
  const rawYaml = yaml.load(readFileSync(yamlPath, "utf8")) as RawYaml;
  const glossaire = chargerGlossaire();

  const contenus = chapitres.map((c) => {
    const filePath = join(process.cwd(), "src", "content", "livre", `${c.slug}.mdx`);
    try {
      const brut = readFileSync(filePath, "utf8");
      return { ...c, brut, texte: nettoyerMdx(brut) };
    } catch {
      return { ...c, brut: "", texte: "" };
    }
  });

  const personnages: ReperePersonnage[] = rawYaml.personnages
    .map((p) => {
      const occs: RepereOccurrence[] = [];
      let total = 0;
      for (const ch of contenus) {
        const count = p.mots.reduce((acc, m) => acc + compterMot(ch.texte, m), 0);
        if (count > 0) {
          total += count;
          occs.push({ slug: ch.slug, titre: ch.titre, volume: ch.volume, count });
        }
      }
      occs.sort((a, b) => b.count - a.count);
      return { id: p.id, nom: p.nom, role: p.role, description: p.description, total, chapitres: occs };
    })
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total);

  const notions: RepereNotion[] = glossaire.map((t) => {
    const motsCibles = t.terme.includes("/") ? t.terme.split("/").map((x) => x.trim()) : [t.terme];
    const occs: RepereOccurrence[] = [];
    let total = 0;
    for (const ch of contenus) {
      const count = motsCibles.reduce((acc, m) => acc + compterMot(ch.texte, m), 0);
      if (count > 0) {
        total += count;
        occs.push({ slug: ch.slug, titre: ch.titre, volume: ch.volume, count });
      }
    }
    occs.sort((a, b) => b.count - a.count);
    return {
      id: t.id,
      terme: t.terme,
      categorie: t.categorie,
      resume: t.resume,
      total,
      chapitres: occs,
    };
  });

  const tableaux: RepereTableau[] = contenus.flatMap((c) =>
    extraireTableaux(c.brut, c.slug, c.titre),
  );

  return {
    personnages,
    notions,
    visuels: rawYaml.visuels,
    tableaux,
    parcours: rawYaml.parcours,
  };
}
