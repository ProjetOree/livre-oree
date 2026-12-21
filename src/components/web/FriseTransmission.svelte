<script lang="ts">
  const phases = [
    {
      id: 0,
      titre: "1. Conception",
      noe: 90,
      salome: 0,
      resume: "Recherche, essais (la 12e case qui déchire), pistes abandonnées dans le budget autorisé.",
      preuve: "Un prototype testable et un budget d’essai assumé même sans vente.",
    },
    {
      id: 1,
      titre: "2. Mise en service",
      noe: 75,
      salome: 25,
      resume: "Premier cycle réel, corrections, choix du carton, délais des douze ateliers et outillage réutilisable.",
      preuve: "Un premier calendrier livré et les erreurs documentées.",
    },
    {
      id: 2,
      titre: "3. Transmission",
      noe: 40,
      salome: 85,
      resume: "Noé écrit, montre et répond. Salomé apprend, refait seule le devis et prépare une commande à partir du dossier.",
      preuve: "Les deux côtés de la table sont rémunérés : Salomé gère l’imprévu sans dépendre de Noé.",
    },
  ];

  let active = $state(0);
  const p = $derived(phases[active]);
</script>

<section class="widget-card" id="frise-transmission" aria-labelledby="trans-title">
  <p class="widget-kicker">Frise en 3 temps · Le calendrier de Noé et Salomé</p>
  <h3 class="widget-title" id="trans-title">Rémunérer les deux côtés de la transmission</h3>
  <p class="widget-subtitle">
    Cliquez sur chaque étape pour visualiser comment la charge financée passe progressivement de
    Noé à Salomé.
  </p>

  <div class="trans-tabs no-print" role="group" aria-label="Étapes de transmission">
    {#each phases as ph}
      <button
        type="button"
        class="trans-btn"
        class:active={active === ph.id}
        aria-pressed={active === ph.id}
        onclick={() => (active = ph.id)}
      >
        {ph.titre}
      </button>
    {/each}
  </div>

  <div class="trans-bars no-print" aria-live="polite">
    <div class="tb-row">
      <span>Noé (documenter &amp; passer)</span>
      <div class="tb-track"><div class="tb-fill tb-fill--noe" style={`width:${p.noe}%`}></div></div>
    </div>
    <div class="tb-row">
      <span>Salomé (apprendre &amp; reprendre)</span>
      <div class="tb-track"><div class="tb-fill tb-fill--salome" style={`width:${p.salome}%`}></div></div>
    </div>
  </div>

  {#key active}
    <div class="trans-detail no-print">
      <p style="margin:0 0 0.35rem;"><strong>{p.titre}&nbsp;:</strong> {p.resume}</p>
      <p style="margin:0; font-size:0.88rem; color:var(--fg-muted);"><strong>Critère&nbsp;:</strong> {p.preuve}</p>
    </div>
  {/key}

  <div class="fallback-table-wrap">
    <table>
      <thead>
        <tr>
          <th>Étape</th>
          <th>Contenu financé</th>
        </tr>
      </thead>
      <tbody>
        {#each phases as ph}
          <tr>
            <td><strong>{ph.titre}</strong></td>
            <td>{ph.resume}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  .trans-tabs { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-4); }
  .trans-btn {
    min-height: 44px; padding: 0 var(--space-3); border: 1px solid var(--border-strong);
    border-radius: var(--radius-md); background: var(--bg-surface-alt); font-size: 0.86rem; font-weight: 600; cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
  }
  .trans-btn.active { background: var(--color-canopy); border-color: var(--color-canopy); color: var(--color-linen); }
  :root[data-theme="sombre"] .trans-btn.active { background: var(--color-linen); border-color: var(--color-linen); color: var(--color-canopy); }
  .trans-bars { display: grid; gap: var(--space-3); margin-bottom: var(--space-4); }
  .tb-row { display: grid; grid-template-columns: 13.5rem 1fr; gap: var(--space-3); align-items: center; font-size: 0.86rem; }
  @media (max-width: 30rem) { .tb-row { grid-template-columns: 1fr; gap: 0.25rem; } }
  .tb-track { height: 0.9rem; border-radius: 999px; background: var(--border-subtle); overflow: hidden; }
  .tb-fill { height: 100%; border-radius: 999px; transition: width 340ms cubic-bezier(0.22, 1, 0.36, 1); }
  .tb-fill--noe { background: var(--accent-bark); }
  .tb-fill--salome { background: var(--accent-moss); }
  .trans-detail { padding: var(--space-3) var(--space-4); border-left: 4px solid var(--accent-moss); background: var(--bg-surface); border-radius: 0 var(--radius-sm) var(--radius-sm) 0; margin-bottom: var(--space-4); animation: trans-in 180ms ease-out; }
  @keyframes trans-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
</style>
