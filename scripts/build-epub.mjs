/**
 * Générateur EPUB 3.3 autonome en Node pur (fflate) :
 * - Entrée ZIP #1 `mimetype` non compressée (level: 0) conforme à la spec EPUB 3.3.
 * - 1 fichier XHTML par chapitre (compatible Kobo / Tolino / kepubify).
 * - Notes de bas de page sémantiques `epub:type="noteref"` + `<aside epub:type="footnote">`
 *   en fin de chapitre (< 5 000 caractères de la fin pour popups natifs Kobo / Apple Books).
 * - Réutilise directement `src/models/simulations.ts` (zéro duplication des calculs).
 * - Écrit dans `dist/livre/downloads/` (servi en HTTP 200) et `exports/`.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { strToU8, zipSync } from "fflate";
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
const LIVRE_META = JSON.parse(readFileSync(join(DATA_DIR, "livre.json"), "utf8"));
const VOLUMES = JSON.parse(readFileSync(join(DATA_DIR, "volumes.json"), "utf8"));
const EDITION_SLUG = LIVRE_META.edition.replace(/[^a-zA-Z0-9]/g, "");
const FILE_NAME = `oree-livre-${EDITION_SLUG}.epub`;
const OUT_EXPORTS = resolve("exports", FILE_NAME);
const OUT_DIST = resolve("dist/livre/downloads", FILE_NAME);

function escXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function listerMdx(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) out.push(...listerMdx(full));
    else if (e.endsWith(".mdx")) out.push(full);
  }
  return out;
}

function inlineMd(text, notes) {
  // Protéger d'abord les <Sidenote>...</Sidenote>
  let out = text.replace(/<Sidenote[^>]*>([\s\S]*?)<\/Sidenote>/g, (_, noteBody) => {
    const n = notes.length + 1;
    notes.push(noteBody.replace(/\s+/g, " ").trim());
    return `@@FN_${n}@@`;
  });
  out = out.replace(/<Terme[^>]*>([\s\S]*?)<\/Terme>/g, "$1");
  out = out.replace(/<Renvoi[^>]*titre="([^"]+)"[^>]*\/>/g, "$1");
  out = out.replace(/<[^>]+>/g, "");

  out = escXml(out);
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
  out = out.replace(/@@FN_(\d+)@@/g, (_, num) => {
    return `<a id="fnref-${num}" href="#fn-${num}" epub:type="noteref" role="doc-noteref" class="noteref"><sup>${num}</sup></a>`;
  });
  return out;
}

function renderTable(lines, notes) {
  const parseRow = (l) =>
    l
      .trim()
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((c) => c.trim());
  if (lines.length < 2) return "";
  const headers = parseRow(lines[0]);
  const rows = lines.slice(2).map(parseRow);
  const thead = `<thead><tr>${headers.map((h) => `<th>${inlineMd(h, notes)}</th>`).join("")}</tr></thead>`;
  const tbody = `<tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${inlineMd(c, notes)}</td>`).join("")}</tr>`)
    .join("")}</tbody>`;
  return `<table>${thead}${tbody}</table>`;
}

function blocOiseauHtml() {
  const rows = SCENARIOS_OISEAU_V023.map((sc) => {
    const r = simulerOiseau(sc.parametres);
    return `<tr><td>${escXml(sc.label)}</td><td>${escXml(formatEuro(r.partEcho))}</td><td>${escXml(formatEuro(r.disponibleCreateur))}</td><td><strong>${escXml(formatEuro(r.disponibleOree))}</strong></td></tr>`;
  }).join("");
  return `<section class="encadre"><h3>Tableau de synthèse : un oiseau vendu 300 €</h3><table><thead><tr><th>Hypothèse</th><th>Part d’Écho</th><th>Disponible créateur</th><th>Disponible Orée</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

function blocAtelierHtml() {
  const r45 = simulerAtelier(ATELIER_DEFAUT_V023);
  const r5530 = simulerAtelier(ATELIER_COUT_5530_V023);
  return `<section class="encadre"><h3>Tableau de synthèse : atelier de douze personnes</h3><table><thead><tr><th>Hypothèse</th><th>Coûts totaux</th><th>Disponible / déficit</th><th>Équilibre HT</th></tr></thead><tbody><tr><td>16 h à 45,00 €/h</td><td>${escXml(formatEuro(r45.totalCouts))}</td><td><strong>${escXml(formatEuro(r45.disponible))}</strong></td><td>${escXml(formatEuro(r45.prixEquilibreHt))}</td></tr><tr><td>16 h à 55,30 €/h</td><td>${escXml(formatEuro(r5530.totalCouts))}</td><td><strong>${escXml(formatEuro(r5530.disponible))}</strong></td><td>${escXml(formatEuro(r5530.prixEquilibreHt))}</td></tr></tbody></table></section>`;
}

function blocCanopeeHtml() {
  const eco = JSON.parse(readFileSync(join(DATA_DIR, "ecosysteme.json"), "utf8"));
  const items = eco.noeuds
    .map((n) => `<li><strong>${escXml(n.label)}</strong> <em>(${escXml(n.roleCourt)})</em> : ${escXml(n.description)}</li>`)
    .join("");
  return `<section class="encadre"><h3>Écosystème envisagé : La Canopée</h3><ul>${items}</ul></section>`;
}

function blocRolesHtml() {
  const arbre = yaml.load(readFileSync(join(DATA_DIR, "parcours-roles.yaml"), "utf8"));
  const items = Object.values(arbre.resultats)
    .map((r) => `<li><strong>${escXml(r.role)}</strong> : ${escXml(r.resume)}</li>`)
    .join("");
  return `<section class="encadre"><h3>Repères des rôles selon la saison</h3><ul>${items}</ul></section>`;
}

function mdxVersXhtml(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, html: "", notes: [] };
  const meta = yaml.load(match[1]) || {};
  let body = match[2];

  body = body.replace(/^(import|export)\s.+$/gm, "");
  body = body.replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
  body = body.replace(/<SimulateurOiseau[\s\S]*?\/>/g, "\n\n@@OISEAU@@\n\n");
  body = body.replace(/<SimulateurAtelier[\s\S]*?\/>/g, "\n\n@@ATELIER@@\n\n");
  body = body.replace(/<CarteCanopee[\s\S]*?\/>/g, "\n\n@@CANOPEE@@\n\n");
  body = body.replace(/<ArbreRole[\s\S]*?\/>/g, "\n\n@@ROLES@@\n\n");
  body = body.replace(/<(?:TrajetCommission|BasculeTempsMarc|FenetreEcho|FriseTransmission|FriseCamille|ComparateurRisque)[\s\S]*?\/>/g, "");
  body = body.replace(/<\/?(?:Approfondir|EncartProfil)[^>]*>/g, "\n");

  const notes = [];
  const blocks = [];
  const lines = body.split(/\r?\n/);
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }
    if (line === "@@OISEAU@@") { blocks.push(blocOiseauHtml()); i++; continue; }
    if (line === "@@ATELIER@@") { blocks.push(blocAtelierHtml()); i++; continue; }
    if (line === "@@CANOPEE@@") { blocks.push(blocCanopeeHtml()); i++; continue; }
    if (line === "@@ROLES@@") { blocks.push(blocRolesHtml()); i++; continue; }

    const h = /^(#{1,4})\s+(.+)$/.exec(line);
    if (h) {
      const level = Math.min(4, Math.max(2, h[1].length));
      blocks.push(`<h${level}>${inlineMd(h[2].trim(), notes)}</h${level}>`);
      i++;
      continue;
    }

    if (line.startsWith("|") && i + 1 < lines.length && /^\s*\|[\s:-]+\|/.test(lines[i + 1])) {
      const tbl = [lines[i], lines[i + 1]];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().startsWith("|")) {
        tbl.push(lines[j]);
        j++;
      }
      blocks.push(renderTable(tbl, notes));
      i = j;
      continue;
    }

    if (line.startsWith(">")) {
      const qlines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        qlines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(`<blockquote><p>${inlineMd(qlines.join(" "), notes)}</p></blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${inlineMd(lines[i].trim().replace(/^[-*]\s+/, ""), notes)}</li>`);
        i++;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${inlineMd(lines[i].trim().replace(/^\d+\.\s+/, ""), notes)}</li>`);
        i++;
      }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    if (/^---+$/.test(line)) {
      blocks.push("<hr />");
      i++;
      continue;
    }

    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|\||>|[-*]\s|\d+\.\s|@@|---+$)/.test(lines[i].trim())
    ) {
      para.push(lines[i].trim());
      i++;
    }
    if (para.length > 0) {
      blocks.push(`<p>${inlineMd(para.join(" "), notes)}</p>`);
    }
  }

  return { meta, html: blocks.join("\n"), notes };
}

function wrapXhtml(title, bodyHtml) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="fr" lang="fr">
<head>
  <meta charset="utf-8" />
  <title>${escXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css" />
</head>
<body>
${bodyHtml}
</body>
</html>
`;
}

function construireStyleCss() {
  return `body { font-family: Georgia, serif; line-height: 1.55; margin: 0 4%; color: #1f1b18; }
h1, h2, h3, h4 { font-family: Georgia, serif; line-height: 1.2; page-break-after: avoid; color: #182b22; }
h1 { font-size: 1.6em; margin: 0.4em 0 0.5em; }
h2 { font-size: 1.25em; margin: 1.2em 0 0.4em; }
h3 { font-size: 1.05em; margin: 1em 0 0.35em; }
p { margin: 0 0 0.8em; }
.eyebrow { font-size: 0.78em; text-transform: uppercase; letter-spacing: 0.05em; color: #5d5148; margin-bottom: 0.3em; }
.lead { font-style: italic; color: #51473f; margin-bottom: 1.1em; }
blockquote { margin: 0.8em 0; padding: 0.4em 0.9em; border-left: 3px solid #9e472a; }
table { width: 100%; border-collapse: collapse; margin: 0.9em 0; font-size: 0.86em; }
th, td { border-bottom: 1px solid #c8bcad; padding: 0.35em 0.45em; text-align: left; vertical-align: top; }
th { font-weight: bold; }
.encadre { border: 1px solid #c8bcad; padding: 0.6em 0.8em; margin: 1em 0; }
.noteref { text-decoration: none; font-weight: bold; color: #9e472a; }
.footnotes { margin-top: 1.5em; padding-top: 0.7em; border-top: 1px solid #c8bcad; font-size: 0.85em; }
aside[epub\\:type="footnote"] { margin: 0.35em 0; }
.cover { text-align: center; padding-top: 18%; }
`;
}

function main() {
  const chapitresRaw = listerMdx(LIVRE_DIR)
    .map((file) => mdxVersXhtml(readFileSync(file, "utf8")))
    .sort((a, b) => (a.meta.ordreGlobal ?? 0) - (b.meta.ordreGlobal ?? 0));

  const glossaire = yaml.load(readFileSync(join(DATA_DIR, "glossaire.yaml"), "utf8")).termes;
  const modified = `${LIVRE_META.dateEdition}T12:00:00Z`;
  const h = createHash("sha256").update(`oree-livre-${EDITION_SLUG}`).digest("hex");
  const uid = `urn:uuid:${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;

  const files = {};
  // Entrée #1 : mimetype NON compressée (exigence EPUB 3.3 §3.3)
  files["mimetype"] = [strToU8("application/epub+zip"), { level: 0 }];
  files["META-INF/container.xml"] = [
    strToU8(`<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>`),
    { level: 6 },
  ];
  files["OEBPS/style.css"] = [strToU8(construireStyleCss()), { level: 6 }];

  const coverSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1200" viewBox="0 0 800 1200">
  <rect width="800" height="1200" fill="#F2ECE1" />
  <rect x="44" y="44" width="712" height="1112" fill="none" stroke="#182B22" stroke-width="6" />
  <g transform="translate(300,200)">
    <path d="M100 27 C 134 25 160 44 169 78 C 175 100 174 122 168 140 C 159 164 132 174 102 173 C 74 172 45 169 33 141 C 24 121 25 95 31 75 C 39 44 66 29 100 27 Z" fill="#182B22" />
    <path d="M100 66 C 126 65 144 84 144 108 C 144 134 126 146 100 147 C 74 148 56 134 56 108 C 56 84 74 67 100 66 Z" fill="#F2ECE1" />
    <circle cx="100" cy="66" r="10" fill="#C88A56" />
  </g>
  <text x="400" y="540" text-anchor="middle" font-family="Georgia, serif" font-size="76" fill="#182B22">ORÉE</text>
  <text x="400" y="630" text-anchor="middle" font-family="Georgia, serif" font-size="38" fill="#2C2825">Vivre de ce que</text>
  <text x="400" y="680" text-anchor="middle" font-family="Georgia, serif" font-size="38" fill="#2C2825">l’on aime faire</text>
  <text x="400" y="800" text-anchor="middle" font-family="Georgia, serif" font-size="24" fill="#5D5148">Les quatre volumes · Édition ${escXml(LIVRE_META.edition)}</text>
  <text x="400" y="845" text-anchor="middle" font-family="Georgia, serif" font-size="20" fill="#5D5148">${escXml(LIVRE_META.statutEditorial)}</text>
</svg>`;
  files["OEBPS/cover.svg"] = [strToU8(coverSvg), { level: 6 }];
  files["OEBPS/cover.xhtml"] = [
    strToU8(
      wrapXhtml(
        "Couverture",
        `<section epub:type="cover" class="cover"><img src="cover.svg" alt="Orée : Vivre de ce que l’on aime faire (${escXml(LIVRE_META.edition)})" style="max-width:100%;height:auto;" /></section>`,
      ),
    ),
    { level: 6 },
  ];

  const manifestItems = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />',
    '<item id="css" href="style.css" media-type="text/css" />',
    '<item id="cover-img" href="cover.svg" media-type="image/svg+xml" properties="cover-image" />',
    '<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml" />',
  ];
  const spineItems = ['<itemref idref="cover" />'];
  const navEntries = [];

  chapitresRaw.forEach((ch, idx) => {
    const id = `ch-${String(idx + 1).padStart(2, "0")}`;
    const href = `${id}.xhtml`;
    const vol = VOLUMES.find((v) => v.id === ch.meta.volume);
    const notesHtml =
      ch.notes.length > 0
        ? `<section class="footnotes" epub:type="footnotes">${ch.notes
            .map(
              (n, ni) =>
                `<aside id="fn-${ni + 1}" epub:type="footnote" role="doc-footnote"><p><a href="#fnref-${ni + 1}">${ni + 1}.</a> ${escXml(n)}</p></aside>`,
            )
            .join("\n")}</section>`
        : "";
    const content = `<section epub:type="chapter">
<p class="eyebrow">${escXml(vol ? `${vol.badge} · ${vol.titre}` : "")} · Chapitre ${escXml(ch.meta.numero)} · ${escXml(LIVRE_META.edition)}</p>
<h1>${escXml(ch.meta.titre)}</h1>
<p class="lead">${escXml(ch.meta.sousTitre)}</p>
${ch.html}
${notesHtml}
</section>`;
    files[`OEBPS/${href}`] = [strToU8(wrapXhtml(ch.meta.titre, content)), { level: 6 }];
    manifestItems.push(`<item id="${id}" href="${href}" media-type="application/xhtml+xml" />`);
    spineItems.push(`<itemref idref="${id}" />`);
    navEntries.push(`<li><a href="${href}">${escXml(vol ? `${vol.badge} · ` : "")}${escXml(ch.meta.numero)}. ${escXml(ch.meta.titre)}</a></li>`);
  });

  const glossHtml = `<section epub:type="glossary">
<p class="eyebrow">Annexe</p>
<h1>Glossaire d’Orée</h1>
<dl>${glossaire
    .map(
      (t) =>
        `<dt><strong>${escXml(t.terme)}</strong> <em>(${escXml(t.categorie)})</em></dt><dd>${escXml(t.definition)}</dd>`,
    )
    .join("\n")}</dl>
</section>`;
  files["OEBPS/glossaire.xhtml"] = [strToU8(wrapXhtml("Glossaire d’Orée", glossHtml)), { level: 6 }];
  manifestItems.push('<item id="glossaire" href="glossaire.xhtml" media-type="application/xhtml+xml" />');
  spineItems.push('<itemref idref="glossaire" />');
  navEntries.push('<li><a href="glossaire.xhtml">Annexe : Glossaire d’Orée</a></li>');

  files["OEBPS/nav.xhtml"] = [
    strToU8(
      wrapXhtml(
        "Table des matières",
        `<nav epub:type="toc" id="toc"><h1>Table des matières</h1><ol>${navEntries.join("\n")}</ol></nav>`,
      ),
    ),
    { level: 6 },
  ];

  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="fr">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escXml(uid)}</dc:identifier>
    <dc:title>Orée : Vivre de ce que l’on aime faire (${escXml(LIVRE_META.edition)})</dc:title>
    <dc:creator>Projet Orée</dc:creator>
    <dc:language>fr</dc:language>
    <dc:description>Les quatre volumes d’Orée : Manifeste, Le livre fondateur, Livre du fonctionnement et Cahier de recherche. Proposition ouverte à discussion.</dc:description>
    <meta property="dcterms:modified">${escXml(modified)}</meta>
  </metadata>
  <manifest>
    ${manifestItems.join("\n    ")}
  </manifest>
  <spine>
    ${spineItems.join("\n    ")}
  </spine>
</package>`;
  files["OEBPS/content.opf"] = [strToU8(opf), { level: 6 }];

  const epubBytes = zipSync(files);
  for (const outPath of [OUT_EXPORTS, OUT_DIST]) {
    const dir = join(outPath, "..");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(outPath, epubBytes);
  }
  console.log(
    `✓ EPUB 3.3 généré : ${FILE_NAME} (${Math.round(epubBytes.length / 1024)} Ko, ${chapitresRaw.length} chapitres + glossaire, mimetype stocké en #1)`,
  );
}

main();
