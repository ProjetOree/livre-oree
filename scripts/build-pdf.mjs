/**
 * Script d'export PDF unique multi-documents (Étage 1 — Agile).
 *
 * Lance un serveur statique local temporaire sur dist/, ouvre /livre/imprimer/ dans
 * Playwright Chromium, attend le chargement complet des polices et génère
 * exports/oree-livre-v021.pdf avec signets navigables (outline: true, tagged: true).
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";

const DIST_DIR = resolve("dist");
const OUT_DIR = resolve("exports");
const LIVRE_META = JSON.parse(readFileSync(resolve("src/data/livre.json"), "utf-8"));
const EDITION_SLUG = LIVRE_META.edition.replace(/[^a-zA-Z0-9]/g, "");
const OUT_PDF = join(OUT_DIR, `oree-livre-${EDITION_SLUG}.pdf`);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
};

function trouverChromiumLocal() {
  const candidates = [];
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    candidates.push(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH);
  }
  const localCache =
    process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, "ms-playwright")
      : join(process.env.HOME || "", ".cache", "ms-playwright");

  if (existsSync(localCache)) {
    const dirs = readdirSync(localCache)
      .filter((d) => d.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const d of dirs) {
      candidates.push(join(localCache, d, "chrome-win64", "chrome.exe"));
      candidates.push(join(localCache, d, "chrome-win", "chrome.exe"));
      candidates.push(join(localCache, d, "chrome-linux", "chrome"));
      candidates.push(join(localCache, d, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"));
    }
  }
  return candidates.find((p) => existsSync(p));
}

function demarrerServeurStatique() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      let filePath = join(DIST_DIR, urlPath);
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = join(filePath, "index.html");
      } else if (!existsSync(filePath) && existsSync(`${filePath}.html`)) {
        filePath = `${filePath}.html`;
      }
      if (!existsSync(filePath)) {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }
      res.setHeader("Content-Type", MIME[extname(filePath)] || "application/octet-stream");
      res.end(readFileSync(filePath));
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolveServer({ server, port: addr.port });
    });
  });
}

async function main() {
  if (!existsSync(DIST_DIR)) {
    throw new Error("dist/ introuvable. Lancez d'abord `npm run build`.");
  }
  const imprimerHtml = join(DIST_DIR, "livre", "imprimer", "index.html");
  if (!existsSync(imprimerHtml)) {
    throw new Error("dist/livre/imprimer/index.html introuvable. Vérifiez la route /imprimer.");
  }
  mkdirSync(OUT_DIR, { recursive: true });

  const { server, port } = await demarrerServeurStatique();
  const executablePath = trouverChromiumLocal();
  console.log(`→ Serveur local dist/ démarré sur http://127.0.0.1:${port}`);
  console.log(
    executablePath
      ? `→ Chromium local détecté : ${executablePath}`
      : "→ Lancement du Chromium par défaut de Playwright…",
  );

  const browser = await chromium.launch({
    executablePath: executablePath || undefined,
    headless: true,
  });

  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/livre/imprimer/`, {
      waitUntil: "networkidle",
    });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(() => document.fonts.ready);

    await page.pdf({
      path: OUT_PDF,
      format: "A4",
      printBackground: true,
      outline: true,
      tagged: true,
      margin: { top: "20mm", bottom: "20mm", left: "18mm", right: "18mm" },
    });

    const tailleKo = Math.round(statSync(OUT_PDF).size / 1024);
    if (tailleKo < 100) {
      throw new Error(`PDF généré anormalement léger (${tailleKo} Ko < 100 Ko) : ${OUT_PDF}`);
    }
    console.log(`✓ PDF généré : ${OUT_PDF} (${tailleKo} Ko, outline + tagged actifs)`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("✗ Échec export PDF :", err.message);
  process.exit(1);
});
