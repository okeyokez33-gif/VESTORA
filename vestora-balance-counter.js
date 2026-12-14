/* VESTORA — SMART COUNT-UP ANIMATIONS */
(() => {
  "use strict";

  const DURATION = 450;
  const values = new Map();
  let scanPending = false;

  const numberPattern = /[-+]?\d[\d,]*(?:\.\d+)?/g;

  function getKey(parent, index, originalText) {
    const row = parent.closest(
      "[data-coin], .home-market-item, .market-coin-row, [id]"
    );

    let identity = "general";

    if (row) {
      identity =
        row.dataset.coin ||
        row.id ||
        row.textContent.replace(numberPattern, "").trim();
    }

    const label = originalText.replace(numberPattern, "").trim();

    return identity + "|" + label + "|" + index;
  }

  function format(value, decimals) {
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }).format(value);
  }

  function animate(span, targetText, key, replay = false) {
    const target = Number(targetText.replace(/,/g, ""));

    if (!Number.isFinite(target)) return;

    const decimals =
      (targetText.split(".")[1] || "").length;

    let record = values.get(key);

    if (!record) {
      record = {
        current: replay ? target : 0,
        target,
        frame: null
      };
      values.set(key, record);
    }

    if (record.frame !== null) {
      cancelAnimationFrame(record.frame);
      record.frame = null;
    }

    const start = replay ? 0 : record.current;
    const difference = target - start;

    record.target = target;

    if (Math.abs(difference) < 0.00000001) {
      record.current = target;
      span.textContent = targetText;
      return;
    }

    const started = performance.now();

    function step(now) {
      const progress = Math.min(
        (now - started) / DURATION,
        1
      );

      const eased = 1 - Math.pow(1 - progress, 3);

      const current = start + difference * eased;

      record.current = current;
      span.textContent = format(current, decimals);

      if (progress < 1) {
        record.frame = requestAnimationFrame(step);
      } else {
        record.current = target;
        record.frame = null;
        span.textContent = targetText;
      }
    }

    record.frame = requestAnimationFrame(step);
  }

  function processNode(node) {
    const parent = node.parentElement;

    if (!parent || parent.closest(
      "script, style, textarea, input, select, option, canvas, svg, [data-v-count]"
    )) return;

    const originalText = node.nodeValue;

    if (!originalText || !/\d/.test(originalText)) return;

    const matches = [...originalText.matchAll(numberPattern)];

    if (!matches.length) return;

    const fragment = document.createDocumentFragment();
    let last = 0;

    matches.forEach((match, index) => {
      const value = match[0];

      fragment.appendChild(
        document.createTextNode(
          originalText.slice(last, match.index)
        )
      );

      const span = document.createElement("span");
      const key = getKey(parent, index, originalText);

      span.dataset.vCount = "true";
      span.textContent = value;

      fragment.appendChild(span);

      animate(span, value, key);

      last = match.index + value.length;
    });

    fragment.appendChild(
      document.createTextNode(originalText.slice(last))
    );

    node.parentNode.replaceChild(fragment, node);
  }

  function scan() {
    scanPending = false;

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    );

    const nodes = [];
    let node;

    while ((node = walker.nextNode())) {
      nodes.push(node);
    }

    nodes.forEach(processNode);
  }

  function queueScan() {
    if (scanPending) return;

    scanPending = true;
    requestAnimationFrame(scan);
  }

  function replayVisibleNumbers() {
    document.querySelectorAll(
      ".page:not(.hide) [data-v-count], .admin-subview:not(.hide) [data-v-count]"
    ).forEach(span => {
      const parent = span.parentElement;
      if (!parent) return;

      const key = getKey(parent, 0, span.textContent);
      const target = span.textContent;

      animate(span, target, key, true);
    });
  }

  function start() {
    queueScan();

    const observer = new MutationObserver(queueScan);

    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true
    });

    document.addEventListener("click", event => {
      const navigation = event.target.closest(
        "[data-page], [data-go], [data-admin-view], [data-admin-back]"
      );

      if (!navigation) return;

      setTimeout(() => {
        queueScan();
        replayVisibleNumbers();
      }, 180);
    }, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
