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
  if (nom.includes("conservation-privee") || nom.includes("interne-prive")) {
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

// Vérifie que /livre/imprimer porte bien noindex et data-pagefind-ignore
const imprimerPath = join(DIST_DIR, "livre", "imprimer", "index.html");
if (existsSync(imprimerPath)) {
  const html = readFileSync(imprimerPath, "utf-8");
  if (!html.includes('content="noindex, nofollow"')) {
    alertes.push("La route /livre/imprimer/ doit contenir <meta name=\"robots\" content=\"noindex, nofollow\">.");
  }
  if (!html.includes("data-pagefind-ignore")) {
    alertes.push("La route /livre/imprimer/ doit porter l'attribut data-pagefind-ignore.");
  }
}

if (alertes.length > 0) {
  console.error("✗ Échec du garde-fou de confidentialité :");
  for (const a of alertes) console.error("  -", a);
  process.exit(1);
}

console.log(`✓ Garde-fou CI OK (${fichiers.length} fichiers vérifiés dans dist/, zéro fuite détectée).`);
