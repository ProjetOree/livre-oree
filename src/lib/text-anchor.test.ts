import { describe, expect, it } from "vitest";
import { normaliserTexteAvecCarte, trouverPositionResiliente } from "./text-anchor";

describe("Ancrage résilient français (normalisation + Myers)", () => {
  it("normalise les espaces insécables, fines et apostrophes courbes en conservant les offsets", () => {
    const raw = "  L’oiseau\u00a0de\u202fMarc\n  vaut  300\u202f€ ";
    const { norm, startMap, endMap } = normaliserTexteAvecCarte(raw);
    expect(norm).toBe("L'oiseau de Marc vaut 300 €");
    expect(raw.slice(startMap[0], endMap[0])).toBe("L");
    expect(raw.slice(startMap[norm.length - 1], endMap[norm.length - 1])).toBe("€");
  });

  it("retrouve une citation malgré un changement ortho-typographique", () => {
    const doc = "Le texte affirme : «\u00a0L’atelier de douze personnes\u202f» reste accessible.";
    const res = trouverPositionResiliente(doc, {
      citation: "L'atelier de douze personnes",
    });
    expect(res).not.toBeNull();
    expect(res?.methode).toBe("normalisee");
    expect(doc.slice(res!.start, res!.end)).toBe("L’atelier de douze personnes");
  });

  it("retrouve une citation modifiée à la marge via Myers (approx-string-match)", () => {
    const doc =
      "Marc reprend son oiseau dans la main le lendemain matin. Il décide finalement de le garder pour lui.";
    const res = trouverPositionResiliente(doc, {
      citation: "Marc reprend son oiseau dans sa main le lendemain matin. Il décide de le garder",
    });
    expect(res).not.toBeNull();
    expect(res?.methode).toBe("approchee");
    expect(doc.slice(res!.start, res!.end)).toContain("oiseau");
  });

  it("renvoie null lorsque le passage a été supprimé (orphan sanctuarisé)", () => {
    const doc = "Un chapitre entièrement réécrit qui parle désormais de poterie et de fours collectifs.";
    const res = trouverPositionResiliente(doc, {
      citation: "La commission initiale de vingt-huit pour cent sur les ventes directes.",
    });
    expect(res).toBeNull();
  });

  it("départage deux occurrences identiques grâce au contexte avant/après", () => {
    const doc = "Premier bloc : le prix reste libre. Milieu du texte. Second bloc : le prix reste libre.";
    const res = trouverPositionResiliente(doc, {
      citation: "le prix reste libre",
      contexteAvant: "Second bloc : ",
      contexteApres: ".",
    });
    expect(res?.start).toBeGreaterThan(50);
  });
});
