import { describe, expect, it } from "vitest";
import {
  HYPOTHESES_V021,
  SCENARIOS_PRINT,
  simulerRevenuArtisan,
} from "./remuneration";

describe("Modèle économique Orée — Blueprint §3", () => {
  it("reproduit les ordres de grandeur de référence à 80 € (avec et sans intermédiaires)", () => {
    const sans = simulerRevenuArtisan({
      prixOeuvre: 80,
      ventesMois: 1,
      tauxCommission: 0.28,
      statut: "artiste-auteur",
      avecEcho: false,
      avecEclaireur: false,
    });
    expect(sans.unitaire.commissionTtc).toBeCloseTo(22.4, 2);
    expect(sans.unitaire.revenuCreateur).toBeCloseTo(57.6, 2);
    expect(sans.unitaire.margePlateforme).toBeGreaterThan(16);
    expect(sans.unitaire.margePlateforme).toBeLessThan(17);

    const avec = simulerRevenuArtisan({
      prixOeuvre: 80,
      ventesMois: 1,
      tauxCommission: 0.28,
      statut: "artiste-auteur",
      avecEcho: true,
      avecEclaireur: true,
    });
    expect(avec.unitaire.revenuCreateur).toBeCloseTo(sans.unitaire.revenuCreateur, 2);
    expect(avec.unitaire.margePlateforme).toBeGreaterThan(6.8);
    expect(avec.unitaire.margePlateforme).toBeLessThan(7.6);
  });

  it("reproduit les ordres de grandeur de référence à 300 € et 1 500 €", () => {
    const r300 = simulerRevenuArtisan({
      prixOeuvre: 300,
      ventesMois: 1,
      tauxCommission: 0.28,
      statut: "artiste-auteur",
      avecEcho: true,
      avecEclaireur: true,
    });
    // 300 × 0,28 = 84 € TTC ; HT = 70 € ; Stripe = 4,75 € ; diffuseur = 3,30 € → 61,95 € (≈ 62 € arrondi Blueprint)
    expect(r300.unitaire.margePlateformeSansIntermediaires).toBeCloseTo(61.95, 2);
    // Avec 50 % HT aux intermédiaires (35,00 €) → 26,95 €
    expect(r300.unitaire.margePlateforme).toBeCloseTo(26.95, 2);

    const r1500 = simulerRevenuArtisan({
      prixOeuvre: 1500,
      ventesMois: 1,
      tauxCommission: 0.28,
      statut: "artiste-auteur",
    });
    // 1 500 × 0,28 = 420 € TTC ; HT = 350 € ; Stripe = 22,75 € ; diffuseur = 16,50 € → 310,75 €
    expect(r1500.unitaire.margePlateforme).toBeCloseTo(310.75, 2);
  });

  it("garantit la règle d'or : le revenu du créateur ne varie jamais selon les intermédiaires", () => {
    const base = simulerRevenuArtisan({
      prixOeuvre: 220,
      ventesMois: 3,
      tauxCommission: 0.27,
      statut: "artisan-art",
      avecEcho: false,
      avecEclaireur: false,
    });
    const echo = simulerRevenuArtisan({
      prixOeuvre: 220,
      ventesMois: 3,
      tauxCommission: 0.27,
      statut: "artisan-art",
      avecEcho: true,
      avecEclaireur: false,
    });
    const double = simulerRevenuArtisan({
      prixOeuvre: 220,
      ventesMois: 3,
      tauxCommission: 0.27,
      statut: "artisan-art",
      avecEcho: true,
      avecEclaireur: true,
    });

    expect(echo.unitaire.revenuCreateur).toBe(base.unitaire.revenuCreateur);
    expect(double.unitaire.revenuCreateur).toBe(base.unitaire.revenuCreateur);
    expect(base.unitaire.contributionDiffuseur).toBe(0);
  });

  it("plafonne toujours le cumul Écho + Éclaireur à 50 % de la commission nette de TVA", () => {
    const customHypotheses = {
      ...HYPOTHESES_V021,
      partEchoSurCommissionNette: 0.4,
      partEclaireurSurCommissionNette: 0.4,
    };
    const res = simulerRevenuArtisan(
      {
        prixOeuvre: 100,
        ventesMois: 1,
        tauxCommission: 0.28,
        avecEcho: true,
        avecEclaireur: true,
      },
      customHypotheses,
    );
    expect(res.unitaire.intermediairesPlafonnes).toBe(true);
    expect(res.unitaire.totalIntermediaires).toBeCloseTo(res.unitaire.commissionHt * 0.5, 1);
  });

  it("calcule les scénarios mensuels et borne les entrées hors limites", () => {
    const borne = simulerRevenuArtisan({
      prixOeuvre: -50,
      ventesMois: 999,
      tauxCommission: 0.9,
    });
    expect(borne.parametres.prixOeuvre).toBe(15);
    expect(borne.parametres.ventesMois).toBe(200);
    expect(borne.parametres.tauxCommission).toBe(0.3);

    for (const scenario of SCENARIOS_PRINT) {
      const s = simulerRevenuArtisan(scenario.parametres);
      expect(s.mensuel.revenuCreateurNet).toBeCloseTo(
        s.unitaire.revenuCreateur * scenario.parametres.ventesMois,
        1,
      );
    }
  });
});
