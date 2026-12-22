import { describe, expect, it } from "vitest";
import {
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
  fusionnerAnnotations,
  genererLienTextFragment,
  importerJson,
  normaliserTags,
} from "./annotations";

describe("Modèle pur des surlignages, marque-pages et notes libres", () => {
  it("crée et normalise une annotation avec tags et validation minimale", () => {
    const ann = creerAnnotation({
      id: "ann-1",
      slug: "00-manifeste",
      titreChapitre: "Pourquoi vendre son art",
      urlChapitre: "https://construire-oree.litique.net/livre/chapitres/00-manifeste/",
      edition: "v0.23",
      citation: "  Le système   repère\nle créateur  # ",
      couleur: "sauge",
      note: "  Très juste comme formulation.  ",
      tags: "Écho, #gouvernance, écho,  temps choisi ",
      blockId: "p-4",
      maintenant: "2026-12-21T21:00:00.000Z",
    });

    expect(ann.citation).toBe("Le système repère le créateur");
    expect(ann.couleur).toBe("sauge");
    expect(ann.note).toBe("Très juste comme formulation.");
    expect(ann.tags).toEqual(["Écho", "gouvernance", "temps choisi"]);
    expect(ann.blockId).toBe("p-4");
    expect(normaliserTags(["A", "a", "B"])).toEqual(["A", "B"]);
    expect(() =>
      creerAnnotation({
        slug: "00-manifeste",
        titreChapitre: "Test",
        urlChapitre: "https://example.com",
        edition: "v0.23",
        citation: "a",
      }),
    ).toThrow();
  });

  it("accepte les notes libres sans citation et les marque-pages nommés", () => {
    const libre = creerAnnotation({
      id: "note-1",
      type: "note-libre",
      titre: "Synthèse du volume 1",
      slug: "manifeste/01-manifeste",
      titreChapitre: "Manifeste",
      urlChapitre: "https://construire-oree.litique.net/livre/chapitres/manifeste/01-manifeste/",
      edition: "v0.23",
      citation: "",
      note: "Idée directrice très claire.",
      tags: ["synthèse"],
    });
    const bm = creerAnnotation({
      id: "bm-1",
      type: "marque-page",
      titre: "À relire avant comité",
      slug: "manifeste/01-manifeste",
      titreChapitre: "Manifeste",
      urlChapitre: "https://construire-oree.litique.net/livre/chapitres/manifeste/01-manifeste/",
      edition: "v0.23",
      citation: "Marc a sculpté un oiseau.",
      blockId: "p-1",
    });

    const json = exporterJson([libre, bm], { edition: "v0.23", moteur: "0.8.0" });
    const reimport = importerJson(json);
    expect(reimport.ok).toBe(true);
    if (reimport.ok) {
      expect(reimport.annotations).toHaveLength(2);
      expect(collecterTags(reimport.annotations)).toEqual(["synthèse"]);
    }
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
    expect(court).toContain("artiste%2Dauteur");

    const tresLong = "Un paragraphe vraiment long ".repeat(10).trim();
    const fragLong = genererLienTextFragment("https://example.com/ch/", tresLong);
    expect(fragLong).toContain("#:~:text=");
    expect(fragLong.split("#:~:text=")[1].split(",").length).toBe(2);
  });

  it("exporte en Markdown, Obsidian, Readwise CSV, Zotero RIS/CSL-JSON et HTML autonome sûr", () => {
    const a1 = creerAnnotation({
      id: "ann-a",
      slug: "01-modele-economique",
      titreChapitre: "Modèle économique",
      urlChapitre: "https://construire-oree.litique.net/livre/chapitres/01-modele-economique/",
      edition: "v0.23",
      citation: 'Le créateur, "ne paie jamais" <script>alert(1)</script>.',
      couleur: "terracotta",
      note: "À mettre en avant dès le chapeau.",
      tags: ["économie"],
      blockId: "p-9",
      maintenant: "2026-12-21T20:00:00.000Z",
    });

    const md = exporterMarkdown([a1], { edition: "v0.23", moteur: "0.8.0" });
    expect(md).toContain("## Modèle économique");
    expect(md).toContain("Terre cuite");
    expect(md).toContain("#économie");

    const obs = exporterObsidian([a1], { edition: "v0.23", moteur: "0.8.0" });
    expect(obs).toMatch(/^---\n/);
    expect(obs).toContain("tags: [oree, lecture, économie]");

    const csv = exporterReadwiseCsv([a1], { edition: "v0.23" });
    expect(csv.split("\n")[0]).toBe("Highlight,Title,Author,URL,Note,Location,Date");
    expect(csv).toContain('""ne paie jamais""');

    const ris = exporterZoteroRis([a1], { edition: "v0.23" });
    expect(ris).toContain("TY  - BOOK");
    expect(ris).toContain("KW  - économie");
    expect(ris).toContain("ER  - ");

    const csl = JSON.parse(exporterZoteroCslJson([a1], { edition: "v0.23" }));
    expect(Array.isArray(csl)).toBe(true);
    expect(csl[0].type).toBe("chapter");

    const html = exporterHtmlAutonome([a1], { edition: "v0.23" });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("filtre et fusionne sans doublon", () => {
    const a1 = creerAnnotation({
      id: "ann-1",
      slug: "00-manifeste",
      titreChapitre: "Manifeste",
      urlChapitre: "https://example.com/1/",
      edition: "v0.23",
      citation: "Phrase une assez longue",
      maintenant: "2026-12-21T10:00:00.000Z",
    });
    const a1Clone = { ...a1, id: "ann-autre-id" };
    const a2 = creerAnnotation({
      id: "ann-2",
      slug: "01-modele-economique",
      titreChapitre: "Modèle",
      urlChapitre: "https://example.com/2/",
      edition: "v0.23",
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
        edition: "v0.23",
        citation: `Extrait numéro ${i} contenant suffisamment de mots pour dépasser la limite d'URL.`,
        note: "Une longue annotation de relecture éditoriale à transmettre proprement.",
      }),
    );

    const gh = construireUrlIssueGitHub("https://github.com/ProjetOree/livre-oree", longues, "v0.23");
    expect(gh.tronque).toBe(true);
    expect(gh.url).toContain("https://github.com/ProjetOree/livre-oree/issues/new?");

    const mail = construireUrlMailto("bonjour@oree.example", [longues[0]], "v0.23");
    expect(mail.tronque).toBe(false);
    expect(mail.url).toContain("mailto:bonjour@oree.example?");
  });
});
