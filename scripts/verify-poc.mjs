/**
 * Script de validation Go / No-Go complet du livre interactif d'Orée.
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

function listerHtml(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...listerHtml(full));
    else if (e.endsWith(".html")) out.push(full);
  }
  return out;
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

function auditerHtmlEtLiens() {
  console.log("=== 1. AUDIT TYPOGRAPHIE FR, CSP, IDS & LIENS INTERNES ===");
  for (const p of [
    "dist/livre/chapitres/manifeste/01-manifeste/index.html",
    "dist/livre/chapitres/livre-fondateur/04-economie-et-temps-de-marc/index.html",
    "dist/livre/chapitres/cahier-de-recherche/02-cout-du-travail-et-atelier/index.html",
  ]) {
    const html = readFileSync(p, "utf8");
    const nbsp = (html.match(/\u00a0/g) || []).length;
    const nnbsp = (html.match(/\u202f/g) || []).length;
    const guil = (html.match(/«/g) || []).length;
    const apos = (html.match(/\u2019/g) || []).length;
    const islands = (html.match(/<astro-island/g) || []).length;
    const cspMatch = html.match(/http-equiv="content-security-policy" content="([^"]+)"/i);
    const hasLangFr = /<html[^>]*lang="fr"/.test(html);

    // Contrôle des IDs dupliqués
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    const seen = new Set();
    const dupes = new Set();
    for (const id of ids) {
      if (seen.has(id)) dupes.add(id);
      seen.add(id);
    }

    console.log(`\n${p}`);
    console.log(`  lang="fr": ${hasLangFr} | <astro-island>: ${islands} | IDs dupliqués: ${dupes.size}`);
    if (dupes.size) console.log("  DUPES:", [...dupes]);
    console.log(`  U+00A0: ${nbsp} | U+202F: ${nnbsp} | « : ${guil} | ’ : ${apos}`);
    console.log(`  CSP meta: ${Boolean(cspMatch)} | sans 'strict-dynamic': ${cspMatch ? !cspMatch[1].includes("strict-dynamic") : false}`);
  }

  // Vérification de tous les liens internes /livre/...
  const htmlFiles = listerHtml(join(DIST_DIR, "livre"));
  const broken = [];
  for (const file of htmlFiles) {
    const html = readFileSync(file, "utf8");
    const hrefs = [...html.matchAll(/href="(\/livre[^"#?]*)/g)].map((m) => m[1]);
    for (const h of hrefs) {
      const target = join(DIST_DIR, h);
      const ok =
        existsSync(target) && (statSync(target).isFile() || existsSync(join(target, "index.html")));
      if (!ok) broken.push(`${file} -> ${h}`);
    }
  }
  console.log(`\n  Liens internes vérifiés (${htmlFiles.length} pages) : ${broken.length} cassé(s)`);
  if (broken.length) {
    console.error("  LIENS CASSÉS:", broken);
    process.exitCode = 1;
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
    const routes = [
      "/livre/",
      "/livre/volumes/manifeste/",
      "/livre/volumes/livre-fondateur/",
      "/livre/volumes/fonctionnement/",
      "/livre/volumes/cahier-de-recherche/",
      "/livre/chapitres/manifeste/01-manifeste/",
      "/livre/chapitres/livre-fondateur/02-ouvrir-la-porte-et-roles/",
      "/livre/chapitres/livre-fondateur/04-economie-et-temps-de-marc/",
      "/livre/chapitres/livre-fondateur/06-transmettre-proteger-et-durer/",
      "/livre/chapitres/fonctionnement/02-ventes-commissions-et-echo/",
      "/livre/chapitres/fonctionnement/03-releves-travail-et-moyens/",
      "/livre/chapitres/fonctionnement/04-transmettre-decider-et-sortir/",
      "/livre/chapitres/fonctionnement/05-fiches-et-essais/",
      "/livre/chapitres/cahier-de-recherche/01-revenus-oiseau-et-commissions/",
      "/livre/chapitres/cahier-de-recherche/02-cout-du-travail-et-atelier/",
      "/livre/chapitres/cahier-de-recherche/03-cadres-depart-et-risque/",
      "/livre/chapitres/cahier-de-recherche/04-transmission-temps-et-essais/",
      "/livre/glossaire/",
      "/livre/mes-notes/",
      "/livre/editions/",
      "/livre/changelog/",
    ];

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

    for (const route of routes) {
      await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(180);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      const viols = await page.evaluate(() => window.__csp || []);
      cspViolations.push(...viols.map((v) => `${route} -> ${v}`));
      console.log(`  Mobile 375px ${route}: overflow=${overflow} | csp=${viols.length}`);
      if (overflow) process.exitCode = 1;
    }

    // Simulateur Oiseau (300 €) — changement de preset vers "Plafond 50 % TTC" (attendre la fin du Tween 260ms)
    await page.goto(`http://127.0.0.1:${port}/livre/chapitres/livre-fondateur/04-economie-et-temps-de-marc/`, { waitUntil: "networkidle" });
    await page.locator("#simulateur-oiseau").scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    const oiseauAvant = (await page.locator("#simulateur-oiseau .kpi").nth(3).locator(".kpi-value").textContent())?.trim();
    await page.locator("#simulateur-oiseau .preset-btn", { hasText: "Plafond 50 % TTC" }).click();
    await page.waitForTimeout(450);
    const oiseauApres = (await page.locator("#simulateur-oiseau .kpi").nth(3).locator(".kpi-value").textContent())?.trim();
    console.log(`  Simulateur Oiseau v0.23: Léa="${oiseauAvant}" | Plafond 50% TTC="${oiseauApres}"`);
    if (!oiseauAvant?.includes("12,50") || !oiseauApres?.includes("2,50")) process.exitCode = 1;

    // Vérification interactive rapide des nouveaux micro-schémas (Niveau 3)
    await page.locator("#trajet-commission").scrollIntoViewIfNeeded();
    await page.locator("#trajet-commission button", { hasText: "Étape suivante" }).click();
    await page.waitForTimeout(200);
    const trajetTxt = (await page.locator("#trajet-commission .step-idx").textContent()) || "";
    await page.locator("#bascule-temps-marc").scrollIntoViewIfNeeded();
    await page.locator("#bascule-temps-marc .preset-btn", { hasText: "Photos de Marc" }).click();
    await page.waitForTimeout(200);
    const marcTxt = (await page.locator("#bascule-temps-marc .bars").textContent()) || "";
    console.log(`  Schémas animés N3: trajet="${trajetTxt.trim()}" | marcSeul200=${marcTxt.includes("200,00")}`);
    if (!trajetTxt.includes("2 / 5") || !marcTxt.includes("200,00")) process.exitCode = 1;

    // Popover glossaire + Échap
    await page.goto(`http://127.0.0.1:${port}/livre/chapitres/manifeste/01-manifeste/`, { waitUntil: "networkidle" });
    const hasTerme = await page.locator(".terme-btn").count();
    if (hasTerme > 0) {
      await page.locator(".terme-btn").first().click();
      await page.waitForTimeout(150);
      const openCount = await page.locator(".terme-popover:popover-open").count();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(100);
      const afterEsc = await page.locator(".terme-popover:popover-open").count();
      console.log(`  Popover glossaire: ouvert=${openCount} | après Échap=${afterEsc}`);
    }

    // Pagefind FR (avec et sans accent) + raccourci clavier `/`
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
    await page.keyboard.press("/");
    await page.waitForSelector("#search-dialog[open]", { timeout: 3000 });
    await page.waitForSelector(".pagefind-ui__search-input", { timeout: 5000 });
    await page.fill(".pagefind-ui__search-input", "canopee");
    await page.waitForSelector(".pagefind-ui__result", { timeout: 5000 });
    await page.waitForTimeout(300);
    const resSansAccent = await page.locator(".pagefind-ui__result").count();
    await page.fill(".pagefind-ui__search-input", "Canopée");
    await page.waitForTimeout(400);
    const resAvecAccent = await page.locator(".pagefind-ui__result").count();
    console.log(`  Pagefind FR (via /): "canopee"=${resSansAccent} résultat(s) | "Canopée"=${resAvecAccent} résultat(s)`);

    // Desktop 1440px overflow + test E2E surlignage sur un paragraphe contenant <Terme>
    const deskCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const deskPage = await deskCtx.newPage();
    deskPage.on("pageerror", (e) => errors.push(`desk: ${e.message}`));
    await deskPage.goto(`http://127.0.0.1:${port}/livre/chapitres/livre-fondateur/02-ouvrir-la-porte-et-roles/`, { waitUntil: "networkidle" });
    const deskOverflow = await deskPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    console.log(`  Desktop 1440px: overflow=${deskOverflow}`);

    await deskPage.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("[data-chapter-article] .terme-btn")).find((el) =>
        el.closest("p"),
      );
      const p = btn ? btn.closest("p") : document.querySelector("[data-chapter-article] p:not(.eyebrow):not(.lead)");
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await deskPage.waitForSelector(".share-bar", { timeout: 3000 });
    await deskPage.locator(".share-bar button", { hasText: "+ Annoter" }).click();
    await deskPage.waitForSelector(".ann-dialog[open]", { timeout: 3000 });
    const citationExtrait = (await deskPage.locator("[data-ann-quote]").textContent()) || "";
    const termeText =
      (await deskPage.evaluate(() => {
        const btn = Array.from(document.querySelectorAll("[data-chapter-article] .terme-btn")).find((el) =>
          el.closest("p"),
        );
        return btn ? btn.textContent.trim() : "";
      })) || "";
    const termeClean = !termeText || !citationExtrait.includes(`${termeText}${termeText}`);
    await deskPage.fill("[data-ann-note]", "Note de test E2E sur ce passage clé.");
    await deskPage.click("[data-ann-save]");
    await deskPage.waitForSelector("mark.oree-hl", { timeout: 3000 });

    // Rechargement : le surlignage doit persister et se ré-ancrer + info de portée du tiroir
    await deskPage.reload({ waitUntil: "networkidle" });
    const persistedMarks = await deskPage.locator("mark.oree-hl").count();
    const fabBadge = await deskPage.locator("[data-fab-count]").textContent();
    await deskPage.locator(".notes-fab").click();
    await deskPage.waitForSelector(".nb-dialog[open]", { timeout: 3000 });
    const scopeText = (await deskPage.locator("[data-nb-scope-info]").textContent()) || "";
    const hasScopeInfo = scopeText.includes("sur ce chapitre") && scopeText.includes("au total");
    await deskPage.keyboard.press("Escape");

    // Page /livre/mes-notes/ + test du filtre mot-clé
    await deskPage.goto(`http://127.0.0.1:${port}/livre/mes-notes/`, { waitUntil: "networkidle" });
    const notesItems = await deskPage.locator(".nb-item").count();
    await deskPage.fill("[data-nb-filter-query]", "passage clé");
    const notesFiltered = await deskPage.locator(".nb-item").count();
    await deskPage.fill("[data-nb-filter-query]", "zzzz-aucun-resultat");
    const notesEmpty = await deskPage.locator(".nb-item").count();
    console.log(
      `  Annotations E2E: marks=${persistedMarks} | badge=${fabBadge?.trim()} | termePropre=${termeClean} | portéeTiroir=${hasScopeInfo} | /mes-notes=${notesItems} (filtré=${notesFiltered}/${notesEmpty})`,
    );
    if (persistedMarks < 1 || notesItems < 1 || !termeClean || !hasScopeInfo || notesFiltered !== 1 || notesEmpty !== 0) {
      process.exitCode = 1;
    }
    await deskCtx.close();

    // Tablette iPad 768x1024
    const tabCtx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
    const tabPage = await tabCtx.newPage();
    await tabPage.goto(`http://127.0.0.1:${port}/livre/`, { waitUntil: "networkidle" });
    const tabOverflow = await tabPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    console.log(`  Tablette 768px /livre/: overflow=${tabOverflow}`);
    if (tabOverflow) process.exitCode = 1;
    await tabCtx.close();

    // Mode sans JavaScript
    const noJsCtx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
    const noJsPage = await noJsCtx.newPage();
    await noJsPage.goto(`http://127.0.0.1:${port}/livre/chapitres/livre-fondateur/04-economie-et-temps-de-marc/`, { waitUntil: "domcontentloaded" });
    const fallbackRows = await noJsPage.locator("#simulateur-oiseau table tbody tr").count();
    console.log(`  Mode sans JS: ${fallbackRows} scénarios SSR Oiseau affichés`);
    if (fallbackRows !== 4) process.exitCode = 1;
    await noJsCtx.close();

    console.log(`  Erreurs console: ${errors.length} | Violations CSP: ${cspViolations.length}`);
    if (errors.length || cspViolations.length) {
      console.error("  Détails:", { errors, cspViolations });
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

auditerHtmlEtLiens();
await auditerNavigateur();
