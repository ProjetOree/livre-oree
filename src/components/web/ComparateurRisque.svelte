<script lang="ts">
  import { formatEuro } from "../../models/simulations";

  let modeRisque = $state<"seul" | "partage">("seul");
  let devisIdx = $state(0);

  const devis = [
    { label: "Forfait", garanti: 1000, complement: 0, risque: "0 € risqué · 1 000 € assurés" },
    { label: "Au lancement", garanti: 800, complement: 300, risque: "200 € risqués pour gagner 100 € de plus" },
    { label: "Devis ultérieur", garanti: 900, complement: 150, risque: "100 € risqués pour gagner 50 € de plus" },
  ];

  const perteCanopee = $derived(modeRisque === "seul" ? 23000 : 20000);
  const perteLea = $derived(modeRisque === "seul" ? 0 : 3000);
  const dv = $derived(devis[devisIdx]);
</script>

<section class="widget-card" id="comparateur-risque" aria-labelledby="risque-title">
  <p class="widget-kicker">Bascule de scénarios · Budget 23&nbsp;000&nbsp;€ &amp; devis de Sam</p>
  <h3 class="widget-title" id="risque-title">Visualiser qui supporte la perte</h3>
  <p class="widget-subtitle">
    Comparez un échec total sur un budget de 23&nbsp;000&nbsp;€, puis les trois devis de Sam
    entre montant garanti et complément éventuel.
  </p>

  <div class="rq-toggle no-print" role="group" aria-label="Hypothèse de financement 23 000 euros">
    <button type="button" class="rq-btn" class:active={modeRisque === "seul"} aria-pressed={modeRisque === "seul"} onclick={() => (modeRisque = "seul")}>
      Collectif seul (23&nbsp;000&nbsp;€)
    </button>
    <button type="button" class="rq-btn" class:active={modeRisque === "partage"} aria-pressed={modeRisque === "partage"} onclick={() => (modeRisque = "partage")}>
      Mise partagée (20&nbsp;000 / 3&nbsp;000&nbsp;€)
    </button>
  </div>

  <div class="rq-bars" aria-live="polite">
    <div class="rq-row">
      <span>La Canopée</span>
      <div class="rq-track"><div class="rq-fill rq-fill--canopee" style={`width:${(perteCanopee / 23000) * 100}%`}></div></div>
      <strong>{formatEuro(perteCanopee)}</strong>
    </div>
    <div class="rq-row">
      <span>Léa (mise propre)</span>
      <div class="rq-track"><div class="rq-fill rq-fill--lea" style={`width:${(perteLea / 23000) * 100}%`}></div></div>
      <strong>{formatEuro(perteLea)}</strong>
    </div>
    <div class="rq-row">
      <span>Inès (travail)</span>
      <div class="rq-track"><div class="rq-fill rq-fill--ines" style="width:0%"></div></div>
      <strong>{formatEuro(0)}</strong>
    </div>
  </div>

  <div class="sam-wrap">
    <p class="widget-kicker" style="margin-bottom:0.4rem;">Les trois devis de Sam (HT, seuil : 50 réservations)</p>
    <div class="rq-toggle no-print" role="group" aria-label="Devis de Sam">
      {#each devis as item, i}
        <button type="button" class="rq-btn" class:active={devisIdx === i} aria-pressed={devisIdx === i} onclick={() => (devisIdx = i)}>
          {item.label}
        </button>
      {/each}
    </div>
    <div class="sam-bar" role="img" aria-label={`Garanti ${dv.garanti} euros, complément ${dv.complement} euros`}>
      <div class="s-garanti" style={`width:${(dv.garanti / 1100) * 100}%`}>Garanti {dv.garanti}&nbsp;€</div>
      {#if dv.complement > 0}
        <div class="s-comp" style={`width:${(dv.complement / 1100) * 100}%`}>+{dv.complement}&nbsp;€</div>
      {/if}
    </div>
    <p style="margin:0.4rem 0 0; font-size:0.86rem; color:var(--fg-muted);">{dv.risque}</p>
  </div>
</section>

<style>
  .rq-toggle { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-4); }
  .rq-btn {
    min-height: 44px; padding: 0 var(--space-3); border: 1px solid var(--border-strong);
    border-radius: var(--radius-md); background: var(--bg-surface-alt); font-size: 0.85rem; font-weight: 600; cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
  }
  .rq-btn.active { background: var(--color-canopy); border-color: var(--color-canopy); color: var(--color-linen); }
  :root[data-theme="sombre"] .rq-btn.active { background: var(--color-linen); border-color: var(--color-linen); color: var(--color-canopy); }
  .rq-bars { display: grid; gap: var(--space-3); margin-bottom: var(--space-5); }
  .rq-row { display: grid; grid-template-columns: 8.5rem 1fr 6rem; gap: var(--space-3); align-items: center; font-size: 0.88rem; }
  @media (max-width: 30rem) { .rq-row { grid-template-columns: 1fr auto; } .rq-track { grid-column: 1 / -1; order: 3; } }
  .rq-row strong { font-family: var(--font-mono); text-align: right; font-variant-numeric: tabular-nums; }
  .rq-track { height: 0.9rem; border-radius: 999px; background: var(--border-subtle); overflow: hidden; }
  .rq-fill { height: 100%; border-radius: 999px; transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1); }
  .rq-fill--canopee { background: var(--seg-oree); }
  .rq-fill--lea { background: var(--seg-creator); }
  .rq-fill--ines { background: var(--accent-moss); }
  .sam-wrap { padding-top: var(--space-4); border-top: 1px solid var(--border-subtle); }
  .sam-bar { display: flex; height: 2.1rem; border-radius: var(--radius-sm); overflow: hidden; background: var(--border-subtle); font-family: var(--font-mono); font-size: 0.74rem; font-weight: 700; color: var(--color-linen); }
  .s-garanti, .s-comp { display: flex; align-items: center; justify-content: center; white-space: nowrap; overflow: hidden; transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1); }
  .s-garanti { background: var(--color-canopy); }
  .s-comp { background: var(--color-terracotta); }
</style>
