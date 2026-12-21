import { describe, expect, it } from "vitest";
import {
  construireUrlIssueGitHub,
  construireUrlMailto,
  creerAnnotation,
  exporterJson,
  exporterMarkdown,
  filtrerAnnotationsParChapitre,
  fusionnerAnnotations,
  genererLienTextFragment,
  importerJson,
} from "./annotations";

describe("Modèle pur des surlignages et annotations", () => {
  it("crée et normalise une annotation avec validation minimale", () => {
    const ann = creerAnnotation({
      id: "ann-1",
      slug: "00-manifeste",
      titreChapitre: "Pourquoi vendre son art",
      urlChapitre: "https://construire-oree.litique.net/livre/chapitres/00-manifeste/",
      edition: "v0.21",
      citation: "  Le système   repère\nle créateur  # ",
      couleur: "sauge",
      note: "  Très juste comme formulation.  ",
      maintenant: "2026-12-21T21:00:00.000Z",
    });

    expect(ann.citation).toBe("Le système repère le créateur");
    expect(ann.couleur).toBe("sauge");
    expect(ann.note).toBe("Très juste comme formulation.");
    expect(() =>
      creerAnnotation({
        slug: "00-manifeste",
        titreChapitre: "Test",
        urlChapitre: "https://example.com",
        edition: "v0.21",
        citation: "a",
      }),
    ).toThrow();
  });

  it("génère des liens W3C Text Fragment courts et longs", () => {
    const court = genererLienTextFragment(
      "https://construire-oree.litique.net/livre/chapitres/00-manifeste/#section",
      "Le statut artiste-auteur reste préservé",
      "postulat inverse :",
      "lui ouvre la porte",
    );
    expect(court).toContain("#:~:text=");
    expect(court).not.toContain("#section#");
    expect(court).toContain("-,");
    // `-` à l'intérieur du passage doit être encodé en %2D selon la spec W3C
    expect(court).toContain("artiste%2Dauteur");

    const tresLong =
      "Un paragraphe vraiment long ".repeat(10).trim();
    const fragLong = genererLienTextFragment("https://example.com/ch/", tresLong);
    expect(fragLong).toContain("#:~:text=");
    expect(fragLong.split("#:~:text=")[1].split(",").length).toBe(2);
  });

  it("exporte en Markdown structuré et effectue un aller-retour JSON sans perte", () => {
    const a1 = creerAnnotation({
      id: "ann-a",
      slug: "01-modele-economique",
      titreChapitre: "Modèle économique",
      urlChapitre: "https://construire-oree.litique.net/livre/chapitres/01-modele-economique/",
      edition: "v0.21",
      citation: "Le créateur ne paie jamais la rémunération des Échos.",
      couleur: "terracotta",
      note: "À mettre en avant dès le chapeau.",
      maintenant: "2026-12-21T20:00:00.000Z",
    });

    const md = exporterMarkdown([a1], { edition: "v0.21", moteur: "0.3.0" });
    expect(md).toContain("## Modèle économique");
    expect(md).toContain("> Le créateur ne paie jamais la rémunération des Échos.");
    expect(md).toContain("Terre cuite");
    expect(md).toContain("À mettre en avant dès le chapeau.");

    const json = exporterJson([a1], { edition: "v0.21", moteur: "0.3.0" });
    const reimport = importerJson(json);
    expect(reimport.ok).toBe(true);
    if (reimport.ok) {
      expect(reimport.annotations).toHaveLength(1);
      expect(reimport.annotations[0].citation).toBe(a1.citation);
    }

    expect(importerJson("not json").ok).toBe(false);
    expect(importerJson(JSON.stringify({ foo: "bar" })).ok).toBe(false);
  });

  it("filtre et fusionne sans doublon", () => {
    const a1 = creerAnnotation({
      id: "ann-1",
      slug: "00-manifeste",
      titreChapitre: "Manifeste",
      urlChapitre: "https://example.com/1/",
      edition: "v0.21",
      citation: "Phrase une assez longue",
      maintenant: "2026-12-21T10:00:00.000Z",
    });
    const a1Clone = { ...a1, id: "ann-autre-id" };
    const a2 = creerAnnotation({
      id: "ann-2",
      slug: "01-modele-economique",
      titreChapitre: "Modèle",
      urlChapitre: "https://example.com/2/",
      edition: "v0.21",
      citation: "Phrase deux assez longue",
      maintenant: "2026-12-21T11:00:00.000Z",
    });

    const { liste, nombreAjoutees } = fusionnerAnnotations([a1], [a1Clone, a2]);
    expect(nombreAjoutees).toBe(1);
    expect(liste).toHaveLength(2);
    expect(filtrerAnnotationsParChapitre(liste, "00-manifeste")).toHaveLength(1);
  });

  it("construit les URLs de partage GitHub et mailto avec troncature sûre", () => {
    const longues = Array.from({ length: 18 }, (_, i) =>
      creerAnnotation({
        id: `ann-${i}`,
        slug: "00-manifeste",
        titreChapitre: "Manifeste",
        urlChapitre: "https://construire-oree.litique.net/livre/chapitres/00-manifeste/",
        edition: "v0.21",
        citation: `Extrait numéro ${i} contenant suffisamment de mots pour dépasser la limite d'URL.`,
        note: "Une longue annotation de relecture éditoriale à transmettre proprement.",
      }),
    );

    const gh = construireUrlIssueGitHub("https://github.com/ProjetOree/livre-oree", longues, "v0.21");
    expect(gh.tronque).toBe(true);
    expect(gh.url).toContain("https://github.com/ProjetOree/livre-oree/issues/new?");

    const mail = construireUrlMailto("bonjour@oree.example", [longues[0]], "v0.21");
    expect(mail.tronque).toBe(false);
    expect(mail.url).toContain("mailto:bonjour@oree.example?");
  });
});
