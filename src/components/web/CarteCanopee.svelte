<script lang="ts">
  import type { DonneesEcosysteme, FluxEcosysteme } from "../../lib/data-loader";

  interface Props {
    donnees: DonneesEcosysteme;
  }

  let { donnees }: Props = $props();

  let selectionId = $state("canopee");
  let filtreFlux = $state<"tous" | FluxEcosysteme["type"]>("tous");

  const noeudActif = $derived(
    donnees.noeuds.find((n) => n.id === selectionId) ?? donnees.noeuds[0],
  );

  const fluxVisibles = $derived(
    filtreFlux === "tous"
      ? donnees.flux
      : donnees.flux.filter((f) => f.type === filtreFlux),
  );

  const trouverNoeud = (id: string) => donnees.noeuds.find((n) => n.id === id);

  function couleurFlux(type: FluxEcosysteme["type"]): string {
    if (type === "valeur") return "#9e472a";
    if (type === "decisions") return "#182b22";
    return "#4a6a4f";
  }

  function activerClavier(e: KeyboardEvent, id: string) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      selectionId = id;
    }
  }
</script>

<section class="widget-card" id="canopee" aria-labelledby="map-title">
  <p class="widget-kicker">Palier 2 · Carte SVG inline réactive · Zéro bibliothèque tierce</p>
  <h3 class="widget-title" id="map-title">{donnees.titre}</h3>
  <p class="widget-subtitle">{donnees.sousTitre}</p>

  <div class="map-filters no-print" role="group" aria-label="Filtrer les flux de l’écosystème">
    <button
      type="button"
      class="filter-btn"
      class:active={filtreFlux === "tous"}
      aria-pressed={filtreFlux === "tous"}
      onclick={() => (filtreFlux = "tous")}
    >
      Tous les flux
    </button>
    <button
      type="button"
      class="filter-btn"
      class:active={filtreFlux === "valeur"}
      aria-pressed={filtreFlux === "valeur"}
      onclick={() => (filtreFlux = "valeur")}
    >
      Valeur &amp; paiement
    </button>
    <button
      type="button"
      class="filter-btn"
      class:active={filtreFlux === "decisions"}
      aria-pressed={filtreFlux === "decisions"}
      onclick={() => (filtreFlux = "decisions")}
    >
      Décisions (SCIC)
    </button>
    <button
      type="button"
      class="filter-btn"
      class:active={filtreFlux === "entraide"}
      aria-pressed={filtreFlux === "entraide"}
      onclick={() => (filtreFlux = "entraide")}
    >
      Entraide &amp; curation
    </button>
  </div>

  <figure class="map-figure">
    <svg
      viewBox="0 0 720 430"
      role="img"
      aria-labelledby="map-svg-title map-svg-desc"
      class="ecosystem-svg"
    >
      <title id="map-svg-title">{donnees.titre}</title>
      <desc id="map-svg-desc">
        Schéma relationnel reliant les artistes et artisans, les acheteurs, les Éclaireurs,
        les Échos, les Bâtisseurs et les Clairières autour de la coopérative La Canopée.
      </desc>

      <defs>
        <marker
          id="arrow-oree"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor"></path>
        </marker>
      </defs>

      <!-- Liens de flux -->
      {#each fluxVisibles as f}
        {@const source = trouverNoeud(f.de)}
        {@const cible = trouverNoeud(f.vers)}
        {#if source && cible}
          {@const estLie = source.id === selectionId || cible.id === selectionId}
          <line
            x1={source.x}
            y1={source.y}
            x2={cible.x}
            y2={cible.y}
            stroke={couleurFlux(f.type)}
            stroke-width={estLie ? 3 : 1.75}
            stroke-dasharray={f.type === "decisions" ? "6 4" : undefined}
            stroke-opacity={estLie ? 0.95 : 0.4}
          />
        {/if}
      {/each}

      <!-- Nœuds focalisables au clavier -->
      {#each donnees.noeuds as n}
        {@const actif = n.id === selectionId}
        <g
          class="map-node"
          class:map-node--active={actif}
          transform={`translate(${n.x}, ${n.y})`}
          role="button"
          tabindex="0"
          aria-pressed={actif}
          aria-label={`${n.label} — ${n.roleCourt}. Activer pour voir le détail.`}
          onclick={() => (selectionId = n.id)}
          onkeydown={(e) => activerClavier(e, n.id)}
        >
          {#if n.estCentre}
            <circle r="54" fill={n.couleur} stroke={actif ? "#c88a56" : "#f2ece1"} stroke-width={actif ? 5 : 2}></circle>
          {:else}
            <rect
              x="-74"
              y="-31"
              width="148"
              height="62"
              rx="12"
              fill={actif ? n.couleur : "#faf8f5"}
              stroke={n.couleur}
              stroke-width={actif ? 3.5 : 2}
            ></rect>
          {/if}

          <text
            y={n.estCentre ? -4 : -4}
            text-anchor="middle"
            fill={n.estCentre || actif ? "#f2ece1" : "#182b22"}
            font-size={n.estCentre ? "15" : "13.5"}
            font-weight="700"
            font-family="Fraunces Variable, Georgia, serif"
          >
            {n.label}
          </text>
          <text
            y={n.estCentre ? 16 : 15}
            text-anchor="middle"
            fill={n.estCentre || actif ? "#e8ded0" : "#5d5148"}
            font-size="10.5"
            font-family="Hanken Grotesk Variable, Arial, sans-serif"
          >
            {n.roleCourt}
          </text>
        </g>
      {/each}
    </svg>
    <figcaption class="map-caption">
      {donnees.noteStatut} Trait continu&nbsp;: valeur &amp; entraide. Trait pointillé&nbsp;:
      gouvernance démocratique (1&nbsp;personne&nbsp;=&nbsp;1&nbsp;voix).
    </figcaption>
  </figure>

  <!-- Fiche de détail sous le schéma (jamais au survol seul) -->
  <div class="node-detail no-print" aria-live="polite">
    <div class="node-detail-head">
      <span class="node-dot" style={`background:${noeudActif.couleur}`}></span>
      <div>
        <strong style="font-family:var(--font-display); font-size:1.18rem;">
          {noeudActif.label}
        </strong>
        <span class="node-meta">
          {noeudActif.roleCourt} · {noeudActif.persona} · {noeudActif.college}
        </span>
      </div>
    </div>
    <p style="margin:0.65rem 0 0.45rem;">{noeudActif.description}</p>
    <p style="margin:0; font-size:0.86rem; color:var(--fg-muted);">
      <strong>Engagement&nbsp;:</strong> {noeudActif.engagement}
    </p>
  </div>

  <!-- Liste descriptive sémantique (lecteurs d'écran, sans JS et export PDF/EPUB) -->
  <dl class="ecosystem-dl">
    {#each donnees.noeuds as n}
      <div class="ecosystem-dl-item">
        <dt>
          <span class="node-dot" style={`background:${n.couleur}`}></span>
          {n.label}
          <span class="dl-role">({n.college})</span>
        </dt>
        <dd>{n.description}</dd>
      </div>
    {/each}
  </dl>
</section>

<style>
  .map-filters {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-4);
  }

  .filter-btn {
    min-height: 44px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border-strong);
    border-radius: 999px;
    background: var(--bg-surface-alt);
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }

  .filter-btn.active {
    background: var(--color-canopy);
    border-color: var(--color-canopy);
    color: var(--color-linen);
  }

  .map-figure {
    margin: 0 0 var(--space-4);
    background: #f5efe6;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    padding: var(--space-3);
  }

  .ecosystem-svg {
    width: 100%;
    display: block;
  }

  .map-node {
    cursor: pointer;
    outline: none;
  }

  .map-node:focus-visible rect,
  .map-node:focus-visible circle {
    stroke: #9e472a;
    stroke-width: 5;
  }

  .map-caption {
    margin-top: var(--space-2);
    font-size: 0.8rem;
    color: #5d5148;
    text-align: center;
  }

  .node-detail {
    padding: var(--space-4);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-surface);
    margin-bottom: var(--space-5);
  }

  .node-detail-head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .node-dot {
    width: 0.85rem;
    height: 0.85rem;
    border-radius: 999px;
    flex-shrink: 0;
    display: inline-block;
  }

  .node-meta {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.74rem;
    color: var(--fg-muted);
  }

  .ecosystem-dl {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
    gap: var(--space-3);
    font-size: 0.86rem;
  }

  .ecosystem-dl-item {
    padding: var(--space-3);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--bg-surface-alt);
  }

  .ecosystem-dl dt {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.35rem;
    font-weight: 700;
    color: var(--fg-heading);
    margin-bottom: 0.25rem;
  }

  .dl-role {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    font-weight: 500;
    color: var(--fg-muted);
  }

  .ecosystem-dl dd {
    margin: 0;
    color: var(--fg-muted);
    line-height: 1.48;
  }
</style>
