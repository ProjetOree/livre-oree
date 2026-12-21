import { describe, expect, it } from "vitest";
import {
  ATELIER_COUT_5530_V023,
  ATELIER_DEFAUT_V023,
  OISEAU_DEFAUT_V023,
  simulerAtelier,
  simulerAtelierAccessible,
  simulerAvanceMensuelle,
  simulerOiseau,
  simulerTempsChoisi,
} from "./simulations";

describe("Simulations v0.23 d’Orée (modèle pur)", () => {
  it("reproduit exactement l’oiseau vendu 300 € avec Léa (Écho 15 €)", () => {
    const r = simulerOiseau(OISEAU_DEFAUT_V023);
    expect(r.commissionTtc).toBe(60);
    expect(r.tvaSurCommission).toBe(10);
    expect(r.commissionHt).toBe(50);
    expect(r.disponibleCreateur).toBe(140);
    expect(r.disponibleCreateurParHeure).toBe(35);
    expect(r.disponibleSiPhotosSeul).toBe(200);
    expect(r.heuresSiPhotosSeul).toBe(7);
    expect(r.disponibleParHeureSiPhotosSeul).toBe(28.57);
    expect(r.disponibleOreeAvantEcho).toBe(27.5);
    expect(r.disponibleOree).toBe(12.5);
  });

  it("reproduit les trois hypothèses de plafond Écho (aucun, 50 % HT, 50 % TTC)", () => {
    expect(simulerOiseau({ ...OISEAU_DEFAUT_V023, modeEcho: "aucun" }).disponibleOree).toBe(27.5);
    expect(simulerOiseau({ ...OISEAU_DEFAUT_V023, modeEcho: "plafond-ht" }).partEcho).toBe(25);
    expect(simulerOiseau({ ...OISEAU_DEFAUT_V023, modeEcho: "plafond-ht" }).disponibleOree).toBe(2.5);
    expect(simulerOiseau({ ...OISEAU_DEFAUT_V023, modeEcho: "plafond-ttc" }).partEcho).toBe(30);
    expect(simulerOiseau({ ...OISEAU_DEFAUT_V023, modeEcho: "plafond-ttc" }).disponibleOree).toBe(-2.5);
  });

  it("reproduit l’atelier de douze personnes à 45 €/h et 55,30 €/h", () => {
    const r45 = simulerAtelier(ATELIER_DEFAUT_V023);
    expect(r45.partLieu).toBe(187.5);
    expect(r45.coutArtisans).toBe(540);
    expect(r45.coutCoordination).toBe(90);
    expect(r45.coutConception).toBe(90);
    expect(r45.disponible).toBe(112.5);
    expect(r45.avanceMaximale).toBe(512.5);

    const r5530 = simulerAtelier(ATELIER_COUT_5530_V023);
    expect(r5530.disponible).toBe(-52.3);
    expect(r5530.prixEquilibreHt).toBe(1311.53);
  });

  it("reproduit l’atelier accessible, l’avance à 2 % et le vendredi de Camille", () => {
    const acc = simulerAtelierAccessible({
      nbSeances: 10,
      placesParSeance: 8,
      prixPlace: 15,
      coutAnimationTotal: 1200,
      coutCoordinationTotal: 200,
      coutFournituresSalleTotal: 400,
    });
    expect(acc.recettes).toBe(1200);
    expect(acc.soldeAvantSoutien).toBe(-600);
    expect(acc.manqueParSeance).toBe(60);
    expect(acc.prixPlaceEquilibre).toBe(22.5);

    const av = simulerAvanceMensuelle({
      avanceInitiale: 20000,
      capitalDejaRembourse: 6000,
      tauxAnnuel: 0.02,
    });
    expect(av.capitalRestant).toBe(14000);
    expect(av.interetMensuelSoldeConstant).toBe(23.33);

    const cam = simulerTempsChoisi({
      salaireNetMensuel: 2000,
      heuresInitiales: 32,
      heuresCibles: 28,
      coutHoraireRelais: 30,
      heuresRelais: 2,
    });
    expect(cam.heuresGagnees).toBe(4);
    expect(cam.equivalentSalaireTempsPlein).toBe(2285.71);
    expect(cam.coutRelaisHebdomadaire).toBe(60);
  });
});
