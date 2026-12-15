(() => {
  "use strict";

  const STYLE = `
    .market-layout { align-items: stretch; }
    .market-side {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    #marketCoinRows {
      max-height: 390px;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: #65558f #11182b;
    }
    #marketCoinRows::-webkit-scrollbar { width: 5px; }
    #marketCoinRows::-webkit-scrollbar-thumb {
      background: #65558f;
      border-radius: 8px;
    }
    .market-list-hint {
      display: block;
      margin-top: 6px;
      color: #8490ad;
      font-size: 8px;
    }
    .market-coin-row { min-height: 45px; }
    @media(max-width:560px) {
      #marketCoinRows { max-height: 340px; }
    }
  `;

  function initialise() {
    const rows = document.getElementById("marketCoinRows");
    const search = document.getElementById("marketSearch");
    const heading = document.querySelector(".market-list-head");

    if (!rows || !search || !heading) return;

    if (!document.getElementById("vestoraCompactMarketStyle")) {
      const style = document.createElement("style");
      style.id = "vestoraCompactMarketStyle";
      style.textContent = STYLE;
      document.head.appendChild(style);
    }

    let hint = document.getElementById("marketListHint");

    if (!hint) {
      hint = document.createElement("span");
      hint.id = "marketListHint";
      hint.className = "market-list-hint";
      heading.querySelector("div")?.appendChild(hint);
    }

    function updateList() {
      const query = search.value.trim();
      const coins = [...rows.querySelectorAll(".market-coin-row")];
      const limit = query ? coins.length : 8;

      coins.forEach((coin, index) => {
        coin.hidden = index >= limit;
      });

      if (hint) {
        hint.textContent = query
          ? `${coins.length} matching result${coins.length === 1 ? "" : "s"}`
          : `Showing ${Math.min(8, coins.length)} coins · Search all markets`;
      }
    }

    search.addEventListener("input", updateList);

    const observer = new MutationObserver(updateList);
    observer.observe(rows, { childList: true, subtree: true });

    updateList();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialise);
  } else {
    initialise();
  }
})();
