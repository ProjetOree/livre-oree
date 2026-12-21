/**
 * Micro-script vanille (~1,5 Ko) :
 * - Persistance locale : thème clair/sombre, taille de texte, profil lecteur (P3).
 * - Chargement différé de Pagefind uniquement à l'ouverture de la recherche.
 * - Partage granulaire d'extrait (Text Fragment #:~:text=...).
 */

const TAILLES = ["petit", "normal", "grand"] as const;

function initPreferences(): void {
  const root = document.documentElement;

  const themeBtn = document.querySelector<HTMLButtonElement>("[data-reader-theme]");
  const themeIcon = document.querySelector<HTMLElement>("[data-theme-icon]");
  const syncThemeIcon = () => {
    if (themeIcon) {
      themeIcon.textContent = root.dataset.theme === "sombre" ? "☀" : "◐";
    }
  };
  syncThemeIcon();

  themeBtn?.addEventListener("click", () => {
    const next = root.dataset.theme === "sombre" ? "clair" : "sombre";
    root.dataset.theme = next;
    try {
      localStorage.setItem("oree-theme", next);
    } catch {
      // ignore
    }
    syncThemeIcon();
  });

  const tailleBtn = document.querySelector<HTMLButtonElement>("[data-reader-taille]");
  tailleBtn?.addEventListener("click", () => {
    const current = root.dataset.taille as (typeof TAILLES)[number];
    const idx = Math.max(0, TAILLES.indexOf(current));
    const next = TAILLES[(idx + 1) % TAILLES.length];
    root.dataset.taille = next;
    try {
      localStorage.setItem("oree-taille", next);
    } catch {
      // ignore
    }
  });

  const profilSelect = document.querySelector<HTMLSelectElement>("[data-reader-profil]");
  if (profilSelect) {
    profilSelect.value = root.dataset.profil || "integral";
    profilSelect.addEventListener("change", () => {
      root.dataset.profil = profilSelect.value;
      try {
        localStorage.setItem("oree-profil", profilSelect.value);
      } catch {
        // ignore
      }
    });
  }
}

function initPagefind(): void {
  const openBtn = document.querySelector<HTMLButtonElement>("[data-open-search]");
  const closeBtn = document.querySelector<HTMLButtonElement>("[data-close-search]");
  const dialog = document.querySelector<HTMLDialogElement>("#search-dialog");
  const container = document.querySelector<HTMLElement>("#pagefind-container");

  if (!openBtn || !dialog || !container) return;

  let loaded = false;

  const chargerPagefind = async () => {
    if (loaded) return;
    loaded = true;
    try {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "/livre/pagefind/pagefind-ui.css";
      document.head.appendChild(link);

      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/livre/pagefind/pagefind-ui.js";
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
          bundlePath: "/livre/pagefind/",
          showSubResults: true,
          translations: {
            placeholder: "Rechercher : Éclaireurs, SCIC, TVA, Flux 1…",
            zero_results: "Aucun résultat pour [SEARCH_TERM].",
            many_results: "[COUNT] résultats pour [SEARCH_TERM]",
            one_result: "1 résultat pour [SEARCH_TERM]",
            load_more: "Voir plus de résultats",
          },
        });
      }
    } catch {
      container.innerHTML =
        "<p style='font-size:0.9rem;color:var(--fg-muted)'>La recherche Pagefind est générée après <code>npm run build</code> (testable via <code>npm run preview</code>).</p>";
    }
  };

  openBtn.addEventListener("click", () => {
    dialog.showModal();
    void chargerPagefind();
  });

  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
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
    const texte = sel?.toString().trim() ?? "";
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
        const current = window.getSelection()?.toString().trim() ?? "";
        if (!current) return;
        const fragment = encodeURIComponent(current.slice(0, 120));
        const url = `${window.location.origin}${window.location.pathname}#:~:text=${fragment}`;
        await navigator.clipboard?.writeText(url);
        copyLink.textContent = "Lien copié !";
        window.setTimeout(fermerBarre, 1200);
      });

      const copyQuote = document.createElement("button");
      copyQuote.type = "button";
      copyQuote.textContent = "Citer en Markdown";
      copyQuote.addEventListener("click", async () => {
        const current = window.getSelection()?.toString().trim() ?? "";
        if (!current) return;
        const md = `> ${current}\n\n— *Livre fondateur d’Orée*, ${window.location.href}`;
        await navigator.clipboard?.writeText(md);
        copyQuote.textContent = "Citation copiée !";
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
