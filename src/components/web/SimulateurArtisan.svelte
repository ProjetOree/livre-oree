<script lang="ts">
  import {
    HYPOTHESES_V021,
    SCENARIOS_PRINT,
    formatEuro,
    formatPourcent,
    simulerRevenuArtisan,
    type StatutCreateur,
  } from "../../models/remuneration";

  interface Props {
    prixInitial?: number;
    ventesInitiales?: number;
    tauxCommissionInitial?: number;
    statutInitial?: StatutCreateur;
  }

  let {
    prixInitial = 80,
    ventesInitiales = 4,
    tauxCommissionInitial = 28,
    statutInitial = "artiste-auteur",
  }: Props = $props();

  let prixOeuvre = $state(prixInitial);
  let ventesMois = $state(ventesInitiales);
  let commissionPct = $state(tauxCommissionInitial);
  let statut = $state<StatutCreateur>(statutInitial);
  let avecEcho = $state(true);
  let avecEclaireur = $state(true);

  const resultat = $derived(
    simulerRevenuArtisan({
      prixOeuvre,
      ventesMois,
      tauxCommission: commissionPct / 100,
      statut,
      avecEcho,
      avecEclaireur,
    }),
  );

  const sansInterm = $derived(
    simulerRevenuArtisan({
      prixOeuvre,
      ventesMois,
      tauxCommission: commissionPct / 100,
      statut,
      avecEcho: false,
      avecEclaireur: false,
    }),
  );

  const partCreateurPct = $derived(
    Math.max(0, (resultat.unitaire.revenuCreateur / resultat.unitaire.prixBrut) * 100),
  );
  const partStripeTvaPct = $derived(
    Math.max(
      0,
      ((resultat.unitaire.fraisStripe +
        resultat.unitaire.tvaSurCommission +
        resultat.unitaire.contributionDiffuseur) /
        resultat.unitaire.prixBrut) *
        100,
    ),
  );
  const partIntermPct = $derived(
    Math.max(0, (resultat.unitaire.totalIntermediaires / resultat.unitaire.prixBrut) * 100),
  );
  const partOreePct = $derived(
    Math.max(0, (resultat.unitaire.margePlateforme / resultat.unitaire.prixBrut) * 100),
  );

  function appliquerScenario(id: string) {
    const sc = SCENARIOS_PRINT.find((s) => s.id === id);
    if (!sc) return;
    prixOeuvre = sc.parametres.prixOeuvre;
    ventesMois = sc.parametres.ventesMois;
    commissionPct = Math.round(sc.parametres.tauxCommission * 100);
    statut = sc.parametres.statut;
    avecEcho = sc.parametres.avecEcho;
    avecEclaireur = sc.parametres.avecEclaireur;
  }
  function estScenarioActif(id: string): boolean {
    const sc = SCENARIOS_PRINT.find((s) => s.id === id);
    if (!sc) return false;
    return (
      prixOeuvre === sc.parametres.prixOeuvre &&
      ventesMois === sc.parametres.ventesMois &&
      Math.abs(commissionPct - sc.parametres.tauxCommission * 100) < 0.01 &&
      statut === sc.parametres.statut &&
      avecEcho === sc.parametres.avecEcho &&
      avecEclaireur === sc.parametres.avecEclaireur
    );
  }
</script>

<section class="widget-card" id="simulateur" aria-labelledby="sim-title">
  <p class="widget-kicker">Palier 2 · Simulateur économique · Modèle TS pur</p>
  <h3 class="widget-title" id="sim-title">
    Simulateur de revenu créateur (Flux&nbsp;1 — création originale)
  </h3>
  <p class="widget-subtitle">
    Ajustez le prix, le volume mensuel et la commission. Le créateur touche exactement la même
    somme, qu’un Écho et/ou un Éclaireur interviennent ou non.
  </p>

  <div class="sim-controls no-print">
    <div class="sim-presets" role="group" aria-label="Scénarios de référence">
      {#each SCENARIOS_PRINT as sc}
        {@const actif = estScenarioActif(sc.id)}
        <button
          type="button"
          class="preset-btn"
          class:preset-btn--active={actif}
          aria-pressed={actif}
          onclick={() => appliquerScenario(sc.id)}
        >
          {sc.label}
        </button>
      {/each}
    </div>

    <div class="sim-grid">
      <div class="field">
        <label for="sim-prix">Prix de la création (€&nbsp;TTC)</label>
        <div class="field-pair">
          <input
            id="sim-prix-range"
            type="range"
            min="20"
            max="2000"
            step="5"
            bind:value={prixOeuvre}
            aria-label="Curseur prix de la création"
          />
          <input
            id="sim-prix"
            type="number"
            min="15"
            max="5000"
            step="1"
            bind:value={prixOeuvre}
          />
        </div>
      </div>

      <div class="field">
        <label for="sim-ventes">Ventes par mois</label>
        <div class="field-pair">
          <input
            id="sim-ventes-range"
            type="range"
            min="1"
            max="40"
            step="1"
            bind:value={ventesMois}
            aria-label="Curseur ventes par mois"
          />
          <input
            id="sim-ventes"
            type="number"
            min="1"
            max="200"
            step="1"
            bind:value={ventesMois}
          />
        </div>
      </div>

      <div class="field">
        <label for="sim-comm">Commission plateforme (%)</label>
        <div class="field-pair">
          <input
            id="sim-comm-range"
            type="range"
            min="25"
            max="30"
            step="0.5"
            bind:value={commissionPct}
            aria-label="Curseur commission plateforme"
          />
          <input
            id="sim-comm"
            type="number"
            min="25"
            max="30"
            step="0.5"
            bind:value={commissionPct}
          />
        </div>
      </div>
    </div>

    <div class="sim-toggles">
      <div class="radio-group" role="radiogroup" aria-label="Statut du créateur">
        <label class="touch-label">
          <input type="radio" name="statut-sim" value="artiste-auteur" bind:group={statut} />
          Artiste-auteur (diffuseur 1,1&nbsp;%)
        </label>
        <label class="touch-label">
          <input type="radio" name="statut-sim" value="artisan-art" bind:group={statut} />
          Artisan d’art (hors 1,1&nbsp;%)
        </label>
      </div>

      <div class="check-group">
        <label class="touch-label">
          <input type="checkbox" bind:checked={avecEcho} />
          Avec un Écho (curateur)
        </label>
        <label class="touch-label">
          <input type="checkbox" bind:checked={avecEclaireur} />
          Avec un Éclaireur (passeur)
        </label>
      </div>
    </div>
  </div>

  <div class="sim-results" aria-live="polite" aria-atomic="true">
    <div class="kpi-grid">
      <div class="kpi kpi--creator">
        <span class="kpi-label">Revenu créateur / vente</span>
        <strong class="kpi-value">{formatEuro(resultat.unitaire.revenuCreateur)}</strong>
        <span class="kpi-sub">
          {formatPourcent(resultat.unitaire.tauxRevenuCreateur, 0)} du prix · invariant
          {#if resultat.unitaire.revenuCreateur === sansInterm.unitaire.revenuCreateur}✓{/if}
        </span>
      </div>

      <div class="kpi">
        <span class="kpi-label">Revenu créateur / mois</span>
        <strong class="kpi-value">{formatEuro(resultat.mensuel.revenuCreateurNet)}</strong>
        <span class="kpi-sub">
          CA brut&nbsp;: {formatEuro(resultat.mensuel.chiffreAffairesBrut)}
        </span>
      </div>

      <div class="kpi">
        <span class="kpi-label">Part intermédiaires / vente</span>
        <strong class="kpi-value">{formatEuro(resultat.unitaire.totalIntermediaires)}</strong>
        <span class="kpi-sub">
          <span class="nowrap">Écho&nbsp;{formatEuro(resultat.unitaire.partEcho)}</span>
          ·
          <span class="nowrap">Écl.&nbsp;{formatEuro(resultat.unitaire.partEclaireur)}</span>
        </span>
      </div>

      <div class="kpi">
        <span class="kpi-label">Marge plateforme Orée / vente</span>
        <strong class="kpi-value">{formatEuro(resultat.unitaire.margePlateforme)}</strong>
        <span class="kpi-sub">
          Hors interm.&nbsp;: {formatEuro(resultat.unitaire.margePlateformeSansIntermediaires)}
        </span>
      </div>
    </div>

    <div class="stack-bar" role="img" aria-label="Répartition visuelle du prix de vente">
      <div
        class="seg seg--creator"
        style={`width:${partCreateurPct.toFixed(1)}%`}
        title={`Créateur : ${formatEuro(resultat.unitaire.revenuCreateur)}`}
      ></div>
      <div
        class="seg seg--costs"
        style={`width:${partStripeTvaPct.toFixed(1)}%`}
        title={`TVA, Stripe et diffuseur : ${formatEuro(
          resultat.unitaire.tvaSurCommission +
            resultat.unitaire.fraisStripe +
            resultat.unitaire.contributionDiffuseur,
        )}`}
      ></div>
      {#if partIntermPct > 0}
        <div
          class="seg seg--interm"
          style={`width:${partIntermPct.toFixed(1)}%`}
          title={`Écho & Éclaireur : ${formatEuro(resultat.unitaire.totalIntermediaires)}`}
        ></div>
      {/if}
      <div
        class="seg seg--oree"
        style={`width:${partOreePct.toFixed(1)}%`}
        title={`Marge Orée : ${formatEuro(resultat.unitaire.margePlateforme)}`}
      ></div>
    </div>

    <ul class="bar-legend">
      <li><span class="dot dot--creator"></span> Créateur ({formatPourcent(partCreateurPct / 100, 1)})</li>
      <li><span class="dot dot--costs"></span> TVA / Stripe / Urssaf</li>
      <li><span class="dot dot--interm"></span> Écho &amp; Éclaireur (plafond 50&nbsp;% HT)</li>
      <li><span class="dot dot--oree"></span> Marge nette Orée</li>
    </ul>

    {#if resultat.unitaire.margePlateforme < 8}
      <p class="sim-alert">
        <strong>Point d’attention&nbsp;:</strong> sur un petit panier avec double intermédiaire, la
        marge plateforme descend sous 8&nbsp;€. Le Blueprint (§3) prévoit un prix plancher pour
        activer le cumul Écho&nbsp;+&nbsp;Éclaireur.
      </p>
    {/if}
  </div>

  <details class="approfondir" style="margin-top: var(--space-5); margin-bottom: var(--space-4);">
    <summary>
      <span>Inspecter les formules et hypothèses exactes ({HYPOTHESES_V021.version})</span>
    </summary>
    <div class="approfondir-body">
      <p style="margin-bottom:0.5rem;">
        Toutes les règles de calcul vivent dans <code>src/models/remuneration.ts</code> (zéro
        dépendance UI) et sont vérifiées par tests unitaires Vitest.
      </p>
      <ul style="margin:0; padding-left:1.25rem;">
        {#each resultat.formules as f}
          <li>{f}</li>
        {/each}
      </ul>
      <p style="margin-top:0.75rem; font-size:0.84rem; color:var(--fg-muted);">
        Note de transparence&nbsp;: ces calculs appliquent littéralement les formules publiées au
        Blueprint&nbsp;§3 (commission HT = TTC ÷ 1,20, Stripe = 1,5&nbsp;% + 0,25&nbsp;€,
        diffuseur = 1,1&nbsp;% du brut). Avant cotisations sociales et impôts propres du créateur.
      </p>
    </div>
  </details>

  <div class="fallback-table-wrap">
    <p class="fallback-caption">
      Tableau de référence pré-calculé (accessible sans JavaScript et imprimé en PDF/EPUB)&nbsp;:
    </p>
    <table>
      <thead>
        <tr>
          <th>Scénario type</th>
          <th>Prix TTC</th>
          <th>Revenu créateur</th>
          <th>Marge Orée (seule / double interm.)</th>
        </tr>
      </thead>
      <tbody>
        {#each SCENARIOS_PRINT as sc}
          {@const base = simulerRevenuArtisan({ ...sc.parametres, avecEcho: false, avecEclaireur: false })}
          {@const dbl = simulerRevenuArtisan({ ...sc.parametres, avecEcho: true, avecEclaireur: true })}
          <tr>
            <td><strong>{sc.label}</strong></td>
            <td>{formatEuro(base.unitaire.prixBrut)}</td>
            <td><strong>{formatEuro(base.unitaire.revenuCreateur)}</strong></td>
            <td>{formatEuro(base.unitaire.margePlateforme)} / {formatEuro(dbl.unitaire.margePlateforme)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  .sim-presets {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-4);
  }

  .preset-btn {
    min-height: 44px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-surface-alt);
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }

  .preset-btn:hover {
    border-color: var(--accent-action);
    background: var(--color-terracotta-light);
  }

  .preset-btn--active {
    background: var(--color-canopy);
    border-color: var(--color-canopy);
    color: var(--color-linen);
  }

  :root[data-theme="sombre"] .preset-btn--active {
    background: var(--color-linen);
    border-color: var(--color-linen);
    color: var(--color-canopy);
  }

  .sim-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr));
    gap: var(--space-4);
    margin-bottom: var(--space-4);
  }

  .field label {
    display: block;
    font-size: 0.88rem;
    font-weight: 600;
    margin-bottom: 0.35rem;
    color: var(--fg-heading);
  }

  .field-pair {
    display: grid;
    grid-template-columns: 1fr 4.75rem;
    gap: var(--space-2);
    align-items: center;
  }

  .field-pair input[type="range"] {
    width: 100%;
    min-height: 44px;
    accent-color: var(--accent-action);
    cursor: pointer;
  }

  .field-pair input[type="number"] {
    width: 100%;
    min-height: 44px;
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--bg-page);
    font-family: var(--font-mono);
    font-size: 0.88rem;
  }

  .sim-toggles {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3) var(--space-6);
    padding: var(--space-3) var(--space-4);
    background: var(--bg-surface-alt);
    border-radius: var(--radius-md);
    margin-bottom: var(--space-5);
  }

  .radio-group,
  .check-group {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
  }

  .touch-label {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 44px;
    font-size: 0.88rem;
    cursor: pointer;
  }

  .touch-label input {
    width: 1.15rem;
    height: 1.15rem;
    accent-color: var(--accent-action);
  }

  .kpi-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
  }

  @media (min-width: 32rem) {
    .kpi-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .kpi {
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-surface-alt);
    hyphens: none;
  }

  .kpi--creator {
    border-color: var(--accent-action);
    background: var(--color-terracotta-light);
  }

  .kpi-label {
    display: block;
    font-size: 0.8rem;
    color: var(--fg-muted);
    margin-bottom: 0.25rem;
  }

  .kpi-value {
    display: block;
    font-family: var(--font-display);
    font-size: 1.44rem;
    font-weight: 600;
    color: var(--fg-heading);
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }

  .kpi-sub {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.74rem;
    color: var(--fg-muted);
    margin-top: 0.3rem;
    line-height: 1.45;
  }

  .nowrap {
    white-space: nowrap;
  }

  .fallback-caption {
    font-size: 0.84rem;
    color: var(--fg-muted);
    margin-bottom: 0.45rem;
  }

  .stack-bar {
    display: flex;
    height: 1.35rem;
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--border-subtle);
    margin-bottom: var(--space-2);
  }

  .seg--creator { background: var(--seg-creator); }
  .seg--costs { background: var(--seg-costs); }
  .seg--interm { background: var(--seg-interm); }
  .seg--oree { background: var(--seg-oree); }

  .bar-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
    list-style: none;
    padding: 0;
    margin: 0;
    font-size: 0.8rem;
    color: var(--fg-muted);
  }

  .bar-legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .dot {
    width: 0.72rem;
    height: 0.72rem;
    border-radius: 2px;
    display: inline-block;
    flex-shrink: 0;
  }

  .dot--creator { background: var(--seg-creator); }
  .dot--costs { background: var(--seg-costs); }
  .dot--interm { background: var(--seg-interm); }
  .dot--oree { background: var(--seg-oree); }

  .sim-alert {
    margin: var(--space-4) 0 0;
    padding: var(--space-3) var(--space-4);
    border-left: 3px solid var(--color-dawn);
    background: var(--bg-surface);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    font-size: 0.88rem;
  }
</style>
