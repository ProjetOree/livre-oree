/**
 * Génère dist/livre/precache-manifest.json en post-build après Pagefind et prepare-dist.
 * Inclut tout le répertoire /livre/pagefind/ afin d'éviter les décalages d'index hors ligne.
 * Exclut /downloads/ (liseuses) et /fonts/atkinson/ (police chargée uniquement à la demande).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const DIST_LIVRE = resolve("dist/livre");
const LIVRE_META = JSON.parse(readFileSync(resolve("src/data/livre.json"), "utf8"));
const PKG = JSON.parse(readFileSync(resolve("package.json"), "utf8"));

function listerFichiers(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...listerFichiers(full));
    else out.push(full);
  }
  return out;
}

const exclus = [
  "sw.js",
  "precache-manifest.json",
  "_headers",
  "_redirects",
  "robots.txt",
];

const hash = createHash("sha256");
const files = [];

for (const abs of listerFichiers(DIST_LIVRE).sort()) {
  const rel = relative(DIST_LIVRE, abs).replace(/\\/g, "/");
  if (exclus.includes(rel)) continue;
  if (rel.startsWith("downloads/")) continue;
  if (rel.startsWith("fonts/atkinson/")) continue;
  if (rel.startsWith("opds/")) continue;
  const url = rel.endsWith("index.html")
    ? `/livre/${rel.slice(0, -"index.html".length)}`
    : `/livre/${rel}`;
  const st = statSync(abs);
  hash.update(`${url}:${st.size}\n`);
  files.push(url);
}

const shortHash = hash.digest("hex").slice(0, 8);
const editionSlug = LIVRE_META.edition.replace(/[^a-zA-Z0-9.]/g, "");
const manifest = {
  version: `${editionSlug}-${PKG.version}-${shortHash}`,
  edition: LIVRE_META.edition,
  moteur: PKG.version,
  total: files.length,
  files: [...new Set(files)].sort(),
};

writeFileSync(join(DIST_LIVRE, "precache-manifest.json"), JSON.stringify(manifest), "utf8");
console.log(`→ precache-manifest.json généré (${manifest.total} fichiers, version ${manifest.version})`);
