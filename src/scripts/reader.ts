/**
 * Script client léger du moteur de lecture :
 * - Panneau des réglages (thème, police, taille, interligne, espacement, largeur, alignement, profil).
 * - Synchronisation inter-onglets.
 * - Mémoire de lecture exacte au paragraphe, chapitres lus et temps restant.
 * - Pile de retour (« Revenir à ma lecture ») après un renvoi ou une ancre.
 * - Chargement différé de la recherche et ancres permanentes sur les titres.
 */
import { BASE_PATH } from "../config/site";

type PrefKey =
  | "theme"
  | "police"
  | "taille"
  | "interligne"
  | "espacement"
  | "largeur"
  | "align"
  | "profil";

interface PrefDef {
  storageKey: string;
  values: readonly string[];
  defaultValue: string;
}

const PREFS: Record<PrefKey, PrefDef> = {
  theme: {
    storageKey: "oree-theme",
    values: ["clair", "papier", "sombre", "contraste", "eink"],
    defaultValue: "clair",
  },
  police: {
    storageKey: "oree-police",
    values: ["defaut", "serif", "sans", "lisible", "mono"],
    defaultValue: "defaut",
  },
  taille: {
    storageKey: "oree-taille",
    values: ["petit", "normal", "grand"],
    defaultValue: "normal",
  },
  interligne: {
    storageKey: "oree-interligne",
    values: ["serre", "normal", "aere"],
    defaultValue: "normal",
  },
  espacement: {
    storageKey: "oree-espacement",
    values: ["normal", "confort", "large"],
    defaultValue: "normal",
  },
  largeur: {
    storageKey: "oree-largeur",
    values: ["etroite", "normale", "large"],
    defaultValue: "normale",
  },
  align: {
    storageKey: "oree-align",
    values: ["gauche", "justifie"],
    defaultValue: "gauche",
  },
  profil: {
    storageKey: "oree-profil",
    values: ["integral", "artisan", "communaute", "scic", "technique"],
    defaultValue: "integral",
  },
};

const PROGRESSION_KEY = "oree-progression-v1";
const RETOUR_STACK_KEY = "oree-retour-v1";
const RETOUR_TARGET_KEY = "oree-retour-target";
const MAX_RETOUR = 20;

interface ProgressionEntry {
  slug: string;
  blockId: string;
  ratio: number;
  snippet: string;
  titre: string;
  volume: string;
  edition: string;
  date: string;
}

interface ProgressionData {
  dernier: ProgressionEntry | null;
  lus: string[];
}

interface RetourEntry {
  url: string;
  blockId: string;
  titre: string;
}

interface StatsChapitre {
  slug: string;
  volume: string;
  numero: number;
  titre: string;
  mots: number;
  minutes: number;
}

interface StatsVolume {
  id: string;
  titre: string;
  chapitres: number;
  mots: number;
  minutes: number;
}

interface StatsLivre {
  vitesseMotsParMin: number;
  totalChapitres: number;
  totalMots: number;
  totalMinutes: number;
  volumes: StatsVolume[];
  chapitres: StatsChapitre[];
}

let statsCache: StatsLivre | null = null;
let statsPromise: Promise<StatsLivre | null> | null = null;
let currentBlockIdGetter: () => string = () => "";
let remainingUpdater: (() => void) | null = null;

function lirePrefValide(key: PrefKey): string {
  const def = PREFS[key];
  try {
    const val = localStorage.getItem(def.storageKey);
    if (val && def.values.includes(val)) return val;
  } catch {
    // ignore
  }
  return def.defaultValue;
}

function ecrirePref(key: PrefKey, val: string): void {
  const def = PREFS[key];
  if (!def.values.includes(val)) return;
  document.documentElement.dataset[key] = val;
  try {
    localStorage.setItem(def.storageKey, val);
  } catch {
    // ignore
  }
}

function lireProgression(): ProgressionData {
  try {
    const raw = localStorage.getItem(PROGRESSION_KEY);
    if (!raw) return { dernier: null, lus: [] };
    const parsed = JSON.parse(raw) as Partial<ProgressionData>;
    const lus = Array.isArray(parsed.lus)
      ? [...new Set(parsed.lus.filter((x): x is string => typeof x === "string" && x.length > 0))]
      : [];
    let dernier: ProgressionEntry | null = null;
    if (
      parsed.dernier &&
      typeof parsed.dernier === "object" &&
      typeof parsed.dernier.slug === "string" &&
      typeof parsed.dernier.blockId === "string"
    ) {
      dernier = {
        slug: parsed.dernier.slug,
        blockId: parsed.dernier.blockId,
        ratio: typeof parsed.dernier.ratio === "number" ? Math.min(1, Math.max(0, parsed.dernier.ratio)) : 0,
        snippet: typeof parsed.dernier.snippet === "string" ? parsed.dernier.snippet.slice(0, 100) : "",
        titre: typeof parsed.dernier.titre === "string" ? parsed.dernier.titre : parsed.dernier.slug,
        volume: typeof parsed.dernier.volume === "string" ? parsed.dernier.volume : "",
        edition: typeof parsed.dernier.edition === "string" ? parsed.dernier.edition : "",
        date: typeof parsed.dernier.date === "string" ? parsed.dernier.date : "",
      };
    }
    return { dernier, lus };
  } catch {
    return { dernier: null, lus: [] };
  }
}

function ecrireProgression(data: ProgressionData): void {
  try {
    localStorage.setItem(PROGRESSION_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function chargerStats(): Promise<StatsLivre | null> {
  if (statsCache) return Promise.resolve(statsCache);
  if (!statsPromise) {
    statsPromise = fetch(`${BASE_PATH}/stats-lecture.json`)
      .then((res) => (res.ok ? (res.json() as Promise<StatsLivre>) : null))
      .then((data) => {
        statsCache = data;
        return data;
      })
      .catch(() => null);
  }
  return statsPromise;
}

function estMouvementReduit(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function flashBloc(el: HTMLElement): void {
  if (estMouvementReduit()) return;
  el.classList.remove("resume-flash");
  void el.offsetWidth;
  el.classList.add("resume-flash");
  window.setTimeout(() => el.classList.remove("resume-flash"), 1700);
}

function trouverBloc(article: HTMLElement, blockId: string, snippet = ""): HTMLElement | null {
  if (blockId) {
    const safe =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(blockId)
        : blockId.replace(/["\\]/g, "\\$&");
    const exact = article.querySelector<HTMLElement>(`[data-b="${safe}"]`);
    if (exact) return exact;
  }
  const needle = snippet.trim().replace(/\s+/g, " ").slice(0, 42);
  if (needle.length >= 12) {
    const blocks = article.querySelectorAll<HTMLElement>("[data-b]");
    for (const b of blocks) {
      const txt = (b.textContent ?? "").replace(/\s+/g, " ").trim();
      if (txt.includes(needle)) return b;
    }
  }
  return null;
}

function syncNotesBadgeInitial(): void {
  try {
    const raw = localStorage.getItem("oree-annotations-v1");
    let count = 0;
    if (raw) {
      const parsed = JSON.parse(raw);
      count = Array.isArray(parsed)
        ? parsed.length
        : Array.isArray(parsed?.annotations)
          ? parsed.annotations.length
          : 0;
    }
    document.querySelectorAll<HTMLElement>("[data-notes-count]").forEach((el) => {
      el.textContent = String(count);
      el.hidden = count === 0;
    });
  } catch {
    // ignore
  }
}

function initPreferences(): void {
  const root = document.documentElement;
  const prefsDialog = document.querySelector<HTMLDialogElement>("#prefs-dialog");
  const openPrefsBtns = document.querySelectorAll<HTMLButtonElement>("[data-open-prefs]");
  const closePrefsBtn = document.querySelector<HTMLButtonElement>("[data-close-prefs]");
  const resetPrefsBtn = document.querySelector<HTMLButtonElement>("[data-prefs-reset]");
  const resetProgressBtn = document.querySelector<HTMLButtonElement>("[data-progress-reset]");
  const chips = document.querySelectorAll<HTMLButtonElement>("[data-pref-key][data-pref-val]");
  const themeBtns = document.querySelectorAll<HTMLButtonElement>("[data-reader-theme]");
  const themeIcons = document.querySelectorAll<HTMLElement>("[data-theme-icon]");
  const profilSelect = document.querySelector<HTMLSelectElement>("[data-reader-profil]");

  const syncThemeIcon = () => {
    const isDark = root.dataset.theme === "sombre";
    themeIcons.forEach((icon) => {
      icon.textContent = isDark ? "☀" : "◐";
    });
    themeBtns.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(isDark));
    });
  };

  const syncChips = () => {
    chips.forEach((chip) => {
      const key = chip.dataset.prefKey as PrefKey;
      const val = chip.dataset.prefVal || "";
      chip.setAttribute("aria-pressed", String(root.dataset[key] === val));
    });
  };

  const syncProfil = () => {
    if (!profilSelect) return;
    const val = root.dataset.profil || "integral";
    profilSelect.value = val;
    profilSelect.dataset.active = val !== "integral" ? "true" : "false";
  };

  const syncAll = () => {
    syncThemeIcon();
    syncChips();
    syncProfil();
  };

  syncAll();

  openPrefsBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!prefsDialog) return;
      syncAll();
      prefsDialog.showModal();
    });
  });

  closePrefsBtn?.addEventListener("click", () => prefsDialog?.close());
  prefsDialog?.addEventListener("click", (e) => {
    if (e.target === prefsDialog) prefsDialog.close();
  });

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const key = chip.dataset.prefKey as PrefKey;
      const val = chip.dataset.prefVal || "";
      if (!(key in PREFS)) return;
      ecrirePref(key, val);
      syncAll();
    });
  });

  themeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = root.dataset.theme === "sombre" ? "clair" : "sombre";
      ecrirePref("theme", next);
      syncAll();
    });
  });

  if (profilSelect) {
    profilSelect.addEventListener("change", () => {
      ecrirePref("profil", profilSelect.value);
      syncAll();
    });
  }

  resetPrefsBtn?.addEventListener("click", () => {
    (Object.keys(PREFS) as PrefKey[]).forEach((key) => {
      const def = PREFS[key];
      root.dataset[key] = def.defaultValue;
      try {
        localStorage.removeItem(def.storageKey);
      } catch {
        // ignore
      }
    });
    syncAll();
  });

  resetProgressBtn?.addEventListener("click", () => {
    if (
      !window.confirm(
        "Effacer votre repère de lecture et les chapitres marqués comme lus ? Vos surlignages et annotations seront conservés.",
      )
    ) {
      return;
    }
    try {
      localStorage.removeItem(PROGRESSION_KEY);
      sessionStorage.removeItem(RETOUR_STACK_KEY);
      sessionStorage.removeItem(RETOUR_TARGET_KEY);
    } catch {
      // ignore
    }
    rafraichirVuesProgression();
    renderReturnPill();
    remainingUpdater?.();
  });

  window.addEventListener("storage", (e) => {
    let prefTouched = false;
    (Object.keys(PREFS) as PrefKey[]).forEach((key) => {
      if (e.key === null || e.key === PREFS[key].storageKey) {
        root.dataset[key] = lirePrefValide(key);
        prefTouched = true;
      }
    });
    if (prefTouched) syncAll();

    if (e.key === "oree-annotations-v1" || e.key === null) {
      syncNotesBadgeInitial();
    }
    if (e.key === PROGRESSION_KEY || e.key === null) {
      rafraichirVuesProgression();
      remainingUpdater?.();
    }
  });
}

function rafraichirBadgesLus(prog: ProgressionData): void {
  const lusSet = new Set(prog.lus);
  document.querySelectorAll<HTMLElement>("[data-chap-slug]").forEach((el) => {
    const slug = el.dataset.chapSlug || "";
    const existing = el.querySelector<HTMLElement>(".read-badge");
    if (lusSet.has(slug)) {
      if (!existing) {
        const badge = document.createElement("span");
        badge.className = "read-badge";
        badge.textContent = "Lu";
        const headingTarget = el.querySelector("h2 a") ?? el;
        headingTarget.appendChild(badge);
      }
    } else if (existing) {
      existing.remove();
    }
  });
}

function rafraichirBandeauReprise(prog: ProgressionData, stats: StatsLivre | null): void {
  const banner = document.querySelector<HTMLElement>("[data-resume-banner]");
  const globalEl = document.querySelector<HTMLElement>("[data-global-progress]");

  if (banner) {
    banner.innerHTML = "";
    if (prog.dernier) {
      const info = document.createElement("div");
      const meta = document.createElement("span");
      meta.className = "resume-banner-meta";
      const currentEdition = document.body.dataset.edition || "";
      const majNote =
        prog.dernier.edition && currentEdition && prog.dernier.edition !== currentEdition
          ? " · nouvelle édition disponible"
          : "";
      meta.textContent = `Reprendre votre lecture${prog.dernier.edition ? ` · ${prog.dernier.edition}` : ""}${majNote}`;

      const title = document.createElement("span");
      title.className = "resume-banner-title";
      title.textContent = prog.dernier.titre;

      info.append(meta, title);

      const link = document.createElement("a");
      link.className = "btn btn-small";
      link.href = `${BASE_PATH}/chapitres/${prog.dernier.slug}/?reprise=1`;
      link.textContent = "Reprendre ma lecture →";

      banner.append(info, link);
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  if (globalEl) {
    if (stats && (prog.lus.length > 0 || prog.dernier)) {
      const lusSet = new Set(prog.lus);
      const restants = stats.chapitres
        .filter((c) => !lusSet.has(c.slug))
        .reduce((a, c) => a + c.minutes, 0);
      const n = prog.lus.length;
      globalEl.textContent =
        restants > 0
          ? `${n} chapitre${n > 1 ? "s" : ""} lu${n > 1 ? "s" : ""} sur ${stats.totalChapitres} · ~${restants} min restantes`
          : `Les ${stats.totalChapitres} chapitres ont été parcourus.`;
      globalEl.hidden = false;
    } else {
      globalEl.hidden = true;
    }
  }

  document.querySelectorAll<HTMLElement>("[data-volume-progress]").forEach((el) => {
    const volId = el.dataset.volumeProgress || "";
    if (!stats || !volId) {
      el.hidden = true;
      return;
    }
    const chaps = stats.chapitres.filter((c) => c.volume === volId);
    const lusSet = new Set(prog.lus);
    const lusVol = chaps.filter((c) => lusSet.has(c.slug)).length;
    if (lusVol === 0) {
      el.hidden = true;
      return;
    }
    const restVol = chaps.filter((c) => !lusSet.has(c.slug)).reduce((a, c) => a + c.minutes, 0);
    el.textContent =
      restVol > 0
        ? `${lusVol} / ${chaps.length} lu${lusVol > 1 ? "s" : ""} · ~${restVol} min restantes`
        : `${chaps.length} / ${chaps.length} lus`;
    el.hidden = false;
  });
}

function rafraichirVuesProgression(): void {
  const prog = lireProgression();
  rafraichirBadgesLus(prog);
  rafraichirBandeauReprise(prog, statsCache);
  if (!statsCache) {
    void chargerStats().then((st) => {
      if (st) rafraichirBandeauReprise(lireProgression(), st);
    });
  }
}

function initProgressionLecture(): void {
  rafraichirVuesProgression();

  const article = document.querySelector<HTMLElement>("[data-chapter-article]");
  if (!article) return;

  const slug = article.dataset.chapterSlug || "";
  const titre = article.dataset.chapterTitle || document.title;
  const edition = article.dataset.chapterEdition || document.body.dataset.edition || "";
  const volume = slug.split("/")[0] || "";
  const blocks = Array.from(article.querySelectorAll<HTMLElement>("[data-b]"));
  const remainingEl = document.querySelector<HTMLElement>("[data-reading-remaining]");

  if (!slug || blocks.length === 0) return;

  let activeBlock: HTMLElement = blocks[0];
  let saveTimer: number | undefined;
  let dirty = false;

  const calcRatio = (block: HTMLElement): number => {
    const idx = blocks.indexOf(block);
    if (idx < 0 || blocks.length <= 1) return 0;
    return Math.min(1, Math.max(0, idx / (blocks.length - 1)));
  };

  currentBlockIdGetter = () => activeBlock.dataset.b || "";

  const updateRemaining = () => {
    if (!remainingEl) return;
    if (!statsCache) return;
    const chapStat = statsCache.chapitres.find((c) => c.slug === slug);
    if (!chapStat) return;

    const prog = lireProgression();
    const lusSet = new Set(prog.lus);
    const ratio = calcRatio(activeBlock);
    const chapRest = lusSet.has(slug) && ratio >= 0.92
      ? 0
      : Math.max(1, Math.round(chapStat.minutes * (1 - ratio * 0.95)));

    const duVolume = statsCache.chapitres.filter((c) => c.volume === chapStat.volume);
    const idxVol = duVolume.findIndex((c) => c.slug === slug);
    const suiteVol = duVolume
      .slice(idxVol + 1)
      .filter((c) => !lusSet.has(c.slug))
      .reduce((a, c) => a + c.minutes, 0);
    const volRest = chapRest + suiteVol;

    if (chapRest === 0) {
      remainingEl.textContent =
        suiteVol > 0
          ? `Fin du chapitre · ~${suiteVol} min restantes dans ce volume`
          : "Fin du volume";
      remainingEl.hidden = false;
    } else if (duVolume.length > 1) {
      remainingEl.textContent =
        ratio > 0.05
          ? `~${chapRest} min restantes · ~${volRest} min dans ce volume`
          : `~${volRest} min dans ce volume`;
      remainingEl.hidden = false;
    } else if (ratio > 0.05) {
      remainingEl.textContent = `~${chapRest} min restantes`;
      remainingEl.hidden = false;
    } else {
      remainingEl.textContent = "";
      remainingEl.hidden = true;
    }
  };
  remainingUpdater = updateRemaining;

  void chargerStats().then(() => updateRemaining());

  const saveNow = (markRead = false) => {
    if (saveTimer !== undefined) {
      window.clearTimeout(saveTimer);
      saveTimer = undefined;
    }
    const prog = lireProgression();
    const snippet = (activeBlock.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    const entry: ProgressionEntry = {
      slug,
      blockId: activeBlock.dataset.b || "",
      ratio: calcRatio(activeBlock),
      snippet,
      titre,
      volume,
      edition,
      date: new Date().toISOString(),
    };
    const lus = markRead && !prog.lus.includes(slug) ? [...prog.lus, slug] : prog.lus;
    ecrireProgression({ dernier: entry, lus });
    dirty = false;
    if (markRead) rafraichirBadgesLus({ dernier: entry, lus });
    updateRemaining();
  };

  const scheduleSave = () => {
    dirty = true;
    if (saveTimer !== undefined) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => saveNow(false), 800);
  };

  // Reprise depuis la pile de retour ou depuis ?reprise=1
  let retourTarget = "";
  try {
    retourTarget = sessionStorage.getItem(RETOUR_TARGET_KEY) || "";
    if (retourTarget) sessionStorage.removeItem(RETOUR_TARGET_KEY);
  } catch {
    // ignore
  }

  if (retourTarget) {
    const cible = trouverBloc(article, retourTarget);
    if (cible) {
      activeBlock = cible;
      cible.scrollIntoView({ block: "start", behavior: "instant" });
      flashBloc(cible);
    }
  } else {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reprise") === "1") {
      const prog = lireProgression();
      if (prog.dernier && prog.dernier.slug === slug) {
        const cible = trouverBloc(article, prog.dernier.blockId, prog.dernier.snippet);
        if (cible) {
          activeBlock = cible;
          cible.scrollIntoView({ block: "start", behavior: "instant" });
          flashBloc(cible);
        }
      }
      params.delete("reprise");
      const cleanSearch = params.toString();
      const nextUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ""}${window.location.hash}`;
      window.history.replaceState(null, "", nextUrl);
    }
  }

  // Suivi au fil du défilement
  if (typeof IntersectionObserver !== "undefined") {
    const observer = new IntersectionObserver(
      (entries) => {
        const visibles = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visibles.length > 0) {
          activeBlock = visibles[0].target as HTMLElement;
          updateRemaining();
          scheduleSave();
        }
      },
      { rootMargin: "-12% 0px -78% 0px", threshold: 0 },
    );
    blocks.forEach((b) => observer.observe(b));

    const endSentinel =
      article.querySelector<HTMLElement>(".chapter-nav") ??
      article.querySelector<HTMLElement>(".feedback-box") ??
      blocks[blocks.length - 1];
    if (endSentinel) {
      const endObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting) && window.scrollY > 80) {
            saveNow(true);
          }
        },
        { threshold: 0.2 },
      );
      endObserver.observe(endSentinel);
    }
  }

  // Filet de sécurité au défilement rapide
  let scrollTick = false;
  window.addEventListener(
    "scroll",
    () => {
      if (scrollTick) return;
      scrollTick = true;
      window.requestAnimationFrame(() => {
        scrollTick = false;
        const seuil = window.innerHeight * 0.22;
        let meilleur = blocks[0];
        for (const b of blocks) {
          const rect = b.getBoundingClientRect();
          if (rect.top <= seuil && rect.bottom >= 0) {
            meilleur = b;
          } else if (rect.top > seuil) {
            break;
          }
        }
        if (meilleur && meilleur !== activeBlock) {
          activeBlock = meilleur;
          updateRemaining();
        }
        scheduleSave();
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (maxScroll > 120 && window.scrollY >= maxScroll - 140) {
          saveNow(true);
        }
      });
    },
    { passive: true },
  );

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && dirty) saveNow(false);
  });
  window.addEventListener("pagehide", () => {
    if (dirty) saveNow(false);
  });
}

/* -------------------------------------------------------------------------- */
/*  Pile de retour (« Revenir à ma lecture »)                                 */
/* -------------------------------------------------------------------------- */

function lirePileRetour(): RetourEntry[] {
  try {
    const raw = sessionStorage.getItem(RETOUR_STACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is RetourEntry =>
        Boolean(e) && typeof e.url === "string" && typeof e.titre === "string" && typeof e.blockId === "string",
    );
  } catch {
    return [];
  }
}

function ecrirePileRetour(stack: RetourEntry[]): void {
  try {
    sessionStorage.setItem(RETOUR_STACK_KEY, JSON.stringify(stack.slice(-MAX_RETOUR)));
  } catch {
    // ignore
  }
}

function titreCourtPage(): string {
  const article = document.querySelector<HTMLElement>("[data-chapter-article]");
  const raw = article?.dataset.chapterTitle || document.title.split("·")[0] || "Page précédente";
  const propre = raw.replace(/\s+/g, " ").trim();
  return propre.length > 28 ? `${propre.slice(0, 27)}…` : propre;
}

function executerRetour(): void {
  const stack = lirePileRetour();
  if (stack.length === 0) return;
  const top = stack.pop()!;
  ecrirePileRetour(stack);
  renderReturnPill();

  const curUrl = `${window.location.pathname}${window.location.search}`;
  if (top.url === curUrl) {
    const article = document.querySelector<HTMLElement>("[data-chapter-article]");
    if (article && top.blockId) {
      const cible = trouverBloc(article, top.blockId);
      if (cible) {
        cible.scrollIntoView({ block: "start", behavior: "instant" });
        flashBloc(cible);
      }
    }
    return;
  }

  try {
    if (top.blockId) sessionStorage.setItem(RETOUR_TARGET_KEY, top.blockId);
  } catch {
    // ignore
  }
  window.location.href = top.url;
}

function renderReturnPill(): void {
  const existing = document.querySelector<HTMLElement>(".return-pill");
  const stack = lirePileRetour();
  if (stack.length === 0) {
    existing?.remove();
    return;
  }
  const top = stack[stack.length - 1];
  const pill = existing ?? document.createElement("div");
  pill.className = "return-pill no-print";
  pill.setAttribute("role", "region");
  pill.setAttribute("aria-label", "Retour à la lecture précédente");
  pill.innerHTML = "";

  const goBtn = document.createElement("button");
  goBtn.type = "button";
  goBtn.className = "return-pill-go";
  goBtn.textContent = `← Revenir : ${top.titre}`;
  goBtn.title = "Revenir au passage précédent (touche b)";
  goBtn.addEventListener("click", executerRetour);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "return-pill-close";
  closeBtn.textContent = "×";
  closeBtn.setAttribute("aria-label", "Masquer le bouton de retour");
  closeBtn.addEventListener("click", () => {
    ecrirePileRetour([]);
    renderReturnPill();
  });

  pill.append(goBtn, closeBtn);
  if (!existing) document.body.appendChild(pill);
}

function initPileRetour(): void {
  renderReturnPill();

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest<HTMLAnchorElement>("main a[href]");
    if (!anchor) return;
    if (anchor.closest(".return-pill, .notes-fab, .heading-anchor, .chapter-nav")) return;
    if (anchor.hasAttribute("download") || anchor.target === "_blank") return;

    const rawHref = anchor.getAttribute("href") || "";
    if (!rawHref || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return;

    let dest: URL;
    try {
      dest = new URL(anchor.href, window.location.href);
    } catch {
      return;
    }
    if (dest.origin !== window.location.origin) return;

    const estAncreInterne = rawHref.startsWith("#");
    const estLienLivre =
      dest.pathname.startsWith(`${BASE_PATH}/chapitres/`) ||
      dest.pathname.startsWith(`${BASE_PATH}/volumes/`) ||
      dest.pathname.startsWith(`${BASE_PATH}/glossaire`);

    if (!estAncreInterne && !estLienLivre) return;
    if (dest.href === window.location.href) return;

    const stack = lirePileRetour();
    const curUrl = `${window.location.pathname}${window.location.search}`;
    const entry: RetourEntry = {
      url: curUrl,
      blockId: currentBlockIdGetter(),
      titre: titreCourtPage(),
    };
    const prev = stack[stack.length - 1];
    if (!prev || prev.url !== entry.url || prev.blockId !== entry.blockId) {
      stack.push(entry);
      ecrirePileRetour(stack);
    }
    if (estAncreInterne) {
      window.setTimeout(renderReturnPill, 40);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== "b") return;
    const target = e.target as HTMLElement | null;
    const estSaisie = Boolean(
      target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable),
    );
    if (estSaisie || document.querySelector("dialog[open]")) return;
    if (lirePileRetour().length === 0) return;
    e.preventDefault();
    executerRetour();
  });
}

function initPagefind(): void {
  const openBtns = document.querySelectorAll<HTMLButtonElement>("[data-open-search]");
  const closeBtn = document.querySelector<HTMLButtonElement>("[data-close-search]");
  const dialog = document.querySelector<HTMLDialogElement>("#search-dialog");
  const container = document.querySelector<HTMLElement>("#pagefind-container");

  if (openBtns.length === 0 || !dialog || !container) return;

  let loaded = false;

  const focusSearchInput = () => {
    window.setTimeout(() => {
      container.querySelector<HTMLInputElement>(".pagefind-ui__search-input")?.focus();
    }, 60);
  };

  const chargerPagefind = async () => {
    if (loaded) {
      focusSearchInput();
      return;
    }
    loaded = true;
    const bundlePath = `${BASE_PATH}/pagefind/`;
    try {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `${bundlePath}pagefind-ui.css`;
      document.head.appendChild(link);

      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = `${bundlePath}pagefind-ui.js`;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Recherche indisponible"));
        document.head.appendChild(script);
      });

      // @ts-expect-error PagefindUI est injecté par l'index de recherche généré au build
      if (window.PagefindUI) {
        container.innerHTML = "";
        // @ts-expect-error PagefindUI global
        new window.PagefindUI({
          element: "#pagefind-container",
          bundlePath,
          showSubResults: true,
          translations: {
            placeholder: "Rechercher : Éclaireurs, SCIC, TVA, Écho…",
            zero_results: "Aucun résultat pour [SEARCH_TERM].",
            many_results: "[COUNT] résultats pour [SEARCH_TERM]",
            one_result: "1 résultat pour [SEARCH_TERM]",
            load_more: "Voir plus de résultats",
          },
        });
        focusSearchInput();
      }
    } catch {
      loaded = false;
      container.innerHTML =
        "<p style='font-size:0.9rem;color:var(--fg-muted)'>La recherche est disponible dans la version publiée du livre.</p>";
    }
  };

  openBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (document.querySelector("dialog[open]")) return;
      dialog.showModal();
      void chargerPagefind();
    });
  });

  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  document.addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement | null;
    const estSaisie = Boolean(
      target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable),
    );
    if (estSaisie) return;
    const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
    const isSlash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey;
    if (isCmdK || isSlash) {
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      dialog.showModal();
      void chargerPagefind();
    }
  });
}

function initHeadingAnchors(): void {
  const article = document.querySelector<HTMLElement>("[data-chapter-article]");
  if (!article) return;

  article.querySelectorAll<HTMLHeadingElement>("h2[id], h3[id]").forEach((h) => {
    if (h.querySelector(".heading-anchor")) return;
    const a = document.createElement("a");
    a.className = "heading-anchor no-print";
    a.href = `#${h.id}`;
    a.setAttribute("aria-label", `Lien permanent vers ${h.textContent?.trim() ?? "cette section"}`);
    a.textContent = "#";
    h.appendChild(a);
  });

  const tocLinks = Array.from(
    document.querySelectorAll<HTMLAnchorElement>('.chapter-toc-desktop a[href^="#"]'),
  );
  if (tocLinks.length === 0 || typeof IntersectionObserver === "undefined") return;

  const mapById = new Map<string, HTMLAnchorElement>();
  for (const link of tocLinks) {
    const id = link.getAttribute("href")?.slice(1);
    if (id) mapById.set(id, link);
  }
  const sections = Array.from(article.querySelectorAll<HTMLHeadingElement>("h2[id]")).filter((h) =>
    mapById.has(h.id),
  );
  if (sections.length === 0) return;

  const marquer = (id: string) => {
    for (const [key, link] of mapById) {
      if (key === id) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  };

  marquer(sections[0].id);

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible.length > 0) {
        marquer(visible[0].target.id);
      }
    },
    { rootMargin: "-15% 0px -70% 0px", threshold: 0 },
  );
  sections.forEach((h) => observer.observe(h));
}

initPreferences();
initPagefind();
initHeadingAnchors();
initProgressionLecture();
initPileRetour();
syncNotesBadgeInitial();
