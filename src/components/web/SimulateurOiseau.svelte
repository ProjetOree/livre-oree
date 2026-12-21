<script lang="ts">
  import { Tween, prefersReducedMotion } from "svelte/motion";
  import { cubicOut } from "svelte/easing";
  import {
    OISEAU_DEFAUT_V023,
    SCENARIOS_OISEAU_V023,
    formatEuro,
    formatPourcent,
    simulerOiseau,
    type ModePlafondEcho,
  } from "../../models/simulations";

  interface Props {
    prixInitial?: number;
    tauxCommissionInitial?: number;
  }

  let {
    prixInitial = OISEAU_DEFAUT_V023.prixVente,
    tauxCommissionInitial = 20,
  }: Props = $props();

  const init = simulerOiseau({
    ...OISEAU_DEFAUT_V023,
    prixVente: prixInitial,
    tauxCommission: tauxCommissionInitial / 100,
  });

  let prixVente = $state(prixInitial);
  let commissionPct = $state(tauxCommissionInitial);
  let fraisPhotos = $state(OISEAU_DEFAUT_V023.fraisPhotos);
  let fraisMatieres = $state(OISEAU_DEFAUT_V023.fraisMatieres);
  let modeEcho = $state<ModePlafondEcho>(OISEAU_DEFAUT_V023.modeEcho);
  let partEchoFixe = $state(OISEAU_DEFAUT_V023.partEchoFixe);

  const resultat = $derived(
    simulerOiseau({
      ...OISEAU_DEFAUT_V023,
      prixVente,
      tauxCommission: commissionPct / 100,
      fraisPhotos,
      fraisMatieres,
      modeEcho,
      partEchoFixe,
    }),
  );

  const opts = () => ({
    duration: prefersReducedMotion.current ? 0 : 260,
    easing: cubicOut,
  });
  const tCreateur = new Tween(init.disponibleCreateur, opts());
  const tSeul = new Tween(init.disponibleSiPhotosSeul, opts());
  const tEcho = new Tween(init.partEcho, opts());
  const tOree = new Tween(init.disponibleOree, opts());

  $effect(() => {
    void tCreateur.set(resultat.disponibleCreateur, opts());
    void tSeul.set(resultat.disponibleSiPhotosSeul, opts());
    void tEcho.set(resultat.partEcho, opts());
    void tOree.set(resultat.disponibleOree, opts());
  });

  const partCreateurPct = $derived(
    Math.max(0, (resultat.disponibleCreateur / resultat.prixVente) * 100),
  );
  const partFraisDirectsPct = $derived(
    Math.max(0, (resultat.fraisDirectsCreateur / resultat.prixVente) * 100),
  );
  const partCoutsOreePct = $derived(
    Math.max(
      0,
      ((resultat.tvaSurCommission + resultat.fraisPaiement + resultat.coutCoordination) /
        resultat.prixVente) *
        100,
    ),
  );
  const partEchoPct = $derived(Math.max(0, (resultat.partEcho / resultat.prixVente) * 100));
  const partOreePct = $derived(Math.max(0, (resultat.disponibleOree / resultat.prixVente) * 100));

  function appliquerPreset(id: string) {
    const sc = SCENARIOS_OISEAU_V023.find((s) => s.id === id);
    if (!sc) return;
    prixVente = sc.parametres.prixVente;
    commissionPct = Math.round(sc.parametres.tauxCommission * 100);
    fraisPhotos = sc.parametres.fraisPhotos;
    fraisMatieres = sc.parametres.fraisMatieres;
    modeEcho = sc.parametres.modeEcho;
    partEchoFixe = sc.parametres.partEchoFixe;
  }

  function estPresetActif(id: string): boolean {
    const sc = SCENARIOS_OISEAU_V023.find((s) => s.id === id);
    if (!sc) return false;
    return (
      prixVente === sc.parametres.prixVente &&
      Math.abs(commissionPct - sc.parametres.tauxCommission * 100) < 0.01 &&
      fraisPhotos === sc.parametres.fraisPhotos &&
      fraisMatieres === sc.parametres.fraisMatieres &&
      modeEcho === sc.parametres.modeEcho
    );
  }
</script>

<section class="widget-card" id="simulateur-oiseau" aria-labelledby="sim-oiseau-title">
  <p class="widget-kicker">Simulation fictive v0.23 · Modèle TS pur · Aucun taux imposé</p>
  <h3 class="widget-title" id="sim-oiseau-title">
    Explorer l’oiseau vendu (commission 20–30&nbsp;% &amp; temps de Marc)
  </h3>
  <p class="widget-subtitle">
    Ajustez le prix, la commission envisagée (20 à 30&nbsp;%) et l’hypothèse d’Écho. Les deux
    colonnes suivent la même vente : aucun euro n’est compté deux fois.
  </p>

  <div class="sim-controls no-print">
    <div class="sim-presets" role="group" aria-label="Hypothèses d’attribution Écho">
      {#each SCENARIOS_OISEAU_V023 as sc}
        {@const actif = estPresetActif(sc.id)}
        <button
          type="button"
          class="preset-btn"
          class:preset-btn--active={actif}
          aria-pressed={actif}
          onclick={() => appliquerPreset(sc.id)}
        >
          {sc.label}
        </button>
      {/each}
    </div>

    <div class="sim-grid">
      <div class="field">
        <label for="so-prix">Prix de l’oiseau (€ hors port)</label>
        <div class="field-pair">
          <input id="so-prix-range" type="range" min="60" max="1000" step="10" bind:value={prixVente} aria-label="Curseur prix de l’oiseau" />
          <input id="so-prix" type="number" min="20" max="5000" step="5" bind:value={prixVente} />
        </div>
      </div>

      <div class="field">
        <label for="so-comm">Commission simulée (%)</label>
        <div class="field-pair">
          <input id="so-comm-range" type="range" min="20" max="30" step="1" bind:value={commissionPct} aria-label="Curseur commission simulée" />
          <input id="so-comm" type="number" min="20" max="30" step="0.5" bind:value={commissionPct} />
        </div>
      </div>

      <div class="field">
        <label for="so-photos">Photos de Thomas (€)</label>
        <div class="field-pair">
          <input id="so-photos-range" type="range" min="0" max="200" step="5" bind:value={fraisPhotos} aria-label="Curseur frais photos" />
          <input id="so-photos" type="number" min="0" max="1000" step="5" bind:value={fraisPhotos} />
        </div>
      </div>
    </div>
  </div>

  <div class="sim-results" aria-live="polite" aria-atomic="true">
    <div class="kpi-grid">
      <div class="kpi kpi--creator">
        <span class="kpi-label">Disponible créateur (4&nbsp;h avec Thomas)</span>
        <strong class="kpi-value">{formatEuro(tCreateur.current)}</strong>
        <span class="kpi-sub">
          {formatEuro(resultat.disponibleCreateurParHeure)}/h avant autres charges
        </span>
      </div>

      <div class="kpi">
        <span class="kpi-label">Si photos faites seul ({resultat.heuresSiPhotosSeul}&nbsp;h)</span>
        <strong class="kpi-value">{formatEuro(tSeul.current)}</strong>
        <span class="kpi-sub">
          {formatEuro(resultat.disponibleParHeureSiPhotosSeul)}/h · +3&nbsp;h mobilisées
        </span>
      </div>

      <div class="kpi">
        <span class="kpi-label">Part d’Écho retenue</span>
        <strong class="kpi-value">{formatEuro(tEcho.current)}</strong>
        <span class="kpi-sub">
          Avant Écho&nbsp;: {formatEuro(resultat.disponibleOreeAvantEcho)} (HT {formatEuro(resultat.commissionHt)})
        </span>
      </div>

      <div class="kpi" class:kpi--alert={resultat.disponibleOree < 0}>
        <span class="kpi-label">Disponible Orée (avant autres coûts)</span>
        <strong class="kpi-value" class:is-neg={resultat.disponibleOree < 0}>
          {formatEuro(tOree.current)}
        </strong>
        <span class="kpi-sub">
          TVA {formatEuro(resultat.tvaSurCommission)} · paiement {formatEuro(resultat.fraisPaiement)} · coord. {formatEuro(resultat.coutCoordination)}
        </span>
      </div>
    </div>

    <div class="stack-bar" role="img" aria-label="Répartition visuelle du prix de l’oiseau">
      <div class="seg seg--creator" style={`width:${partCreateurPct.toFixed(1)}%`} title={`Créateur : ${formatEuro(resultat.disponibleCreateur)}`}></div>
      <div class="seg seg--direct" style={`width:${partFraisDirectsPct.toFixed(1)}%`} title={`Photos & matières : ${formatEuro(resultat.fraisDirectsCreateur)}`}></div>
      <div class="seg seg--costs" style={`width:${partCoutsOreePct.toFixed(1)}%`} title={`TVA, paiement & coordination`}></div>
      <div class="seg seg--interm" style={`width:${partEchoPct.toFixed(1)}%`} title={`Part d’Écho : ${formatEuro(resultat.partEcho)}`}></div>
      <div class="seg seg--oree" style={`width:${partOreePct.toFixed(1)}%`} title={`Disponible Orée : ${formatEuro(resultat.disponibleOree)}`}></div>
    </div>

    <ul class="bar-legend">
      <li><span class="dot dot--creator"></span> Créateur ({formatPourcent(partCreateurPct / 100, 1)})</li>
      <li><span class="dot dot--direct"></span> Photos &amp; matières</li>
      <li><span class="dot dot--costs"></span> TVA / paiement / coord.</li>
      <li><span class="dot dot--interm"></span> Part d’Écho</li>
      <li><span class="dot dot--oree"></span> Disponible Orée</li>
    </ul>

    {#if resultat.disponibleOree < 0}
      <p class="sim-alert">
        <strong>Déficit dès cette étape&nbsp;:</strong> la commission hors taxes ne suffit plus à
        couvrir le paiement, la coordination et la part d’Écho retenue ({formatEuro(resultat.disponibleOree)}).
      </p>
    {/if}
  </div>

  <details class="approfondir" style="margin-top:var(--space-5); margin-bottom:var(--space-4);">
    <summary><span>Voir le détail des formules (src/models/simulations.ts)</span></summary>
    <div class="approfondir-body">
      <ul style="margin:0; padding-left:1.25rem;">
        {#each resultat.formules as f}
          <li>{f}</li>
        {/each}
      </ul>
    </div>
  </details>

  <div class="fallback-table-wrap">
    <p class="fallback-caption">
      Comparaison de référence à 300&nbsp;€ et commission de 20&nbsp;% (accessible sans JS et PDF)&nbsp;:
    </p>
    <table>
      <thead>
        <tr>
          <th>Hypothèse</th>
          <th>Part d’Écho</th>
          <th>Disponible créateur</th>
          <th>Disponible Orée</th>
        </tr>
      </thead>
      <tbody>
        {#each SCENARIOS_OISEAU_V023 as sc}
          {@const r = simulerOiseau(sc.parametres)}
          <tr>
            <td><strong>{sc.label}</strong></td>
            <td>{formatEuro(r.partEcho)}</td>
            <td>{formatEuro(r.disponibleCreateur)}</td>
            <td><strong>{formatEuro(r.disponibleOree)}</strong></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  .sim-presets { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-4); }
  .preset-btn {
    min-height: 44px; padding: 0 var(--space-3); border: 1px solid var(--border-strong);
    border-radius: var(--radius-md); background: var(--bg-surface-alt); font-size: 0.85rem; font-weight: 600; cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
  }
  .preset-btn:hover { border-color: var(--accent-action); background: var(--color-terracotta-light); }
  .preset-btn--active { background: var(--color-canopy); border-color: var(--color-canopy); color: var(--color-linen); }
  :root[data-theme="sombre"] .preset-btn--active { background: var(--color-linen); border-color: var(--color-linen); color: var(--color-canopy); }
  .sim-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr)); gap: var(--space-4); margin-bottom: var(--space-4); }
  .field label { display: block; font-size: 0.88rem; font-weight: 600; margin-bottom: 0.35rem; color: var(--fg-heading); }
  .field-pair { display: grid; grid-template-columns: 1fr 4.75rem; gap: var(--space-2); align-items: center; }
  .field-pair input[type="range"] { width: 100%; min-height: 44px; accent-color: var(--accent-action); cursor: pointer; }
  .field-pair input[type="number"] {
    width: 100%; min-height: 44px; padding: 0.35rem 0.5rem; border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm); background: var(--bg-page); font-family: var(--font-mono); font-size: 0.88rem;
  }
  .kpi-grid { display: grid; grid-template-columns: 1fr; gap: var(--space-3); margin-bottom: var(--space-4); }
  @media (min-width: 32rem) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .kpi {
    padding: var(--space-3) var(--space-4); border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md); background: var(--bg-surface-alt);
    transition: border-color 200ms ease, background 200ms ease;
  }
  .kpi--creator { border-color: var(--accent-action); background: var(--color-terracotta-light); }
  .kpi--alert { border-color: var(--accent-burgundy); }
  .kpi-label { display: block; font-size: 0.8rem; color: var(--fg-muted); margin-bottom: 0.25rem; }
  .kpi-value { display: block; font-family: var(--font-display); font-size: 1.42rem; font-weight: 600; color: var(--fg-heading); line-height: 1.2; font-variant-numeric: tabular-nums; }
  .kpi-value.is-neg { color: var(--accent-burgundy); }
  .kpi-sub { display: block; font-family: var(--font-mono); font-size: 0.74rem; color: var(--fg-muted); margin-top: 0.3rem; line-height: 1.45; }
  .fallback-caption { font-size: 0.84rem; color: var(--fg-muted); margin-bottom: 0.45rem; }
  .stack-bar { display: flex; height: 1.35rem; border-radius: var(--radius-sm); overflow: hidden; background: var(--border-subtle); margin-bottom: var(--space-2); }
  .seg { transition: width 260ms cubic-bezier(0.22, 1, 0.36, 1); }
  .seg--creator { background: var(--seg-creator); }
  .seg--direct { background: #8c7a6b; }
  .seg--costs { background: var(--seg-costs); }
  .seg--interm { background: var(--seg-interm); }
  .seg--oree { background: var(--seg-oree); }
  .bar-legend { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; list-style: none; padding: 0; margin: 0; font-size: 0.8rem; color: var(--fg-muted); }
  .bar-legend li { display: inline-flex; align-items: center; gap: 0.35rem; }
  .dot { width: 0.72rem; height: 0.72rem; border-radius: 2px; display: inline-block; flex-shrink: 0; }
  .dot--creator { background: var(--seg-creator); }
  .dot--direct { background: #8c7a6b; }
  .dot--costs { background: var(--seg-costs); }
  .dot--interm { background: var(--seg-interm); }
  .dot--oree { background: var(--seg-oree); }
  .sim-alert {
    margin: var(--space-4) 0 0; padding: var(--space-3) var(--space-4);
    border-left: 3px solid var(--accent-burgundy); background: var(--bg-surface);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0; font-size: 0.88rem;
    animation: alert-in 180ms ease-out;
  }
  @keyframes alert-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
</style>
