/* VESTORA — BALANCE COUNT-UP ANIMATION */
(() => {
  "use strict";

  const ids = [
    "balance",
    "balance2",
    "portfolioBalance",
    "vstBalance"
  ];

  const previous = new Map();
  const duration = 1500;

  function animate(el) {
    if (!el || el.dataset.counting === "true") return;

    const finalText = el.textContent.trim();
    const match = finalText.match(/^([^0-9-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/);

    if (!match) return;

    const target = Number(match[2].replace(/,/g, ""));
    if (!Number.isFinite(target)) return;

    const decimals = (match[2].split(".")[1] || "").length;
    const startValue = previous.has(el.id)
      ? previous.get(el.id) : 0;

    previous.set(el.id, target);

    if (Math.abs(target - startValue) < 0.00000001) return;

    el.dataset.counting = "true";
    const startTime = performance.now();

    function update(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      const value = startValue + (target - startValue) * eased;

      const formatted = new Intl.NumberFormat("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }).format(value);

      el.textContent = match[1] + formatted + match[3];

      if (progress < 1) {
        requestAnimationFrame(update);
      } else {
        el.textContent = finalText;
        delete el.dataset.counting;
      }
    }

    requestAnimationFrame(update);
  }

  function init() {
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;

      const observer = new MutationObserver(() => {
        if (el.dataset.counting !== "true") animate(el);
      });

      observer.observe(el, {
        childList: true,
        characterData: true,
        subtree: true
      });

      if (el.textContent.trim()) animate(el);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
