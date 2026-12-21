<script lang="ts">
  import {
    ATELIER_COUT_5530_V023,
    ATELIER_DEFAUT_V023,
    formatEuro,
    simulerAtelier,
  } from "../../models/simulations";

  interface Props {
    coutHoraireInitial?: number;
  }

  let { coutHoraireInitial = ATELIER_DEFAUT_V023.coutHoraire }: Props = $props();

  let prixGroupeHt = $state(ATELIER_DEFAUT_V023.prixGroupeHt);
  let coutHoraire = $state(coutHoraireInitial);
  let acompte = $state(ATELIER_DEFAUT_V023.acompte);

  const resultat = $derived(
    simulerAtelier({
      ...ATELIER_DEFAUT_V023,
      prixGroupeHt,
      coutHoraire,
      acompte,
    }),
  );

  const r45 = simulerAtelier(ATELIER_DEFAUT_V023);
  const r5530 = simulerAtelier(ATELIER_COUT_5530_V023);
</script>

<section class="widget-card" id="simulateur-atelier" aria-labelledby="sim-atelier-title">
  <p class="widget-kicker">Simulation fictive v0.23 · Modèle TS pur · Trésorerie &amp; coût horaire</p>
  <h3 class="widget-title" id="sim-atelier-title">
    Atelier de douze personnes : coût horaire et creux de trésorerie
  </h3>
  <p class="widget-subtitle">
    Faites varier le coût horaire retenu (45&nbsp;€/h ou l’arrondi historique de 55,30&nbsp;€/h)
    et l’acompte reçu pour observer le solde et le prix d’équilibre hors taxes.
  </p>

  <div class="sim-controls no-print">
    <div class="sim-presets" role="group" aria-label="Coûts horaires de référence">
      <button
        type="button"
        class="preset-btn"
        class:preset-btn--active={Math.abs(coutHoraire - 45) < 0.05}
        aria-pressed={Math.abs(coutHoraire - 45) < 0.05}
        onclick={() => { prixGroupeHt = 1250; coutHoraire = 45; acompte = 625; }}
      >
        45,00 €/h (scénario initial)
      </button>
      <button
        type="button"
        class="preset-btn"
        class:preset-btn--active={Math.abs(coutHoraire - 55.3) < 0.05}
        aria-pressed={Math.abs(coutHoraire - 55.3) < 0.05}
        onclick={() => { prixGroupeHt = 1250; coutHoraire = 55.3; acompte = 625; }}
      >
        55,30 €/h (poste de référence)
      </button>
      <button
        type="button"
        class="preset-btn"
        onclick={() => { prixGroupeHt = 1311.53; coutHoraire = 55.3; acompte = 625; }}
      >
        Prix d’équilibre (1 311,53 € HT)
      </button>
    </div>

    <div class="sim-grid">
      <div class="field">
        <label for="sa-prix">Prix du groupe (€ HT)</label>
        <div class="field-pair">
          <input id="sa-prix-range" type="range" min="800" max="2000" step="10" bind:value={prixGroupeHt} aria-label="Curseur prix du groupe HT" />
          <input id="sa-prix" type="number" min="400" max="5000" step="5" bind:value={prixGroupeHt} />
        </div>
      </div>

      <div class="field">
        <label for="sa-cout">Coût horaire (€/h)</label>
        <div class="field-pair">
          <input id="sa-cout-range" type="range" min="30" max="75" step="0.1" bind:value={coutHoraire} aria-label="Curseur coût horaire" />
          <input id="sa-cout" type="number" min="20" max="120" step="0.1" bind:value={coutHoraire} />
        </div>
      </div>

      <div class="field">
        <label for="sa-acompte">Acompte versé (€)</label>
        <div class="field-pair">
          <input id="sa-acompte-range" type="range" min="0" max="1250" step="25" bind:value={acompte} aria-label="Curseur acompte" />
          <input id="sa-acompte" type="number" min="0" max="3000" step="25" bind:value={acompte} />
        </div>
      </div>
    </div>
  </div>

  <div class="kpi-grid" aria-live="polite" aria-atomic="true">
    <div class="kpi" class:kpi--creator={resultat.disponible >= 0}>
      <span class="kpi-label">Disponible (autres coûts &amp; aléas)</span>
      <strong class="kpi-value" class:is-neg={resultat.disponible < 0}>
        {formatEuro(resultat.disponible)}
      </strong>
      <span class="kpi-sub">Total coûts&nbsp;: {formatEuro(resultat.totalCouts)} ({resultat.heuresTotales}&nbsp;h)</span>
    </div>

    <div class="kpi">
      <span class="kpi-label">Avance maximale (hors TVA)</span>
      <strong class="kpi-value">{formatEuro(resultat.avanceMaximale)}</strong>
      <span class="kpi-sub">Si tout est payé avant le solde</span>
    </div>

    <div class="kpi">
      <span class="kpi-label">Prix d’équilibre HT (15&nbsp;% lieu maintenu)</span>
      <strong class="kpi-value">{formatEuro(resultat.prixEquilibreHt)}</strong>
      <span class="kpi-sub">Part lieu&nbsp;: {formatEuro(resultat.partLieu)}</span>
    </div>

    <div class="kpi">
      <span class="kpi-label">Conception + coordination</span>
      <strong class="kpi-value">{formatEuro(resultat.coutConception + resultat.coutCoordination)}</strong>
      <span class="kpi-sub">Dont {formatEuro(resultat.coutConception)} dus même sans vente</span>
    </div>
  </div>

  <div class="fallback-table-wrap">
    <p class="fallback-caption">Repères comparés à 1&nbsp;250&nbsp;€ HT (sans JS et PDF)&nbsp;:</p>
    <table>
      <thead>
        <tr>
          <th>Hypothèse</th>
          <th>Total des coûts</th>
          <th>Disponible / déficit</th>
          <th>Prix d’équilibre HT</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>16&nbsp;h à 45,00&nbsp;€/h</strong></td>
          <td>{formatEuro(r45.totalCouts)}</td>
          <td><strong>{formatEuro(r45.disponible)}</strong></td>
          <td>{formatEuro(r45.prixEquilibreHt)}</td>
        </tr>
        <tr>
          <td><strong>16&nbsp;h à 55,30&nbsp;€/h</strong></td>
          <td>{formatEuro(r5530.totalCouts)}</td>
          <td><strong>{formatEuro(r5530.disponible)}</strong></td>
          <td>{formatEuro(r5530.prixEquilibreHt)}</td>
        </tr>
      </tbody>
    </table>
  </div>
</section>

<style>
  .sim-presets { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-4); }
  .preset-btn {
    min-height: 44px; padding: 0 var(--space-3); border: 1px solid var(--border-strong);
    border-radius: var(--radius-md); background: var(--bg-surface-alt); font-size: 0.85rem; font-weight: 600; cursor: pointer;
  }
  .preset-btn:hover { border-color: var(--accent-action); background: var(--color-terracotta-light); }
  .preset-btn--active { background: var(--color-canopy); border-color: var(--color-canopy); color: var(--color-linen); }
  :root[data-theme="sombre"] .preset-btn--active { background: var(--color-linen); border-color: var(--color-linen); color: var(--color-canopy); }
  .sim-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr)); gap: var(--space-4); margin-bottom: var(--space-4); }
  .field label { display: block; font-size: 0.88rem; font-weight: 600; margin-bottom: 0.35rem; color: var(--fg-heading); }
  .field-pair { display: grid; grid-template-columns: 1fr 5rem; gap: var(--space-2); align-items: center; }
  .field-pair input[type="range"] { width: 100%; min-height: 44px; accent-color: var(--accent-action); cursor: pointer; }
  .field-pair input[type="number"] {
    width: 100%; min-height: 44px; padding: 0.35rem 0.5rem; border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm); background: var(--bg-page); font-family: var(--font-mono); font-size: 0.88rem;
  }
  .kpi-grid { display: grid; grid-template-columns: 1fr; gap: var(--space-3); margin-bottom: var(--space-4); }
  @media (min-width: 32rem) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .kpi { padding: var(--space-3) var(--space-4); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-surface-alt); }
  .kpi--creator { border-color: var(--accent-action); background: var(--color-terracotta-light); }
  .kpi-label { display: block; font-size: 0.8rem; color: var(--fg-muted); margin-bottom: 0.25rem; }
  .kpi-value { display: block; font-family: var(--font-display); font-size: 1.42rem; font-weight: 600; color: var(--fg-heading); line-height: 1.2; font-variant-numeric: tabular-nums; }
  .kpi-value.is-neg { color: var(--accent-burgundy); }
  .kpi-sub { display: block; font-family: var(--font-mono); font-size: 0.74rem; color: var(--fg-muted); margin-top: 0.3rem; line-height: 1.45; }
  .fallback-caption { font-size: 0.84rem; color: var(--fg-muted); margin-bottom: 0.45rem; }
</style>
