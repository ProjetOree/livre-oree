/**
 * Script de validation Go / No-Go du prototype livre-oree (section 7 de l'audit).
 */
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import zlib from "node:zlib";
import { chromium } from "playwright-core";

const DIST_DIR = resolve("dist");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".pf_meta": "application/octet-stream",
  ".pf_fragment": "application/octet-stream",
  ".pf_index": "application/octet-stream",
  ".pagefind": "application/octet-stream",
};

function trouverChromiumLocal() {
  const localCache = process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, "ms-playwright")
    : join(process.env.HOME || "", ".cache", "ms-playwright");
  if (!existsSync(localCache)) return undefined;
  const dirs = readdirSync(localCache).filter((d) => d.startsWith("chromium-")).sort().reverse();
  for (const d of dirs) {
    const p = join(localCache, d, "chrome-win64", "chrome.exe");
    if (existsSync(p)) return p;
  }
  return undefined;
}

function demarrerServeur() {
  return new Promise((res) => {
    const server = createServer((req, resp) => {
      const urlPath = (req.url || "/").split("?")[0];
      let filePath = join(DIST_DIR, urlPath);
      if (existsSync(filePath) && statSync(filePath).isDirectory()) filePath = join(filePath, "index.html");
      if (!existsSync(filePath)) { resp.statusCode = 404; resp.end("Not found"); return; }
      resp.setHeader("Content-Type", MIME[extname(filePath)] || "application/octet-stream");
      resp.end(readFileSync(filePath));
    });
    server.listen(0, "127.0.0.1", () => res({ server, port: server.address().port }));
  });
}

function auditerHtml() {
  console.log("=== 1. AUDIT TYPOGRAPHIE FR, CSP & ÎLOTS ===");
  for (const p of [
    "dist/livre/chapitres/00-manifeste/index.html",
    "dist/livre/chapitres/01-modele-economique/index.html",
    "dist/livre/chapitres/02-ecosysteme-canopee/index.html",
  ]) {
    const html = readFileSync(p, "utf8");
    const nbsp = (html.match(/\u00a0/g) || []).length;
    const nnbsp = (html.match(/\u202f/g) || []).length;
    const guil = (html.match(/«/g) || []).length;
    const apos = (html.match(/\u2019/g) || []).length;
    const islands = (html.match(/<astro-island/g) || []).length;
    const cspMatch = html.match(/http-equiv="content-security-policy" content="([^"]+)"/i);
    const hasLangFr = /<html[^>]*lang="fr"/.test(html);
    console.log(`\n${p}`);
    console.log(`  lang="fr": ${hasLangFr} | <astro-island>: ${islands}`);
    console.log(`  U+00A0: ${nbsp} | U+202F: ${nnbsp} | « : ${guil} | ’ : ${apos}`);
    console.log(`  CSP meta: ${Boolean(cspMatch)} | sans 'strict-dynamic': ${cspMatch ? !cspMatch[1].includes("strict-dynamic") : false}`);
    if (cspMatch) {
      const sd = cspMatch[1].match(/script-src[^;]+/);
      console.log(`  ${sd ? sd[0].slice(0, 110) + "..." : ""}`);
    }
  }

  console.log("\n=== 2. POIDS DES BUNDLES JS (GZIP) ===");
  const astroDir = "dist/livre/_astro";
  for (const f of readdirSync(astroDir).filter((x) => x.endsWith(".js")).sort()) {
    const buf = readFileSync(join(astroDir, f));
    const gz = zlib.gzipSync(buf).length;
    console.log(`  ${f}: ${(buf.length / 1024).toFixed(2)} Ko brut / ${(gz / 1024).toFixed(2)} Ko gz`);
  }
}

async function auditerNavigateur() {
  console.log("\n=== 3. CONTRÔLES NAVIGATEUR (PLAYWRIGHT CHROMIUM) ===");
  const { server, port } = await demarrerServeur();
  const browser = await chromium.launch({ executablePath: trouverChromiumLocal(), headless: true });

  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    const errors = [];
    const cspViolations = [];

    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.addInitScript(() => {
      window.__csp = [];
      document.addEventListener("securitypolicyviolation", (e) => {
        window.__csp.push(`${e.violatedDirective}: ${e.blockedURI}`);
      });
    });

    for (const route of ["/livre/", "/livre/chapitres/00-manifeste/", "/livre/chapitres/01-modele-economique/", "/livre/chapitres/02-ecosysteme-canopee/", "/livre/glossaire/"]) {
      await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      const viols = await page.evaluate(() => window.__csp || []);
      cspViolations.push(...viols.map((v) => `${route} -> ${v}`));
      console.log(`  Mobile 375px ${route}: overflow=${overflow} | cspViolations=${viols.length}`);
    }

    // Test interactif : simulateur sur chapitre 2 (invariance du revenu créateur)
    await page.goto(`http://127.0.0.1:${port}/livre/chapitres/01-modele-economique/`, { waitUntil: "networkidle" });
    await page.locator("#simulateur").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const avant = await page.locator(".kpi--creator .kpi-value").textContent();
    await page.locator('input[type="checkbox"]').first().uncheck();
    await page.waitForTimeout(150);
    const apres = await page.locator(".kpi--creator .kpi-value").textContent();
    console.log(`  Simulateur invariance créateur: avant="${avant?.trim()}" | après="${apres?.trim()}" | identique=${avant === apres}`);

    // Test Popover glossaire + Échap
    await page.goto(`http://127.0.0.1:${port}/livre/chapitres/00-manifeste/`, { waitUntil: "networkidle" });
    const termBtn = page.locator(".terme-btn").first();
    await termBtn.click();
    await page.waitForTimeout(150);
    const openCount = await page.locator(".terme-popover:popover-open").count();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
    const afterEsc = await page.locator(".terme-popover:popover-open").count();
    console.log(`  Popover glossaire: ouvert=${openCount} | après Échap=${afterEsc}`);

    // Test Pagefind recherche française (avec et sans accent)
    await page.locator("[data-open-search]").click();
    await page.waitForSelector(".pagefind-ui__search-input", { timeout: 5000 });
    await page.fill(".pagefind-ui__search-input", "eclaireurs");
    await page.waitForTimeout(600);
    const resSansAccent = await page.locator(".pagefind-ui__result").count();
    await page.fill(".pagefind-ui__search-input", "Éclaireurs");
    await page.waitForTimeout(600);
    const resAvecAccent = await page.locator(".pagefind-ui__result").count();
    console.log(`  Pagefind FR: "eclaireurs"=${resSansAccent} résultat(s) | "Éclaireurs"=${resAvecAccent} résultat(s)`);

    // Test mode sans JavaScript
    const noJsCtx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
    const noJsPage = await noJsCtx.newPage();
    await noJsPage.goto(`http://127.0.0.1:${port}/livre/chapitres/01-modele-economique/`, { waitUntil: "domcontentloaded" });
    const fallbackRows = await noJsPage.locator("#simulateur table tbody tr").count();
    console.log(`  Mode sans JS (/livre/01-modele-economique/): ${fallbackRows} scénarios SSR affichés`);
    await noJsCtx.close();

    console.log(`  Erreurs console: ${errors.length} | Violations CSP: ${cspViolations.length}`);
    if (errors.length) console.log("  Détails erreurs:", errors);
    if (cspViolations.length) console.log("  Détails CSP:", cspViolations);
  } finally {
    await browser.close();
    server.close();
  }
}

auditerHtml();
await auditerNavigateur();
