/* VESTORA — FULL SCREEN NUMBER ANIMATIONS */
(() => {
  "use strict";

  const DURATION = 1300;
  const NUMBER_PATTERN = /[-+]?\d[\d,]*(?:\.\d+)?/g;
  let scanQueued = false;

  function animateNumber(span, target) {
    if (span.dataset.animating === "true") return;

    const start = 0;
    const decimals = (target.split(".")[1] || "").length;
    const end = Number(target.replace(/,/g, ""));

    if (!Number.isFinite(end)) return;

    span.dataset.animating = "true";
    const startTime = performance.now();

    function frame(now) {
      const progress = Math.min((now - startTime) / DURATION, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      const value = start + (end - start) * eased;

      span.textContent = new Intl.NumberFormat("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }).format(value);

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        span.textContent = target;
        delete span.dataset.animating;
      }
    }

    requestAnimationFrame(frame);
  }

  function processTextNode(node) {
    const parent = node.parentElement;
    if (!parent || parent.closest(
      "script, style, textarea, input, select, option, canvas, svg, [data-no-count], [data-v-count]"
    )) return;

    const text = node.nodeValue;
    if (!text || !/\d/.test(text)) return;

    const matches = [...text.matchAll(NUMBER_PATTERN)];
    if (!matches.length) return;

    const fragment = document.createDocumentFragment();
    let lastIndex = 0;

    matches.forEach(match => {
      const value = match[0];
      const number = Number(value.replace(/,/g, ""));

      if (!Number.isFinite(number)) return;

      fragment.appendChild(
        document.createTextNode(text.slice(lastIndex, match.index))
      );

      const span = document.createElement("span");
      span.dataset.vCount = "true";
      span.textContent = value;
      fragment.appendChild(span);

      lastIndex = match.index + value.length;

      animateNumber(span, value);
    });

    fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
    node.parentNode.replaceChild(fragment, node);
  }

  function scanScreen() {
    scanQueued = false;

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    );

    const nodes = [];
    let node;

    while ((node = walker.nextNode())) {
      nodes.push(node);
    }

    nodes.forEach(processTextNode);
  }

  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(scanScreen);
  }

  function start() {
    queueScan();

    const observer = new MutationObserver(queueScan);
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true
    });

    // Recheck the screen after navigation and clicks.
    document.addEventListener("click", () => {
      setTimeout(queueScan, 100);
      setTimeout(queueScan, 500);
    }, true);

    window.addEventListener("popstate", queueScan);
    window.addEventListener("hashchange", queueScan);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
