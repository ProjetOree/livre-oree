<script lang="ts">
  import type { DonneesComparateur } from "../../lib/data-loader";

  interface Props {
    donnees: DonneesComparateur;
  }

  let { donnees }: Props = $props();

  let filtre = $state<string>("tous");
  let triCommission = $state<"aucun" | "asc" | "desc">("aucun");

  const lignesAffichees = $derived.by(() => {
    const base =
      filtre === "tous"
        ? donnees.lignes
        : donnees.lignes.filter((l) => l.categorie === filtre);
    if (triCommission === "asc") {
      return [...base].sort((a, b) => a.commissionTri - b.commissionTri);
    }
    if (triCommission === "desc") {
      return [...base].sort((a, b) => b.commissionTri - a.commissionTri);
    }
    return base;
  });

  function basculerTri() {
    if (triCommission === "aucun") triCommission = "asc";
    else if (triCommission === "asc") triCommission = "desc";
    else triCommission = "aucun";
  }
</script>

<section class="widget-card" aria-labelledby="comp-title">
  <p class="widget-kicker">Palier 2 · Comparateur dynamique · Table HTML sémantique</p>
  <h3 class="widget-title" id="comp-title">{donnees.titre}</h3>
  <p class="widget-subtitle">{donnees.noteMethodologique}</p>

  <div class="comparateur-filters no-print" role="group" aria-label="Filtrer par type de circuit">
    <button type="button" class="filter-btn" class:active={filtre === "tous"} aria-pressed={filtre === "tous"} onclick={() => (filtre = "tous")}>
      Tous
    </button>
    <button type="button" class="filter-btn" class:active={filtre === "coop"} aria-pressed={filtre === "coop"} onclick={() => (filtre = "coop")}>
      Orée (coop)
    </button>
    <button type="button" class="filter-btn" class:active={filtre === "galerie"} aria-pressed={filtre === "galerie"} onclick={() => (filtre = "galerie")}>
      Galeries
    </button>
    <button type="button" class="filter-btn" class:active={filtre === "plateforme"} aria-pressed={filtre === "plateforme"} onclick={() => (filtre = "plateforme")}>
      Marketplaces
    </button>
    <button type="button" class="filter-btn" class:active={filtre === "solo"} aria-pressed={filtre === "solo"} onclick={() => (filtre = "solo")}>
      Autonomie
    </button>
  </div>

  <div class="fallback-table-wrap">
    <table>
      <thead>
        <tr>
          <th scope="col">Modèle</th>
          <th scope="col">Frais fixes initiaux</th>
          <th
            scope="col"
            aria-sort={triCommission === "asc"
              ? "ascending"
              : triCommission === "desc"
                ? "descending"
                : "none"}
          >
            <button type="button" class="sort-btn" onclick={basculerTri}>
              Commission
              {triCommission === "asc" ? " ↑" : triCommission === "desc" ? " ↓" : " ↕"}
            </button>
          </th>
          <th scope="col">Statut auteur</th>
          <th scope="col">Prospection &amp; visibilité</th>
          <th scope="col">Gouvernance</th>
        </tr>
      </thead>
      <tbody>
        {#each lignesAffichees as ligne}
          <tr class:highlight-row={ligne.categorie === "coop"}>
            <td><strong>{ligne.modele}</strong></td>
            <td>{ligne.fraisFixes}</td>
            <td>{ligne.commissionMoyenne}</td>
            <td>{ligne.statutAuteur}</td>
            <td>{ligne.prospection}</td>
            <td>{ligne.gouvernance}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  .comparateur-filters {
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

  :root[data-theme="sombre"] .filter-btn.active {
    background: var(--color-linen);
    border-color: var(--color-linen);
    color: var(--color-canopy);
  }

  .sort-btn {
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    font-weight: 700;
    color: inherit;
    cursor: pointer;
    text-align: left;
  }

  .highlight-row {
    background: var(--color-terracotta-light);
  }
</style>
