/**
 * Script d'export des PDFs multi-formats via Playwright Chromium :
 * - A4 imprimable (avec signets navigables et balisage)
 * - Format liseuse 6"/7" (105 x 140 mm, marges 7 mm)
 * - Format stylet 10"/11,8" (156 x 208 mm, marge extérieure 58 mm lignée)
 * Note : en CI GitHub Actions, Typst produit aussi les versions à titres courants par chapitre.
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";

const DIST_DIR = resolve("dist");
const OUT_DIR = resolve("exports");
const LIVRE_META = JSON.parse(readFileSync(resolve("src/data/livre.json"), "utf8"));
const EDITION_SLUG = LIVRE_META.edition.replace(/[^a-zA-Z0-9]/g, "");
const OUT_A4 = join(OUT_DIR, `oree-livre-${EDITION_SLUG}.pdf`);
const OUT_6P = join(OUT_DIR, `oree-livre-${EDITION_SLUG}-liseuse-6p.pdf`);
const OUT_10P = join(OUT_DIR, `oree-livre-${EDITION_SLUG}-stylet-10p.pdf`);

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
      resolveServer({ server, port: server.address().port });
    });
  });
}

async function main() {
  if (!existsSync(DIST_DIR)) {
    throw new Error("dist/ introuvable. Lancez d'abord `npm run build`.");
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const { server, port } = await demarrerServeurStatique();
  const executablePath = trouverChromiumLocal();
  const browser = await chromium.launch({
    executablePath: executablePath || undefined,
    headless: true,
  });

  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/livre/imprimer/`, { waitUntil: "networkidle" });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(() => document.fonts.ready);

    // 1) A4 imprimable (signets + accessible)
    await page.pdf({
      path: OUT_A4,
      format: "A4",
      printBackground: true,
      outline: true,
      tagged: true,
      margin: { top: "20mm", bottom: "20mm", left: "18mm", right: "18mm" },
    });

    // 2) Format liseuse 6"/7" (105 x 140 mm)
    await page.addStyleTag({
      content: `
        @page { size: 105mm 140mm; margin: 8mm 7mm 9mm 7mm; }
        body { font-size: 8.4pt !important; line-height: 1.45 !important; }
        h1 { font-size: 14pt !important; }
        h2 { font-size: 11pt !important; }
        .print-cover { min-height: 118mm !important; padding: 8mm 4mm !important; }
      `,
    });
    await page.pdf({
      path: OUT_6P,
      width: "105mm",
      height: "140mm",
      printBackground: true,
      outline: true,
      margin: { top: "8mm", bottom: "9mm", left: "7mm", right: "7mm" },
    });

    // 3) Format stylet 10"/11,8" (156 x 208 mm, marge extérieure 58 mm lignée)
    await page.addStyleTag({
      content: `
        @page {
          size: 156mm 208mm;
          margin: 12mm 58mm 12mm 10mm;
          background:
            repeating-linear-gradient(
              to bottom,
              transparent 0,
              transparent 7.6mm,
              #d8d0c6 7.6mm,
              #d8d0c6 7.9mm
            ) right 5mm top 14mm / 48mm 180mm no-repeat,
            linear-gradient(#b6aa9c, #b6aa9c) right 56mm top 14mm / 0.35mm 180mm no-repeat;
        }
        body { font-size: 8.8pt !important; line-height: 1.48 !important; }
        .print-cover { min-height: 175mm !important; padding: 10mm 5mm !important; }
      `,
    });
    await page.pdf({
      path: OUT_10P,
      width: "156mm",
      height: "208mm",
      printBackground: true,
      outline: true,
      margin: { top: "12mm", bottom: "12mm", left: "10mm", right: "58mm" },
    });

    for (const f of [OUT_A4, OUT_6P, OUT_10P]) {
      const kb = Math.round(statSync(f).size / 1024);
      if (kb < 80) throw new Error(`PDF anormalement léger (${kb} Ko) : ${f}`);
      console.log(`✓ PDF généré : ${f} (${kb} Ko)`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error("✗ Échec export PDF :", err.message);
  process.exit(1);
});
