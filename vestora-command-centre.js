(() => {
  "use strict";
  if (window.VestoraCommandCentre) return;
  window.VestoraCommandCentre = true;

  const $ = id => document.getElementById(id);
  const app = $("app");
  const overview = $("overview");
  const cfg = window.VESTORA_CONFIG;

  let supabaseClient = null;
  let currentUser = null;

  try {
    if (cfg && window.supabase) {
      supabaseClient = window.supabase.createClient(
        cfg.SUPABASE_URL,
        cfg.SUPABASE_ANON_KEY
      );
    }
  } catch (error) {
    console.warn("VESTORA profile connection:", error);
  }

  function go(page) {
    const button = document.querySelector(
      '.app aside nav [data-page="' + page + '"]'
    );
    if (button) button.click();
  }

  function profileName() {
    return currentUser?.user_metadata?.full_name ||
      currentUser?.user_metadata?.name ||
      $("name")?.textContent || "VESTORA member";
  }

  function initials() {
    return String(profileName()).trim().split(/\s+/)
      .slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "V";
  }

  function paintPhoto(element, url) {
    if (!element) return;

    element.replaceChildren();

    if (!url) {
      element.textContent = initials();
      return;
    }

    const img = document.createElement("img");
    img.src = url;
    img.alt = "Profile picture";
    img.onerror = () => {
      element.textContent = initials();
    };

    element.appendChild(img);
  }

  function syncProfile() {
    const url = currentUser?.user_metadata?.avatar_url || "";

    paintPhoto($("avatar"), url);
    paintPhoto($("vcProfilePhoto"), url);

    if ($("vcProfileName")) {
      $("vcProfileName").textContent = profileName();
    }

    if ($("vcProfileEmail")) {
      $("vcProfileEmail").textContent =
        currentUser?.email || "VESTORA account";
    }
  }

  // Replace the rectangular homepage card with one large circle.
  function addProfileCard() {
    const welcome = overview?.querySelector(".welcome");
    if (!welcome) return;

    const oldCard = $("vcProfileHero");

    // Remove the previous rectangular version.
    if (oldCard && oldCard.classList.contains("vc-profile-hero")) {
      oldCard.remove();
    }

    if ($("vcProfileHero")) return;

    if (!$("vcProfileOrbStyles")) {
      const style = document.createElement("style");
      style.id = "vcProfileOrbStyles";

      style.textContent = `
        #vcProfileHero.vc-profile-orb {
          appearance:none;
          -webkit-appearance:none;
          display:flex;
          align-items:center;
          justify-content:center;
          width:112px;
          height:112px;
          min-width:112px;
          padding:0;
          margin:18px 0 24px;
          border:3px solid #d6b15c;
          border-radius:50%;
          overflow:hidden;
          cursor:pointer;
          background:linear-gradient(145deg,#d6b15c,#80602a);
          box-shadow:
            0 0 0 5px rgba(214,177,92,.12),
            0 12px 30px rgba(0,0,0,.25);
          transition:transform .25s ease,box-shadow .25s ease;
        }

        #vcProfileHero.vc-profile-orb:hover {
          transform:scale(1.06);
          box-shadow:
            0 0 0 7px rgba(214,177,92,.18),
            0 15px 36px rgba(0,0,0,.3);
        }

        #vcProfileHero .vc-profile-photo {
          display:flex;
          align-items:center;
          justify-content:center;
          width:100%;
          height:100%;
          border-radius:50%;
          overflow:hidden;
          color:#101522;
          font-size:38px;
          font-weight:900;
        }

        #vcProfileHero .vc-profile-photo img {
          display:block;
          width:100%;
          height:100%;
          object-fit:cover;
          border-radius:50%;
        }

        @media(max-width:600px) {
          #vcProfileHero.vc-profile-orb {
            width:96px;
            height:96px;
            min-width:96px;
            margin:14px 0 20px;
          }
        }
      `;

      document.head.appendChild(style);
    }

    const circle = document.createElement("button");
    circle.type = "button";
    circle.id = "vcProfileHero";
    circle.className = "vc-profile-orb";
    circle.setAttribute("aria-label", "Open your profile");
    circle.title = "Open your profile";

    circle.innerHTML =
      '<span class="vc-profile-photo" id="vcProfilePhoto">V</span>';

    circle.addEventListener("click", () => {
      const headerAvatar = $("avatar");

      if (headerAvatar) {
        headerAvatar.click();
      } else {
        go("settings");
      }
    });

    welcome.appendChild(circle);
    syncProfile();
  }

  function syncDock() {
    const active = document.querySelector(
      ".app aside nav button.active"
    )?.dataset.page || "overview";

    document.querySelectorAll("[data-vc-page]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.vcPage === active
      );
    });
  }

  function addDock() {
    if ($("vcDock")) return;

    const dock = document.createElement("nav");
    dock.id = "vcDock";
    dock.className = "vc-dock";
    dock.setAttribute("aria-label", "VESTORA quick navigation");

    const items = [
      ["overview", "⌂", "Home"],
      ["markets", "⌁", "Markets"],
      ["wallet", "◈", "Wallet"],
      ["activity", "◷", "Activity"],
      ["settings", "⚙", "Settings"]
    ];

    items.forEach(([page, icon, label]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.vcPage = page;

      button.innerHTML =
        '<span aria-hidden="true">' + icon +
        '</span><small>' + label + '</small>';

      button.addEventListener("click", () => go(page));
      dock.appendChild(button);
    });

    const command = document.createElement("button");
    command.type = "button";
    command.className = "vc-dock-command";

    command.innerHTML =
      '<span aria-hidden="true">✦</span><small>Command</small>';

    command.addEventListener("click", toggleCommandWindow);

    dock.appendChild(command);
    document.body.appendChild(dock);
    syncDock();
  }

  function makeReorderable(parent, children, storageKey) {
    if (!parent || parent.dataset.vcReorderReady) return;

    parent.dataset.vcReorderReady = "1";

    let dragged = null;

    children.forEach(element => {
      element.draggable = true;
      element.classList.add("vc-reorderable");

      element.addEventListener("dragstart", event => {
        dragged = element;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", "vestora-card");
        element.classList.add("vc-dragging");
      });

      element.addEventListener("dragend", () => {
        element.classList.remove("vc-dragging");

        parent.querySelectorAll(".vc-drop-target").forEach(item =>
          item.classList.remove("vc-drop-target")
        );

        dragged = null;

        const order = Array.from(parent.children)
          .filter(item => item.classList.contains("vc-reorderable"))
          .map(item => children.indexOf(item));

        try {
          localStorage.setItem(storageKey, JSON.stringify(order));
        } catch (_) {}
      });

      element.addEventListener("dragover", event => {
        if (!dragged || dragged === element) return;
        event.preventDefault();
        element.classList.add("vc-drop-target");
      });

      element.addEventListener("dragleave", () =>
        element.classList.remove("vc-drop-target")
      );

      element.addEventListener("drop", event => {
        if (!dragged || dragged === element) return;

        event.preventDefault();
        element.classList.remove("vc-drop-target");

        const after =
          event.clientY >
          element.getBoundingClientRect().top + element.offsetHeight / 2;

        parent.insertBefore(dragged, after ? element.nextSibling : element);
      });
    });

    let saved = [];

    try {
      saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    } catch (_) {}

    if (Array.isArray(saved) && saved.length) {
      saved.forEach(index => {
        const item = children[index];
        if (item && item.parentElement === parent) {
          parent.appendChild(item);
        }
      });
    }
  }

  function addDragHandles() {
    if (!overview) return;

    const stats = overview.querySelector(".dashboard-stats");
    const quick = overview.querySelector(".quick");

    if (stats) {
      makeReorderable(
        stats,
        Array.from(stats.querySelectorAll(":scope > article")),
        "vestora-balance-card-order"
      );
    }

    if (quick) {
      makeReorderable(
        quick,
        Array.from(quick.querySelectorAll(":scope > button")),
        "vestora-quick-action-order"
      );
    }
  }

  function makeWindowDraggable(win) {
    const head = win.querySelector(".vc-window-head");
    let start = null;

    head.addEventListener("pointerdown", event => {
      if (event.target.closest("button")) return;

      const rect = win.getBoundingClientRect();

      start = {
        x: event.clientX,
        y: event.clientY,
        left: rect.left,
        top: rect.top
      };

      head.setPointerCapture(event.pointerId);
    });

    head.addEventListener("pointermove", event => {
      if (!start) return;

      win.style.left = Math.max(8, Math.min(
        innerWidth - win.offsetWidth - 8,
        start.left + event.clientX - start.x
      )) + "px";

      win.style.top = Math.max(
        8,
        Math.min(
          innerHeight - 80,
          start.top + event.clientY - start.y
        )
      ) + "px";

      win.style.right = "auto";
      win.style.bottom = "auto";
    });

    head.addEventListener("pointerup", () => {
      start = null;
    });

    head.addEventListener("pointercancel", () => {
      start = null;
    });
  }

  function updateCommandValues() {
    if ($("vcWindowUsd")) {
      $("vcWindowUsd").textContent =
        $("balance")?.textContent || "$0.00";
    }

    if ($("vcWindowVst")) {
      $("vcWindowVst").textContent =
        $("vstBalance")?.textContent || "0 VST";
    }

    if ($("vcWindowMarket")) {
      $("vcWindowMarket").textContent =
        $("marketPairTitle")?.textContent || "Open Markets";
    }
  }

  function toggleCommandWindow() {
    let win = $("vcCommandWindow");

    if (win) {
      win.classList.toggle("vc-window-hidden");
      return;
    }

    win = document.createElement("section");
    win.id = "vcCommandWindow";
    win.className = "vc-command-window";

    win.innerHTML =
      '<header class="vc-window-head">' +
      '<span><small>VESTORA</small><strong>Command centre</strong></span>' +
      '<span class="vc-window-controls">' +
      '<button type="button" data-minimize title="Minimize">−</button>' +
      '<button type="button" data-close title="Close">×</button>' +
      '</span></header>' +
      '<div class="vc-window-body">' +
      '<div class="vc-command-stat"><small>USD WALLET</small><strong id="vcWindowUsd">$0.00</strong></div>' +
      '<div class="vc-command-stat"><small>VST BALANCE</small><strong id="vcWindowVst">0 VST</strong></div>' +
      '<div class="vc-command-stat"><small>SELECTED MARKET</small><strong id="vcWindowMarket">Open Markets</strong></div>' +
      '<div class="vc-window-actions">' +
      '<button type="button" data-open="markets">Explore markets</button>' +
      '<button type="button" data-open="wallet">Open wallet</button>' +
      '<button type="button" data-open="activity">View activity</button>' +
      '<button type="button" data-open="settings">Profile & settings</button>' +
      '</div>' +
      '<small class="vc-window-note">Market displays do not change wallet balances.</small>' +
      '</div>' +
      '<span class="vc-window-resize" aria-hidden="true"></span>';

    document.body.appendChild(win);

    win.querySelector("[data-close]").addEventListener("click", () =>
      win.remove()
    );

    win.querySelector("[data-minimize]").addEventListener("click", () =>
      win.classList.toggle("vc-window-minimized")
    );

    win.querySelectorAll("[data-open]").forEach(button =>
      button.addEventListener("click", () => go(button.dataset.open))
    );

    makeWindowDraggable(win);
    updateCommandValues();
  }

  function init() {
    if (!app || !overview) return;

    addProfileCard();
    addDock();
    addDragHandles();

    const observer = new MutationObserver(() => {
      addProfileCard();
      addDock();
      addDragHandles();
      syncProfile();
      syncDock();
      updateCommandValues();
    });

    observer.observe(app, {
      attributes: true,
      attributeFilter: ["class"]
    });

    document.addEventListener("click", event => {
      if (event.target.closest(".app aside nav button,[data-page]")) {
        setTimeout(syncDock, 30);
      }

      if (event.target.closest("#markets,[data-go='markets']")) {
        setTimeout(updateCommandValues, 500);
      }
    });

    if (supabaseClient) {
      supabaseClient.auth.getSession().then(({ data }) => {
        currentUser = data?.session?.user || null;
        syncProfile();
      }).catch(console.warn);

      supabaseClient.auth.onAuthStateChange((_event, session) => {
        currentUser = session?.user || null;
        syncProfile();
        updateCommandValues();
      });
    }

    const valuesObserver = new MutationObserver(updateCommandValues);

    ["balance", "vstBalance", "marketPairTitle"].forEach(id => {
      if ($(id)) {
        valuesObserver.observe($(id), {
          childList: true,
          subtree: true,
          characterData: true
        });
      }
    });

    syncProfile();
    syncDock();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
