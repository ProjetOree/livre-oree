/* Enregistrement externe du mode hors ligne (respect strict de la CSP SHA-256). */
(function () {
  if (!("serviceWorker" in navigator)) return;

  var reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  function showUpdateBanner(worker) {
    if (document.querySelector(".sw-update-banner")) return;
    var banner = document.createElement("div");
    banner.className = "sw-update-banner no-print";
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");

    var txt = document.createElement("span");
    txt.textContent = "Une nouvelle version du livre est prête pour la lecture hors ligne.";

    var actions = document.createElement("div");
    actions.style.display = "inline-flex";
    actions.style.gap = "0.4rem";

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-small";
    btn.textContent = "Actualiser";
    btn.addEventListener("click", function () {
      worker.postMessage({ type: "SKIP_WAITING" });
    });

    var dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "btn btn-secondary btn-small";
    dismiss.textContent = "Plus tard";
    dismiss.addEventListener("click", function () {
      banner.remove();
    });

    actions.append(btn, dismiss);
    banner.append(txt, actions);
    document.body.appendChild(banner);
  }

  window.addEventListener("load", function () {
    if (navigator.storage && typeof navigator.storage.persist === "function") {
      navigator.storage.persist().catch(function () {});
    }

    navigator.serviceWorker
      .register("/livre/sw.js", { scope: "/livre/" })
      .then(function (reg) {
        if (reg.waiting && navigator.serviceWorker.controller) {
          showUpdateBanner(reg.waiting);
        }
        reg.addEventListener("updatefound", function () {
          var installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", function () {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              showUpdateBanner(installing);
            }
          });
        });
      })
      .catch(function () {
        // Silencieux en mode dev ou navigation privée stricte.
      });
  });
})();
