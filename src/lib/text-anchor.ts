/**
 * Ancrage résilient de citations en français (profil W3C TextQuote + TextPosition).
 * - Normalisation ortho-typographique bidirectionnelle (espaces insécables, apostrophes, tirets).
 * - Recherche en 3 niveaux : exacte avec contexte, normalisée, puis approchée (Myers / approx-string-match).
 * - Conservation des orphelins : renvoie null si le passage a disparu ou trop changé.
 */
import approxSearch from "approx-string-match";

export interface TexteNormalise {
  norm: string;
  /** Offset de début dans le texte brut pour chaque caractère de `norm`. */
  startMap: number[];
  /** Offset de fin (exclusif) dans le texte brut pour chaque caractère de `norm`. */
  endMap: number[];
}

export interface RequeteAncrage {
  citation: string;
  contexteAvant?: string;
  contexteApres?: string;
  startOffset?: number;
  endOffset?: number;
}

export interface ResultatAncrage {
  start: number;
  end: number;
  methode: "exacte" | "normalisee" | "approchee";
  erreurs: number;
}

function estEspace(ch: string): boolean {
  return /\s/.test(ch) || ch === "\u00a0" || ch === "\u202f" || ch === "\u2009" || ch === "\ufeff";
}

function normaliserCaractere(ch: string): string {
  if (ch === "\u2019" || ch === "\u2018" || ch === "\u02bc") return "'";
  if (ch === "\u2010" || ch === "\u2011" || ch === "\u2013" || ch === "\u2212") return "-";
  return ch;
}

export function normaliserSimple(texte: string): string {
  let out = "";
  let prevSpace = false;
  for (let i = 0; i < texte.length; i++) {
    const ch = texte[i];
    if (estEspace(ch)) {
      if (!prevSpace && out.length > 0) {
        out += " ";
        prevSpace = true;
      }
    } else {
      out += normaliserCaractere(ch);
      prevSpace = false;
    }
  }
  return out.trimEnd();
}

export function normaliserTexteAvecCarte(raw: string): TexteNormalise {
  let norm = "";
  const startMap: number[] = [];
  const endMap: number[] = [];
  let prevSpace = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (estEspace(ch)) {
      if (norm.length === 0) continue;
      if (!prevSpace) {
        norm += " ";
        startMap.push(i);
        endMap.push(i + 1);
        prevSpace = true;
      } else {
        endMap[endMap.length - 1] = i + 1;
      }
    } else {
      norm += normaliserCaractere(ch);
      startMap.push(i);
      endMap.push(i + 1);
      prevSpace = false;
    }
  }

  while (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    startMap.pop();
    endMap.pop();
  }

  return { norm, startMap, endMap };
}

function scoreContexte(
  full: string,
  start: number,
  end: number,
  avant: string,
  apres: string,
  offsetCible?: number,
): number {
  let score = 0;
  if (avant) {
    const zone = full.slice(Math.max(0, start - 50), start);
    const tail = avant.slice(-18);
    if (zone.endsWith(tail)) score += 6;
    else if (zone.includes(tail.slice(-10))) score += 3;
  }
  if (apres) {
    const zone = full.slice(end, end + 50);
    const head = apres.slice(0, 18);
    if (zone.startsWith(head)) score += 6;
    else if (zone.includes(head.slice(0, 10))) score += 3;
  }
  if (typeof offsetCible === "number" && offsetCible >= 0) {
    const dist = Math.abs(start - offsetCible);
    score += Math.max(0, 2 - dist / 2000);
  }
  return score;
}

function toutesOccurrences(haystack: string, needle: string): number[] {
  const idxs: number[] = [];
  if (!needle) return idxs;
  let pos = haystack.indexOf(needle);
  while (pos !== -1) {
    idxs.push(pos);
    pos = haystack.indexOf(needle, pos + Math.max(1, needle.length > 4 ? 1 : needle.length));
  }
  return idxs;
}

function choisirMeilleurCandidat(
  full: string,
  candidats: { start: number; end: number; errors: number }[],
  avant: string,
  apres: string,
  offsetCible?: number,
): { start: number; end: number; errors: number } | null {
  if (candidats.length === 0) return null;
  if (candidats.length === 1) return candidats[0];
  let best = candidats[0];
  let bestScore = scoreContexte(full, best.start, best.end, avant, apres, offsetCible);
  for (let i = 1; i < candidats.length; i++) {
    const c = candidats[i];
    const s = scoreContexte(full, c.start, c.end, avant, apres, offsetCible);
    if (s > bestScore || (s === bestScore && c.errors < best.errors)) {
      best = c;
      bestScore = s;
    }
  }
  return best;
}

export function trouverPositionResiliente(
  rawText: string,
  req: RequeteAncrage,
): ResultatAncrage | null {
  const needleRaw = req.citation.trim();
  if (!needleRaw || !rawText) return null;

  const avantRaw = req.contexteAvant ?? "";
  const apresRaw = req.contexteApres ?? "";

  // Niveau 1 : correspondance exacte (départagée par le contexte et l'offset initial)
  const exactHits = toutesOccurrences(rawText, needleRaw).map((start) => ({
    start,
    end: start + needleRaw.length,
    errors: 0,
  }));
  if (exactHits.length > 0) {
    const best = choisirMeilleurCandidat(
      rawText,
      exactHits,
      avantRaw,
      apresRaw,
      req.startOffset,
    );
    if (best) return { start: best.start, end: best.end, methode: "exacte", erreurs: 0 };
  }

  // Niveau 2 : normalisation ortho-typographique française bidirectionnelle
  const { norm, startMap, endMap } = normaliserTexteAvecCarte(rawText);
  const needleNorm = normaliserSimple(needleRaw);
  const avantNorm = normaliserSimple(avantRaw);
  const apresNorm = normaliserSimple(apresRaw);
  if (!needleNorm || !norm) return null;

  const normHits = toutesOccurrences(norm, needleNorm).map((start) => ({
    start,
    end: start + needleNorm.length,
    errors: 0,
  }));
  if (normHits.length > 0) {
    const best = choisirMeilleurCandidat(norm, normHits, avantNorm, apresNorm, req.startOffset);
    if (best && startMap[best.start] !== undefined && endMap[best.end - 1] !== undefined) {
      return {
        start: startMap[best.start],
        end: endMap[best.end - 1],
        methode: "normalisee",
        erreurs: 0,
      };
    }
  }

  // Niveau 3 : correspondance approchée Myers (max 20 % d'écart)
  if (needleNorm.length < 12) return null;
  const maxErrors = Math.min(48, Math.max(1, Math.floor(needleNorm.length * 0.2)));
  const matches = approxSearch(norm, needleNorm, maxErrors);
  if (matches.length === 0) return null;

  const best = choisirMeilleurCandidat(norm, matches, avantNorm, apresNorm, req.startOffset);
  if (!best || best.end <= best.start) return null;
  const rawStart = startMap[best.start];
  const rawEnd = endMap[best.end - 1];
  if (rawStart === undefined || rawEnd === undefined || rawEnd <= rawStart) return null;

  return {
    start: rawStart,
    end: rawEnd,
    methode: "approchee",
    erreurs: best.errors,
  };
}
