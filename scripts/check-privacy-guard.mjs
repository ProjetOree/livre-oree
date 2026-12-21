/**
 * Garde-fou CI d'isolation des documents privés.
 *
 * Vérifie avant chaque déploiement qu'aucun fichier, route ou entrée Pagefind
 * dans dist/ ne comporte de marqueur réservé aux notes internes/privées
 * (ex. note de conservation privée, qui doit vivre dans un dépôt privé séparé).
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const DIST_DIR = resolve("dist");
const EXTENSIONS_TEXTE = new Set([".html", ".js", ".css", ".json", ".xml", ".txt", ".svg"]);

const MARQUEURS_INTERDITS = [
  "CONFIDENTIEL-OREE-PRIVE",
  "note-conservation-privee",
  "NOTE_DE_CONSERVATION_PRIVEE",
  "draft: true",
  "Document privé de travail",
  "Où retrouver les idées de la v0.19",
  "quatre volumes privés",
  "· Document privé",
];

function listerFichiers(dir) {
  const result = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      result.push(...listerFichiers(full));
    } else {
      result.push(full);
    }
  }
  return result;
}

if (!existsSync(DIST_DIR)) {
  console.error("✗ dist/ introuvable. Exécutez `npm run build` d'abord.");
  process.exit(1);
}

const fichiers = listerFichiers(DIST_DIR);
const alertes = [];

for (const fichier of fichiers) {
  const nom = fichier.toLowerCase();
  if (
    nom.includes("conservation-privee") ||
    nom.includes("interne-prive") ||
    nom.includes("correspondance")
  ) {
    alertes.push(`Nom de fichier interdit détecté : ${fichier}`);
  }
  if (!EXTENSIONS_TEXTE.has(extname(fichier))) continue;
  const contenu = readFileSync(fichier, "utf-8");
  for (const marqueur of MARQUEURS_INTERDITS) {
    if (contenu.includes(marqueur)) {
      alertes.push(`Marqueur interdit « ${marqueur} » dans ${fichier}`);
    }
  }
}

// Vérifie que les routes privées/techniques portent bien noindex et data-pagefind-ignore
for (const route of ["imprimer", "mes-notes"]) {
  const htmlPath = join(DIST_DIR, "livre", route, "index.html");
  if (!existsSync(htmlPath)) {
    alertes.push(`Route attendue absente : dist/livre/${route}/index.html`);
    continue;
  }
  const html = readFileSync(htmlPath, "utf-8");
  if (!html.includes('content="noindex, nofollow"')) {
    alertes.push(`La route /livre/${route}/ doit contenir <meta name="robots" content="noindex, nofollow">.`);
  }
  if (!html.includes("data-pagefind-ignore")) {
    alertes.push(`La route /livre/${route}/ doit porter l'attribut data-pagefind-ignore.`);
  }
}

// Vérifie que _headers et _redirects sont bien placés à la racine de dist/
for (const rootFile of ["_headers", "_redirects"]) {
  if (!existsSync(join(DIST_DIR, rootFile))) {
    alertes.push(`Fichier racine Cloudflare Pages manquant : dist/${rootFile}`);
  }
}

if (alertes.length > 0) {
  console.error("✗ Échec du garde-fou de confidentialité :");
  for (const a of alertes) console.error("  -", a);
  process.exit(1);
}

console.log(`✓ Garde-fou CI OK (${fichiers.length} fichiers vérifiés dans dist/, zéro fuite détectée).`);
