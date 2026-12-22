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
  ".png": "image/png",
  ".xml": "application/atom+xml; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".epub": "application/epub+zip",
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

    // Contrôle des IDs de blocs déterministes (`data-b`)
    const blockIds = (html.match(/\bdata-b="[^"]+"/g) || []).length;
    console.log(`\n${p}`);
    console.log(`  lang="fr": ${hasLangFr} | <astro-island>: ${islands} | IDs dupliqués: ${dupes.size} | blocs data-b: ${blockIds}`);
    if (blockIds < 5) {
      console.error(`  ERREUR: trop peu de data-b sur ${p}`);
      process.exitCode = 1;
    }
    if (dupes.size) console.log("  DUPES:", [...dupes]);
    console.log(`  U+00A0: ${nbsp} | U+202F: ${nnbsp} | « : ${guil} | ’ : ${apos}`);
    console.log(`  CSP meta: ${Boolean(cspMatch)} | sans 'strict-dynamic': ${cspMatch ? !cspMatch[1].includes("strict-dynamic") : false}`);
  }

  // Vérification de tous les liens internes /livre/... (chemins ET ancres #fragment)
  const htmlFiles = listerHtml(join(DIST_DIR, "livre"));
  const broken = [];
  const brokenFragments = [];
  for (const file of htmlFiles) {
    const html = readFileSync(file, "utf8");
    const hrefs = [...html.matchAll(/href="(\/livre[^"#?]*)(#[^"]*)?/g)];
    for (const m of hrefs) {
      const h = m[1];
      const frag = m[2] ? m[2].slice(1) : "";
      const target = join(DIST_DIR, h);
      const fileTarget =
        existsSync(target) && statSync(target).isFile()
          ? target
          : existsSync(join(target, "index.html"))
            ? join(target, "index.html")
            : null;
      if (!fileTarget) {
        broken.push(`${file} -> ${h}`);
        continue;
      }
      if (frag && !frag.startsWith(":~:text=") && extname(fileTarget) === ".html") {
        const th = readFileSync(fileTarget, "utf8");
        if (!th.includes(`id="${frag}"`)) {
          brokenFragments.push(`${file} -> ${h}#${frag}`);
        }
      }
    }
  }
  console.log(`\n  Liens internes vérifiés (${htmlFiles.length} pages) : ${broken.length} chemin(s) cassé(s) | ${brokenFragments.length} ancre(s) cassée(s)`);
  if (broken.length || brokenFragments.length) {
    if (broken.length) console.error("  LIENS CASSÉS:", broken);
    if (brokenFragments.length) console.error("  ANCRES CASSÉES:", brokenFragments);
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
      "/livre/reperes/",
      "/livre/mes-notes/",
      "/livre/editions/",
      "/livre/liseuse/",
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
    deskPage.on("pageerror", (e) => {
      if (e.message === "Transition was skipped") return;
      errors.push(`desk: ${e.message}`);
    });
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
    await deskPage.fill("[data-ann-tags]", "test, économie");
    await deskPage.click("[data-ann-save]");
    await deskPage.waitForFunction(() => {
      const domMarks = document.querySelectorAll("mark.oree-hl").length;
      const hasCssApi = typeof CSS !== "undefined" && "highlights" in CSS;
      const cssCount = hasCssApi ? CSS.highlights.get("oree-ambre")?.size ?? 0 : 0;
      return domMarks > 0 || cssCount > 0;
    }, { timeout: 3000 });

    // Rechargement : le surlignage doit persister (Highlight API non destructif) + info de portée du tiroir
    await deskPage.reload({ waitUntil: "networkidle" });
    const hlStats = await deskPage.evaluate(() => {
      const domMarks = document.querySelectorAll("mark.oree-hl").length;
      const hasCssApi = typeof CSS !== "undefined" && "highlights" in CSS;
      const cssCount = hasCssApi ? CSS.highlights.get("oree-ambre")?.size ?? 0 : 0;
      return { domMarks, hasCssApi, cssCount };
    });
    const persistedMarks = hlStats.hasCssApi ? hlStats.cssCount : hlStats.domMarks;
    const fabBadge = await deskPage.locator("[data-fab-count]").textContent();
    await deskPage.locator(".notes-fab").click();
    await deskPage.waitForSelector(".nb-dialog[open]", { timeout: 3000 });
    const scopeText = (await deskPage.locator("[data-nb-scope-info]").textContent()) || "";
    const hasScopeInfo = scopeText.includes("sur ce chapitre") && scopeText.includes("au total");
    await deskPage.keyboard.press("Escape");

    // Page /livre/mes-notes/ + test du filtre mot-clé & étiquette
    await deskPage.goto(`http://127.0.0.1:${port}/livre/mes-notes/`, { waitUntil: "networkidle" });
    const notesItems = await deskPage.locator(".nb-item").count();
    await deskPage.fill("[data-nb-filter-query]", "passage clé");
    const notesFiltered = await deskPage.locator(".nb-item").count();
    await deskPage.fill("[data-nb-filter-query]", "zzzz-aucun-resultat");
    const notesEmpty = await deskPage.locator(".nb-item").count();
    console.log(
      `  Annotations E2E: cssHl=${hlStats.cssCount}/dom=${hlStats.domMarks} | badge=${fabBadge?.trim()} | termePropre=${termeClean} | portéeTiroir=${hasScopeInfo} | /mes-notes=${notesItems} (filtré=${notesFiltered}/${notesEmpty})`,
    );
    if (persistedMarks < 1 || (hlStats.hasCssApi && hlStats.domMarks !== 0) || notesItems < 1 || !termeClean || !hasScopeInfo || notesFiltered !== 1 || notesEmpty !== 0) {
      process.exitCode = 1;
    }

    // Contrôles Lot 2 (desktop) : Repères JSON/dialog, Concordancier, Zen, Raccourcis WCAG 2.1.4, Marque-page, PDF annoté
    const repRes = await deskPage.request.get(`http://127.0.0.1:${port}/livre/reperes.json`);
    const repJson = await repRes.json();
    const diffRes = await deskPage.request.get(`http://127.0.0.1:${port}/livre/diff-editions.json`);
    const diffJson = await diffRes.json();
    const lot2JsonOk =
      repJson.visuels?.length === 10 &&
      repJson.personnages?.length >= 5 &&
      repJson.tableaux?.length >= 3 &&
      Array.isArray(diffJson.editionsDisponibles) &&
      diffJson.editionsDisponibles.some((e) => e.startsWith("v0.23"));

    await deskPage.goto(`http://127.0.0.1:${port}/livre/chapitres/manifeste/01-manifeste/`, { waitUntil: "networkidle" });
    // Concordancier Occurrences via Pagefind
    await deskPage.evaluate(() => {
      const p = document.querySelector("[data-chapter-article] p:not(.eyebrow):not(.lead)");
      const range = document.createRange();
      range.setStart(p.firstChild, 0);
      range.setEnd(p.firstChild, Math.min(20, p.firstChild.textContent.length));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await deskPage.waitForSelector(".share-bar", { timeout: 3000 });
    await deskPage.locator(".share-bar button", { hasText: "Occurrences" }).click();
    await deskPage.waitForSelector(".concordance-dialog[open]", { timeout: 3000 });
    await deskPage.waitForFunction(
      () => document.querySelectorAll(".conc-item").length > 0 || (document.querySelector("[data-conc-query]")?.textContent || "").includes("Aucune"),
      { timeout: 5000 },
    );
    const concCount = await deskPage.locator(".conc-item").count();
    await deskPage.keyboard.press("Escape");
    await deskPage.keyboard.press("Escape");

    // Raccourcis clavier (z -> mode Zen, interrupteur WCAG 2.1.4 désactive z)
    await deskPage.keyboard.press("z");
    const zenOn = await deskPage.evaluate(() => document.documentElement.dataset.zen === "true");
    await deskPage.keyboard.press("z");
    const zenOff = await deskPage.evaluate(() => document.documentElement.dataset.zen === "false");
    await deskPage.keyboard.press("?");
    await deskPage.waitForSelector("#shortcuts-dialog[open]", { timeout: 3000 });
    await deskPage.locator("#shortcuts-dialog [data-toggle-shortcuts]").uncheck();
    await deskPage.locator("#shortcuts-dialog [data-close-shortcuts]").click();
    await deskPage.keyboard.press("z");
    const zenBlocked = await deskPage.evaluate(() => document.documentElement.dataset.zen === "false");
    // Réactiver pour la suite
    await deskPage.locator("[data-open-prefs]:visible").first().click();
    await deskPage.locator("#prefs-dialog [data-toggle-shortcuts]").check();
    await deskPage.locator("#prefs-dialog [data-open-reperes]").click();
    await deskPage.waitForSelector("#reperes-dialog[open]", { timeout: 3000 });
    await deskPage.waitForSelector(".rep-dlg-item", { timeout: 3000 });
    const repDlgItems = await deskPage.locator(".rep-dlg-item").count();
    await deskPage.locator("#reperes-dialog [data-close-reperes]").click();

    // Parcours thématique partageable depuis /livre/reperes/
    await deskPage.goto(`http://127.0.0.1:${port}/livre/reperes/`, { waitUntil: "networkidle" });
    await deskPage.locator("[data-start-parcours]").first().click();
    await deskPage.waitForSelector(".parcours-bar", { timeout: 4000 });
    const parcoursOk = deskPage.url().includes("#parcours=");

    // Impression annotée /livre/imprimer/?annoter=1
    await deskPage.goto(`http://127.0.0.1:${port}/livre/imprimer/?annoter=1`, { waitUntil: "networkidle" });
    const printAnnCount = await deskPage.locator(".print-ann-note").count();
    console.log(
      `  Lot 2 E2E: jsonOk=${lot2JsonOk} | conc=${concCount} | zen=${zenOn}/${zenOff}/blocked=${zenBlocked} | repDlg=${repDlgItems} | parcours=${parcoursOk} | printNotes=${printAnnCount}`,
    );
    if (!lot2JsonOk || concCount < 1 || !zenOn || !zenOff || !zenBlocked || repDlgItems < 5 || !parcoursOk || printAnnCount < 1) {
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

    // --- LOT 1 (moteur v0.7.0) : stats, polices à la demande, réglages, reprise, retour, coquille ---
    const lotCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const lotPage = await lotCtx.newPage();
    const atkinsonReqs = [];
    lotPage.on("request", (req) => {
      if (req.url().includes("/fonts/atkinson/")) atkinsonReqs.push(req.url());
    });
    lotPage.on("pageerror", (e) => {
      if (e.message === "Transition was skipped") return;
      errors.push(`lot1: ${e.message}`);
    });
    lotPage.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        // Chromium journalise "Transition was skipped" si un goto() headless interrompt @view-transition
        if (txt === "Transition was skipped") return;
        errors.push(`lot1: ${txt}`);
      }
    });
    await lotPage.addInitScript(() => {
      window.__cspLot = [];
      document.addEventListener("securitypolicyviolation", (e) => {
        window.__cspLot.push(`${e.violatedDirective}: ${e.blockedURI}`);
      });
    });

    // 1) Endpoint stats-lecture.json
    const statsRes = await lotPage.request.get(`http://127.0.0.1:${port}/livre/stats-lecture.json`);
    const statsJson = await statsRes.json();
    const allMotsOk =
      statsJson.totalChapitres === 16 &&
      statsJson.chapitres.every((c) => c.mots > 0 && c.minutes >= 1);
    console.log(
      `  Lot 1 stats-lecture.json: chapitres=${statsJson.totalChapitres} | mots=${statsJson.totalMots} | min=${statsJson.totalMinutes} | ok=${allMotsOk}`,
    );
    if (!allMotsOk) process.exitCode = 1;

    // 2) Chargement par défaut : 0 Ko Atkinson téléchargé
    await lotPage.goto(`http://127.0.0.1:${port}/livre/chapitres/manifeste/01-manifeste/`, { waitUntil: "networkidle" });
    await lotPage.waitForTimeout(250);
    const atkinsonParDefaut = atkinsonReqs.length;

    // 3) Panneau de réglages : thèmes papier / eink / police lisible (lazy-load) / reset
    await lotPage.locator("[data-open-prefs]:visible").first().click();
    await lotPage.waitForSelector("#prefs-dialog[open]", { timeout: 3000 });
    await lotPage.locator("#prefs-dialog [data-pref-key='theme'][data-pref-val='papier']").click();
    const themePapier = await lotPage.evaluate(() => document.documentElement.dataset.theme);
    await lotPage.locator("#prefs-dialog [data-pref-key='theme'][data-pref-val='eink']").click();
    const themeEink = await lotPage.evaluate(() => document.documentElement.dataset.theme);
    await lotPage.locator("#prefs-dialog [data-pref-key='police'][data-pref-val='lisible']").click();
    await lotPage.waitForLoadState("networkidle");
    await lotPage.waitForTimeout(300);
    const atkinsonApresChoix = atkinsonReqs.length;
    await lotPage.locator("#prefs-dialog [data-prefs-reset]").click();
    const apresReset = await lotPage.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      police: document.documentElement.dataset.police,
    }));
    await lotPage.locator("#prefs-dialog [data-close-prefs]").click();
    console.log(
      `  Lot 1 réglages & police: atkinsonDéfaut=${atkinsonParDefaut} | aprèsChoix=${atkinsonApresChoix} | thèmes=${themePapier}/${themeEink} | reset=${apresReset.theme}/${apresReset.police}`,
    );
    if (
      atkinsonParDefaut !== 0 ||
      atkinsonApresChoix < 1 ||
      themePapier !== "papier" ||
      themeEink !== "eink" ||
      apresReset.theme !== "clair" ||
      apresReset.police !== "defaut"
    ) {
      process.exitCode = 1;
    }

    // 4) Reprise exacte au paragraphe + badge Lu + bandeau accueil
    await lotPage.goto(`http://127.0.0.1:${port}/livre/chapitres/livre-fondateur/04-economie-et-temps-de-marc/`, { waitUntil: "networkidle" });
    await lotPage.waitForTimeout(200);
    const cibleBlockId = await lotPage.evaluate(() => {
      const blocks = Array.from(document.querySelectorAll("[data-chapter-article] p[data-b]"));
      const target = blocks[Math.min(6, Math.max(0, blocks.length - 1))];
      target.scrollIntoView({ block: "start", behavior: "instant" });
      return target.dataset.b || "";
    });
    await lotPage.waitForTimeout(1100);
    const remainingText = (await lotPage.locator("[data-reading-remaining]").textContent())?.trim() || "";
    await lotPage.goto(`http://127.0.0.1:${port}/livre/`, { waitUntil: "networkidle" });
    const resumeVisible = await lotPage.locator("[data-resume-banner]").isVisible();
    const resumeHref = (await lotPage.locator("[data-resume-banner] a").getAttribute("href")) || "";
    await lotPage.locator("[data-resume-banner] a").click();
    await lotPage.waitForLoadState("networkidle");
    await lotPage.waitForTimeout(250);
    const resumedScrollY = await lotPage.evaluate(() => window.scrollY);
    const urlCleaned = !lotPage.url().includes("reprise=1");
    // Descendre tout en bas pour marquer le chapitre Lu
    await lotPage.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await lotPage.waitForTimeout(1000);
    await lotPage.goto(`http://127.0.0.1:${port}/livre/volumes/livre-fondateur/`, { waitUntil: "networkidle" });
    const hasReadBadge = (await lotPage.locator('[data-chap-slug="livre-fondateur/04-economie-et-temps-de-marc"] .read-badge').count()) >= 1;
    console.log(
      `  Lot 1 reprise & temps: bloc=${cibleBlockId} | bandeau=${resumeVisible} | scroll=${Math.round(resumedScrollY)} | urlPropre=${urlCleaned} | Lu=${hasReadBadge} | restant="${remainingText}"`,
    );
    if (!resumeVisible || !resumeHref.includes("reprise=1") || resumedScrollY < 100 || !urlCleaned || !hasReadBadge) {
      process.exitCode = 1;
    }

    // 5) Pile de retour (.return-pill) après clic sur un lien interne visible dans l'article (ou le sommaire mobile)
    await lotPage.waitForTimeout(250);
    await lotPage.goto(`http://127.0.0.1:${port}/livre/chapitres/livre-fondateur/02-ouvrir-la-porte-et-roles/`, { waitUntil: "networkidle" });
    const articleLinkSelector =
      '[data-chapter-article] a[href^="/livre/chapitres/"]:not(.chapter-nav a), [data-chapter-article] a[href^="/livre/glossaire"], [data-chapter-article] a[href^="#"]:not(.heading-anchor)';
    let internalLinkCount = await lotPage.locator(articleLinkSelector).count();
    let returnPillOk = false;
    if (internalLinkCount > 0) {
      await lotPage.locator(articleLinkSelector).first().click();
    } else {
      await lotPage.locator(".toc-mobile-details > summary").click();
      await lotPage.waitForTimeout(150);
      const tocLink = lotPage.locator('.toc-mobile-details a[href^="#"]').first();
      internalLinkCount = await tocLink.count();
      if (internalLinkCount > 0) await tocLink.click();
    }
    if (internalLinkCount > 0) {
      await lotPage.waitForLoadState("networkidle");
      await lotPage.waitForTimeout(300);
      returnPillOk = await lotPage.locator(".return-pill").isVisible();
      if (returnPillOk) {
        await lotPage.locator(".return-pill-go").click();
        await lotPage.waitForLoadState("networkidle");
        await lotPage.waitForTimeout(300);
      }
    }
    console.log(`  Lot 1 pile de retour: liensInternes=${internalLinkCount} | pilluleVisible=${returnPillOk}`);
    if (internalLinkCount > 0 && !returnPillOk) process.exitCode = 1;

    // 6) Bouton Coquille dans .share-bar sur 375px sans débordement/clipping
    await lotPage.waitForTimeout(250);
    await lotPage.goto(`http://127.0.0.1:${port}/livre/chapitres/manifeste/01-manifeste/`, { waitUntil: "networkidle" });
    await lotPage.evaluate(() => {
      const p = document.querySelector("[data-chapter-article] p:not(.eyebrow):not(.lead)");
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await lotPage.waitForSelector(".share-bar", { timeout: 3000 });
    await lotPage.waitForTimeout(200);
    const barMetrics = await lotPage.evaluate(() => {
      const bar = document.querySelector(".share-bar");
      const close = document.querySelector(".share-close");
      const bRect = bar.getBoundingClientRect();
      const cRect = close.getBoundingClientRect();
      return {
        barRight: Math.round(bRect.right),
        barLeft: Math.round(bRect.left),
        closeRight: Math.round(cRect.right),
        vw: window.innerWidth,
        noClip: bRect.left >= 0 && bRect.right <= window.innerWidth + 1 && cRect.right <= bRect.right + 1,
      };
    });
    await lotPage.locator(".share-bar button", { hasText: "Coquille" }).click();
    await lotPage.waitForSelector(".typo-dialog[open]", { timeout: 3000 });
    const typoQuoteLen = ((await lotPage.locator("[data-typo-quote]").textContent()) || "").trim().length;
    console.log(`  Lot 1 Coquille 375px: bar=[${barMetrics.barLeft},${barMetrics.barRight}]/${barMetrics.vw} | noClip=${barMetrics.noClip} | quoteLen=${typoQuoteLen}`);
    if (!barMetrics.noClip || typoQuoteLen < 10) process.exitCode = 1;

    // --- LOT 3 (moteur v0.9.0) : PWA, precache, EPUB 3.3, OPDS 1.2/2.0, /liseuse sans JS ---
    const manifestRes = await lotPage.request.get(`http://127.0.0.1:${port}/livre/manifest.webmanifest`);
    const manifestJson = await manifestRes.json();
    const precacheRes = await lotPage.request.get(`http://127.0.0.1:${port}/livre/precache-manifest.json`);
    const precacheJson = await precacheRes.json();
    const precacheOk =
      precacheJson.files.some((f) => f.includes("/pagefind/")) &&
      precacheJson.files.some((f) => f.includes("/chapitres/manifeste/01-manifeste/")) &&
      !precacheJson.files.some((f) => f.includes("/fonts/atkinson/")) &&
      !precacheJson.files.some((f) => f.includes("/downloads/"));

    const epubRes = await lotPage.request.get(`http://127.0.0.1:${port}/livre/downloads/oree-livre-v023.epub`);
    const epubBuf = await epubRes.body();
    const epubHeaderStr = epubBuf.subarray(0, 80).toString("latin1");
    const epubOk =
      epubRes.status() === 200 &&
      epubBuf.length > 20000 &&
      epubBuf[0] === 0x50 &&
      epubBuf[1] === 0x4b &&
      epubHeaderStr.includes("mimetypeapplication/epub+zip");

    const opds1Res = await lotPage.request.get(`http://127.0.0.1:${port}/livre/opds/v1.xml`);
    const opds1Text = await opds1Res.text();
    const opds2Res = await lotPage.request.get(`http://127.0.0.1:${port}/livre/opds/v2.json`);
    const opds2Json = await opds2Res.json();
    const opdsOk =
      opds1Res.status() === 200 &&
      opds1Text.includes("application/epub+zip") &&
      opds2Res.status() === 200 &&
      Array.isArray(opds2Json.publications) &&
      opds2Json.publications.length >= 1;

    // /liseuse sans JS
    const liseuseNoJsCtx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
    const liseuseNoJsPage = await liseuseNoJsCtx.newPage();
    await liseuseNoJsPage.goto(`http://127.0.0.1:${port}/livre/liseuse/`, { waitUntil: "domcontentloaded" });
    const hasEpubLink = (await liseuseNoJsPage.locator('a[href$=".epub"]').count()) >= 1;
    const hasKindleLink = (await liseuseNoJsPage.locator('a[href*="sendtokindle"]').count()) >= 1;
    await liseuseNoJsCtx.close();

    console.log(
      `  Lot 3 PWA & liseuses: manifest=${manifestJson.start_url === "/livre/"} | precache=${precacheJson.total}f(ok=${precacheOk}) | epub=${Math.round(epubBuf.length / 1024)}Ko(ok=${epubOk}) | opds=${opdsOk} | liseuseNoJs=${hasEpubLink}/${hasKindleLink}`,
    );
    if (manifestJson.start_url !== "/livre/" || !precacheOk || !epubOk || !opdsOk || !hasEpubLink || !hasKindleLink) {
      process.exitCode = 1;
    }

    const lotCsp = await lotPage.evaluate(() => window.__cspLot || []);
    cspViolations.push(...lotCsp.map((v) => `lot1 -> ${v}`));
    await lotCtx.close();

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
