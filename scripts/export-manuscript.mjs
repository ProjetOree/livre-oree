/**
 * Préparation Étage 2 (Pandoc 3.15 → Typst 0.15.1 & EPUB3).
 *
 * Réutilise DIRECTEMENT le modèle économique pur `src/models/remuneration.ts`
 * (zéro duplication de formules) et les fichiers `src/data/*`.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import yaml from "js-yaml";
import {
  SCENARIOS_PRINT,
  formatEuro,
  simulerRevenuArtisan,
} from "../src/models/remuneration.ts";

const LIVRE_DIR = resolve("src/content/livre");
const DATA_DIR = resolve("src/data");
const OUT_DIR = resolve("exports");
const PKG = JSON.parse(readFileSync(resolve("package.json"), "utf-8"));
const LIVRE_META = JSON.parse(readFileSync(join(DATA_DIR, "livre.json"), "utf-8"));
const EDITION_SLUG = LIVRE_META.edition.replace(/[^a-zA-Z0-9]/g, "");
const OUT_MD = join(OUT_DIR, `manuscrit-oree-${EDITION_SLUG}.md`);

function chargerGlossaireMd() {
  const parsed = yaml.load(readFileSync(join(DATA_DIR, "glossaire.yaml"), "utf-8"));
  return parsed.termes
    .map((t) => `**${t.terme}** *(${t.categorie})*\n: ${t.definition}`)
    .join("\n\n");
}

function tableauSimulateurMd() {
  const rows = SCENARIOS_PRINT.map((sc) => {
    const base = simulerRevenuArtisan({
      ...sc.parametres,
      avecEcho: false,
      avecEclaireur: false,
    });
    const dbl = simulerRevenuArtisan({
      ...sc.parametres,
      avecEcho: true,
      avecEclaireur: true,
    });
    const pct = Math.round(sc.parametres.tauxCommission * 100);
    return `| ${sc.label} | ${formatEuro(base.unitaire.commissionTtc)} (${pct} %) | **${formatEuro(base.unitaire.revenuCreateur)}** | ${formatEuro(base.unitaire.margePlateforme)} / ${formatEuro(dbl.unitaire.margePlateforme)} |`;
  });
  return [
    "",
    "| Scénario type (Flux 1) | Commission TTC | Revenu créateur | Marge Orée (seule / double interm.) |",
    "| :--- | :--- | :--- | :--- |",
    ...rows,
    "",
  ].join("\n");
}

function blockquoteMd(titre, corps) {
  const propre = corps
    .replace(/<\/?p>/g, "\n")
    .replace(/<\/?strong>/g, "**")
    .replace(/<\/?em>/g, "*")
    .replace(/<\/?code>/g, "`")
    .trim()
    .split(/\r?\n/)
    .map((l) => (l.trim() ? `> ${l.trim()}` : ">"))
    .join("\n");
  return `\n> **${titre}**\n>\n${propre}\n`;
}

function nettoyerMdx(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: source };
  const meta = yaml.load(match[1]) || {};
  let body = match[2];

  // Retire les imports / exports MDX et les commentaires JSX
  body = body.replace(/^(import|export)\s.+$/gm, "");
  body = body.replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

  // Substitue les widgets par leurs rendus Markdown statiques (sources Domaine uniques)
  body = body.replace(/<SimulateurArtisan[\s\S]*?\/>/g, tableauSimulateurMd());
  body = body.replace(/<ComparateurPlateformes[\s\S]*?\/>/g, () => {
    const comp = JSON.parse(readFileSync(join(DATA_DIR, "comparateur.json"), "utf-8"));
    return [
      "",
      "| Modèle | Frais fixes | Commission | Statut auteur | Gouvernance |",
      "| :--- | :--- | :--- | :--- | :--- |",
      ...comp.lignes.map(
        (l) =>
          `| ${l.modele} | ${l.fraisFixes} | ${l.commissionMoyenne} | ${l.statutAuteur} | ${l.gouvernance} |`,
      ),
      "",
    ].join("\n");
  });
  body = body.replace(/<CarteCanopee[\s\S]*?\/>/g, () => {
    const eco = JSON.parse(readFileSync(join(DATA_DIR, "ecosysteme.json"), "utf-8"));
    return eco.noeuds
      .map((n) => `- **${n.label}** *(${n.college})* : ${n.description}`)
      .join("\n");
  });
  body = body.replace(/<ArbreRole[\s\S]*?\/>/g, () => {
    const arbre = yaml.load(readFileSync(join(DATA_DIR, "parcours-roles.yaml"), "utf-8"));
    return Object.values(arbre.resultats)
      .map((r) => `- **${r.role}** : ${r.resume}`)
      .join("\n");
  });

  // Notes marginales → vraies notes de bas de page Pandoc (Typst & EPUB3)
  body = body.replace(/<Sidenote[^>]*>([\s\S]*?)<\/Sidenote>/g, (_, note) => {
    const propre = note
      .replace(/<\/?em>/g, "*")
      .replace(/<\/?strong>/g, "**")
      .replace(/<\/?code>/g, "`")
      .replace(/\s+/g, " ")
      .trim();
    return `^[${propre}]`;
  });
  body = body.replace(/<Terme[^>]*>([\s\S]*?)<\/Terme>/g, "$1");
  body = body.replace(/<Renvoi[^>]*titre="([^"]+)"[^>]*\/>/g, "$1");
  body = body.replace(
    /<Approfondir[^>]*titre="([^"]+)"[^>]*>([\s\S]*?)<\/Approfondir>/g,
    (_, titre, corps) => blockquoteMd(titre, corps),
  );
  body = body.replace(
    /<EncartProfil[^>]*titre="([^"]+)"[^>]*>([\s\S]*?)<\/EncartProfil>/g,
    (_, titre, corps) => blockquoteMd(titre, corps),
  );
  body = body.replace(/<\/?p>/g, "");
  body = body.replace(/<\/?strong>/g, "**");
  body = body.replace(/<\/?em>/g, "*");
  body = body.replace(/<\/?code>/g, "`");

  return { meta, body: body.replace(/\n{3,}/g, "\n\n").trim() };
}

function main() {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
  const files = readdirSync(LIVRE_DIR).filter((f) => f.endsWith(".mdx")).sort();
  const sections = [];

  for (const f of files) {
    const { meta, body } = nettoyerMdx(readFileSync(join(LIVRE_DIR, f), "utf-8"));
    sections.push(`# ${meta.numero}. ${meta.titre}\n\n*${meta.sousTitre}*\n\n${body}`);
  }

  const frontmatter = [
    "---",
    'title: "Le livre fondateur d’Orée"',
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
  console.log(`✓ Manuscrit unifié généré : ${OUT_MD} (modèle TS pur partagé, notes Pandoc ^[])`);
}

main();
