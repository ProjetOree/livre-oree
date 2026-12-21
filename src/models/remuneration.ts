/**
 * Modèle économique pur d'Orée (Flux 1 — Création originale).
 *
 * Couche Domaine strictement isolée : zéro dépendance à Astro, Svelte ou au DOM.
 * Réutilisable telle quelle dans les îlots Svelte 5, le rendu SSR Astro,
 * les tests unitaires Vitest et le pipeline d'export Pandoc / Typst / EPUB3.
 *
 * Source des hypothèses : Blueprint Technique & Fiscal d'Orée, §3.
 */

export type StatutCreateur = "artiste-auteur" | "artisan-art";

export interface HypothesesOree {
  readonly version: string;
  readonly tauxCommissionDefaut: number; // 0.28 (25–30 %)
  readonly tauxCommissionMin: number; // 0.25
  readonly tauxCommissionMax: number; // 0.30
  readonly tauxStripeVariable: number; // 0.015 (1,5 %)
  readonly fraisStripeFixe: number; // 0.25 €
  readonly tauxTvaIntermediation: number; // 0.20 (20 %)
  readonly tauxDiffuseurUrssaf: number; // 0.011 (1,1 % du brut, artiste-auteur uniquement)
  readonly plafondPartIntermediaires: number; // 0.50 (50 % max de la commission nette de TVA)
  readonly partEchoSurCommissionNette: number; // 0.25 (hypothèse indicative plafonnée)
  readonly partEclaireurSurCommissionNette: number; // 0.25 (hypothèse indicative plafonnée)
}

export const HYPOTHESES_V021: HypothesesOree = Object.freeze({
  version: "v0.21-ref",
  tauxCommissionDefaut: 0.28,
  tauxCommissionMin: 0.25,
  tauxCommissionMax: 0.3,
  tauxStripeVariable: 0.015,
  fraisStripeFixe: 0.25,
  tauxTvaIntermediation: 0.2,
  tauxDiffuseurUrssaf: 0.011,
  plafondPartIntermediaires: 0.5,
  partEchoSurCommissionNette: 0.25,
  partEclaireurSurCommissionNette: 0.25,
});

export interface ParametresSimulation {
  /** Prix unitaire TTC affiché pour une création originale (€). */
  prixOeuvre: number;
  /** Nombre de ventes par mois. */
  ventesMois: number;
  /** Taux de commission plateforme (entre 0,25 et 0,30). */
  tauxCommission: number;
  /** Statut du créateur (détermine la contribution diffuseur 1,1 % Urssaf). */
  statut?: StatutCreateur;
  /** Présence d'un Écho (curateur ayant généré la vente). */
  avecEcho?: boolean;
  /** Présence d'un Éclaireur (passeur ayant fait entrer le créateur). */
  avecEclaireur?: boolean;
}

export interface DetailUnitaire {
  prixBrut: number;
  commissionTtc: number;
  commissionHt: number;
  tvaSurCommission: number;
  fraisStripe: number;
  contributionDiffuseur: number;
  partEcho: number;
  partEclaireur: number;
  totalIntermediaires: number;
  intermediairesPlafonnes: boolean;
  revenuCreateur: number;
  margePlateforme: number;
  margePlateformeSansIntermediaires: number;
  tauxRevenuCreateur: number;
}

export interface ResultatSimulation {
  parametres: Required<ParametresSimulation>;
  unitaire: DetailUnitaire;
  mensuel: {
    chiffreAffairesBrut: number;
    revenuCreateurNet: number;
    commissionTtc: number;
    fraisStripe: number;
    contributionDiffuseur: number;
    totalIntermediaires: number;
    margePlateforme: number;
  };
  formules: string[];
  hypotheses: HypothesesOree;
}

export interface ScenarioReference {
  id: string;
  label: string;
  description: string;
  parametres: Required<ParametresSimulation>;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

/**
 * Simule la répartition d'une vente Flux 1 (création originale) selon le Blueprint §3.
 *
 * Règle d'or vérifiée mathématiquement : le créateur touche exactement la même somme,
 * qu'un Écho et/ou un Éclaireur soient présents ou non.
 */
export function simulerRevenuArtisan(
  params: ParametresSimulation,
  hypotheses: HypothesesOree = HYPOTHESES_V021,
): ResultatSimulation {
  const safe: Required<ParametresSimulation> = {
    prixOeuvre: round2(clamp(params.prixOeuvre, 15, 5000)),
    ventesMois: Math.round(clamp(params.ventesMois, 1, 200)),
    tauxCommission: clamp(
      params.tauxCommission,
      hypotheses.tauxCommissionMin,
      hypotheses.tauxCommissionMax,
    ),
    statut: params.statut ?? "artiste-auteur",
    avecEcho: params.avecEcho ?? false,
    avecEclaireur: params.avecEclaireur ?? false,
  };

  const commissionTtc = safe.prixOeuvre * safe.tauxCommission;
  const commissionHt = commissionTtc / (1 + hypotheses.tauxTvaIntermediation);
  const tvaSurCommission = commissionTtc - commissionHt;

  const fraisStripe = safe.prixOeuvre * hypotheses.tauxStripeVariable + hypotheses.fraisStripeFixe;
  const contributionDiffuseur =
    safe.statut === "artiste-auteur" ? safe.prixOeuvre * hypotheses.tauxDiffuseurUrssaf : 0;

  // Règle d'or : le créateur ne paie jamais les intermédiaires.
  const revenuCreateur = safe.prixOeuvre - commissionTtc;

  // Plafond cumulé des intermédiaires : 50 % de la commission nette de TVA (HT).
  const plafondIntermediaires = commissionHt * hypotheses.plafondPartIntermediaires;
  const echoBrut = safe.avecEcho ? commissionHt * hypotheses.partEchoSurCommissionNette : 0;
  const eclaireurBrut = safe.avecEclaireur
    ? commissionHt * hypotheses.partEclaireurSurCommissionNette
    : 0;
  const sommeBrute = echoBrut + eclaireurBrut;

  let partEcho = echoBrut;
  let partEclaireur = eclaireurBrut;
  let intermediairesPlafonnes = false;

  if (sommeBrute > plafondIntermediaires && sommeBrute > 0) {
    const ratio = plafondIntermediaires / sommeBrute;
    partEcho = echoBrut * ratio;
    partEclaireur = eclaireurBrut * ratio;
    intermediairesPlafonnes = true;
  }

  const totalIntermediaires = partEcho + partEclaireur;
  const margePlateformeSansIntermediaires = commissionHt - fraisStripe - contributionDiffuseur;
  const margePlateforme = margePlateformeSansIntermediaires - totalIntermediaires;

  const unitaire: DetailUnitaire = {
    prixBrut: round2(safe.prixOeuvre),
    commissionTtc: round2(commissionTtc),
    commissionHt: round2(commissionHt),
    tvaSurCommission: round2(tvaSurCommission),
    fraisStripe: round2(fraisStripe),
    contributionDiffuseur: round2(contributionDiffuseur),
    partEcho: round2(partEcho),
    partEclaireur: round2(partEclaireur),
    totalIntermediaires: round2(totalIntermediaires),
    intermediairesPlafonnes,
    revenuCreateur: round2(revenuCreateur),
    margePlateforme: round2(margePlateforme),
    margePlateformeSansIntermediaires: round2(margePlateformeSansIntermediaires),
    tauxRevenuCreateur: safe.prixOeuvre > 0 ? revenuCreateur / safe.prixOeuvre : 0,
  };

  const mensuel = {
    chiffreAffairesBrut: round2(safe.prixOeuvre * safe.ventesMois),
    revenuCreateurNet: round2(revenuCreateur * safe.ventesMois),
    commissionTtc: round2(commissionTtc * safe.ventesMois),
    fraisStripe: round2(fraisStripe * safe.ventesMois),
    contributionDiffuseur: round2(contributionDiffuseur * safe.ventesMois),
    totalIntermediaires: round2(totalIntermediaires * safe.ventesMois),
    margePlateforme: round2(margePlateforme * safe.ventesMois),
  };

  const formules = [
    `Revenu créateur (avant impôts/cotisations propres) = prix − commission = ${formatEuro(unitaire.prixBrut)} − ${formatEuro(unitaire.commissionTtc)} = ${formatEuro(unitaire.revenuCreateur)}`,
    `Commission nette de TVA (HT) = commission TTC ÷ 1,20 = ${formatEuro(unitaire.commissionTtc)} ÷ 1,20 = ${formatEuro(unitaire.commissionHt)}`,
    `Frais de paiement Stripe estimés = 1,5 % × prix + 0,25 € = ${formatEuro(unitaire.fraisStripe)}`,
    safe.statut === "artiste-auteur"
      ? `Contribution diffuseur Urssaf (artiste-auteur) = 1,1 % × prix = ${formatEuro(unitaire.contributionDiffuseur)}`
      : `Contribution diffuseur Urssaf (artisan d'art) = 0,00 € (hors régime artistes-auteurs)`,
    `Plafond cumulé Écho + Éclaireur = 50 % × commission HT = ${formatEuro(plafondIntermediaires)}`,
    `Marge plateforme Orée = commission HT − Stripe − diffuseur − intermédiaires = ${formatEuro(unitaire.margePlateforme)}`,
  ];

  return {
    parametres: safe,
    unitaire,
    mensuel,
    formules,
    hypotheses,
  };
}

/**
 * Trois scénarios types pré-calculés issus des points de référence du Blueprint §3
 * (80 €, 300 €, 1 500 €). Rendus en SSR pour le mode sans JavaScript et l'impression PDF/EPUB.
 */
export const SCENARIOS_PRINT: readonly ScenarioReference[] = [
  {
    id: "piece-accessible",
    label: "Pièce accessible (80 €)",
    description: "Céramique, estampe ou couteau forgé (réf. Marc & Claire)",
    parametres: {
      prixOeuvre: 80,
      ventesMois: 4,
      tauxCommission: 0.28,
      statut: "artiste-auteur",
      avecEcho: true,
      avecEclaireur: true,
    },
  },
  {
    id: "piece-atelier",
    label: "Pièce d'atelier (300 €)",
    description: "Illustration originale encadrée ou objet de mobilier",
    parametres: {
      prixOeuvre: 300,
      ventesMois: 3,
      tauxCommission: 0.28,
      statut: "artiste-auteur",
      avecEcho: true,
      avecEclaireur: true,
    },
  },
  {
    id: "piece-collection",
    label: "Pièce de collection (1 500 €)",
    description: "Sculpture, toile grand format ou ébénisterie d'art",
    parametres: {
      prixOeuvre: 1500,
      ventesMois: 1,
      tauxCommission: 0.28,
      statut: "artiste-auteur",
      avecEcho: false,
      avecEclaireur: false,
    },
  },
] as const;

export function formatEuro(valeur: number): string {
  const formatted = valeur.toFixed(2).replace(".", ",");
  const [entier, dec] = formatted.split(",");
  const grouped = entier.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  return `${grouped},${dec}\u00a0€`;
}

export function formatPourcent(taux: number, decimales = 0): string {
  return `${(taux * 100).toFixed(decimales).replace(".", ",")}\u00a0%`;
}
