<script lang="ts">
  import { OISEAU_DEFAUT_V023, formatEuro, simulerOiseau } from "../../models/simulations";

  const r = simulerOiseau(OISEAU_DEFAUT_V023);

  interface Etape {
    id: number;
    titre: string;
    montant: string;
    detail: string;
    couleur: string;
    pct: number;
  }

  const etapes: Etape[] = [
    {
      id: 1,
      titre: "Paiement de l’acheteuse",
      montant: formatEuro(r.prixVente),
      detail: "Le prix public payé pour l’oiseau (hors frais de port).",
      couleur: "var(--seg-creator)",
      pct: 100,
    },
    {
      id: 2,
      titre: "Commission TTC (20 % simulés)",
      montant: `−${formatEuro(r.commissionTtc)} → ${formatEuro(r.commissionTtc)}`,
      detail: "Un seul flux sort chez Marc et entre chez Orée : il n’est gagné qu’une fois.",
      couleur: "var(--seg-oree)",
      pct: 20,
    },
    {
      id: 3,
      titre: "TVA sur le service (20 % simulés)",
      montant: `−${formatEuro(r.tvaSurCommission)} → ${formatEuro(r.commissionHt)} HT`,
      detail: "Collectée sur la commission de service avant partage.",
      couleur: "var(--seg-costs)",
      pct: (r.commissionHt / r.prixVente) * 100,
    },
    {
      id: 4,
      titre: "Écho, paiement & coordination",
      montant: `−${formatEuro(r.partEcho + r.fraisPaiement + r.coutCoordination)}`,
      detail: `Léa (${formatEuro(r.partEcho)}) · paiement (${formatEuro(r.fraisPaiement)}) · 30 min coord. (${formatEuro(r.coutCoordination)}).`,
      couleur: "var(--seg-interm)",
      pct: ((r.partEcho + r.fraisPaiement + r.coutCoordination) / r.prixVente) * 100,
    },
    {
      id: 5,
      titre: "Solde disponible (avant autres coûts)",
      montant: `${formatEuro(r.disponibleCreateur)} Marc · ${formatEuro(r.disponibleOree)} Orée`,
      detail: "Marc a déjà déduit 100 € de photos/matières ; Orée doit couvrir ses autres frais communs.",
      couleur: "var(--accent-moss)",
      pct: (r.disponibleOree / r.prixVente) * 100,
    },
  ];

  let active = $state(1);
  const courante = $derived(etapes[active - 1]);
</script>

<section class="widget-card" id="trajet-commission" aria-labelledby="trajet-title">
  <p class="widget-kicker">Schéma pas-à-pas · Même vente, zéro double comptage</p>
  <h3 class="widget-title" id="trajet-title">Le trajet des 60&nbsp;€ de commission</h3>
  <p class="widget-subtitle">
    Suivez étape par étape le chemin du paiement initial de 300&nbsp;€ sans qu’aucun euro soit
    compté deux fois.
  </p>

  <div class="steps-nav no-print" role="group" aria-label="Étapes du trajet de la commission">
    {#each etapes as e}
      <button
        type="button"
        class="step-pill"
        class:active={active === e.id}
        class:done={e.id < active}
        aria-pressed={active === e.id}
        onclick={() => (active = e.id)}
      >
        {e.id}
      </button>
    {/each}
    <button type="button" class="btn btn-secondary btn-small" disabled={active <= 1} onclick={() => (active = Math.max(1, active - 1))}>
      ←
    </button>
    <button type="button" class="btn btn-small" disabled={active >= etapes.length} onclick={() => (active = Math.min(etapes.length, active + 1))}>
      Étape suivante →
    </button>
  </div>

  <!-- Barre de progression du flux -->
  <div class="flow-rail no-print" aria-hidden="true">
    <div class="flow-bar" style={`width:${(active / etapes.length) * 100}%`}></div>
  </div>

  {#key active}
    <div class="step-card no-print" style={`border-left-color:${courante.couleur}`} aria-live="polite">
      <div class="step-card-head">
        <span class="step-idx">Étape {courante.id} / {etapes.length}</span>
        <strong class="step-amount">{courante.montant}</strong>
      </div>
      <p class="step-heading">{courante.titre}</p>
      <p class="step-detail">{courante.detail}</p>
      <div class="step-meter">
        <div class="step-meter-fill" style={`width:${Math.max(4, courante.pct).toFixed(1)}%; background:${courante.couleur}`}></div>
      </div>
    </div>
  {/key}

  <div class="fallback-table-wrap">
    <ol class="trajet-list">
      {#each etapes as e}
        <li class:current={e.id === active}>
          <strong>{e.titre}</strong>&nbsp;: <span>{e.montant}</span><br />
          <small>{e.detail}</small>
        </li>
      {/each}
    </ol>
  </div>
</section>

<style>
  .steps-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; margin-bottom: var(--space-3); }
  .step-pill {
    width: 40px; height: 40px; border-radius: 999px; border: 1.5px solid var(--border-strong);
    background: var(--bg-surface-alt); font-family: var(--font-mono); font-weight: 700; cursor: pointer;
    transition: background 180ms ease, border-color 180ms ease, color 180ms ease;
  }
  .step-pill.done { border-color: var(--accent-moss); color: var(--accent-moss); }
  .step-pill.active { background: var(--color-canopy); border-color: var(--color-canopy); color: var(--color-linen); }
  :root[data-theme="sombre"] .step-pill.active { background: var(--color-linen); border-color: var(--color-linen); color: var(--color-canopy); }
  .flow-rail { height: 4px; background: var(--border-subtle); border-radius: 999px; overflow: hidden; margin-bottom: var(--space-4); }
  .flow-bar { height: 100%; background: var(--accent-signature); transition: width 260ms cubic-bezier(0.22, 1, 0.36, 1); }
  .step-card {
    padding: var(--space-4) var(--space-5); border: 1px solid var(--border-strong); border-left-width: 5px;
    border-radius: var(--radius-md); background: var(--bg-surface); margin-bottom: var(--space-4);
    animation: step-in 190ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  @keyframes step-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
  .step-card-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--space-2); align-items: baseline; margin-bottom: 0.25rem; }
  .step-idx { font-family: var(--font-mono); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--fg-muted); }
  .step-amount { font-family: var(--font-display); font-size: 1.25rem; color: var(--fg-heading); font-variant-numeric: tabular-nums; }
  .step-heading { font-weight: 700; margin: 0 0 0.25rem; color: var(--fg-heading); }
  .step-detail { font-size: 0.92rem; color: var(--fg-muted); margin: 0 0 var(--space-3); }
  .step-meter { height: 0.6rem; border-radius: 999px; background: var(--border-subtle); overflow: hidden; }
  .step-meter-fill { height: 100%; border-radius: 999px; transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1); }
  .trajet-list { margin: 0; padding-left: 1.2rem; display: grid; gap: 0.35rem; font-size: 0.88rem; }
  .trajet-list li { color: var(--fg-muted); transition: color 180ms ease; }
  .trajet-list li.current { color: var(--fg-heading); font-weight: 500; }
  .trajet-list small { color: var(--fg-muted); }
</style>
