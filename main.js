/**
 * CITY CHAOS - Phase 2 Entry Point
 * Launches the explorable open-world Solara Bay environment.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function boot() {
    CC.instance = CC.Game.create();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
