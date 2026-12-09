/**
 * CITY CHAOS - Fullscreen API & Responsive Display Controller
 * Provides cross-browser fullscreen entry/exit directly from user gestures,
 * synchronized fullscreenchange UI updates, dynamic expand/compress icons,
 * and graceful handling for unsupported or rejected environments.
 */
(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  var EXPAND_SVG =
    '<svg class="fs-ico" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="5 2 2 2 2 5"></polyline>' +
    '<polyline points="11 2 14 2 14 5"></polyline>' +
    '<polyline points="14 11 14 14 11 14"></polyline>' +
    '<polyline points="2 11 2 14 5 14"></polyline>' +
    "</svg>";

  var COMPRESS_SVG =
    '<svg class="fs-ico" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="2 5 5 5 5 2"></polyline>' +
    '<polyline points="14 5 11 5 11 2"></polyline>' +
    '<polyline points="11 14 11 11 14 11"></polyline>' +
    '<polyline points="5 14 5 11 2 11"></polyline>' +
    "</svg>";

  function createFullscreenManager(opts) {
    var cfg = opts || {};
    var doc = cfg.document || (typeof document !== "undefined" ? document : null);
    var targetEl = cfg.targetEl || (doc ? doc.documentElement : null);
    var buttons = [];
    var listeners = [];

    function getFullscreenElement() {
      if (!doc) return null;
      return (
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement ||
        null
      );
    }

    function isFullscreen() {
      return Boolean(getFullscreenElement());
    }

    function isSupported() {
      if (!doc || !targetEl) return false;
      var hasReq = Boolean(
        targetEl.requestFullscreen ||
          targetEl.webkitRequestFullscreen ||
          targetEl.mozRequestFullScreen ||
          targetEl.msRequestFullscreen
      );
      if (!hasReq) return false;
      if (doc.fullscreenEnabled === false || doc.webkitFullscreenEnabled === false) {
        return false;
      }
      return true;
    }

    function getIconSvg(active) {
      return active ? COMPRESS_SVG : EXPAND_SVG;
    }

    function updateButtonEl(btn, active, supported) {
      if (!btn) return;
      var label = btn.getAttribute("data-fs-label") || "";
      var activeLabel = btn.getAttribute("data-fs-active-label") || label;
      var text = active ? activeLabel : label;
      btn.innerHTML = getIconSvg(active) + (text ? '<span class="fs-lbl">' + text + "</span>" : "");
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.title = !supported
        ? "Fullscreen not supported on this browser"
        : (active ? "Exit Fullscreen" : "Enter Fullscreen");
      if (!supported) btn.classList.add("fs-unsupported");
      else btn.classList.remove("fs-unsupported");
    }

    function syncUI() {
      var active = isFullscreen();
      var supported = isSupported();
      if (doc && doc.body && doc.body.classList) {
        doc.body.classList.toggle("is-fullscreen", active);
      }
      for (var i = 0; i < buttons.length; i++) {
        updateButtonEl(buttons[i], active, supported);
      }
      for (var j = 0; j < listeners.length; j++) {
        listeners[j](active, supported);
      }
    }

    function handleRejected(err) {
      syncUI();
      if (cfg.onUnavailable) {
        cfg.onUnavailable(err);
      }
      return false;
    }

    function enter() {
      if (!isSupported()) {
        return Promise.resolve(handleRejected(new Error("Fullscreen API unsupported")));
      }
      var reqFn =
        targetEl.requestFullscreen ||
        targetEl.webkitRequestFullscreen ||
        targetEl.mozRequestFullScreen ||
        targetEl.msRequestFullscreen;
      try {
        var res = reqFn.call(targetEl);
        if (res && typeof res.then === "function") {
          return res.then(
            function () {
              syncUI();
              return true;
            },
            handleRejected
          );
        }
        syncUI();
        return Promise.resolve(true);
      } catch (e) {
        return Promise.resolve(handleRejected(e));
      }
    }

    function exit() {
      if (!doc || !isFullscreen()) {
        syncUI();
        return Promise.resolve(true);
      }
      var exitFn =
        doc.exitFullscreen ||
        doc.webkitExitFullscreen ||
        doc.mozCancelFullScreen ||
        doc.msExitFullscreen;
      if (!exitFn) return Promise.resolve(false);
      try {
        var res = exitFn.call(doc);
        if (res && typeof res.then === "function") {
          return res.then(
            function () {
              syncUI();
              return true;
            },
            handleRejected
          );
        }
        syncUI();
        return Promise.resolve(true);
      } catch (e) {
        return Promise.resolve(handleRejected(e));
      }
    }

    function toggle() {
      return isFullscreen() ? exit() : enter();
    }

    function registerButton(btn) {
      if (!btn) return;
      if (buttons.indexOf(btn) === -1) buttons.push(btn);
      btn.addEventListener("click", function () {
        toggle();
      });
      updateButtonEl(btn, isFullscreen(), isSupported());
    }

    function onChange(cb) {
      if (typeof cb === "function") listeners.push(cb);
    }

    if (doc && doc.addEventListener) {
      doc.addEventListener("fullscreenchange", syncUI);
      doc.addEventListener("webkitfullscreenchange", syncUI);
      doc.addEventListener("mozfullscreenchange", syncUI);
      doc.addEventListener("MSFullscreenChange", syncUI);
    }

    if (cfg.buttons) {
      for (var b = 0; b < cfg.buttons.length; b++) {
        registerButton(cfg.buttons[b]);
      }
    }
    if (cfg.onChange) onChange(cfg.onChange);
    syncUI();

    return {
      isSupported: isSupported,
      isFullscreen: isFullscreen,
      enter: enter,
      exit: exit,
      toggle: toggle,
      registerButton: registerButton,
      onChange: onChange,
      syncUI: syncUI,
      getIconSvg: getIconSvg
    };
  }

  CC.Fullscreen = { create: createFullscreenManager };
})(typeof window !== "undefined" ? window : globalThis);
