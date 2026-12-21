<script lang="ts">
  import { formatEuro, simulerTempsChoisi } from "../../models/simulations";

  const cam = simulerTempsChoisi({
    salaireNetMensuel: 2000,
    heuresInitiales: 32,
    heuresCibles: 28,
    coutHoraireRelais: 30,
    heuresRelais: 2,
  });

  let semaine = $state<"32h" | "28h">("32h");

  const jours = [
    { nom: "Lun", h32: 7, h28: 7, note: "Suivi & commandes" },
    { nom: "Mar", h32: 7, h28: 7, note: "Suivi & commandes" },
    { nom: "Mer", h32: 7, h28: 7, note: "Rendez-vous" },
    { nom: "Jeu", h32: 7, h28: 7, note: "Relais & suivi" },
    { nom: "Ven", h32: 4, h28: 0, note: "Après-midi libéré" },
  ];
</script>

<section class="widget-card" id="frise-camille" aria-labelledby="camille-title">
  <p class="widget-kicker">Frise hebdomadaire · 32 h → 28 h · Temps choisi</p>
  <h3 class="widget-title" id="camille-title">Le vendredi de Camille &amp; les 12&nbsp;h d’essai</h3>
  <p class="widget-subtitle">
    Basculez entre la semaine de 32&nbsp;h et celle de 28&nbsp;h pour voir où partent exactement les
    quatre heures libérées (2&nbsp;h supprimées + 2&nbsp;h relayées et payées).
  </p>

  <div class="cam-toggle no-print" role="group" aria-label="Choisir la semaine de Camille">
    <button type="button" class="cam-btn" class:active={semaine === "32h"} aria-pressed={semaine === "32h"} onclick={() => (semaine = "32h")}>
      Semaine 32&nbsp;h (2&nbsp;000&nbsp;€ nets)
    </button>
    <button type="button" class="cam-btn" class:active={semaine === "28h"} aria-pressed={semaine === "28h"} onclick={() => (semaine = "28h")}>
      Semaine 28&nbsp;h (2&nbsp;000&nbsp;€ nets · +14,3&nbsp;%/h)
    </button>
  </div>

  <div class="week-grid no-print" aria-live="polite">
    {#each jours as j}
      {@const isFri = j.nom === "Ven"}
      <div class="day-col">
        <div class="day-bar-wrap">
          <div
            class="day-bar"
            class:day-bar--freed={isFri && semaine === "28h"}
            style={`height:${((semaine === "32h" ? j.h32 : j.h28) / 7) * 100}%`}
          ></div>
          {#if isFri && semaine === "28h"}
            <div class="day-ghost" title="2 h supprimées + 2 h relayées (60 €)">
              <span>−2&nbsp;h suppr.</span>
              <span>2&nbsp;h relais</span>
            </div>
          {/if}
        </div>
        <span class="day-name">{j.nom}</span>
        <span class="day-h">{semaine === "32h" ? j.h32 : j.h28}&nbsp;h</span>
      </div>
    {/each}
  </div>

  <p class="cam-summary no-print">
    {#if semaine === "32h"}
      <strong>Situation de départ&nbsp;:</strong> {cam.heuresGagnees} heures restent prises le
      vendredi (double saisie de livraison + permanence).
    {:else}
      <strong>Après réorganisation&nbsp;:</strong> 2&nbsp;h supprimées + 2&nbsp;h relayées
      (<strong>{formatEuro(cam.coutRelaisHebdomadaire)}/sem.</strong>). Équivalent taux horaire à
      32&nbsp;h&nbsp;: <strong>{formatEuro(cam.equivalentSalaireTempsPlein)} nets/mois</strong>.
    {/if}
  </p>

  <!-- Balance 12 h pour essayer une idée -->
  <div class="douze-wrap">
    <p class="widget-kicker" style="margin-bottom:0.35rem;">Balance · Douze heures déjà financées (480&nbsp;€ total)</p>
    <div class="douze-bar" role="img" aria-label="360 euros de temps déjà financé et 120 euros d’argent neuf">
      <div class="d-seg d-seg--deja" style="width:75%">360&nbsp;€ déjà financé</div>
      <div class="d-seg d-seg--neuf" style="width:25%">120&nbsp;€ neuf</div>
    </div>
    <p style="margin:0.35rem 0 0; font-size:0.84rem; color:var(--fg-muted);">
      Les 12&nbsp;h de Salomé (360&nbsp;€) ne créent pas de trésorerie&#8239;: seuls 90&nbsp;€ de
      travail des artisans + 30&nbsp;€ de fournitures (120&nbsp;€) sont à engager en plus.
    </p>
  </div>
</section>

<style>
  .cam-toggle { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-4); }
  .cam-btn {
    min-height: 44px; padding: 0 var(--space-3); border: 1px solid var(--border-strong);
    border-radius: var(--radius-md); background: var(--bg-surface-alt); font-size: 0.85rem; font-weight: 600; cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
  }
  .cam-btn.active { background: var(--color-canopy); border-color: var(--color-canopy); color: var(--color-linen); }
  :root[data-theme="sombre"] .cam-btn.active { background: var(--color-linen); border-color: var(--color-linen); color: var(--color-canopy); }
  .week-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: var(--space-2); margin-bottom: var(--space-3); }
  .day-col { display: flex; flex-direction: column; align-items: center; gap: 0.25rem; }
  .day-bar-wrap { position: relative; width: 100%; height: 6.5rem; background: var(--bg-surface-alt); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); display: flex; align-items: flex-end; overflow: hidden; }
  .day-bar { width: 100%; background: var(--accent-moss); transition: height 320ms cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease; }
  .day-ghost {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    background: repeating-linear-gradient(45deg, transparent, transparent 5px, rgba(200, 138, 86, 0.2) 5px, rgba(200, 138, 86, 0.2) 10px);
    font-family: var(--font-mono); font-size: 0.68rem; font-weight: 700; color: var(--accent-action);
    animation: ghost-in 220ms ease-out;
  }
  @keyframes ghost-in { from { opacity: 0; } to { opacity: 1; } }
  .day-name { font-family: var(--font-mono); font-size: 0.74rem; font-weight: 700; color: var(--fg-heading); }
  .day-h { font-family: var(--font-mono); font-size: 0.72rem; color: var(--fg-muted); }
  .cam-summary { font-size: 0.9rem; margin: 0 0 var(--space-5); padding: var(--space-3) var(--space-4); border-left: 3px solid var(--accent-signature); background: var(--bg-surface); border-radius: 0 var(--radius-sm) var(--radius-sm) 0; }
  .douze-wrap { padding-top: var(--space-4); border-top: 1px solid var(--border-subtle); }
  .douze-bar { display: flex; height: 2rem; border-radius: var(--radius-sm); overflow: hidden; font-family: var(--font-mono); font-size: 0.74rem; font-weight: 700; color: var(--color-linen); }
  .d-seg { display: flex; align-items: center; justify-content: center; white-space: nowrap; overflow: hidden; padding-inline: 0.35rem; }
  .d-seg--deja { background: var(--color-canopy); }
  .d-seg--neuf { background: var(--color-terracotta); }
</style>
