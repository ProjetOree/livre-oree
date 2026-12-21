<script lang="ts">
  const etapes = [
    {
      jour: "Jour 1",
      label: "Lien actif (Léa)",
      badge: "Attribution active",
      panier: "« Une part de la commission d’Orée revient à Léa. »",
      desc: "Aucun champ ne permet de remplacer cette attribution pendant que le lien est valide. Le prix payé par l’acheteuse reste identique.",
      pct: 10,
      couleur: "var(--seg-interm)",
    },
    {
      jour: "Jour 12",
      label: "1re commande passée",
      badge: "Attribution consommée",
      panier: "Part d’Écho versée une seule fois à Léa.",
      desc: "La règle envisagée s’arrête à la première commande attribuée : le lien est clos même avant les 30 jours.",
      pct: 40,
      couleur: "var(--accent-moss)",
    },
    {
      jour: "Jour 30",
      label: "Expiration du lien",
      badge: "Fin de fenêtre",
      panier: "« Un membre à soutenir ? Saisis son code. »",
      desc: "Si aucune commande n’a eu lieu dans les 30 jours, le lien expire automatiquement. Aucun attachement durable.",
      pct: 100,
      couleur: "var(--seg-costs)",
    },
    {
      jour: "Visite suivante",
      label: "Choix libre de l’acheteur",
      badge: "Libre",
      panier: "« Un membre à soutenir ? Saisis son code. »",
      desc: "Lors d’un nouvel achat direct, l’acheteur peut saisir le code de Léa, d’un autre membre, ou ne rien saisir.",
      pct: 100,
      couleur: "var(--seg-oree)",
    },
  ];

  let idx = $state(0);
  const e = $derived(etapes[idx]);
</script>

<section class="widget-card" id="fenetre-echo" aria-labelledby="echo-title">
  <p class="widget-kicker">Frise interactive · 30 jours ou 1 commande</p>
  <h3 class="widget-title" id="echo-title">Comment fonctionne la fenêtre de part d’Écho</h3>
  <p class="widget-subtitle">
    Testez les quatre moments clés : premier terme atteint (30&nbsp;jours ou première commande).
  </p>

  <div class="echo-tabs no-print" role="group" aria-label="Moments de la fenêtre Écho">
    {#each etapes as item, i}
      <button
        type="button"
        class="echo-btn"
        class:active={idx === i}
        aria-pressed={idx === i}
        onclick={() => (idx = i)}
      >
        {item.jour}
      </button>
    {/each}
  </div>

  <div class="echo-rail no-print" aria-hidden="true">
    <div class="echo-progress" style={`width:${e.pct}%; background:${e.couleur}`}></div>
  </div>

  {#key idx}
    <div class="echo-panel no-print" style={`border-left-color:${e.couleur}`} aria-live="polite">
      <div class="echo-head">
        <strong>{e.label}</strong>
        <span class="echo-badge">{e.badge}</span>
      </div>
      <blockquote class="echo-quote">{e.panier}</blockquote>
      <p style="margin:0; font-size:0.9rem; color:var(--fg-muted);">{e.desc}</p>
    </div>
  {/key}

  <div class="fallback-table-wrap">
    <table>
      <thead>
        <tr>
          <th>Moment</th>
          <th>Affichage panier</th>
          <th>Effet</th>
        </tr>
      </thead>
      <tbody>
        {#each etapes as item}
          <tr>
            <td><strong>{item.jour}</strong></td>
            <td>{item.panier}</td>
            <td>{item.desc}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  .echo-tabs { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-3); }
  .echo-btn {
    min-height: 44px; padding: 0 var(--space-3); border: 1px solid var(--border-strong);
    border-radius: 999px; background: var(--bg-surface-alt); font-size: 0.85rem; font-weight: 600; cursor: pointer;
    transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
  }
  .echo-btn.active { background: var(--color-canopy); border-color: var(--color-canopy); color: var(--color-linen); }
  :root[data-theme="sombre"] .echo-btn.active { background: var(--color-linen); border-color: var(--color-linen); color: var(--color-canopy); }
  .echo-rail { height: 6px; background: var(--border-subtle); border-radius: 999px; overflow: hidden; margin-bottom: var(--space-4); }
  .echo-progress { height: 100%; border-radius: 999px; transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1), background 220ms ease; }
  .echo-panel {
    padding: var(--space-4) var(--space-5); border: 1px solid var(--border-strong); border-left-width: 5px;
    border-radius: var(--radius-md); background: var(--bg-surface); margin-bottom: var(--space-4);
    animation: panel-in 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  @keyframes panel-in { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
  .echo-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--space-2); align-items: center; margin-bottom: var(--space-2); }
  .echo-badge { font-family: var(--font-mono); font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.06em; padding: 0.12rem 0.45rem; border-radius: var(--radius-sm); border: 1px solid var(--border-strong); color: var(--fg-muted); }
  .echo-quote { margin: 0 0 var(--space-2); padding: var(--space-2) var(--space-3); border-left: 3px solid var(--accent-signature); background: var(--bg-card); font-family: var(--font-display); font-size: 1rem; border-radius: 0 var(--radius-sm) var(--radius-sm) 0; }
</style>
