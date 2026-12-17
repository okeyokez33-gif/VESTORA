/* VESTORA mobile navigation icons
   Adds polished inline SVG icons to the existing sidebar buttons.
   Keeps the original data-page values, click handlers, and access rules intact. */
(() => {
  "use strict";

  const NAV_ITEMS = {
    overview: {
      label: "Overview",
      icon: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>'
    },
    markets: {
      label: "Markets",
      icon: '<path d="M3 19.5h18"/><path d="M5.5 16V12.5"/><path d="M10 16V8.5"/><path d="M14.5 16V5"/><path d="M19 16V9.5"/><path d="m4 9 5-4 4 2 6-5"/>'
    },
    wallet: {
      label: "Wallet & deposits",
      icon: '<rect x="3" y="5" width="18" height="15" rx="2.5"/><path d="M3 8.5h18"/><path d="M16 14h.01"/><path d="M3 5.5 17 3"/>'
    },
    activity: {
      label: "Activity",
      icon: '<path d="M3.5 12a8.5 8.5 0 1 0 2.2-5.7"/><path d="M3.5 4.5v4.8h4.8"/><path d="M12 7v5l3.4 2"/>'
    },
    admin: {
      label: "Admin panel",
      icon: '<path d="M12 3 19 6v5.2c0 4.6-2.8 7.8-7 9.8-4.2-2-7-5.2-7-9.8V6l7-3Z"/><path d="m9 12 2 2 4-4"/>'
    },
    settings: {
      label: "Settings",
      icon: '<path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z"/><path d="m19.2 13.8 1.1.9-1.5 2.6-1.4-.5a7.7 7.7 0 0 1-1.6.9l-.3 1.5h-3l-.3-1.5a7.7 7.7 0 0 1-1.6-.9l-1.4.5-1.5-2.6 1.1-.9a7 7 0 0 1 0-1.8l-1.1-.9 1.5-2.6 1.4.5a7.7 7.7 0 0 1 1.6-.9l.3-1.5h3l.3 1.5a7.7 7.7 0 0 1 1.6.9l1.4-.5 1.5 2.6-1.1.9a7 7 0 0 1 0 1.8Z"/>'
    }
  };

  function enhanceNavigation() {
    const nav = document.querySelector(".app > aside nav");
    if (!nav) return;

    nav.querySelectorAll("button[data-page]").forEach(button => {
      const page = button.dataset.page;
      const item = NAV_ITEMS[page];
      if (!item || button.dataset.vestoraMobileReady === "1") return;

      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.9");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      svg.classList.add("vestora-mobile-icon");
      svg.innerHTML = item.icon;

      const label = document.createElement("span");
      label.className = "vestora-nav-label";
      label.textContent = item.label;

      button.replaceChildren(svg, label);
      button.setAttribute("aria-label", item.label);
      button.setAttribute("title", item.label);
      button.dataset.vestoraMobileReady = "1";
    });
  }

  function start() {
    enhanceNavigation();

    const app = document.querySelector(".app");
    if (!app || app.dataset.vestoraMobileNavObserver === "1") return;

    app.dataset.vestoraMobileNavObserver = "1";
    const observer = new MutationObserver(() => enhanceNavigation());
    observer.observe(app, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
