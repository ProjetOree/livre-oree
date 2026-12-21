<script lang="ts">
  import { tick } from "svelte";
  import type { DonneesArbreRoles } from "../../lib/data-loader";

  interface Props {
    donnees: DonneesArbreRoles;
  }

  let { donnees }: Props = $props();

  let historique = $state<string[]>([donnees.depart]);
  let direction = $state<1 | -1>(1);
  let focusTarget = $state<HTMLElement | null>(null);
  const courantId = $derived(historique[historique.length - 1]);
  const etape = $derived(donnees.etapes[courantId]);
  const resultat = $derived(donnees.resultats[courantId]);

  async function allerVersFocus() {
    await tick();
    focusTarget?.focus();
  }

  function choisir(vers: string) {
    direction = 1;
    historique = [...historique, vers];
    void allerVersFocus();
  }

  function retour() {
    if (historique.length > 1) {
      direction = -1;
      historique = historique.slice(0, -1);
      void allerVersFocus();
    }
  }

  function recommencer() {
    direction = -1;
    historique = [donnees.depart];
    void allerVersFocus();
  }
</script>

<section class="widget-card" id="roles" aria-labelledby="arbre-title">
  <p class="widget-kicker">Palier 2 · Arbre de décision déclaratif (YAML)</p>
  <h3 class="widget-title" id="arbre-title">{donnees.titre}</h3>
  <p class="widget-subtitle">{donnees.sousTitre}</p>

  <div class="arbre-interactive no-print" aria-live="polite">
    <p class="arbre-step">Étape {historique.length}{resultat ? " · Geste repéré" : ""}</p>
    {#key courantId}
      <div class="arbre-stage" class:arbre-stage--fwd={direction === 1} class:arbre-stage--back={direction === -1}>
        {#if etape}
          <p class="arbre-question" tabindex="-1" bind:this={focusTarget}>{etape.question}</p>
          <div class="arbre-choices">
            {#each etape.choix as c}
              <button type="button" class="choice-btn" onclick={() => choisir(c.vers)}>
                {c.label}
              </button>
            {/each}
          </div>
        {:else if resultat}
          <div
            class="arbre-result"
            style={`border-left-color:${resultat.couleur}`}
            tabindex="-1"
            bind:this={focusTarget}
          >
            <strong style="font-family:var(--font-display); font-size:1.22rem; display:block;">
              {resultat.role}
            </strong>
            <p style="margin:0.5rem 0;">{resultat.resume}</p>
            <p style="margin:0 0 0.9rem; font-size:0.9rem; color:var(--fg-muted);">
              {resultat.action}
            </p>
            <a href={resultat.lien} class="btn">Aller au passage recommandé</a>
          </div>
        {/if}
      </div>
    {/key}

    {#if historique.length > 1}
      <div class="arbre-nav">
        <button type="button" class="btn btn-secondary" onclick={retour}>← Retour</button>
        <button type="button" class="btn btn-secondary" onclick={recommencer}>Recommencer</button>
      </div>
    {/if}
  </div>

  <!-- Tableau synthétique visible sans JS et en impression PDF/EPUB -->
  <details class="approfondir" style="margin-top:var(--space-5); margin-bottom:0;">
    <summary><span>Voir l’ensemble des situations et rôles (tableau statique)</span></summary>
    <div class="approfondir-body" style="padding-top:0;">
      <table>
        <thead>
          <tr>
            <th>Rôle</th>
            <th>Résumé</th>
          </tr>
        </thead>
        <tbody>
          {#each Object.values(donnees.resultats) as r}
            <tr>
              <td><strong>{r.role}</strong></td>
              <td>{r.resume}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </details>
</section>

<style>
  .arbre-interactive { overflow-x: clip; }
  .arbre-step { font-family: var(--font-mono); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--fg-muted); margin-bottom: var(--space-2); }
  .arbre-stage--fwd { animation: step-fwd 190ms cubic-bezier(0.22, 1, 0.36, 1); }
  .arbre-stage--back { animation: step-back 190ms cubic-bezier(0.22, 1, 0.36, 1); }
  @keyframes step-fwd { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: translateX(0); } }
  @keyframes step-back { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: translateX(0); } }
  .arbre-question {
    font-family: var(--font-display); font-size: 1.18rem; font-weight: 600;
    color: var(--fg-heading); margin-bottom: var(--space-4);
  }
  .arbre-choices { display: grid; gap: var(--space-2); }
  .choice-btn {
    width: 100%; min-height: 48px; padding: var(--space-3) var(--space-4);
    text-align: left; border: 1px solid var(--border-strong); border-radius: var(--radius-md);
    background: var(--bg-surface-alt); font-weight: 500; cursor: pointer;
    transition: border-color 150ms ease, background 150ms ease, transform 150ms ease;
  }
  .choice-btn:hover { border-color: var(--accent-action); background: var(--color-terracotta-light); transform: translateX(3px); }
  .arbre-result {
    padding: var(--space-4) var(--space-5); border: 1px solid var(--border-strong);
    border-left: 5px solid var(--color-canopy); border-radius: var(--radius-md); background: var(--bg-surface);
  }
  .arbre-question:focus:not(:focus-visible), .arbre-result:focus:not(:focus-visible) { outline: none; }
  .arbre-question:focus-visible, .arbre-result:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 4px; border-radius: var(--radius-sm); }
  .arbre-nav { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-4); }
</style>
