/**
 * CITY CHAOS - Phase 1: Map Preview Camera, Pan/Zoom & Developer Inspector UI
 * Supports desktop mouse drag/wheel and mobile touch pan/pinch-to-zoom.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { clamp, lerp } = CC.MathUtil;

  function createPreviewController(canvas, world, renderer) {
    const ctx = canvas.getContext("2d");

    const state = {
      width: 1280,
      height: 720,
      dpr: 1,
      camera: {
        x: world.config.width * 0.5,
        y: world.config.height * 0.5,
        zoom: 0.08,
      },
      target: null, // { x, y, zoom } for smooth fly-to animations
      flags: {
        showBoundaries: true,
        showLabels: true,
        showLandmarks: true,
        showChunks: false,
      },
      cursorWorld: { x: world.config.width * 0.5, y: world.config.height * 0.5 },
      dirty: true,
    };

    const minZoom = () => getFitZoom() * 0.72;
    const maxZoom = 1.85;

    function getFitZoom() {
      const topPad = state.width < 780 ? 72 : 112;
      const botPad = state.width < 780 ? 105 : 64;
      const sidePad = 36;
      const zx = (state.width - sidePad) / world.config.width;
      const zy = (state.height - topPad - botPad) / world.config.height;
      return Math.max(0.03, Math.min(zx, zy));
    }

    function fitFullWorld(immediate) {
      const zoom = getFitZoom();
      const topPad = state.width < 780 ? 72 : 112;
      const botPad = state.width < 780 ? 105 : 64;
      const yBias = (topPad - botPad) * 0.5 / zoom;
      const target = {
        x: world.config.width * 0.5,
        y: world.config.height * 0.5 - yBias,
        zoom,
      };
      state.cursorWorld = { x: world.config.width * 0.5, y: world.config.height * 0.5 };
      if (immediate) {
        state.camera.x = target.x;
        state.camera.y = target.y;
        state.camera.zoom = target.zoom;
        state.target = null;
      } else {
        state.target = target;
      }
      updateHudReadout();
      requestRender();
    }

    function flyTo(x, y, zoom) {
      const cx = clamp(x, 0, world.config.width);
      const cy = clamp(y, 0, world.config.height);
      state.target = {
        x: cx,
        y: cy,
        zoom: clamp(zoom, minZoom(), maxZoom),
      };
      state.cursorWorld = { x: cx, y: cy };
      updateHudReadout();
      requestRender();
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      state.width = Math.max(1, Math.floor(rect.width));
      state.height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(state.width * state.dpr);
      canvas.height = Math.floor(state.height * state.dpr);
      requestRender();
    }

    function screenToWorld(sx, sy) {
      return {
        x: (sx - state.width * 0.5) / state.camera.zoom + state.camera.x,
        y: (sy - state.height * 0.5) / state.camera.zoom + state.camera.y,
      };
    }

    function zoomAt(sx, sy, factor) {
      state.target = null;
      const before = screenToWorld(sx, sy);
      const nextZoom = clamp(state.camera.zoom * factor, minZoom(), maxZoom);
      state.camera.zoom = nextZoom;
      const after = screenToWorld(sx, sy);
      state.camera.x = clamp(state.camera.x + (before.x - after.x), -800, world.config.width + 800);
      state.camera.y = clamp(state.camera.y + (before.y - after.y), -800, world.config.height + 800);
      requestRender();
    }

    // =========================================================================
    // POINTER & TOUCH INTERACTION (Drag + Wheel + Pinch-to-Zoom)
    // =========================================================================
    const pointers = new Map();
    let lastPinchDist = 0;
    let isDragging = false;

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      state.target = null;
      if (pointers.size === 1) {
        isDragging = true;
        canvas.classList.add("grabbing");
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      state.cursorWorld = screenToWorld(sx, sy);
      updateHudReadout();

      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1 && isDragging) {
        state.camera.x = clamp(
          state.camera.x - dx / state.camera.zoom,
          -1200,
          world.config.width + 1200
        );
        state.camera.y = clamp(
          state.camera.y - dy / state.camera.zoom,
          -1200,
          world.config.height + 1200
        );
        requestRender();
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (lastPinchDist > 0 && d > 0) {
          const midX = (pts[0].x + pts[1].x) * 0.5 - rect.left;
          const midY = (pts[0].y + pts[1].y) * 0.5 - rect.top;
          zoomAt(midX, midY, d / lastPinchDist);
        }
        lastPinchDist = d;
      }
    });

    function releasePointer(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = 0;
      if (pointers.size === 0) {
        isDragging = false;
        canvas.classList.remove("grabbing");
      }
    }
    canvas.addEventListener("pointerup", releasePointer);
    canvas.addEventListener("pointercancel", releasePointer);

    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        zoomAt(sx, sy, factor);
      },
      { passive: false }
    );

    // Keyboard inspection shortcuts (camera only)
    window.addEventListener("keydown", (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
      const panStep = 240 / state.camera.zoom;
      if (e.key === "=" || e.key === "+") zoomAt(state.width * 0.5, state.height * 0.5, 1.25);
      else if (e.key === "-" || e.key === "_") zoomAt(state.width * 0.5, state.height * 0.5, 0.8);
      else if (e.key === "0") fitFullWorld(false);
      else if (e.key === "ArrowLeft" || e.key === "a") {
        state.target = null;
        state.camera.x -= panStep;
        requestRender();
      } else if (e.key === "ArrowRight" || e.key === "d") {
        state.target = null;
        state.camera.x += panStep;
        requestRender();
      } else if (e.key === "ArrowUp" || e.key === "w") {
        state.target = null;
        state.camera.y -= panStep;
        requestRender();
      } else if (e.key === "ArrowDown" || e.key === "s") {
        state.target = null;
        state.camera.y += panStep;
        requestRender();
      }
    });

    // =========================================================================
    // UI WIRING (District Quick-Jump, Legend, Toggles, Scale Bar, Readout)
    // =========================================================================
    const elCoords = document.getElementById("hud-coords");
    const elDistrict = document.getElementById("hud-district");
    const elZoom = document.getElementById("hud-zoom");
    const elScaleBar = document.getElementById("scale-bar");
    const elScaleLabel = document.getElementById("scale-label");
    const elDistrictSelect = document.getElementById("district-jump");
    const elDistrictInfo = document.getElementById("district-info");

    function populateUI() {
      const chipsWrap = document.getElementById("district-chips");
      if (chipsWrap) {
        chipsWrap.innerHTML = "";
        for (const d of world.districts.list) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "chip";
          btn.innerHTML = `<span class="dot" style="background:${d.color}"></span>${d.name}`;
          btn.title = d.subtitle;
          btn.addEventListener("click", () => {
            const z = d.id === "countryside" ? 0.14 : d.id === "downtown" ? 0.34 : 0.28;
            flyTo(d.labelPos.x, d.labelPos.y, z);
            showDistrictDetails(d);
          });
          chipsWrap.appendChild(btn);
        }
      }

      if (elDistrictSelect) {
        elDistrictSelect.innerHTML = '<option value="">Jump to Landmark / District…</option>';
        const dGroup = document.createElement("optgroup");
        dGroup.label = "Districts (7)";
        for (const d of world.districts.list) {
          const opt = document.createElement("option");
          opt.value = `d:${d.id}`;
          opt.textContent = d.name;
          dGroup.appendChild(opt);
        }
        elDistrictSelect.appendChild(dGroup);

        const lGroup = document.createElement("optgroup");
        lGroup.label = `Major Landmarks (${world.zones.landmarks.length})`;
        for (const lm of world.zones.landmarks) {
          const opt = document.createElement("option");
          opt.value = `l:${lm.id}`;
          opt.textContent = lm.name;
          lGroup.appendChild(opt);
        }
        elDistrictSelect.appendChild(lGroup);

        elDistrictSelect.addEventListener("change", () => {
          const val = elDistrictSelect.value;
          if (!val) return;
          if (val.startsWith("d:")) {
            const d = world.districts.getDistrictById(val.slice(2));
            if (d) {
              flyTo(d.labelPos.x, d.labelPos.y, d.id === "countryside" ? 0.14 : 0.3);
              showDistrictDetails(d);
            }
          } else if (val.startsWith("l:")) {
            const lm = world.zones.landmarks.find((x) => x.id === val.slice(2));
            if (lm) {
              flyTo(lm.x, lm.y, 0.55);
              if (elDistrictInfo) {
                elDistrictInfo.textContent = `${lm.name} — ${lm.description}`;
              }
            }
          }
          elDistrictSelect.value = "";
        });
      }

      const btnFit = document.getElementById("btn-fit");
      if (btnFit) btnFit.addEventListener("click", () => fitFullWorld(false));

      const btnZoomIn = document.getElementById("btn-zin");
      if (btnZoomIn) {
        btnZoomIn.addEventListener("click", () =>
          zoomAt(state.width * 0.5, state.height * 0.5, 1.35)
        );
      }

      const btnZoomOut = document.getElementById("btn-zout");
      if (btnZoomOut) {
        btnZoomOut.addEventListener("click", () =>
          zoomAt(state.width * 0.5, state.height * 0.5, 1 / 1.35)
        );
      }

      bindToggle("tog-bounds", "showBoundaries");
      bindToggle("tog-labels", "showLabels");
      bindToggle("tog-landmarks", "showLandmarks");
      bindToggle("tog-chunks", "showChunks");

      const btnLegend = document.getElementById("btn-legend");
      const legendPanel = document.getElementById("legend-panel");
      if (btnLegend && legendPanel) {
        if (window.innerWidth < 900) {
          legendPanel.classList.add("collapsed");
          btnLegend.setAttribute("aria-expanded", "false");
        }
        btnLegend.addEventListener("click", () => {
          legendPanel.classList.toggle("collapsed");
          btnLegend.setAttribute(
            "aria-expanded",
            String(!legendPanel.classList.contains("collapsed"))
          );
        });
      }

      // World stats summary in footer of legend
      const statsEl = document.getElementById("world-stats");
      if (statsEl) {
        const s = world.getStats();
        statsEl.textContent = `${s.worldWidth}×${s.worldHeight}u · ${s.chunkCount} chunks (${s.chunkSize}u) · ${s.roadSegments} roads · ${s.buildings} buildings`;
      }
    }

    function showDistrictDetails(d) {
      if (elDistrictInfo && d) {
        elDistrictInfo.textContent = `${d.name} (${d.subtitle}): ${d.description}`;
      }
    }

    function bindToggle(elId, flagKey) {
      const el = document.getElementById(elId);
      if (!el) return;
      el.checked = Boolean(state.flags[flagKey]);
      el.addEventListener("change", () => {
        state.flags[flagKey] = el.checked;
        requestRender();
      });
    }

    function updateHudReadout() {
      const info = world.getLocationInfo(state.cursorWorld.x, state.cursorWorld.y);
      if (elCoords) {
        elCoords.textContent = `X:${info.x}  Y:${info.y}  [Chunk ${info.cx},${info.cy}]`;
      }
      if (elDistrict) {
        if (info.isWater && (!info.district || info.district.id === "harbour" || info.district.id === "commercial" || info.district.id === "airport")) {
          elDistrict.textContent = info.district
            ? `${info.district.name} (Water)`
            : "Aurelia Bay (Water)";
        } else {
          elDistrict.textContent = info.district ? info.district.name : "Aurelia Bay";
        }
      }
      if (elZoom) {
        elZoom.textContent = `${Math.round(state.camera.zoom * 100)}%`;
      }
      if (elScaleBar && elScaleLabel) {
        const steps = [100, 250, 500, 1000, 2000, 4000];
        let chosen = 500;
        for (const s of steps) {
          const px = s * state.camera.zoom;
          if (px >= 55 && px <= 145) {
            chosen = s;
            break;
          }
          if (px < 55) chosen = s;
        }
        elScaleBar.style.width = `${Math.round(clamp(chosen * state.camera.zoom, 36, 150))}px`;
        elScaleLabel.textContent = `${chosen}u`;
      }
    }

    // =========================================================================
    // RENDER LOOP (On-Demand + Smooth Fly-To + Chunk Budget Completion)
    // =========================================================================
    let rafId = 0;

    function requestRender() {
      state.dirty = true;
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function tick() {
      rafId = 0;

      if (state.target) {
        const t = state.target;
        state.camera.x = lerp(state.camera.x, t.x, 0.18);
        state.camera.y = lerp(state.camera.y, t.y, 0.18);
        state.camera.zoom = lerp(state.camera.zoom, t.zoom, 0.18);
        if (
          Math.abs(state.camera.x - t.x) < 1.5 &&
          Math.abs(state.camera.y - t.y) < 1.5 &&
          Math.abs(state.camera.zoom - t.zoom) < 0.001
        ) {
          state.camera.x = t.x;
          state.camera.y = t.y;
          state.camera.zoom = t.zoom;
          state.target = null;
        } else {
          state.dirty = true;
        }
      }

      if (state.dirty) {
        state.dirty = false;
        ctx.save();
        ctx.scale(state.dpr, state.dpr);
        const res = renderer.render(ctx, state.width, state.height, state.camera, state.flags);
        ctx.restore();
        updateHudReadout();

        if (res.pendingChunks || state.target) {
          requestRender();
        }
      }
    }

    window.addEventListener("resize", resize);
    populateUI();
    resize();
    fitFullWorld(true);

    return {
      fitFullWorld,
      flyTo,
      state,
    };
  }

  CC.Preview = {
    create: createPreviewController,
  };
})(typeof window !== "undefined" ? window : globalThis);
