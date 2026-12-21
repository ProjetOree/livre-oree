/**
 * Préparation Étage 2 (Pandoc 3.15 → Typst 0.15.1 & EPUB3) — Multi-volumes v0.23.
 *
 * Réutilise DIRECTEMENT le modèle économique pur `src/models/simulations.ts`
 * (zéro duplication de formules) et les fichiers `src/data/*`.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import yaml from "js-yaml";
import {
  ATELIER_COUT_5530_V023,
  ATELIER_DEFAUT_V023,
  SCENARIOS_OISEAU_V023,
  formatEuro,
  simulerAtelier,
  simulerOiseau,
} from "../src/models/simulations.ts";

const LIVRE_DIR = resolve("src/content/livre");
const DATA_DIR = resolve("src/data");
const OUT_DIR = resolve("exports");
const PKG = JSON.parse(readFileSync(resolve("package.json"), "utf-8"));
const LIVRE_META = JSON.parse(readFileSync(join(DATA_DIR, "livre.json"), "utf-8"));
const VOLUMES = JSON.parse(readFileSync(join(DATA_DIR, "volumes.json"), "utf-8"));
const EDITION_SLUG = LIVRE_META.edition.replace(/[^a-zA-Z0-9]/g, "");
const OUT_MD = join(OUT_DIR, `manuscrit-oree-${EDITION_SLUG}.md`);

function listerMdx(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) out.push(...listerMdx(full));
    else if (e.endsWith(".mdx")) out.push(full);
  }
  return out;
}

function chargerGlossaireMd() {
  const parsed = yaml.load(readFileSync(join(DATA_DIR, "glossaire.yaml"), "utf-8"));
  return parsed.termes
    .map((t) => `**${t.terme}** *(${t.categorie})*\n: ${t.definition}`)
    .join("\n\n");
}

function tableauOiseauMd() {
  const rows = SCENARIOS_OISEAU_V023.map((sc) => {
    const r = simulerOiseau(sc.parametres);
    return `| ${sc.label} | ${formatEuro(r.partEcho)} | ${formatEuro(r.disponibleCreateur)} | **${formatEuro(r.disponibleOree)}** |`;
  });
  return [
    "",
    "| Hypothèse (300 €, comm. 20 %) | Part d’Écho | Disponible créateur | Disponible Orée |",
    "| :--- | :--- | :--- | :--- |",
    ...rows,
    "",
  ].join("\n");
}

function tableauAtelierMd() {
  const r45 = simulerAtelier(ATELIER_DEFAUT_V023);
  const r5530 = simulerAtelier(ATELIER_COUT_5530_V023);
  return [
    "",
    "| Hypothèse (1 250 € HT, 16 h) | Total des coûts | Disponible / déficit | Prix d’équilibre HT |",
    "| :--- | :--- | :--- | :--- |",
    `| 16 h à 45,00 €/h | ${formatEuro(r45.totalCouts)} | **${formatEuro(r45.disponible)}** | ${formatEuro(r45.prixEquilibreHt)} |`,
    `| 16 h à 55,30 €/h | ${formatEuro(r5530.totalCouts)} | **${formatEuro(r5530.disponible)}** | ${formatEuro(r5530.prixEquilibreHt)} |`,
    "",
  ].join("\n");
}

function nettoyerMdx(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: source };
  const meta = yaml.load(match[1]) || {};
  let body = match[2];

  body = body.replace(/^(import|export)\s.+$/gm, "");
  body = body.replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
  body = body.replace(/<SimulateurOiseau[\s\S]*?\/>/g, tableauOiseauMd());
  body = body.replace(/<SimulateurAtelier[\s\S]*?\/>/g, tableauAtelierMd());
  body = body.replace(/<(?:TrajetCommission|BasculeTempsMarc|FenetreEcho|FriseTransmission|FriseCamille|ComparateurRisque)[\s\S]*?\/>/g, "");
  body = body.replace(/<CarteCanopee[\s\S]*?\/>/g, () => {
    const eco = JSON.parse(readFileSync(join(DATA_DIR, "ecosysteme.json"), "utf-8"));
    return eco.noeuds
      .map((n) => `- **${n.label}** *(${n.roleCourt})* : ${n.description}`)
      .join("\n");
  });
  body = body.replace(/<ArbreRole[\s\S]*?\/>/g, () => {
    const arbre = yaml.load(readFileSync(join(DATA_DIR, "parcours-roles.yaml"), "utf-8"));
    return Object.values(arbre.resultats)
      .map((r) => `- **${r.role}** : ${r.resume}`)
      .join("\n");
  });
  body = body.replace(/<Terme[^>]*>([\s\S]*?)<\/Terme>/g, "$1");
  body = body.replace(/<Renvoi[^>]*titre="([^"]+)"[^>]*\/>/g, "$1");
  body = body.replace(/<Sidenote[^>]*>([\s\S]*?)<\/Sidenote>/g, (_, note) => {
    return `^[${note.replace(/\s+/g, " ").trim()}]`;
  });

  return { meta, body: body.replace(/\n{3,}/g, "\n\n").trim() };
}

function main() {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
  const chapitres = listerMdx(LIVRE_DIR)
    .map((file) => nettoyerMdx(readFileSync(file, "utf-8")))
    .sort((a, b) => (a.meta.ordreGlobal ?? 0) - (b.meta.ordreGlobal ?? 0));

  const sections = [];
  for (const vol of VOLUMES) {
    sections.push(`# ${vol.badge} — ${vol.titre}\n\n*${vol.sousTitre}*`);
    for (const ch of chapitres.filter((c) => c.meta.volume === vol.id)) {
      sections.push(`## ${ch.meta.numero}. ${ch.meta.titre}\n\n*${ch.meta.sousTitre}*\n\n${ch.body}`);
    }
  }

  const frontmatter = [
    "---",
    'title: "Orée — Vivre de ce que l’on aime faire"',
    'lang: "fr-FR"',
    `edition: "${LIVRE_META.editionSemver}"`,
    `date: "${LIVRE_META.dateEdition}"`,
    `moteur: "${PKG.version}"`,
    "---",
  ].join("\n");

  const out = [
    frontmatter,
    ...sections,
    "# Annexe — Glossaire d’Orée",
    chargerGlossaireMd(),
    "",
  ].join("\n\n");

  writeFileSync(OUT_MD, out, "utf-8");
  console.log(`✓ Manuscrit unifié généré : ${OUT_MD} (${chapitres.length} chapitres, 4 volumes, modèle TS pur partagé)`);
}

main();
