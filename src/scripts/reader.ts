/**
 * Micro-script vanille (~1,8 Ko gz) :
 * - Persistance locale : thème clair/sombre, taille de texte, profil lecteur (P3).
 * - Chargement différé de Pagefind uniquement à l'ouverture de la recherche.
 * - Partage granulaire d'extrait (Text Fragment #:~:text=...).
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
  const syncTaille = () => {
    const cur = (root.dataset.taille as (typeof TAILLES)[number]) || "normal";
    const label = TAILLE_LABELS[cur] ?? "Aa";
    tailleLabels.forEach((el) => {
      el.textContent = label;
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
  if (profilSelect) {
    const syncProfil = () => {
      const val = root.dataset.profil || "integral";
      profilSelect.value = val;
      profilSelect.dataset.active = val !== "integral" ? "true" : "false";
    };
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
}

async function copierTexte(texte: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texte);
      return true;
    }
  } catch {
    // repli execCommand ci-dessous
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = texte;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function initTextFragmentShare(): void {
  const article = document.querySelector<HTMLElement>("[data-chapter-article]");
  if (!article) return;

  // Ajout discret des ancres sur les titres h2/h3
  article.querySelectorAll<HTMLHeadingElement>("h2[id], h3[id]").forEach((h) => {
    if (h.querySelector(".heading-anchor")) return;
    const a = document.createElement("a");
    a.className = "heading-anchor no-print";
    a.href = `#${h.id}`;
    a.setAttribute("aria-label", `Lien permanent vers ${h.textContent?.trim() ?? "cette section"}`);
    a.textContent = "#";
    h.appendChild(a);
  });

  let bar: HTMLDivElement | null = null;

  const fermerBarre = () => {
    bar?.remove();
    bar = null;
  };

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fermerBarre();
  });

  document.addEventListener("selectionchange", () => {
    const sel = window.getSelection();
    const texte = sel?.toString().replace(/\s*#\s*$/, "").trim() ?? "";
    if (!texte || texte.length < 18 || texte.length > 260) {
      fermerBarre();
      return;
    }
    if (!sel?.anchorNode || !article.contains(sel.anchorNode)) {
      fermerBarre();
      return;
    }

    if (!bar) {
      bar = document.createElement("div");
      bar.className = "share-bar no-print";
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", "Partager l’extrait sélectionné");

      const copyLink = document.createElement("button");
      copyLink.type = "button";
      copyLink.textContent = "Copier le lien surligné";
      copyLink.addEventListener("click", async () => {
        const current = window.getSelection()?.toString().replace(/\s*#\s*$/, "").trim() ?? "";
        if (!current) return;
        const fragment = encodeURIComponent(current.slice(0, 120));
        const url = `${window.location.origin}${window.location.pathname}#:~:text=${fragment}`;
        const ok = await copierTexte(url);
        copyLink.textContent = ok ? "Lien copié !" : "Copie impossible";
        window.setTimeout(fermerBarre, 1200);
      });

      const copyQuote = document.createElement("button");
      copyQuote.type = "button";
      copyQuote.textContent = "Citer en Markdown";
      copyQuote.addEventListener("click", async () => {
        const current = window.getSelection()?.toString().replace(/\s*#\s*$/, "").trim() ?? "";
        if (!current) return;
        const md = `> ${current}\n\n— *Livre fondateur d’Orée*, ${window.location.href}`;
        const ok = await copierTexte(md);
        copyQuote.textContent = ok ? "Citation copiée !" : "Copie impossible";
        window.setTimeout(fermerBarre, 1200);
      });

      const close = document.createElement("button");
      close.type = "button";
      close.textContent = "×";
      close.setAttribute("aria-label", "Fermer la barre de partage");
      close.addEventListener("click", fermerBarre);

      bar.append(copyLink, copyQuote, close);
      document.body.appendChild(bar);
    }
  });
}

initPreferences();
initPagefind();
initTextFragmentShare();
