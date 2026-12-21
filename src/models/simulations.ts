/**
 * Modèle économique pur — Simulations fictives d’Orée (Édition v0.23).
 *
 * Aucune dépendance Astro, Svelte ou DOM : partagé entre les îlots interactifs,
 * les tests unitaires Vitest, le rendu SSR sans JS et `scripts/export-manuscript.mjs`.
 *
 * Avertissement éditorial v0.23 : ces montants, taux et seuils sont des simulations
 * fictives destinées à éprouver les choix collectifs. Aucun taux n’est proposé comme règle.
 */

export type ModePlafondEcho = "aucun" | "fixe" | "plafond-ht" | "plafond-ttc";

export interface ParametresOiseau {
  /** Prix de vente public hors frais de port (€). */
  prixVente: number;
  /** Commission envisagée sur le prix public (ex. 0.20 = 20 %). */
  tauxCommission: number;
  /** TVA hypothétique appliquée sur la commission de service (ex. 0.20 = 20 %). */
  tauxTvaCommission: number;
  /** Frais de photographies commandées par le créateur (€). */
  fraisPhotos: number;
  /** Matières et fournitures engagées par le créateur (€). */
  fraisMatieres: number;
  /** Heures de sculpture / fabrication passées par le créateur. */
  heuresCreation: number;
  /** Heures économisées si les photos sont confiées à un tiers. */
  heuresPhotosSiSeul: number;
  /** Mode de calcul de la part d’Écho. */
  modeEcho: ModePlafondEcho;
  /** Montant fixe simulé de la part d’Écho lorsque modeEcho === "fixe" (€). */
  partEchoFixe: number;
  /** Frais de paiement et traitement (€). */
  fraisPaiement: number;
  /** Temps de coordination d’Orée (minutes). */
  coordinationMinutes: number;
  /** Coût horaire fictif de coordination (€/h). */
  coutHoraireCoordination: number;
}

export interface ResultatOiseau {
  prixVente: number;
  commissionTtc: number;
  tvaSurCommission: number;
  commissionHt: number;
  fraisDirectsCreateur: number;
  partEcho: number;
  fraisPaiement: number;
  coutCoordination: number;
  disponibleCreateur: number;
  disponibleCreateurParHeure: number;
  disponibleSiPhotosSeul: number;
  heuresSiPhotosSeul: number;
  disponibleParHeureSiPhotosSeul: number;
  disponibleOreeAvantEcho: number;
  disponibleOree: number;
  formules: string[];
}

export interface ParametresAtelier {
  prixGroupeHt: number;
  tauxLieu: number;
  fraisMatieresEtTrajet: number;
  nbArtisans: number;
  heuresParArtisan: number;
  heuresCoordination: number;
  heuresConception: number;
  coutHoraire: number;
  acompte: number;
}

export interface ResultatAtelier {
  prixGroupeHt: number;
  partLieu: number;
  fraisMatieresEtTrajet: number;
  coutArtisans: number;
  coutCoordination: number;
  coutConception: number;
  totalCouts: number;
  heuresTotales: number;
  disponible: number;
  avanceMaximale: number;
  prixEquilibreHt: number;
}

export interface ParametresAtelierAccessible {
  nbSeances: number;
  placesParSeance: number;
  prixPlace: number;
  coutAnimationTotal: number;
  coutCoordinationTotal: number;
  coutFournituresSalleTotal: number;
}

export interface ResultatAtelierAccessible {
  recettes: number;
  coutTotal: number;
  soldeAvantSoutien: number;
  manqueParSeance: number;
  prixPlaceEquilibre: number;
}

export interface ParametresAvance {
  avanceInitiale: number;
  capitalDejaRembourse: number;
  tauxAnnuel: number;
}

export interface ResultatAvance {
  capitalRestant: number;
  interetMensuelSoldeConstant: number;
}

export interface ParametresTempsChoisi {
  salaireNetMensuel: number;
  heuresInitiales: number;
  heuresCibles: number;
  coutHoraireRelais: number;
  heuresRelais: number;
}

export interface ResultatTempsChoisi {
  heuresGagnees: number;
  hausseTauxHoraireRatio: number;
  equivalentSalaireTempsPlein: number;
  coutRelaisHebdomadaire: number;
}

export const OISEAU_DEFAUT_V023: ParametresOiseau = {
  prixVente: 300,
  tauxCommission: 0.2,
  tauxTvaCommission: 0.2,
  fraisPhotos: 60,
  fraisMatieres: 40,
  heuresCreation: 4,
  heuresPhotosSiSeul: 3,
  modeEcho: "fixe",
  partEchoFixe: 15,
  fraisPaiement: 7.5,
  coordinationMinutes: 30,
  coutHoraireCoordination: 30,
};

export const ATELIER_DEFAUT_V023: ParametresAtelier = {
  prixGroupeHt: 1250,
  tauxLieu: 0.15,
  fraisMatieresEtTrajet: 230,
  nbArtisans: 2,
  heuresParArtisan: 6,
  heuresCoordination: 2,
  heuresConception: 2,
  coutHoraire: 45,
  acompte: 625,
};

export const ATELIER_COUT_5530_V023: ParametresAtelier = {
  ...ATELIER_DEFAUT_V023,
  coutHoraire: 55.3,
};

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function simulerOiseau(params: ParametresOiseau): ResultatOiseau {
  const prixVente = Math.max(1, params.prixVente);
  const tauxCommission = Math.min(0.3, Math.max(0.2, params.tauxCommission));
  const tauxTva = Math.max(0, params.tauxTvaCommission);

  const commissionTtc = round2(prixVente * tauxCommission);
  const commissionHt = round2(commissionTtc / (1 + tauxTva));
  const tvaSurCommission = round2(commissionTtc - commissionHt);

  const fraisPhotos = Math.max(0, params.fraisPhotos);
  const fraisMatieres = Math.max(0, params.fraisMatieres);
  const fraisDirectsCreateur = round2(fraisPhotos + fraisMatieres);

  const fraisPaiement = Math.max(0, params.fraisPaiement);
  const coutCoordination = round2(
    (Math.max(0, params.coordinationMinutes) / 60) * Math.max(0, params.coutHoraireCoordination),
  );

  let partEcho = 0;
  if (params.modeEcho === "fixe") {
    partEcho = round2(Math.max(0, params.partEchoFixe));
  } else if (params.modeEcho === "plafond-ht") {
    partEcho = round2(commissionHt * 0.5);
  } else if (params.modeEcho === "plafond-ttc") {
    partEcho = round2(commissionTtc * 0.5);
  }

  const disponibleCreateur = round2(prixVente - commissionTtc - fraisDirectsCreateur);
  const heuresCreation = Math.max(0.5, params.heuresCreation);
  const disponibleCreateurParHeure = round2(disponibleCreateur / heuresCreation);

  const disponibleSiPhotosSeul = round2(prixVente - commissionTtc - fraisMatieres);
  const heuresSiPhotosSeul = round2(heuresCreation + Math.max(0, params.heuresPhotosSiSeul));
  const disponibleParHeureSiPhotosSeul = round2(disponibleSiPhotosSeul / heuresSiPhotosSeul);

  const disponibleOreeAvantEcho = round2(commissionHt - fraisPaiement - coutCoordination);
  const disponibleOree = round2(disponibleOreeAvantEcho - partEcho);

  const formules = [
    `Commission TTC = ${formatEuro(prixVente)} × ${formatPourcent(tauxCommission, 0)} = ${formatEuro(commissionTtc)}`,
    `Commission HT = ${formatEuro(commissionTtc)} ÷ ${(1 + tauxTva).toFixed(2).replace(".", ",")} = ${formatEuro(commissionHt)} (TVA : ${formatEuro(tvaSurCommission)})`,
    `Disponible créateur (avant autres charges) = ${formatEuro(prixVente)} − ${formatEuro(commissionTtc)} − ${formatEuro(fraisDirectsCreateur)} = ${formatEuro(disponibleCreateur)}`,
    `Temps créateur avec photographe = ${heuresCreation} h → ${formatEuro(disponibleCreateurParHeure)}/h`,
    `Sans photographe (${heuresSiPhotosSeul} h) = ${formatEuro(disponibleSiPhotosSeul)} → ${formatEuro(disponibleParHeureSiPhotosSeul)}/h`,
    `Disponible Orée avant Écho = ${formatEuro(commissionHt)} − ${formatEuro(fraisPaiement)} − ${formatEuro(coutCoordination)} = ${formatEuro(disponibleOreeAvantEcho)}`,
    `Disponible Orée avant autres coûts = ${formatEuro(disponibleOreeAvantEcho)} − ${formatEuro(partEcho)} = ${formatEuro(disponibleOree)}`,
  ];

  return {
    prixVente,
    commissionTtc,
    tvaSurCommission,
    commissionHt,
    fraisDirectsCreateur,
    partEcho,
    fraisPaiement,
    coutCoordination,
    disponibleCreateur,
    disponibleCreateurParHeure,
    disponibleSiPhotosSeul,
    heuresSiPhotosSeul,
    disponibleParHeureSiPhotosSeul,
    disponibleOreeAvantEcho,
    disponibleOree,
    formules,
  };
}

export function simulerAtelier(params: ParametresAtelier): ResultatAtelier {
  const prixGroupeHt = Math.max(0, params.prixGroupeHt);
  const tauxLieu = Math.min(0.5, Math.max(0, params.tauxLieu));
  const partLieu = round2(prixGroupeHt * tauxLieu);
  const fraisMatieresEtTrajet = Math.max(0, params.fraisMatieresEtTrajet);

  const coutArtisans = round2(
    Math.max(0, params.nbArtisans) * Math.max(0, params.heuresParArtisan) * Math.max(0, params.coutHoraire),
  );
  const coutCoordination = round2(Math.max(0, params.heuresCoordination) * Math.max(0, params.coutHoraire));
  const coutConception = round2(Math.max(0, params.heuresConception) * Math.max(0, params.coutHoraire));

  const heuresTotales = round2(
    Math.max(0, params.nbArtisans) * Math.max(0, params.heuresParArtisan) +
      Math.max(0, params.heuresCoordination) +
      Math.max(0, params.heuresConception),
  );

  const coutsHorsLieu = round2(fraisMatieresEtTrajet + coutArtisans + coutCoordination + coutConception);
  const totalCouts = round2(partLieu + coutsHorsLieu);
  const disponible = round2(prixGroupeHt - totalCouts);
  const avanceMaximale = round2(Math.max(0, totalCouts - Math.max(0, params.acompte)));
  const prixEquilibreHt = round2(coutsHorsLieu / (1 - tauxLieu));

  return {
    prixGroupeHt,
    partLieu,
    fraisMatieresEtTrajet,
    coutArtisans,
    coutCoordination,
    coutConception,
    totalCouts,
    heuresTotales,
    disponible,
    avanceMaximale,
    prixEquilibreHt,
  };
}

export function simulerAtelierAccessible(
  params: ParametresAtelierAccessible,
): ResultatAtelierAccessible {
  const recettes = round2(params.nbSeances * params.placesParSeance * params.prixPlace);
  const coutTotal = round2(
    params.coutAnimationTotal + params.coutCoordinationTotal + params.coutFournituresSalleTotal,
  );
  const soldeAvantSoutien = round2(recettes - coutTotal);
  const manqueParSeance = round2(Math.max(0, -soldeAvantSoutien) / Math.max(1, params.nbSeances));
  const prixPlaceEquilibre = round2(coutTotal / Math.max(1, params.nbSeances * params.placesParSeance));
  return { recettes, coutTotal, soldeAvantSoutien, manqueParSeance, prixPlaceEquilibre };
}

export function simulerAvanceMensuelle(params: ParametresAvance): ResultatAvance {
  const capitalRestant = round2(Math.max(0, params.avanceInitiale - params.capitalDejaRembourse));
  const interetMensuelSoldeConstant = round2((capitalRestant * params.tauxAnnuel) / 12);
  return { capitalRestant, interetMensuelSoldeConstant };
}

export function simulerTempsChoisi(params: ParametresTempsChoisi): ResultatTempsChoisi {
  const heuresGagnees = round2(Math.max(0, params.heuresInitiales - params.heuresCibles));
  const hausseTauxHoraireRatio = params.heuresInitiales / Math.max(1, params.heuresCibles);
  const equivalentSalaireTempsPlein = round2(params.salaireNetMensuel * hausseTauxHoraireRatio);
  const coutRelaisHebdomadaire = round2(params.heuresRelais * params.coutHoraireRelais);
  return {
    heuresGagnees,
    hausseTauxHoraireRatio,
    equivalentSalaireTempsPlein,
    coutRelaisHebdomadaire,
  };
}

export const SCENARIOS_OISEAU_V023: {
  id: string;
  label: string;
  parametres: ParametresOiseau;
}[] = [
  {
    id: "oiseau-lea",
    label: "Avec Léa (Écho 15\u00a0€)",
    parametres: { ...OISEAU_DEFAUT_V023, modeEcho: "fixe", partEchoFixe: 15 },
  },
  {
    id: "oiseau-sans-echo",
    label: "Sans attribution",
    parametres: { ...OISEAU_DEFAUT_V023, modeEcho: "aucun" },
  },
  {
    id: "oiseau-plafond-ht",
    label: "Plafond 50 % HT",
    parametres: { ...OISEAU_DEFAUT_V023, modeEcho: "plafond-ht" },
  },
  {
    id: "oiseau-plafond-ttc",
    label: "Plafond 50 % TTC",
    parametres: { ...OISEAU_DEFAUT_V023, modeEcho: "plafond-ttc" },
  },
];

export function formatEuro(montant: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(montant);
}

export function formatPourcent(taux: number, decimales = 1): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "percent",
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(taux);
}
