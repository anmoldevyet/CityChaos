/**
 * CITY CHAOS - Phase 2 & 3: Exploration & Driving HUD
 * Displays current district, animated district transition banner, optional dev coordinates,
 * vehicle entry proximity prompt, and minimal arcade vehicle HUD (name, speed, exit).
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function createHUD(world, camera, minimap) {
    const elLocDistrict = document.getElementById("loc-district");
    const elLocDot = document.getElementById("loc-dot");
    const elLocSub = document.getElementById("loc-sub");
    const elDevCoords = document.getElementById("dev-coords");
    const elBanner = document.getElementById("district-banner");
    const elBannerName = document.getElementById("banner-name");
    const elBannerSub = document.getElementById("banner-sub");
    const elMapModal = document.getElementById("worldmap-modal");
    const btnCoords = document.getElementById("btn-coords");
    const btnMapOpen = document.getElementById("minimap-btn");
    const btnMapClose = document.getElementById("btn-close-map");
    const btnZoomIn = document.getElementById("btn-zin");
    const btnZoomOut = document.getElementById("btn-zout");

    const elPrompt = document.getElementById("interact-prompt");
    const elVehicleHud = document.getElementById("vehicle-hud");
    const elVehName = document.getElementById("veh-name");
    const elVehCat = document.getElementById("veh-cat");
    const elVehSpeed = document.getElementById("veh-speed");
    const elVehBar = document.getElementById("veh-speed-bar");

    let lastDistrictId = null;
    let bannerTimer = 0;
    let mapOpen = false;
    let showCoords = false;

    function toggleCoords(force) {
      showCoords = typeof force === "boolean" ? force : !showCoords;
      if (elDevCoords) {
        elDevCoords.classList.toggle("visible", showCoords);
      }
      if (btnCoords) {
        btnCoords.classList.toggle("active", showCoords);
      }
    }

    function toggleMap(force) {
      mapOpen = typeof force === "boolean" ? force : !mapOpen;
      if (elMapModal) {
        elMapModal.classList.toggle("open", mapOpen);
        elMapModal.setAttribute("aria-hidden", String(!mapOpen));
      }
    }

    if (btnCoords) btnCoords.addEventListener("click", () => toggleCoords());
    if (btnMapOpen) btnMapOpen.addEventListener("click", () => toggleMap(true));
    if (btnMapClose) btnMapClose.addEventListener("click", () => toggleMap(false));
    if (elMapModal) {
      elMapModal.addEventListener("click", (e) => {
        if (e.target === elMapModal) toggleMap(false);
      });
    }
    if (btnZoomIn) {
      btnZoomIn.addEventListener("click", () =>
        camera.setZoom(camera.state.baseZoom * 1.18)
      );
    }
    if (btnZoomOut) {
      btnZoomOut.addEventListener("click", () =>
        camera.setZoom(camera.state.baseZoom / 1.18)
      );
    }

    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyM") {
        e.preventDefault();
        toggleMap();
      } else if (e.code === "KeyC") {
        toggleCoords();
      } else if (e.code === "Escape" && mapOpen) {
        toggleMap(false);
      }
    });

    function showDistrictBanner(district) {
      if (!elBanner || !district) return;
      elBannerName.textContent = district.name.toUpperCase();
      elBannerSub.textContent = district.subtitle;
      elBanner.style.borderColor = district.color;
      elBannerName.style.color = district.color;
      elBanner.classList.add("show");
      bannerTimer = 3.2;
    }

    function update(dt, playerState, elapsed, nearbyVehicle, mapMarkers) {
      const activeVehicle = playerState.inVehicle ? playerState.inVehicle.state : null;
      const trackX = activeVehicle ? activeVehicle.x : playerState.x;
      const trackY = activeVehicle ? activeVehicle.y : playerState.y;

      const info = world.getLocationInfo(trackX, trackY);
      const d = info.district;

      if (d && d.id !== lastDistrictId) {
        const isFirst = lastDistrictId === null;
        lastDistrictId = d.id;
        if (elLocDistrict) elLocDistrict.textContent = d.name;
        if (elLocDot) elLocDot.style.background = d.color;
        if (elLocSub) elLocSub.textContent = d.subtitle;
        if (!isFirst) {
          showDistrictBanner(d);
        }
      } else if (!d && lastDistrictId !== "bay") {
        lastDistrictId = "bay";
        if (elLocDistrict) elLocDistrict.textContent = "Aurelia Bay";
        if (elLocDot) elLocDot.style.background = "#38bdf8";
        if (elLocSub) elLocSub.textContent = "Coastal Waterfront";
      }

      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0 && elBanner) {
          elBanner.classList.remove("show");
        }
      }

      if (showCoords && elDevCoords) {
        const flags = [];
        if (playerState.onBridge) flags.push("BRIDGE");
        if (playerState.inTunnel) flags.push("TUNNEL");
        const suffix = flags.length ? ` · ${flags.join("/")}` : "";
        elDevCoords.textContent = `X:${info.x}  Y:${info.y}  [${info.cx},${info.cy}]  ${Math.round(
          camera.state.zoom * 100
        )}%${suffix}`;
      }

      // Contextual entry prompt when on foot near a parked vehicle or interactive location
      if (elPrompt) {
        if (!activeVehicle && nearbyVehicle) {
          if (nearbyVehicle.label) {
            elPrompt.textContent = nearbyVehicle.label;
          } else {
            const vs = nearbyVehicle.state;
            elPrompt.textContent = `Press E / ACT · ${vs.name} (${vs.category})`;
          }
          elPrompt.classList.add("visible");
        } else {
          elPrompt.classList.remove("visible");
        }
      }

      // Minimal driving HUD
      if (elVehicleHud) {
        if (activeVehicle) {
          elVehicleHud.classList.add("visible");
          if (elVehName) elVehName.textContent = activeVehicle.name.toUpperCase();
          if (elVehCat) elVehCat.textContent = activeVehicle.category;
          const absSpeed = Math.abs(activeVehicle.speed);
          const mph = Math.round(absSpeed / 6.8);
          if (elVehSpeed) {
            elVehSpeed.textContent = activeVehicle.speed < -15 ? `${mph} REV` : `${mph} MPH`;
          }
          if (elVehBar) {
            const pct = Math.min(100, Math.round((absSpeed / activeVehicle.spec.maxSpeed) * 100));
            elVehBar.style.width = `${pct}%`;
          }
        } else {
          elVehicleHud.classList.remove("visible");
        }
      }

      minimap.renderMini(
        {
          x: trackX,
          y: trackY,
          angle: activeVehicle ? activeVehicle.angle : playerState.angle,
        },
        mapMarkers
      );
      if (mapOpen) {
        minimap.renderFullOverlay(
          {
            x: trackX,
            y: trackY,
            angle: activeVehicle ? activeVehicle.angle : playerState.angle,
          },
          elapsed,
          mapMarkers
        );
      }
    }

    return {
      update,
      isMapOpen: () => mapOpen,
      toggleMap,
      toggleCoords,
      getCurrentDistrictId: () => lastDistrictId,
    };
  }

  CC.HUD = {
    create: createHUD,
  };
})(typeof window !== "undefined" ? window : globalThis);
