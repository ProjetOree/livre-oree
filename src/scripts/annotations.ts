/**
 * Moteur client des surlignages, annotations personnelles et partage / sauvegarde.
 *
 * - 100 % local (localStorage `oree-annotations-v1`) : zéro compte, zéro serveur, zéro traceur.
 * - Zéro runtime Svelte : préserve le budget 0 Ko framework sur les chapitres narratifs.
 * - Compatible desktop, tablette, iOS Safari et Android Chrome (bottom sheet, safe-areas).
 */
import {
  COULEURS_SURLIGNAGE,
  construireUrlIssueGitHub,
  construireUrlMailto,
  creerAnnotation,
  exporterJson,
  exporterMarkdown,
  filtrerAnnotationsParChapitre,
  formaterDateFr,
  fusionnerAnnotations,
  genererLienTextFragment,
  importerJson,
  labelCouleur,
  normaliserCitation,
  trierAnnotations,
  type Annotation,
  type CouleurSurlignage,
} from "../models/annotations";
import { withBase } from "../config/site";

const STORAGE_KEY = "oree-annotations-v1";

function lireAnnotations(): Annotation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const res = importerJson(raw);
    return res.ok ? trierAnnotations(res.annotations) : [];
  } catch {
    return [];
  }
}

function ecrireAnnotations(liste: Annotation[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(liste));
  } catch {
    // Stockage plein ou navigation privée stricte
  }
  synchroniserCompteurs(liste.length);
}

export function synchroniserCompteurs(forceTotal?: number): void {
  const total = forceTotal ?? lireAnnotations().length;
  document.querySelectorAll<HTMLElement>("[data-notes-count]").forEach((el) => {
    el.textContent = String(total);
    el.hidden = total === 0;
  });
  const fabCount = document.querySelector<HTMLElement>("[data-fab-count]");
  if (fabCount) {
    fabCount.textContent = String(total);
    fabCount.hidden = total === 0;
  }
}

async function copierTexte(texte: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texte);
      return true;
    }
  } catch {
    // repli execCommand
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

function telechargerFichier(nom: string, contenu: string, mime: string): void {
  const blob = new Blob([contenu], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function metaMoteur() {
  const ds = document.body.dataset;
  return {
    edition: ds.edition || "v0.23",
    moteur: ds.moteur || "",
    repoUrl: ds.repoUrl || "https://github.com/ProjetOree/livre-oree",
    feedbackEmail: ds.feedbackEmail || "bonjour@oree.example",
  };
}

/* -------------------------------------------------------------------------- */
/*  Ré-ancrage DOM sûr (<mark class="oree-hl">) même à travers strong/em/a    */
/* -------------------------------------------------------------------------- */

const POPOVER_NATIF =
  typeof CSS !== "undefined" &&
  typeof CSS.supports === "function" &&
  CSS.supports("selector(:popover-open)");

const SELECTEUR_TERME_CACHE = POPOVER_NATIF ? ".terme-fallback" : ".terme-btn";

const SELECTEUR_CLONE_IGNORE =
  `.sidenote-desktop, .sidenote-mark, .sidenote-btn, .renvoi-info, .terme-popover, .heading-anchor, .oree-hl-indicator, ${SELECTEUR_TERME_CACHE}`;

const SELECTEUR_IGNORE =
  `.terme-popover, .sidenote-desktop, .sidenote-mark, .sidenote-btn, .renvoi-info, .no-print, .chapter-nav, .feedback-box, script, style, textarea, input, button:not(.terme-btn), .heading-anchor, mark.oree-hl, ${SELECTEUR_TERME_CACHE}`;

function estNoeudIgnorable(node: Node): boolean {
  const el = node.parentElement;
  if (!el) return true;
  return Boolean(el.closest(SELECTEUR_IGNORE));
}

function extraireCitationPropre(range: Range): string {
  const clone = range.cloneContents();
  clone.querySelectorAll(SELECTEUR_CLONE_IGNORE).forEach((el) => el.remove());
  return normaliserCitation(clone.textContent ?? "");
}

function collecterTexte(root: HTMLElement): { full: string; segments: { node: Text; start: number; end: number }[] } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const segments: { node: Text; start: number; end: number }[] = [];
  let full = "";
  let current: Node | null;
  while ((current = walker.nextNode())) {
    const textNode = current as Text;
    if (!textNode.nodeValue || estNoeudIgnorable(textNode)) continue;
    const start = full.length;
    full += textNode.nodeValue;
    segments.push({ node: textNode, start, end: full.length });
  }
  return { full, segments };
}

function trouverPosition(full: string, ann: Annotation): { start: number; end: number } | null {
  const needle = ann.citation;
  if (!needle) return null;

  // 1) Correspondance exacte avec contexte éventuel
  if (ann.contexteAvant || ann.contexteApres) {
    let idx = full.indexOf(needle);
    while (idx !== -1) {
      const before = full.slice(Math.max(0, idx - 45), idx);
      const after = full.slice(idx + needle.length, idx + needle.length + 45);
      const matchBefore = !ann.contexteAvant || before.includes(ann.contexteAvant.slice(-14));
      const matchAfter = !ann.contexteApres || after.includes(ann.contexteApres.slice(0, 14));
      if (matchBefore && matchAfter) return { start: idx, end: idx + needle.length };
      idx = full.indexOf(needle, idx + 1);
    }
  }

  // 2) Correspondance exacte simple
  const direct = full.indexOf(needle);
  if (direct !== -1) return { start: direct, end: direct + needle.length };

  // 3) Correspondance souple tolérant les espaces multiples / retours ligne
  const escaped = needle
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s+");
  try {
    const m = new RegExp(escaped).exec(full);
    if (m && m.index !== undefined) {
      return { start: m.index, end: m.index + m[0].length };
    }
  } catch {
    // ignore
  }
  return null;
}

function retirerSurlignages(root: HTMLElement): void {
  root.querySelectorAll(".oree-hl-indicator").forEach((el) => el.remove());
  root.querySelectorAll<HTMLElement>("mark.oree-hl").forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  });
}

function appliquerSurlignages(
  root: HTMLElement,
  annotations: readonly Annotation[],
  onClickAnnotation: (ann: Annotation) => void,
  highlightNewId?: string,
): void {
  retirerSurlignages(root);

  // Appliquer une par une afin de conserver des offsets valides
  for (const ann of annotations) {
    const { full, segments } = collecterTexte(root);
    const pos = trouverPosition(full, ann);
    if (!pos) continue;

    const slices: { node: Text; from: number; to: number }[] = [];
    for (const seg of segments) {
      if (seg.end <= pos.start || seg.start >= pos.end) continue;
      slices.push({
        node: seg.node,
        from: Math.max(0, pos.start - seg.start),
        to: Math.min(seg.node.nodeValue?.length ?? 0, pos.end - seg.start),
      });
    }

    slices.forEach((slice, i) => {
      if (slice.to <= slice.from) return;
      const range = document.createRange();
      range.setStart(slice.node, slice.from);
      range.setEnd(slice.node, slice.to);
      const mark = document.createElement("mark");
      mark.className = highlightNewId && ann.id === highlightNewId ? "oree-hl oree-hl--new" : "oree-hl";
      mark.dataset.hlColor = ann.couleur;
      mark.dataset.hlId = ann.id;
      mark.title = ann.note
        ? `Annotation (${labelCouleur(ann.couleur)}) : ${ann.note}`
        : `Surlignage ${labelCouleur(ann.couleur)} (cliquer pour annoter)`;
      mark.addEventListener("click", (e) => {
        // Ne pas ouvrir la fenêtre d'édition si le lecteur vient de glisser pour sélectionner du texte.
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) return;
        e.preventDefault();
        e.stopPropagation();
        onClickAnnotation(ann);
      });
      try {
        range.surroundContents(mark);
        if (ann.note && i === slices.length - 1) {
          const ind = document.createElement("span");
          ind.className = "oree-hl-indicator";
          ind.setAttribute("aria-hidden", "true");
          ind.textContent = "✎";
          mark.appendChild(ind);
        }
      } catch {
        // Sélection traversant un élément bloquant : l'annotation reste accessible dans « Mes notes ».
      }
    });
  }
}

/* -------------------------------------------------------------------------- */
/*  Dialogue d'édition / création d'annotation (natif <dialog>)                */
/* -------------------------------------------------------------------------- */

function creerDialogueAnnotation(
  onSave: (data: { id?: string; couleur: CouleurSurlignage; note: string }) => void,
  onDelete: (id: string) => void,
  onCopyLink: (ann?: Annotation) => Promise<boolean>,
) {
  const dialog = document.createElement("dialog");
  dialog.className = "ann-dialog";
  dialog.setAttribute("aria-labelledby", "ann-dialog-title");
  dialog.innerHTML = `
    <div class="search-header">
      <h2 id="ann-dialog-title">Annoter le passage</h2>
      <button type="button" class="tool-btn" data-ann-close aria-label="Fermer">Fermer</button>
    </div>
    <blockquote class="ann-quote" data-ann-quote></blockquote>
    <div class="ann-colors" role="radiogroup" aria-label="Couleur du surlignage" data-ann-colors></div>
    <label for="ann-note-input" style="display:block; font-size:0.86rem; font-weight:600; margin-bottom:0.35rem;">
      Note personnelle (optionnelle, enregistrée dans ce navigateur)
    </label>
    <textarea id="ann-note-input" class="ann-textarea" placeholder="Votre réflexion, une nuance à vérifier, une question pour l’auteur…" data-ann-note></textarea>
    <div class="ann-actions">
      <button type="button" class="btn btn-danger btn-small" data-ann-delete hidden>Supprimer</button>
      <div class="ann-actions-right">
        <button type="button" class="btn btn-secondary btn-small" data-ann-link hidden>Copier le lien</button>
        <button type="button" class="btn btn-small" data-ann-save>Enregistrer</button>
      </div>
    </div>
  `;
  document.body.appendChild(dialog);

  const colorsWrap = dialog.querySelector<HTMLElement>("[data-ann-colors]")!;
  const quoteEl = dialog.querySelector<HTMLElement>("[data-ann-quote]")!;
  const noteEl = dialog.querySelector<HTMLTextAreaElement>("[data-ann-note]")!;
  const titleEl = dialog.querySelector<HTMLElement>("#ann-dialog-title")!;
  const deleteBtn = dialog.querySelector<HTMLButtonElement>("[data-ann-delete]")!;
  const linkBtn = dialog.querySelector<HTMLButtonElement>("[data-ann-link]")!;
  const saveBtn = dialog.querySelector<HTMLButtonElement>("[data-ann-save]")!;
  const closeBtn = dialog.querySelector<HTMLButtonElement>("[data-ann-close]")!;

  let currentColor: CouleurSurlignage = "ambre";
  let editingAnn: Annotation | null = null;

  const renderColors = (focusSelected = false) => {
    colorsWrap.innerHTML = "";
    COULEURS_SURLIGNAGE.forEach((c, idx) => {
      const actif = c.id === currentColor;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ann-color-choice";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(actif));
      btn.tabIndex = actif ? 0 : -1;
      const dot = document.createElement("span");
      dot.className = "ann-color-dot";
      dot.style.background = c.hex;
      btn.append(dot, c.label);
      btn.addEventListener("click", () => {
        currentColor = c.id;
        renderColors(true);
      });
      btn.addEventListener("keydown", (e) => {
        const delta =
          e.key === "ArrowRight" || e.key === "ArrowDown"
            ? 1
            : e.key === "ArrowLeft" || e.key === "ArrowUp"
              ? -1
              : 0;
        if (!delta) return;
        e.preventDefault();
        const nextIdx = (idx + delta + COULEURS_SURLIGNAGE.length) % COULEURS_SURLIGNAGE.length;
        currentColor = COULEURS_SURLIGNAGE[nextIdx].id;
        renderColors(true);
      });
      colorsWrap.appendChild(btn);
      if (focusSelected && actif) btn.focus();
    });
  };

  closeBtn.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  saveBtn.addEventListener("click", () => {
    onSave({ id: editingAnn?.id, couleur: currentColor, note: noteEl.value.trim() });
    dialog.close();
  });

  deleteBtn.addEventListener("click", () => {
    if (editingAnn) onDelete(editingAnn.id);
    dialog.close();
  });

  linkBtn.addEventListener("click", async () => {
    if (editingAnn) {
      const ok = await onCopyLink(editingAnn);
      linkBtn.textContent = ok ? "Lien copié !" : "Copie impossible";
      window.setTimeout(() => (linkBtn.textContent = "Copier le lien"), 1200);
    }
  });

  return {
    ouvrirPourNouveau(citation: string, couleur: CouleurSurlignage = "ambre") {
      editingAnn = null;
      currentColor = couleur;
      titleEl.textContent = "Annoter le passage";
      quoteEl.textContent = citation;
      noteEl.value = "";
      deleteBtn.hidden = true;
      linkBtn.hidden = true;
      renderColors();
      dialog.showModal();
      window.setTimeout(() => noteEl.focus(), 40);
    },
    ouvrirPourEdition(ann: Annotation) {
      editingAnn = ann;
      currentColor = ann.couleur;
      titleEl.textContent = "Modifier le surlignage";
      quoteEl.textContent = ann.citation;
      noteEl.value = ann.note;
      deleteBtn.hidden = false;
      linkBtn.hidden = false;
      renderColors();
      dialog.showModal();
      window.setTimeout(() => noteEl.focus(), 40);
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  Rendu réutilisable du carnet de notes (drawer chapitre + page /mes-notes)  */
/* -------------------------------------------------------------------------- */

function rendreListeNotes(
  container: HTMLElement,
  annotations: readonly Annotation[],
  handlers: {
    onEdit: (ann: Annotation) => void;
    onDelete: (id: string) => void;
    onCopyLink: (ann: Annotation) => Promise<boolean>;
    emptyMessage: string;
  },
): void {
  container.innerHTML = "";
  if (annotations.length === 0) {
    const p = document.createElement("p");
    p.style.color = "var(--fg-muted)";
    p.style.fontSize = "0.94rem";
    p.textContent = handlers.emptyMessage;
    container.appendChild(p);
    return;
  }

  const ul = document.createElement("ul");
  ul.className = "nb-list";
  for (const ann of annotations) {
    const li = document.createElement("li");
    li.className = "nb-item";
    li.dataset.hlColor = ann.couleur;

    const meta = document.createElement("div");
    meta.className = "nb-item-meta";
    meta.innerHTML = `<span></span><span></span>`;
    meta.children[0].textContent = `${ann.titreChapitre} · ${labelCouleur(ann.couleur)}`;
    meta.children[1].textContent = formaterDateFr(ann.modifieLe);

    const quote = document.createElement("p");
    quote.className = "nb-item-quote";
    quote.textContent = `«\u00a0${ann.citation}\u00a0»`;

    li.append(meta, quote);

    if (ann.note) {
      const note = document.createElement("p");
      note.className = "nb-item-note";
      note.textContent = ann.note;
      li.appendChild(note);
    }

    const actions = document.createElement("div");
    actions.className = "nb-item-actions no-print";

    const go = document.createElement("a");
    go.className = "btn btn-secondary btn-small";
    go.href = genererLienTextFragment(
      ann.urlChapitre,
      ann.citation,
      ann.contexteAvant,
      ann.contexteApres,
    );
    go.textContent = "Ouvrir le passage";

    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "btn btn-secondary btn-small";
    edit.textContent = ann.note ? "Modifier" : "Ajouter une note";
    edit.addEventListener("click", () => handlers.onEdit(ann));

    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "btn btn-secondary btn-small";
    copy.textContent = "Copier le lien";
    copy.addEventListener("click", async () => {
      const ok = await handlers.onCopyLink(ann);
      copy.textContent = ok ? "Lien copié !" : "Copie impossible";
      window.setTimeout(() => (copy.textContent = "Copier le lien"), 1200);
    });

    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn btn-danger btn-small";
    del.textContent = "Supprimer";
    del.addEventListener("click", () => handlers.onDelete(ann.id));

    actions.append(go, edit, copy, del);
    li.appendChild(actions);
    ul.appendChild(li);
  }
  container.appendChild(ul);
}

function lierActionsExport(
  root: HTMLElement,
  getNotes: () => Annotation[],
  onImported: (nbAjoutees: number) => void,
): void {
  const status = root.querySelector<HTMLElement>("[data-nb-status]");
  const say = (msg: string) => {
    if (!status) return;
    status.textContent = msg;
    window.setTimeout(() => {
      if (status.textContent === msg) status.textContent = "";
    }, 3200);
  };

  root.querySelector("[data-nb-copy-md]")?.addEventListener("click", async () => {
    const notes = getNotes();
    const meta = metaMoteur();
    const ok = await copierTexte(exporterMarkdown(notes, meta));
    say(ok ? "Notes copiées en Markdown." : "Copie impossible dans ce navigateur.");
  });

  root.querySelector("[data-nb-dl-md]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(
      `oree-notes-${meta.edition}.md`,
      exporterMarkdown(getNotes(), meta),
      "text/markdown;charset=utf-8",
    );
    say("Export Markdown téléchargé.");
  });

  root.querySelector("[data-nb-dl-json]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(
      `oree-notes-${meta.edition}.json`,
      exporterJson(getNotes(), meta),
      "application/json;charset=utf-8",
    );
    say("Sauvegarde JSON téléchargée.");
  });

  const fileInput = root.querySelector<HTMLInputElement>("[data-nb-import-input]");
  root.querySelector("[data-nb-import-btn]")?.addEventListener("click", () => {
    fileInput?.click();
  });
  fileInput?.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importerJson(text);
    fileInput.value = "";
    if (!res.ok) {
      say(res.erreur);
      return;
    }
    const { liste, nombreAjoutees } = fusionnerAnnotations(lireAnnotations(), res.annotations);
    ecrireAnnotations(liste);
    onImported(nombreAjoutees);
    say(
      nombreAjoutees > 0
        ? `${nombreAjoutees} note${nombreAjoutees > 1 ? "s" : ""} importée${nombreAjoutees > 1 ? "s" : ""}.`
        : "Toutes ces notes sont déjà présentes.",
    );
  });

  root.querySelector("[data-nb-email]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    const notes = getNotes();
    if (notes.length === 0) {
      say("Ajoutez au moins un surlignage avant de partager.");
      return;
    }
    const { url, tronque } = construireUrlMailto(meta.feedbackEmail, notes, meta.edition);
    if (tronque) {
      void copierTexte(exporterMarkdown(notes, meta));
      say("Notes longues : version complète copiée dans le presse-papiers.");
    }
    window.location.href = url;
  });

  root.querySelector("[data-nb-github]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    const notes = getNotes();
    if (notes.length === 0) {
      say("Ajoutez au moins un surlignage avant de partager.");
      return;
    }
    const { url, tronque } = construireUrlIssueGitHub(meta.repoUrl, notes, meta.edition);
    if (tronque) {
      void copierTexte(exporterMarkdown(notes, meta));
      say("Notes longues : version complète copiée, à coller dans l’Issue.");
    }
    window.open(url, "_blank", "noopener,noreferrer");
  });
}

/* -------------------------------------------------------------------------- */
/*  Initialisation sur les chapitres                                           */
/* -------------------------------------------------------------------------- */

function initChapitre(): void {
  const article = document.querySelector<HTMLElement>("[data-chapter-article]");
  if (!article) return;

  const slug = article.dataset.chapterSlug || window.location.pathname;
  const titreChapitre = article.dataset.chapterTitle || document.title;
  const edition = article.dataset.chapterEdition || metaMoteur().edition;
  const urlChapitre = `${window.location.origin}${window.location.pathname}`;

  let pendingSelection: { citation: string; avant: string; apres: string } | null = null;
  let bar: HTMLDivElement | null = null;

  const fermerBarre = () => {
    bar?.remove();
    bar = null;
    document.body.classList.remove("has-selection-bar");
  };

  const copierLienPassage = async (ann?: Annotation) => {
    const url = ann
      ? genererLienTextFragment(ann.urlChapitre, ann.citation, ann.contexteAvant, ann.contexteApres)
      : pendingSelection
        ? genererLienTextFragment(urlChapitre, pendingSelection.citation, pendingSelection.avant, pendingSelection.apres)
        : urlChapitre;
    return copierTexte(url);
  };

  // Dialogue natif de signalement contextuel de coquille
  const typoDlg = (() => {
    const dialog = document.createElement("dialog");
    dialog.className = "typo-dialog";
    dialog.setAttribute("aria-labelledby", "typo-dialog-title");
    dialog.innerHTML = `
      <div class="search-header">
        <h2 id="typo-dialog-title">Signaler une coquille</h2>
        <button type="button" class="tool-btn" data-typo-close aria-label="Fermer">Fermer</button>
      </div>
      <p style="font-size:0.86rem; color:var(--fg-muted); margin:0 0 0.75rem;">
        Ce message cite le passage sélectionné, le chapitre et l’édition. Rien n’est envoyé sans votre validation.
      </p>
      <p style="font-family:var(--font-mono); font-size:0.74rem; color:var(--fg-muted); margin:0 0 0.5rem;" data-typo-meta></p>
      <blockquote class="ann-quote" data-typo-quote></blockquote>
      <label for="typo-note-input" style="display:block; font-size:0.86rem; font-weight:600; margin-bottom:0.35rem;">
        Précision facultative
      </label>
      <textarea id="typo-note-input" class="ann-textarea" placeholder="Mot manquant, accord, ponctuation ou chiffre à vérifier…" data-typo-note></textarea>
      <div class="ann-actions">
        <button type="button" class="btn btn-secondary btn-small" data-typo-email>Envoyer par e-mail</button>
        <button type="button" class="btn btn-small" data-typo-github>Ouvrir sur GitHub</button>
      </div>
    `;
    document.body.appendChild(dialog);

    const metaEl = dialog.querySelector<HTMLElement>("[data-typo-meta]")!;
    const quoteEl = dialog.querySelector<HTMLElement>("[data-typo-quote]")!;
    const noteEl = dialog.querySelector<HTMLTextAreaElement>("[data-typo-note]")!;
    let currentQuote = "";

    const construireMessage = () => {
      const meta = metaMoteur();
      const note = noteEl.value.trim();
      const extrait = currentQuote.length > 420 ? `${currentQuote.slice(0, 417)}…` : currentQuote;
      const lignes = [
        `Chapitre : ${titreChapitre}`,
        `Édition : ${edition}`,
        `Page : ${urlChapitre}`,
        "",
        `Passage :`,
        `> ${extrait}`,
      ];
      if (note) {
        lignes.push("", `Remarque : ${note}`);
      }
      const corpsBrut = lignes.join("\n");
      const maxCorps = 1200;
      const corps = corpsBrut.length > maxCorps ? `${corpsBrut.slice(0, maxCorps)}…` : corpsBrut;
      const sujet = `[Coquille · ${edition}] ${titreChapitre}`;
      return { meta, sujet, corps };
    };

    dialog.querySelector("[data-typo-close]")?.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });

    dialog.querySelector("[data-typo-email]")?.addEventListener("click", () => {
      const { meta, sujet, corps } = construireMessage();
      let mailto = `mailto:${meta.feedbackEmail}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
      if (mailto.length >= 1800) {
        const raccourci = corps.slice(0, Math.max(200, corps.length - (mailto.length - 1750)));
        mailto = `mailto:${meta.feedbackEmail}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(`${raccourci}…`)}`;
      }
      window.location.href = mailto;
      dialog.close();
    });

    dialog.querySelector("[data-typo-github]")?.addEventListener("click", () => {
      const { meta, sujet, corps } = construireMessage();
      const issueUrl = `${meta.repoUrl}/issues/new?title=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
      window.open(issueUrl, "_blank", "noopener,noreferrer");
      dialog.close();
    });

    return {
      ouvrir(citation: string) {
        currentQuote = citation;
        metaEl.textContent = `${titreChapitre} · Édition ${edition}`;
        quoteEl.textContent = citation;
        noteEl.value = "";
        dialog.showModal();
        window.setTimeout(() => noteEl.focus(), 40);
      },
    };
  })();

  // Dialogue d'édition / création
  const dlg = creerDialogueAnnotation(
    ({ id, couleur, note }) => {
      const toutes = lireAnnotations();
      if (id) {
        const maj = toutes.map((a) =>
          a.id === id ? { ...a, couleur, note, modifieLe: new Date().toISOString() } : a,
        );
        ecrireAnnotations(trierAnnotations(maj));
      } else if (pendingSelection) {
        const nouvelle = creerAnnotation({
          slug,
          titreChapitre,
          urlChapitre,
          edition,
          citation: pendingSelection.citation,
          contexteAvant: pendingSelection.avant,
          contexteApres: pendingSelection.apres,
          couleur,
          note,
        });
        ecrireAnnotations(trierAnnotations([nouvelle, ...toutes]));
        pendingSelection = null;
        window.getSelection()?.removeAllRanges();
        fermerBarre();
        rafraichir(nouvelle.id);
        return;
      }
      rafraichir();
    },
    (id) => {
      ecrireAnnotations(lireAnnotations().filter((a) => a.id !== id));
      rafraichir();
    },
    (ann) => copierLienPassage(ann),
  );

  // Carnet drawer accessible depuis la pastille flottante
  const fab = document.createElement("button");
  fab.type = "button";
  fab.className = "notes-fab no-print";
  fab.setAttribute("aria-label", "Ouvrir mes surlignages et annotations");
  fab.innerHTML = `Mes notes <span class="notes-fab-count" data-fab-count hidden>0</span>`;
  document.body.appendChild(fab);

  const nbDialog = document.createElement("dialog");
  nbDialog.className = "nb-dialog";
  nbDialog.setAttribute("aria-labelledby", "nb-drawer-title");
  nbDialog.innerHTML = `
    <div class="search-header">
      <h2 id="nb-drawer-title">Mes surlignages &amp; notes</h2>
      <button type="button" class="tool-btn" data-nb-close aria-label="Fermer">Fermer</button>
    </div>
    <p class="nb-privacy">
      Enregistrés uniquement dans ce navigateur, sans compte ni serveur. Vous pouvez les
      sauvegarder ou les partager ci-dessous.
    </p>
    <p class="notes-summary" data-nb-scope-info style="margin:0 0 0.75rem;"></p>
    <div class="nb-toolbar">
      <button type="button" class="btn btn-small" data-nb-copy-md>Copier Markdown</button>
      <button type="button" class="btn btn-secondary btn-small" data-nb-dl-md>Export .md</button>
      <button type="button" class="btn btn-secondary btn-small" data-nb-dl-json>Sauver .json</button>
      <button type="button" class="btn btn-secondary btn-small" data-nb-import-btn>Importer .json</button>
      <input type="file" accept="application/json,.json" hidden data-nb-import-input />
      <button type="button" class="btn btn-secondary btn-small" data-nb-email>Envoyer par e-mail</button>
      <button type="button" class="btn btn-secondary btn-small" data-nb-github>Issue GitHub</button>
      <a class="btn btn-secondary btn-small" href="${withBase("/mes-notes")}">Tout voir →</a>
    </div>
    <p class="nb-status" data-nb-status aria-live="polite"></p>
    <div data-nb-list></div>
  `;
  document.body.appendChild(nbDialog);

  const nbList = nbDialog.querySelector<HTMLElement>("[data-nb-list]")!;
  const scopeInfo = nbDialog.querySelector<HTMLElement>("[data-nb-scope-info]")!;
  nbDialog.querySelector("[data-nb-close]")?.addEventListener("click", () => nbDialog.close());
  nbDialog.addEventListener("click", (e) => {
    if (e.target === nbDialog) nbDialog.close();
  });

  const rafraichir = (highlightNewId?: string) => {
    const toutes = lireAnnotations();
    const duChapitre = filtrerAnnotationsParChapitre(toutes, slug);
    synchroniserCompteurs(toutes.length);
    scopeInfo.textContent =
      toutes.length === 0
        ? "Aucune note enregistrée dans le livre pour l’instant."
        : `${duChapitre.length} note${duChapitre.length > 1 ? "s" : ""} sur ce chapitre · ${toutes.length} au total dans le livre (les exports incluent tout le livre).`;
    appliquerSurlignages(article, duChapitre, (ann) => dlg.ouvrirPourEdition(ann), highlightNewId);
    rendreListeNotes(nbList, duChapitre, {
      emptyMessage:
        "Aucun surlignage sur ce chapitre pour l’instant. Sélectionnez une phrase pour la surligner ou ajouter une note.",
      onEdit: (ann) => {
        nbDialog.close();
        dlg.ouvrirPourEdition(ann);
      },
      onDelete: (id) => {
        ecrireAnnotations(lireAnnotations().filter((a) => a.id !== id));
        rafraichir();
      },
      onCopyLink: (ann) => copierLienPassage(ann),
    });
  };

  lierActionsExport(nbDialog, () => lireAnnotations(), () => rafraichir());

  fab.addEventListener("click", () => {
    rafraichir();
    nbDialog.showModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fermerBarre();
  });

  // Lecture fiable de la sélection (avec contexte avant/après)
  let selTimer: number | undefined;
  const lireSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.anchorNode || !article.contains(sel.anchorNode)) {
      fermerBarre();
      return;
    }
    const citation = extraireCitationPropre(sel.getRangeAt(0));
    if (!citation || citation.length < 10 || citation.length > 500) {
      fermerBarre();
      return;
    }
    if (
      sel.anchorNode.parentElement?.closest(
        "input, textarea, select, button:not(.terme-btn), .terme-popover, .no-print",
      )
    ) {
      fermerBarre();
      return;
    }

    const { full } = collecterTexte(article);
    const pos = full.indexOf(citation);
    const avant = pos > 0 ? full.slice(Math.max(0, pos - 40), pos) : "";
    const apres = pos !== -1 ? full.slice(pos + citation.length, pos + citation.length + 40) : "";
    pendingSelection = { citation, avant, apres };

    if (!bar) {
      bar = document.createElement("div");
      bar.className = "share-bar no-print";
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", "Surligner, annoter ou partager la sélection");

      const swatches = document.createElement("div");
      swatches.className = "hl-swatch-group";
      for (const c of COULEURS_SURLIGNAGE) {
        const sw = document.createElement("button");
        sw.type = "button";
        sw.className = "hl-swatch";
        sw.dataset.color = c.id;
        sw.title = `Surligner en ${c.label}`;
        sw.setAttribute("aria-label", `Surligner en ${c.label}`);
        sw.addEventListener("click", () => {
          if (!pendingSelection) return;
          const nouvelle = creerAnnotation({
            slug,
            titreChapitre,
            urlChapitre,
            edition,
            citation: pendingSelection.citation,
            contexteAvant: pendingSelection.avant,
            contexteApres: pendingSelection.apres,
            couleur: c.id,
          });
          ecrireAnnotations(trierAnnotations([nouvelle, ...lireAnnotations()]));
          pendingSelection = null;
          window.getSelection()?.removeAllRanges();
          fermerBarre();
          rafraichir(nouvelle.id);
        });
        swatches.appendChild(sw);
      }

      const annotateBtn = document.createElement("button");
      annotateBtn.type = "button";
      annotateBtn.textContent = "+ Annoter";
      annotateBtn.addEventListener("click", () => {
        if (!pendingSelection) return;
        dlg.ouvrirPourNouveau(pendingSelection.citation, "ambre");
      });

      const linkBtn = document.createElement("button");
      linkBtn.type = "button";
      linkBtn.textContent = "Lien";
      linkBtn.title = "Copier un lien direct vers ce passage surligné";
      linkBtn.addEventListener("click", async () => {
        const ok = await copierLienPassage();
        linkBtn.textContent = ok ? "Copié !" : "Erreur";
        window.setTimeout(fermerBarre, 1000);
      });

      const quoteBtn = document.createElement("button");
      quoteBtn.type = "button";
      quoteBtn.textContent = "Citer";
      quoteBtn.title = "Copier en citation Markdown";
      quoteBtn.addEventListener("click", async () => {
        if (!pendingSelection) return;
        const md = `> ${pendingSelection.citation}\n\n*Orée* (${edition}) : ${urlChapitre}`;
        const ok = await copierTexte(md);
        quoteBtn.textContent = ok ? "Copié !" : "Erreur";
        window.setTimeout(fermerBarre, 1000);
      });

      const typoBtn = document.createElement("button");
      typoBtn.type = "button";
      typoBtn.textContent = "Coquille";
      typoBtn.title = "Signaler une coquille sur ce passage";
      typoBtn.addEventListener("click", () => {
        if (!pendingSelection) return;
        typoDlg.ouvrir(pendingSelection.citation);
      });

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "share-close";
      closeBtn.textContent = "×";
      closeBtn.setAttribute("aria-label", "Fermer la barre de sélection");
      closeBtn.addEventListener("click", fermerBarre);

      bar.append(swatches, annotateBtn, linkBtn, quoteBtn, typoBtn, closeBtn);
      document.body.appendChild(bar);
      document.body.classList.add("has-selection-bar");
    }
  };

  document.addEventListener("selectionchange", () => {
    window.clearTimeout(selTimer);
    selTimer = window.setTimeout(lireSelection, 140);
  });

  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY || e.key === null) rafraichir();
  });

  rafraichir();
}

/* -------------------------------------------------------------------------- */
/*  Initialisation de la page complète /livre/mes-notes/                       */
/* -------------------------------------------------------------------------- */

function initPageMesNotes(): void {
  const root = document.querySelector<HTMLElement>("[data-mes-notes-page]");
  if (!root) return;

  const listEl = root.querySelector<HTMLElement>("[data-nb-list]")!;
  const filterColor = root.querySelector<HTMLSelectElement>("[data-nb-filter-color]");
  const filterQuery = root.querySelector<HTMLInputElement>("[data-nb-filter-query]");
  const summaryEl = root.querySelector<HTMLElement>("[data-nb-summary]");

  const dlg = creerDialogueAnnotation(
    ({ id, couleur, note }) => {
      if (!id) return;
      const maj = lireAnnotations().map((a) =>
        a.id === id ? { ...a, couleur, note, modifieLe: new Date().toISOString() } : a,
      );
      ecrireAnnotations(trierAnnotations(maj));
      rafraichir();
    },
    (id) => {
      ecrireAnnotations(lireAnnotations().filter((a) => a.id !== id));
      rafraichir();
    },
    (ann) => {
      if (!ann) return Promise.resolve(false);
      return copierTexte(
        genererLienTextFragment(ann.urlChapitre, ann.citation, ann.contexteAvant, ann.contexteApres),
      );
    },
  );

  const filtrer = (): Annotation[] => {
    const toutes = lireAnnotations();
    const col = filterColor?.value || "toutes";
    const q = (filterQuery?.value || "").trim().toLowerCase();
    return toutes.filter((a) => {
      if (col !== "toutes" && a.couleur !== col) return false;
      if (!q) return true;
      return (
        a.citation.toLowerCase().includes(q) ||
        a.note.toLowerCase().includes(q) ||
        a.titreChapitre.toLowerCase().includes(q)
      );
    });
  };

  const rafraichir = () => {
    const toutes = lireAnnotations();
    const visibles = filtrer();
    synchroniserCompteurs(toutes.length);
    if (summaryEl) {
      summaryEl.textContent =
        toutes.length === 0
          ? "Aucune note enregistrée dans ce navigateur."
          : `${visibles.length} affichée${visibles.length > 1 ? "s" : ""} sur ${toutes.length} note${toutes.length > 1 ? "s" : ""}.`;
    }
    rendreListeNotes(listEl, visibles, {
      emptyMessage:
        toutes.length === 0
          ? "Commencez à lire un chapitre et sélectionnez un passage pour le surligner, l’annoter et le retrouver ici."
          : "Aucune note ne correspond à ce filtre.",
      onEdit: (ann) => dlg.ouvrirPourEdition(ann),
      onDelete: (id) => {
        ecrireAnnotations(lireAnnotations().filter((a) => a.id !== id));
        rafraichir();
      },
      onCopyLink: (ann) =>
        copierTexte(
          genererLienTextFragment(ann.urlChapitre, ann.citation, ann.contexteAvant, ann.contexteApres),
        ),
    });
  };

  lierActionsExport(root, () => lireAnnotations(), () => rafraichir());

  root.querySelector("[data-nb-print]")?.addEventListener("click", () => window.print());
  root.querySelector("[data-nb-clear]")?.addEventListener("click", () => {
    const count = lireAnnotations().length;
    if (count === 0) return;
    if (!window.confirm(`Supprimer définitivement les ${count} note${count > 1 ? "s" : ""} enregistrée${count > 1 ? "s" : ""} dans ce navigateur ?`)) {
      return;
    }
    ecrireAnnotations([]);
    rafraichir();
  });

  filterColor?.addEventListener("change", rafraichir);
  filterQuery?.addEventListener("input", rafraichir);

  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY || e.key === null) rafraichir();
  });

  rafraichir();
}

synchroniserCompteurs();
initChapitre();
initPageMesNotes();
