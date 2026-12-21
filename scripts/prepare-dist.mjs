/**
 * Déplace les fichiers racine Cloudflare Pages (_headers, _redirects, robots.txt)
 * de dist/livre/ vers dist/ (racine de pages_build_output_dir) après `astro build`.
 * Retire aussi les doublons inutiles dans dist/livre/.
 */
import { copyFileSync, existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const DIST_ROOT = resolve("dist");
const DIST_LIVRE = join(DIST_ROOT, "livre");

for (const file of ["_headers", "_redirects", "robots.txt"]) {
  const src = join(DIST_LIVRE, file);
  const dst = join(DIST_ROOT, file);
  if (existsSync(src)) {
    copyFileSync(src, dst);
    if (file !== "robots.txt") {
      rmSync(src);
    }
    console.log(`→ ${file} placé à la racine dist/${file}`);
  }
}

// Page 404 aussi accessible à la racine de pages.dev
const notFoundSrc = join(DIST_LIVRE, "404.html");
if (existsSync(notFoundSrc)) {
  copyFileSync(notFoundSrc, join(DIST_ROOT, "404.html"));
}
