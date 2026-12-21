/**
 * Micro-script vanille :
 * - Persistance locale : thème clair/sombre, taille de texte, profil lecteur (P3).
 * - Chargement différé de Pagefind uniquement à l'ouverture de la recherche.
 * - Ancres permanentes `#` sur les titres h2/h3 des chapitres.
 */
import { BASE_PATH } from "../config/site";

const TAILLES = ["petit", "normal", "grand"] as const;
const TAILLE_LABELS: Record<(typeof TAILLES)[number], string> = {
  petit: "Aa−",
  normal: "Aa",
  grand: "Aa+",
};

function initPreferences(): void {
  const root = document.documentElement;

  const themeBtns = document.querySelectorAll<HTMLButtonElement>("[data-reader-theme]");
  const themeIcons = document.querySelectorAll<HTMLElement>("[data-theme-icon]");
  const syncThemeIcon = () => {
    const isDark = root.dataset.theme === "sombre";
    themeIcons.forEach((icon) => {
      icon.textContent = isDark ? "☀" : "◐";
    });
    themeBtns.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(isDark));
    });
  };
  syncThemeIcon();

  themeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = root.dataset.theme === "sombre" ? "clair" : "sombre";
      root.dataset.theme = next;
      try {
        localStorage.setItem("oree-theme", next);
      } catch {
        // ignore
      }
      syncThemeIcon();
    });
  });

  const tailleBtns = document.querySelectorAll<HTMLButtonElement>("[data-reader-taille]");
  const tailleLabels = document.querySelectorAll<HTMLElement>("[data-taille-label]");
  const TAILLE_DESCS: Record<(typeof TAILLES)[number], string> = {
    petit: "petite",
    normal: "normale",
    grand: "grande",
  };
  const syncTaille = () => {
    const cur = (root.dataset.taille as (typeof TAILLES)[number]) || "normal";
    const label = TAILLE_LABELS[cur] ?? "Aa";
    const desc = TAILLE_DESCS[cur] ?? "normale";
    tailleLabels.forEach((el) => {
      el.textContent = label;
    });
    tailleBtns.forEach((btn) => {
      btn.title = `Taille du texte : ${desc} (cliquer pour changer)`;
      btn.setAttribute("aria-label", `Taille du texte : ${desc}. Changer la taille.`);
    });
  };
  syncTaille();

  tailleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const current = root.dataset.taille as (typeof TAILLES)[number];
      const idx = Math.max(0, TAILLES.indexOf(current));
      const next = TAILLES[(idx + 1) % TAILLES.length];
      root.dataset.taille = next;
      try {
        localStorage.setItem("oree-taille", next);
      } catch {
        // ignore
      }
      syncTaille();
    });
  });

  const profilSelect = document.querySelector<HTMLSelectElement>("[data-reader-profil]");
  const syncProfil = () => {
    if (!profilSelect) return;
    const val = root.dataset.profil || "integral";
    profilSelect.value = val;
    profilSelect.dataset.active = val !== "integral" ? "true" : "false";
  };
  if (profilSelect) {
    syncProfil();
    profilSelect.addEventListener("change", () => {
      root.dataset.profil = profilSelect.value;
      profilSelect.dataset.active = profilSelect.value !== "integral" ? "true" : "false";
      try {
        localStorage.setItem("oree-profil", profilSelect.value);
      } catch {
        // ignore
      }
    });
  }

  // Synchronisation inter-onglets des préférences et du compteur de notes
  window.addEventListener("storage", (e) => {
    if (e.key === "oree-theme" || e.key === null) {
      root.dataset.theme = e.newValue === "sombre" ? "sombre" : "clair";
      syncThemeIcon();
    }
    if (e.key === "oree-taille" || e.key === null) {
      const next = e.newValue;
      root.dataset.taille =
        next === "petit" || next === "normal" || next === "grand" ? next : "normal";
      syncTaille();
    }
    if (e.key === "oree-profil" || e.key === null) {
      const next = e.newValue;
      root.dataset.profil =
        next === "artisan" ||
        next === "communaute" ||
        next === "scic" ||
        next === "technique"
          ? next
          : "integral";
      syncProfil();
    }
    if (e.key === "oree-annotations-v1" || e.key === null) {
      syncNotesBadgeInitial();
    }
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
        script.onerror = () => reject(new Error("Pagefind indisponible en mode dev"));
        document.head.appendChild(script);
      });

      // @ts-expect-error PagefindUI est injecté par le bundle statique généré au build
      if (window.PagefindUI) {
        container.innerHTML = "";
        // @ts-expect-error PagefindUI global
        new window.PagefindUI({
          element: "#pagefind-container",
          bundlePath,
          showSubResults: true,
          translations: {
            placeholder: "Rechercher : Éclaireurs, SCIC, TVA, Flux 1…",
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
        "<p style='font-size:0.9rem;color:var(--fg-muted)'>La recherche Pagefind est générée après <code>npm run build</code> (testable via <code>npm run preview</code>).</p>";
    }
  };

  openBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      dialog.showModal();
      void chargerPagefind();
    });
  });

  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  // Raccourci clavier universel `/` ou `Ctrl/Cmd + K` pour ouvrir la recherche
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

  // Indicateur discret de section active dans le sommaire latéral desktop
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

initPreferences();
initPagefind();
initHeadingAnchors();
syncNotesBadgeInitial();
