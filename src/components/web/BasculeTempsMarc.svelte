<script lang="ts">
  import { OISEAU_DEFAUT_V023, formatEuro, simulerOiseau } from "../../models/simulations";

  const r = simulerOiseau(OISEAU_DEFAUT_V023);
  let mode = $state<"thomas" | "seul">("thomas");

  const totalActuel = $derived(mode === "thomas" ? r.disponibleCreateur : r.disponibleSiPhotosSeul);
  const horaireActuel = $derived(
    mode === "thomas" ? r.disponibleCreateurParHeure : r.disponibleParHeureSiPhotosSeul,
  );
  const heuresActuelles = $derived(
    mode === "thomas" ? OISEAU_DEFAUT_V023.heuresCreation : r.heuresSiPhotosSeul,
  );
</script>

<section class="widget-card" id="bascule-temps-marc" aria-labelledby="bascule-title">
  <p class="widget-kicker">Bascule comparative · Revenu total vs taux horaire</p>
  <h3 class="widget-title" id="bascule-title">Trois heures rendues à Marc</h3>
  <p class="widget-subtitle">
    Les deux barres évoluent en sens inverse : confier les photos réduit le disponible total mais
    augmente le disponible par heure de Marc.
  </p>

  <div class="toggle-group no-print" role="group" aria-label="Choisir qui prend les photos">
    <button
      type="button"
      class="preset-btn"
      class:active={mode === "thomas"}
      aria-pressed={mode === "thomas"}
      onclick={() => (mode = "thomas")}
    >
      Photos de Thomas (4&nbsp;h · 60&nbsp;€)
    </button>
    <button
      type="button"
      class="preset-btn"
      class:active={mode === "seul"}
      aria-pressed={mode === "seul"}
      onclick={() => (mode = "seul")}
    >
      Photos de Marc (7&nbsp;h · 0&nbsp;€)
    </button>
  </div>

  <div class="bars" aria-live="polite">
    <div class="bar-row">
      <div class="bar-head">
        <span>Disponible total (avant autres charges)</span>
        <strong>{formatEuro(totalActuel)}</strong>
      </div>
      <div class="track">
        <div class="fill fill--total" style={`width:${(totalActuel / 200) * 100}%`}></div>
      </div>
    </div>

    <div class="bar-row">
      <div class="bar-head">
        <span>Disponible par heure de Marc ({heuresActuelles}&nbsp;h)</span>
        <strong>{formatEuro(horaireActuel)}/h</strong>
      </div>
      <div class="track">
        <div class="fill fill--hourly" style={`width:${(horaireActuel / 40) * 100}%`}></div>
      </div>
    </div>

    <div class="bar-row">
      <div class="bar-head">
        <span>Heures libérées pour créer ou vivre</span>
        <strong>{mode === "thomas" ? "3 h gagnées" : "0 h gagnée"}</strong>
      </div>
      <div class="track">
        <div class="fill fill--time" style={`width:${mode === "thomas" ? 100 : 0}%`}></div>
      </div>
    </div>
  </div>

  <div class="fallback-table-wrap">
    <table>
      <thead>
        <tr>
          <th>À prix identique (300&nbsp;€)</th>
          <th>Disponible total</th>
          <th>Temps</th>
          <th>Par heure</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Photos de Marc</strong></td>
          <td>{formatEuro(r.disponibleSiPhotosSeul)}</td>
          <td>{r.heuresSiPhotosSeul}&nbsp;h</td>
          <td>{formatEuro(r.disponibleParHeureSiPhotosSeul)}</td>
        </tr>
        <tr>
          <td><strong>Photos de Thomas</strong></td>
          <td>{formatEuro(r.disponibleCreateur)}</td>
          <td>{OISEAU_DEFAUT_V023.heuresCreation}&nbsp;h</td>
          <td>{formatEuro(r.disponibleCreateurParHeure)}</td>
        </tr>
      </tbody>
    </table>
  </div>
</section>

<style>
  .toggle-group { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-5); }
  .preset-btn {
    min-height: 44px; padding: 0 var(--space-4); border: 1px solid var(--border-strong);
    border-radius: var(--radius-md); background: var(--bg-surface-alt); font-size: 0.88rem; font-weight: 600; cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
  }
  .preset-btn.active { background: var(--color-canopy); border-color: var(--color-canopy); color: var(--color-linen); }
  :root[data-theme="sombre"] .preset-btn.active { background: var(--color-linen); border-color: var(--color-linen); color: var(--color-canopy); }
  .bars { display: grid; gap: var(--space-4); margin-bottom: var(--space-4); }
  .bar-head { display: flex; justify-content: space-between; gap: var(--space-3); font-size: 0.9rem; margin-bottom: 0.3rem; }
  .bar-head strong { font-family: var(--font-mono); color: var(--fg-heading); font-variant-numeric: tabular-nums; }
  .track { height: 1rem; background: var(--border-subtle); border-radius: 999px; overflow: hidden; }
  .fill { height: 100%; border-radius: 999px; transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1); }
  .fill--total { background: var(--seg-creator); }
  .fill--hourly { background: var(--accent-moss); }
  .fill--time { background: var(--seg-costs); }
</style>
