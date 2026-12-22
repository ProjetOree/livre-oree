/**
 * Moteur client des surlignages, marque-pages nommés, notes libres, concordancier et partage.
 *
 * - Rendu non destructif via CSS Custom Highlight API (zéro mutation du DOM / îlots Svelte),
 *   avec repli automatique sur <mark class="oree-hl"> et sur l'impression annotée.
 * - Ancrage résilient en 3 niveaux (exact, normalisé FR, approché Myers).
 * - Conservation systématique des annotations orphelines après une réédition.
 */
import {
  COULEURS_SURLIGNAGE,
  collecterTags,
  construireUrlIssueGitHub,
  construireUrlMailto,
  creerAnnotation,
  exporterHtmlAutonome,
  exporterJson,
  exporterMarkdown,
  exporterObsidian,
  exporterReadwiseCsv,
  exporterZoteroCslJson,
  exporterZoteroRis,
  filtrerAnnotationsParChapitre,
  formaterDateFr,
  fusionnerAnnotations,
  genererLienTextFragment,
  importerJson,
  labelCouleur,
  labelType,
  normaliserCitation,
  normaliserTags,
  trierAnnotations,
  typeAnnotation,
  type Annotation,
  type CouleurSurlignage,
  type TypeAnnotation,
} from "../models/annotations";
import { trouverPositionResiliente } from "../lib/text-anchor";
import { compresserPaquet, decompresserPaquet, lireHashParam } from "../lib/share-codec";
import { BASE_PATH, withBase } from "../config/site";

const STORAGE_KEY = "oree-annotations-v1";
const HIGHLIGHT_API_DISPO =
  typeof CSS !== "undefined" &&
  "highlights" in CSS &&
  typeof Highlight !== "undefined";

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
/*  Collecte DOM et ré-ancrage résilient                                       */
/* -------------------------------------------------------------------------- */

const POPOVER_NATIF =
  typeof CSS !== "undefined" &&
  typeof CSS.supports === "function" &&
  CSS.supports("selector(:popover-open)");

const SELECTEUR_TERME_CACHE = POPOVER_NATIF ? ".terme-fallback" : ".terme-btn";
const SELECTEUR_CLONE_IGNORE = `.sidenote-desktop, .sidenote-mark, .sidenote-btn, .renvoi-info, .terme-popover, .heading-anchor, .oree-hl-indicator, .print-ann-note, ${SELECTEUR_TERME_CACHE}`;
const SELECTEUR_IGNORE = `.terme-popover, .sidenote-desktop, .sidenote-mark, .sidenote-btn, .renvoi-info, .no-print, .chapter-nav, .feedback-box, .print-ann-note, script, style, textarea, input, button:not(.terme-btn), .heading-anchor, mark.oree-hl, ${SELECTEUR_TERME_CACHE}`;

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

interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

function collecterTexte(root: HTMLElement): { full: string; segments: TextSegment[] } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const segments: TextSegment[] = [];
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

function construireRanges(
  segments: TextSegment[],
  start: number,
  end: number,
): { node: Text; from: number; to: number }[] {
  const slices: { node: Text; from: number; to: number }[] = [];
  for (const seg of segments) {
    if (seg.end <= start || seg.start >= end) continue;
    const from = Math.max(0, start - seg.start);
    const to = Math.min(seg.node.nodeValue?.length ?? 0, end - seg.start);
    if (to > from) slices.push({ node: seg.node, from, to });
  }
  return slices;
}

function retirerSurlignagesDom(root: HTMLElement): void {
  root.querySelectorAll(".oree-hl-indicator").forEach((el) => el.remove());
  root.querySelectorAll<HTMLElement>("mark.oree-hl").forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  });
}

function viderHighlightsCss(): void {
  if (!HIGHLIGHT_API_DISPO) return;
  for (const c of COULEURS_SURLIGNAGE) {
    CSS.highlights.delete(`oree-${c.id}`);
  }
}

interface HighlightHit {
  range: Range;
  ann: Annotation;
}

function appliquerSurlignages(
  root: HTMLElement,
  annotations: readonly Annotation[],
  onClickAnnotation: (ann: Annotation) => void,
  opts: { forceDomMark?: boolean; highlightNewId?: string } = {},
): { orphelines: Set<string>; hits: HighlightHit[] } {
  retirerSurlignagesDom(root);
  if (!opts.forceDomMark) viderHighlightsCss();

  const orphelines = new Set<string>();
  const hits: HighlightHit[] = [];
  const utiliserCssApi = HIGHLIGHT_API_DISPO && !opts.forceDomMark;
  const cssGroups = new Map<CouleurSurlignage, Range[]>();
  if (utiliserCssApi) {
    COULEURS_SURLIGNAGE.forEach((c) => cssGroups.set(c.id, []));
  }

  for (const ann of annotations) {
    const t = typeAnnotation(ann);
    if (t === "note-libre") continue;

    // 1) Essayer dans le bloc d'origine s'il est encore présent, sinon dans tout le chapitre
    const blocParent =
      ann.blockId && typeof CSS !== "undefined"
        ? root.querySelector<HTMLElement>(`[data-b="${CSS.escape ? CSS.escape(ann.blockId) : ann.blockId}"]`)
        : null;

    let pos: { start: number; end: number } | null = null;
    let segments: TextSegment[] = [];

    if (blocParent) {
      const blocTxt = collecterTexte(blocParent);
      const resBloc = trouverPositionResiliente(blocTxt.full, {
        citation: ann.citation,
        contexteAvant: ann.contexteAvant,
        contexteApres: ann.contexteApres,
      });
      if (resBloc) {
        pos = resBloc;
        segments = blocTxt.segments;
      }
    }

    if (!pos) {
      const docTxt = collecterTexte(root);
      const resDoc = trouverPositionResiliente(docTxt.full, {
        citation: ann.citation,
        contexteAvant: ann.contexteAvant,
        contexteApres: ann.contexteApres,
        startOffset: ann.startOffset,
        endOffset: ann.endOffset,
      });
      if (resDoc) {
        pos = resDoc;
        segments = docTxt.segments;
      }
    }

    if (!pos) {
      if (t !== "marque-page" || !blocParent) {
        orphelines.add(ann.id);
      }
      continue;
    }

    if (t === "marque-page") {
      // Les marque-pages ne colorient pas forcément la phrase
      continue;
    }

    const slices = construireRanges(segments, pos.start, pos.end);
    if (utiliserCssApi) {
      for (const slice of slices) {
        const range = document.createRange();
        range.setStart(slice.node, slice.from);
        range.setEnd(slice.node, slice.to);
        cssGroups.get(ann.couleur)?.push(range);
        hits.push({ range, ann });
      }
    } else {
      slices.forEach((slice, i) => {
        const range = document.createRange();
        range.setStart(slice.node, slice.from);
        range.setEnd(slice.node, slice.to);
        const mark = document.createElement("mark");
        mark.className =
          opts.highlightNewId && ann.id === opts.highlightNewId
            ? "oree-hl oree-hl--new"
            : "oree-hl";
        mark.dataset.hlColor = ann.couleur;
        mark.dataset.hlId = ann.id;
        mark.title = ann.note
          ? `Annotation (${labelCouleur(ann.couleur)}) : ${ann.note}`
          : `Surlignage ${labelCouleur(ann.couleur)} (cliquer pour annoter)`;
        mark.addEventListener("click", (e) => {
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
          // Sélection traversant un élément bloquant
        }
      });
    }
  }

  if (utiliserCssApi) {
    for (const c of COULEURS_SURLIGNAGE) {
      const list = cssGroups.get(c.id) ?? [];
      if (list.length > 0) {
        CSS.highlights.set(`oree-${c.id}`, new Highlight(...list));
      }
    }
  }

  return { orphelines, hits };
}

/* -------------------------------------------------------------------------- */
/*  Dialogue d'édition / création (surlignage, marque-page, note libre + tags) */
/* -------------------------------------------------------------------------- */

interface SavePayload {
  id?: string;
  type: TypeAnnotation;
  titre: string;
  tags: string[];
  couleur: CouleurSurlignage;
  note: string;
}

function creerDialogueAnnotation(
  onSave: (data: SavePayload) => void,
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
    <div data-ann-title-wrap style="margin-bottom:0.65rem;">
      <label for="ann-title-input" style="display:block; font-size:0.84rem; font-weight:600; margin-bottom:0.25rem;">
        Titre (facultatif)
      </label>
      <input id="ann-title-input" type="text" class="notes-search" style="width:100%;" placeholder="Ex. À relire avant comité, synthèse…" data-ann-title />
    </div>
    <div class="ann-colors" role="radiogroup" aria-label="Couleur du repère" data-ann-colors></div>
    <label for="ann-note-input" style="display:block; font-size:0.84rem; font-weight:600; margin-bottom:0.25rem;">
      Note personnelle (conservée dans ce navigateur)
    </label>
    <textarea id="ann-note-input" class="ann-textarea" placeholder="Votre réflexion, une nuance à vérifier, une question pour l’auteur…" data-ann-note></textarea>
    <div style="margin-bottom:0.85rem;">
      <label for="ann-tags-input" style="display:block; font-size:0.84rem; font-weight:600; margin-bottom:0.25rem;">
        Étiquettes (séparées par des virgules)
      </label>
      <input id="ann-tags-input" type="text" class="notes-search" style="width:100%;" placeholder="Ex. économie, gouvernance, à vérifier" data-ann-tags />
    </div>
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
  const titreInput = dialog.querySelector<HTMLInputElement>("[data-ann-title]")!;
  const tagsInput = dialog.querySelector<HTMLInputElement>("[data-ann-tags]")!;
  const noteEl = dialog.querySelector<HTMLTextAreaElement>("[data-ann-note]")!;
  const titleEl = dialog.querySelector<HTMLElement>("#ann-dialog-title")!;
  const deleteBtn = dialog.querySelector<HTMLButtonElement>("[data-ann-delete]")!;
  const linkBtn = dialog.querySelector<HTMLButtonElement>("[data-ann-link]")!;
  const saveBtn = dialog.querySelector<HTMLButtonElement>("[data-ann-save]")!;
  const closeBtn = dialog.querySelector<HTMLButtonElement>("[data-ann-close]")!;

  let currentColor: CouleurSurlignage = "ambre";
  let currentType: TypeAnnotation = "surlignage";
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
    onSave({
      id: editingAnn?.id,
      type: currentType,
      titre: titreInput.value.trim(),
      tags: normaliserTags(tagsInput.value),
      couleur: currentColor,
      note: noteEl.value.trim(),
    });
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
    ouvrirPourNouveau(citation: string, opts: { type?: TypeAnnotation; couleur?: CouleurSurlignage; titreDefaut?: string } = {}) {
      editingAnn = null;
      currentType = opts.type ?? "surlignage";
      currentColor = opts.couleur ?? "ambre";
      titleEl.textContent =
        currentType === "marque-page"
          ? "Ajouter un marque-page"
          : currentType === "note-libre"
            ? "Nouvelle note libre"
            : "Annoter le passage";
      quoteEl.textContent = citation;
      quoteEl.hidden = currentType === "note-libre";
      titreInput.value = opts.titreDefaut ?? "";
      tagsInput.value = "";
      noteEl.value = "";
      deleteBtn.hidden = true;
      linkBtn.hidden = true;
      renderColors();
      dialog.showModal();
      window.setTimeout(() => (currentType === "surlignage" ? noteEl : titreInput).focus(), 40);
    },
    ouvrirPourEdition(ann: Annotation) {
      editingAnn = ann;
      currentType = typeAnnotation(ann);
      currentColor = ann.couleur;
      titleEl.textContent = `Modifier : ${labelType(currentType).toLowerCase()}`;
      quoteEl.textContent = ann.citation;
      quoteEl.hidden = currentType === "note-libre" || !ann.citation;
      titreInput.value = ann.titre ?? "";
      tagsInput.value = (ann.tags ?? []).join(", ");
      noteEl.value = ann.note;
      deleteBtn.hidden = false;
      linkBtn.hidden = currentType === "note-libre";
      renderColors();
      dialog.showModal();
      window.setTimeout(() => noteEl.focus(), 40);
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  Rendu du carnet de notes (tiroir chapitre + page /mes-notes/)              */
/* -------------------------------------------------------------------------- */

function rendreListeNotes(
  container: HTMLElement,
  annotations: readonly Annotation[],
  handlers: {
    onEdit: (ann: Annotation) => void;
    onDelete: (id: string) => void;
    onCopyLink: (ann: Annotation) => Promise<boolean>;
    onTagClick?: (tag: string) => void;
    orphelines?: Set<string>;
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
    const t = typeAnnotation(ann);
    const li = document.createElement("li");
    li.className = "nb-item";
    li.dataset.hlColor = ann.couleur;

    const badges = document.createElement("div");
    badges.className = "nb-badges";
    const typeBadge = document.createElement("span");
    typeBadge.className = "nb-type-tag";
    typeBadge.textContent = labelType(t);
    badges.appendChild(typeBadge);

    if (handlers.orphelines?.has(ann.id)) {
      const orph = document.createElement("span");
      orph.className = "nb-orphan-tag";
      orph.textContent = `Passage modifié depuis votre lecture${ann.edition ? ` (éd. ${ann.edition})` : ""}`;
      badges.appendChild(orph);
    }

    const meta = document.createElement("div");
    meta.className = "nb-item-meta";
    meta.innerHTML = `<span></span><span></span>`;
    meta.children[0].textContent = `${ann.titreChapitre} · ${labelCouleur(ann.couleur)}`;
    meta.children[1].textContent = formaterDateFr(ann.modifieLe);

    li.append(badges, meta);

    if (ann.titre) {
      const heading = document.createElement("p");
      heading.className = "nb-item-title";
      heading.textContent = ann.titre;
      li.appendChild(heading);
    }

    if (t !== "note-libre" && ann.citation) {
      const quote = document.createElement("p");
      quote.className = "nb-item-quote";
      quote.textContent = `«\u00a0${ann.citation}\u00a0»`;
      li.appendChild(quote);
    }

    if (ann.note) {
      const note = document.createElement("p");
      note.className = "nb-item-note";
      note.textContent = ann.note;
      li.appendChild(note);
    }

    if (ann.tags && ann.tags.length > 0) {
      const tagsWrap = document.createElement("div");
      tagsWrap.className = "nb-tags";
      for (const tag of ann.tags) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "nb-tag-chip";
        chip.textContent = `#${tag}`;
        chip.addEventListener("click", () => handlers.onTagClick?.(tag));
        tagsWrap.appendChild(chip);
      }
      li.appendChild(tagsWrap);
    }

    const actions = document.createElement("div");
    actions.className = "nb-item-actions no-print";

    if (ann.urlChapitre) {
      const go = document.createElement("a");
      go.className = "btn btn-secondary btn-small";
      go.href =
        t === "note-libre"
          ? ann.urlChapitre
          : genererLienTextFragment(ann.urlChapitre, ann.citation, ann.contexteAvant, ann.contexteApres);
      go.textContent = t === "note-libre" ? "Ouvrir le chapitre" : "Ouvrir le passage";
      actions.appendChild(go);
    }

    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "btn btn-secondary btn-small";
    edit.textContent = ann.note || ann.titre ? "Modifier" : "Compléter";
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

    actions.append(edit, copy, del);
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
    }, 3600);
  };

  root.querySelector("[data-nb-copy-md]")?.addEventListener("click", async () => {
    const ok = await copierTexte(exporterMarkdown(getNotes(), metaMoteur()));
    say(ok ? "Notes copiées en Markdown." : "Copie impossible dans ce navigateur.");
  });

  root.querySelector("[data-nb-dl-md]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(`oree-notes-${meta.edition}.md`, exporterMarkdown(getNotes(), meta), "text/markdown;charset=utf-8");
    say("Export Markdown téléchargé.");
  });

  root.querySelector("[data-nb-dl-obsidian]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(`oree-obsidian-${meta.edition}.md`, exporterObsidian(getNotes(), meta), "text/markdown;charset=utf-8");
    say("Export Obsidian téléchargé.");
  });

  root.querySelector("[data-nb-dl-csv]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(`oree-readwise-${meta.edition}.csv`, exporterReadwiseCsv(getNotes(), meta), "text/csv;charset=utf-8");
    say("Export Readwise CSV téléchargé.");
  });

  root.querySelector("[data-nb-dl-ris]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(`oree-zotero-${meta.edition}.ris`, exporterZoteroRis(getNotes(), meta), "application/x-research-info-systems;charset=utf-8");
    say("Export Zotero RIS téléchargé.");
  });

  root.querySelector("[data-nb-dl-csl]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(`oree-zotero-${meta.edition}.csl.json`, exporterZoteroCslJson(getNotes(), meta), "application/json;charset=utf-8");
    say("Export Zotero CSL-JSON téléchargé.");
  });

  root.querySelector("[data-nb-dl-html]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(`oree-notes-${meta.edition}.html`, exporterHtmlAutonome(getNotes(), meta), "text/html;charset=utf-8");
    say("Export HTML autonome téléchargé.");
  });

  root.querySelector("[data-nb-dl-json]")?.addEventListener("click", () => {
    const meta = metaMoteur();
    telechargerFichier(`oree-notes-${meta.edition}.json`, exporterJson(getNotes(), meta), "application/json;charset=utf-8");
    say("Sauvegarde téléchargée.");
  });

  root.querySelector("[data-nb-share-pack]")?.addEventListener("click", async () => {
    const notes = getNotes();
    const meta = metaMoteur();
    if (notes.length === 0) {
      say("Ajoutez au moins une note avant de partager.");
      return;
    }
    const { token, tropLong } = await compresserPaquet({
      edition: meta.edition,
      annotations: notes,
    });
    if (tropLong) {
      telechargerFichier(`oree-relecture-${meta.edition}.json`, exporterJson(notes, meta), "application/json;charset=utf-8");
      say("Paquet trop long pour un lien : fichier de relecture téléchargé.");
      return;
    }
    const url = `${window.location.origin}${withBase("/mes-notes")}#relecture=${token}`;
    const ok = await copierTexte(url);
    say(ok ? "Lien de relecture copié dans le presse-papiers." : "Impossible de copier le lien.");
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
/*  Concordancier interne via l'index de recherche déjà généré                 */
/* -------------------------------------------------------------------------- */

interface PagefindInstance {
  init?: () => Promise<void>;
  search: (q: string) => Promise<{
    results: { data: () => Promise<{ url: string; excerpt: string; meta?: { title?: string } }> }[];
  }>;
}

let pagefindApi: PagefindInstance | null = null;

async function chargerApiPagefind(): Promise<PagefindInstance | null> {
  if (pagefindApi) return pagefindApi;
  try {
    const mod = (await import(/* @vite-ignore */ `${BASE_PATH}/pagefind/pagefind.js`)) as PagefindInstance;
    if (typeof mod.init === "function") await mod.init();
    pagefindApi = mod;
    return mod;
  } catch {
    return null;
  }
}

function creerDialogueConcordancier() {
  const dlg = document.createElement("dialog");
  dlg.className = "concordance-dialog";
  dlg.setAttribute("aria-labelledby", "conc-title");
  dlg.innerHTML = `
    <div class="search-header">
      <h2 id="conc-title">Occurrences dans le livre</h2>
      <button type="button" class="tool-btn" data-conc-close aria-label="Fermer">Fermer</button>
    </div>
    <p style="font-size:0.86rem; color:var(--fg-muted); margin:0 0 0.75rem;" data-conc-query></p>
    <div data-conc-results class="rep-dlg-list"></div>
  `;
  document.body.appendChild(dlg);

  const qEl = dlg.querySelector<HTMLElement>("[data-conc-query]")!;
  const resEl = dlg.querySelector<HTMLElement>("[data-conc-results]")!;
  dlg.querySelector("[data-conc-close]")?.addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  });

  const appendSafeExcerpt = (container: HTMLElement, rawHtml: string) => {
    const parsed = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, "text/html");
    const walk = (src: Node, dst: Node) => {
      src.childNodes.forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          dst.appendChild(document.createTextNode(child.textContent ?? ""));
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const el = child as HTMLElement;
          if (el.tagName === "MARK") {
            const m = document.createElement("mark");
            m.textContent = el.textContent ?? "";
            dst.appendChild(m);
          } else {
            walk(el, dst);
          }
        }
      });
    };
    const root = parsed.body.firstChild;
    if (root) walk(root, container);
  };

  return {
    async ouvrir(terme: string) {
      const requete = terme.trim().split(/\s+/).slice(0, 6).join(" ");
      qEl.textContent = `Recherche des passages mentionnant « ${requete} »…`;
      resEl.innerHTML = "";
      dlg.showModal();
      const api = await chargerApiPagefind();
      if (!api) {
        qEl.textContent = "Index de recherche indisponible sur cette version.";
        return;
      }
      const search = await api.search(requete);
      const top = await Promise.all(search.results.slice(0, 12).map((r) => r.data()));
      if (top.length === 0) {
        qEl.textContent = `Aucune autre occurrence trouvée pour « ${requete} ».`;
        return;
      }
      qEl.textContent = `${search.results.length} page${search.results.length > 1 ? "s" : ""} mentionnant « ${requete} » :`;
      for (const item of top) {
        const card = document.createElement("div");
        card.className = "conc-item";
        const a = document.createElement("a");
        a.href = item.url;
        a.textContent = item.meta?.title || item.url;
        a.addEventListener("click", () => dlg.close());
        const p = document.createElement("p");
        appendSafeExcerpt(p, item.excerpt || "");
        card.append(a, p);
        resEl.appendChild(card);
      }
    },
  };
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

  let pendingSelection: {
    citation: string;
    avant: string;
    apres: string;
    blockId?: string;
    startOffset?: number;
    endOffset?: number;
  } | null = null;
  let bar: HTMLDivElement | null = null;
  let activeHits: HighlightHit[] = [];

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

  // Dialogue signalement de coquille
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
      if (note) lignes.push("", `Remarque : ${note}`);
      const corpsBrut = lignes.join("\n");
      const corps = corpsBrut.length > 1200 ? `${corpsBrut.slice(0, 1200)}…` : corpsBrut;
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
      window.open(`${meta.repoUrl}/issues/new?title=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`, "_blank", "noopener,noreferrer");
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

  const concDlg = creerDialogueConcordancier();

  const dlg = creerDialogueAnnotation(
    ({ id, type, titre, tags, couleur, note }) => {
      const toutes = lireAnnotations();
      if (id) {
        const maj = toutes.map((a) =>
          a.id === id
            ? { ...a, type, titre: titre || undefined, tags: tags.length ? tags : undefined, couleur, note, modifieLe: new Date().toISOString() }
            : a,
        );
        ecrireAnnotations(trierAnnotations(maj));
      } else if (type === "note-libre") {
        const nouvelle = creerAnnotation({
          type: "note-libre",
          titre: titre || "Note du chapitre",
          tags,
          slug,
          titreChapitre,
          urlChapitre,
          edition,
          citation: "",
          couleur,
          note,
        });
        ecrireAnnotations(trierAnnotations([nouvelle, ...toutes]));
      } else if (pendingSelection) {
        const nouvelle = creerAnnotation({
          type,
          titre: titre || undefined,
          tags,
          blockId: pendingSelection.blockId,
          startOffset: pendingSelection.startOffset,
          endOffset: pendingSelection.endOffset,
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

  // Clic géométrique pour ouvrir un surlignage peint via CSS Custom Highlight API
  if (HIGHLIGHT_API_DISPO) {
    article.addEventListener("click", (e) => {
      if (activeHits.length === 0) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("a, button, input, select, textarea, summary")) return;
      const x = e.clientX;
      const y = e.clientY;
      for (const hit of activeHits) {
        const rects = hit.range.getClientRects();
        for (const r of rects) {
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
            dlg.ouvrirPourEdition(hit.ann);
            return;
          }
        }
      }
    });
  }

  // Raccourci `m` : marque-page nommé sur le paragraphe actif
  document.addEventListener("oree:add-bookmark", (e) => {
    const block = (e as CustomEvent<{ block?: HTMLElement }>).detail?.block;
    const cible = block ?? article.querySelector<HTMLElement>("[data-b]");
    if (!cible) return;
    const snippet = normaliserCitation(cible.textContent ?? "").slice(0, 120);
    if (snippet.length < 3) return;
    pendingSelection = {
      citation: snippet,
      avant: "",
      apres: "",
      blockId: cible.dataset.b,
    };
    dlg.ouvrirPourNouveau(snippet, { type: "marque-page", couleur: "sauge" });
  });

  // Pastille flottante + tiroir de notes du chapitre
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
      sauvegarder, les imprimer annotés ou les partager ci-dessous.
    </p>
    <p class="notes-summary" data-nb-scope-info style="margin:0 0 0.75rem;"></p>
    <div class="nb-toolbar">
      <button type="button" class="btn btn-small" data-nb-new-free>+ Note libre</button>
      <button type="button" class="btn btn-secondary btn-small" data-nb-new-bm>Marque-page</button>
      <button type="button" class="btn btn-secondary btn-small" data-nb-copy-md>Copier Markdown</button>
      <button type="button" class="btn btn-secondary btn-small" data-nb-dl-json>Sauver .json</button>
      <button type="button" class="btn btn-secondary btn-small" data-nb-import-btn>Importer</button>
      <input type="file" accept="application/json,.json" hidden data-nb-import-input />
      <a class="btn btn-secondary btn-small" href="${withBase("/mes-notes")}">Tout gérer →</a>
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
  nbDialog.querySelector("[data-nb-new-free]")?.addEventListener("click", () => {
    nbDialog.close();
    dlg.ouvrirPourNouveau("", { type: "note-libre", couleur: "sauge" });
  });
  nbDialog.querySelector("[data-nb-new-bm]")?.addEventListener("click", () => {
    nbDialog.close();
    const bloc =
      article.querySelector<HTMLElement>('[data-b][data-focused="true"]') ??
      article.querySelector<HTMLElement>("[data-b]");
    document.dispatchEvent(new CustomEvent("oree:add-bookmark", { detail: { block: bloc ?? undefined } }));
  });

  const rafraichir = (highlightNewId?: string) => {
    const toutes = lireAnnotations();
    const duChapitre = filtrerAnnotationsParChapitre(toutes, slug);
    synchroniserCompteurs(toutes.length);
    const { orphelines, hits } = appliquerSurlignages(
      article,
      duChapitre,
      (ann) => dlg.ouvrirPourEdition(ann),
      { highlightNewId },
    );
    activeHits = hits;
    const orphTxt =
      orphelines.size > 0
        ? ` · ${orphelines.size} passage${orphelines.size > 1 ? "s" : ""} modifié${orphelines.size > 1 ? "s" : ""}`
        : "";
    scopeInfo.textContent =
      toutes.length === 0
        ? "Aucune note enregistrée dans le livre pour l’instant."
        : `${duChapitre.length} entrée${duChapitre.length > 1 ? "s" : ""} sur ce chapitre${orphTxt} · ${toutes.length} au total.`;
    rendreListeNotes(nbList, duChapitre, {
      orphelines,
      emptyMessage:
        "Aucun repère sur ce chapitre pour l’instant. Sélectionnez une phrase ou utilisez le bouton Marque-page.",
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

  let selTimer: number | undefined;
  const lireSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.anchorNode || !article.contains(sel.anchorNode)) {
      fermerBarre();
      return;
    }
    const range = sel.getRangeAt(0);
    const citation = extraireCitationPropre(range);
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

    const blockEl =
      (sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode.parentElement)?.closest<HTMLElement>(
        "[data-b]",
      ) ?? null;

    const { full } = collecterTexte(article);
    const pos = full.indexOf(citation);
    const avant = pos > 0 ? full.slice(Math.max(0, pos - 40), pos) : "";
    const apres = pos !== -1 ? full.slice(pos + citation.length, pos + citation.length + 40) : "";
    pendingSelection = {
      citation,
      avant,
      apres,
      blockId: blockEl?.dataset.b,
      startOffset: pos >= 0 ? pos : undefined,
      endOffset: pos >= 0 ? pos + citation.length : undefined,
    };

    if (!bar) {
      bar = document.createElement("div");
      bar.className = "share-bar no-print";
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", "Surligner, annoter, rechercher ou partager la sélection");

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
            type: "surlignage",
            blockId: pendingSelection.blockId,
            startOffset: pendingSelection.startOffset,
            endOffset: pendingSelection.endOffset,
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
        dlg.ouvrirPourNouveau(pendingSelection.citation, { type: "surlignage", couleur: "ambre" });
      });

      const occBtn = document.createElement("button");
      occBtn.type = "button";
      occBtn.textContent = "Occurrences";
      occBtn.title = "Voir toutes les occurrences dans les quatre volumes";
      occBtn.addEventListener("click", () => {
        if (!pendingSelection) return;
        void concDlg.ouvrir(pendingSelection.citation);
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

      bar.append(swatches, annotateBtn, occBtn, linkBtn, quoteBtn, typoBtn, closeBtn);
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
  const filterType = root.querySelector<HTMLSelectElement>("[data-nb-filter-type]");
  const filterTag = root.querySelector<HTMLSelectElement>("[data-nb-filter-tag]");
  const filterQuery = root.querySelector<HTMLInputElement>("[data-nb-filter-query]");
  const summaryEl = root.querySelector<HTMLElement>("[data-nb-summary]");
  const packBanner = root.querySelector<HTMLElement>("[data-share-pack-banner]");

  const dlg = creerDialogueAnnotation(
    ({ id, type, titre, tags, couleur, note }) => {
      const toutes = lireAnnotations();
      if (id) {
        const maj = toutes.map((a) =>
          a.id === id
            ? { ...a, type, titre: titre || undefined, tags: tags.length ? tags : undefined, couleur, note, modifieLe: new Date().toISOString() }
            : a,
        );
        ecrireAnnotations(trierAnnotations(maj));
      } else {
        const nouvelle = creerAnnotation({
          type: "note-libre",
          titre: titre || "Note personnelle",
          tags,
          slug: "carnet",
          titreChapitre: "Carnet libre",
          urlChapitre: "",
          edition: metaMoteur().edition,
          citation: "",
          couleur,
          note,
        });
        ecrireAnnotations(trierAnnotations([nouvelle, ...toutes]));
      }
      rafraichir();
    },
    (id) => {
      ecrireAnnotations(lireAnnotations().filter((a) => a.id !== id));
      rafraichir();
    },
    (ann) => {
      if (!ann) return Promise.resolve(false);
      return copierTexte(
        ann.urlChapitre
          ? genererLienTextFragment(ann.urlChapitre, ann.citation, ann.contexteAvant, ann.contexteApres)
          : ann.note,
      );
    },
  );

  const syncTagFilter = (toutes: Annotation[]) => {
    if (!filterTag) return;
    const current = filterTag.value || "tous";
    const tags = collecterTags(toutes);
    filterTag.innerHTML = `<option value="tous">Toutes les étiquettes</option>`;
    for (const tag of tags) {
      const opt = document.createElement("option");
      opt.value = tag;
      opt.textContent = `#${tag}`;
      filterTag.appendChild(opt);
    }
    filterTag.value = tags.includes(current) ? current : "tous";
    filterTag.hidden = tags.length === 0;
  };

  const filtrer = (): Annotation[] => {
    const toutes = lireAnnotations();
    const col = filterColor?.value || "toutes";
    const typ = filterType?.value || "tous";
    const tag = filterTag?.value || "tous";
    const q = (filterQuery?.value || "").trim().toLowerCase();
    return toutes.filter((a) => {
      if (col !== "toutes" && a.couleur !== col) return false;
      if (typ !== "tous" && typeAnnotation(a) !== typ) return false;
      if (tag !== "tous" && !(a.tags ?? []).some((x) => x.toLowerCase() === tag.toLowerCase())) return false;
      if (!q) return true;
      return (
        a.citation.toLowerCase().includes(q) ||
        a.note.toLowerCase().includes(q) ||
        (a.titre ?? "").toLowerCase().includes(q) ||
        a.titreChapitre.toLowerCase().includes(q) ||
        (a.tags ?? []).some((x) => x.toLowerCase().includes(q))
      );
    });
  };

  const rafraichir = () => {
    const toutes = lireAnnotations();
    syncTagFilter(toutes);
    const visibles = filtrer();
    synchroniserCompteurs(toutes.length);
    if (summaryEl) {
      summaryEl.textContent =
        toutes.length === 0
          ? "Aucune note enregistrée dans ce navigateur."
          : `${visibles.length} affichée${visibles.length > 1 ? "s" : ""} sur ${toutes.length} entrée${toutes.length > 1 ? "s" : ""}.`;
    }
    rendreListeNotes(listEl, visibles, {
      emptyMessage:
        toutes.length === 0
          ? "Commencez à lire un chapitre pour surligner un passage, poser un marque-page ou ajouter une note libre."
          : "Aucune note ne correspond à ces filtres.",
      onEdit: (ann) => dlg.ouvrirPourEdition(ann),
      onDelete: (id) => {
        ecrireAnnotations(lireAnnotations().filter((a) => a.id !== id));
        rafraichir();
      },
      onTagClick: (tag) => {
        if (filterTag) {
          filterTag.value = tag;
          rafraichir();
        }
      },
      onCopyLink: (ann) =>
        copierTexte(
          ann.urlChapitre
            ? genererLienTextFragment(ann.urlChapitre, ann.citation, ann.contexteAvant, ann.contexteApres)
            : ann.note,
        ),
    });
  };

  lierActionsExport(root, () => lireAnnotations(), () => rafraichir());

  root.querySelector("[data-nb-new-free]")?.addEventListener("click", () => {
    dlg.ouvrirPourNouveau("", { type: "note-libre", couleur: "sauge" });
  });
  root.querySelector("[data-nb-print]")?.addEventListener("click", () => window.print());
  root.querySelector("[data-nb-clear]")?.addEventListener("click", () => {
    const count = lireAnnotations().length;
    if (count === 0) return;
    if (!window.confirm(`Supprimer définitivement les ${count} entrée${count > 1 ? "s" : ""} enregistrée${count > 1 ? "s" : ""} dans ce navigateur ?`)) {
      return;
    }
    ecrireAnnotations([]);
    rafraichir();
  });

  filterColor?.addEventListener("change", rafraichir);
  filterType?.addEventListener("change", rafraichir);
  filterTag?.addEventListener("change", rafraichir);
  filterQuery?.addEventListener("input", rafraichir);

  // Import d'un paquet de relecture partagé via #relecture=... (toujours en aperçu avant fusion)
  const checkSharePack = async () => {
    const token = lireHashParam("relecture");
    if (!token || !packBanner) return;
    const decoded = await decompresserPaquet<{ edition?: string; annotations?: unknown }>(token);
    if (!decoded || !Array.isArray(decoded.annotations)) return;
    const parsed = importerJson(JSON.stringify(decoded.annotations));
    if (!parsed.ok) return;

    packBanner.innerHTML = "";
    const msg = document.createElement("p");
    msg.style.margin = "0 0 0.65rem";
    msg.textContent = `Paquet de relecture détecté : ${parsed.annotations.length} note${parsed.annotations.length > 1 ? "s" : ""}${decoded.edition ? ` (édition ${decoded.edition})` : ""}. Rien n’a encore été ajouté.`;
    const acts = document.createElement("div");
    acts.style.display = "flex";
    acts.style.flexWrap = "wrap";
    acts.style.gap = "0.4rem";

    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "btn btn-small";
    okBtn.textContent = "Importer ces notes";
    okBtn.addEventListener("click", () => {
      const { liste } = fusionnerAnnotations(lireAnnotations(), parsed.annotations);
      ecrireAnnotations(liste);
      packBanner.hidden = true;
      window.history.replaceState(null, "", window.location.pathname);
      rafraichir();
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn btn-secondary btn-small";
    cancelBtn.textContent = "Ignorer";
    cancelBtn.addEventListener("click", () => {
      packBanner.hidden = true;
      window.history.replaceState(null, "", window.location.pathname);
    });

    acts.append(okBtn, cancelBtn);
    packBanner.append(msg, acts);
    packBanner.hidden = false;
  };

  void checkSharePack();

  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY || e.key === null) rafraichir();
  });

  rafraichir();
}

/* -------------------------------------------------------------------------- */
/*  Impression annotée sur /livre/imprimer/?annoter=1                          */
/* -------------------------------------------------------------------------- */

function initImpressionAnnotee(): void {
  const container = document.querySelector<HTMLElement>("[data-print-root]");
  const toggle = document.querySelector<HTMLInputElement>("[data-print-include-notes]");
  if (!container || !toggle) return;

  const params = new URLSearchParams(window.location.search);
  if (params.get("annoter") === "1") toggle.checked = true;

  const appliquer = () => {
    container.querySelectorAll(".print-ann-note").forEach((n) => n.remove());
    container.querySelectorAll<HTMLElement>("[data-print-chapter]").forEach((ch) => {
      retirerSurlignagesDom(ch);
      if (!toggle.checked) return;
      const slug = ch.dataset.printChapter || "";
      const notes = filtrerAnnotationsParChapitre(lireAnnotations(), slug);
      if (notes.length === 0) return;
      appliquerSurlignages(ch, notes, () => {}, { forceDomMark: true });
      for (const ann of notes) {
        if (!ann.note && !ann.titre) continue;
        const box = document.createElement("p");
        box.className = "print-ann-note";
        box.dataset.hlColor = ann.couleur;
        const head = `${labelType(typeAnnotation(ann))}${ann.titre ? ` : ${ann.titre}` : ""}`;
        box.textContent = ann.note ? `${head} : ${ann.note}` : head;
        ch.appendChild(box);
      }
    });
  };

  toggle.addEventListener("change", appliquer);
  appliquer();
}

synchroniserCompteurs();
initChapitre();
initPageMesNotes();
initImpressionAnnotee();
