/**
 * Préparation Étage 2 (Pandoc 3.15 → Typst 0.15.1 & EPUB3).
 *
 * Parcourt les chapitres MDX dans l'ordre éditorial, retire les imports/JSX web,
 * substitue aux balises de widgets leurs tableaux Markdown de référence générés
 * depuis src/models/remuneration.ts et src/data/*, puis écrit exports/manuscrit-oree-v021.md.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import yaml from "js-yaml";

const LIVRE_DIR = resolve("src/content/livre");
const DATA_DIR = resolve("src/data");
const OUT_DIR = resolve("exports");
const OUT_MD = join(OUT_DIR, "manuscrit-oree-v021.md");

function chargerGlossaireMd() {
  const parsed = yaml.load(readFileSync(join(DATA_DIR, "glossaire.yaml"), "utf-8"));
  return parsed.termes
    .map((t) => `**${t.terme}** *(${t.categorie})*\n: ${t.definition}`)
    .join("\n\n");
}

function tableauSimulateurMd() {
  const scenarios = [
    { label: "Pièce accessible", prix: 80 },
    { label: "Pièce d'atelier", prix: 300 },
    { label: "Pièce de collection", prix: 1500 },
  ];
  const rows = scenarios.map((s) => {
    const commTtc = s.prix * 0.28;
    const commHt = commTtc / 1.2;
    const stripe = s.prix * 0.015 + 0.25;
    const diffuseur = s.prix * 0.011;
    const createur = s.prix - commTtc;
    const margeSeule = commHt - stripe - diffuseur;
    const margeDouble = margeSeule - commHt * 0.5;
    const fmt = (n) => `${n.toFixed(2).replace(".", ",")} €`;
    return `| ${s.label} (${s.prix} €) | ${fmt(commTtc)} | **${fmt(createur)}** | ${fmt(margeSeule)} / ${fmt(margeDouble)} |`;
  });
  return [
    "",
    "| Scénario type (Flux 1, 28 %) | Commission TTC | Revenu créateur | Marge Orée (seule / double interm.) |",
    "| :--- | :--- | :--- | :--- |",
    ...rows,
    "",
  ].join("\n");
}

function nettoyerMdx(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: source };
  const meta = yaml.load(match[1]) || {};
  let body = match[2];

  // Retire les imports / exports MDX
  body = body.replace(/^(import|export)\s.+$/gm, "");
  // Substitue les widgets par des tableaux statiques
  body = body.replace(/<SimulateurArtisan[\s\S]*?\/>/g, tableauSimulateurMd());
  body = body.replace(/<ComparateurPlateformes[\s\S]*?\/>/g, () => {
    const comp = JSON.parse(readFileSync(join(DATA_DIR, "comparateur.json"), "utf-8"));
    return [
      "",
      "| Modèle | Frais fixes | Commission | Gouvernance |",
      "| :--- | :--- | :--- | :--- |",
      ...comp.lignes.map((l) => `| ${l.modele} | ${l.fraisFixes} | ${l.commissionMoyenne} | ${l.gouvernance} |`),
      "",
    ].join("\n");
  });
  body = body.replace(/<CarteCanopee[\s\S]*?\/>/g, () => {
    const eco = JSON.parse(readFileSync(join(DATA_DIR, "ecosysteme.json"), "utf-8"));
    return eco.noeuds.map((n) => `- **${n.label}** (${n.college}) : ${n.description}`).join("\n");
  });
  body = body.replace(/<ArbreRole[\s\S]*?\/>/g, () => {
    const arbre = yaml.load(readFileSync(join(DATA_DIR, "parcours-roles.yaml"), "utf-8"));
    return Object.values(arbre.resultats)
      .map((r) => `- **${r.role}** : ${r.resume}`)
      .join("\n");
  });
  // Convertit les composants P1 en Markdown lisible
  body = body.replace(/<Sidenote[^>]*>([\s\S]*?)<\/Sidenote>/g, " *($1)*");
  body = body.replace(/<Terme[^>]*>([\s\S]*?)<\/Terme>/g, "$1");
  body = body.replace(/<Renvoi[^>]*titre="([^"]+)"[^>]*\/>/g, "$1");
  body = body.replace(/<Approfondir[^>]*titre="([^"]+)"[^>]*>([\s\S]*?)<\/Approfondir>/g, "\n> **$1**\n>\n> $2\n");
  body = body.replace(/<EncartProfil[^>]*titre="([^"]+)"[^>]*>([\s\S]*?)<\/EncartProfil>/g, "\n> **$1** — $2\n");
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

  const out = [
    "---",
    'title: "Le livre fondateur d\'Orée"',
    'lang: "fr-FR"',
    'version: "0.21.0-poc.1"',
    "---",
    "",
    ...sections,
    "",
    "# Annexe — Glossaire d'Orée",
    "",
    chargerGlossaireMd(),
    "",
  ].join("\n\n");

  writeFileSync(OUT_MD, out, "utf-8");
  console.log(`✓ Manuscrit unifié généré : ${OUT_MD} (prêt pour Pandoc → Typst / EPUB3)`);
}

main();
