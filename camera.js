/**
 * CITY CHAOS - Phase 2 & 3: Smooth Top-Down Following Camera
 * Smoothly follows either the walking player or the active vehicle with
 * speed-adaptive zoom-out, directional look-ahead, and world-boundary clamping.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { clamp } = CC.MathUtil;

  function createCamera(world, startX, startY) {
    const W = world.config.width;
    const H = world.config.height;

    const camera = {
      x: startX,
      y: startY,
      zoom: 1.0,
      baseZoom: 1.0,
      minZoom: 0.42,
      maxZoom: 1.6,
      lookX: 0,
      lookY: 0,
    };

    function setResponsiveDefaultZoom(viewW, viewH) {
      const minDim = Math.min(viewW, viewH);
      camera.baseZoom = clamp(minDim / 640, 0.72, 1.08);
      camera.zoom = camera.baseZoom;
    }

    function setZoom(nextZoom) {
      camera.baseZoom = clamp(nextZoom, camera.minZoom, camera.maxZoom);
      camera.zoom = camera.baseZoom;
    }

    function clampToWorld(x, y, viewW, viewH) {
      const halfW = viewW / (2 * camera.zoom);
      const halfH = viewH / (2 * camera.zoom);
      const cx = halfW * 2 >= W ? W * 0.5 : clamp(x, halfW, W - halfW);
      const cy = halfH * 2 >= H ? H * 0.5 : clamp(y, halfH, H - halfH);
      return { x: cx, y: cy };
    }

    function update(dt, playerState, viewW, viewH) {
      const activeVehicle = playerState.inVehicle ? playerState.inVehicle.state : null;

      let focusX = playerState.x;
      let focusY = playerState.y;
      let targetLookX = 0;
      let targetLookY = 0;
      let targetZoom = camera.baseZoom;

      if (activeVehicle) {
        focusX = activeVehicle.x;
        focusY = activeVehicle.y;
        const speed = Math.hypot(activeVehicle.vx, activeVehicle.vy);
        const speedRatio = clamp(speed / activeVehicle.spec.maxSpeed, 0, 1);

        if (speed > 20) {
          targetLookX = (activeVehicle.vx / speed) * 145 * speedRatio;
          targetLookY = (activeVehicle.vy / speed) * 145 * speedRatio;
        }
        // Smoothly pull camera out at higher driving speeds for road visibility
        targetZoom = clamp(
          camera.baseZoom * (0.88 - 0.22 * speedRatio),
          camera.minZoom,
          camera.maxZoom
        );
      } else {
        const speedRatio = playerState.speedRatio || 0;
        if (speedRatio > 0.05) {
          targetLookX = Math.cos(playerState.angle) * 56 * speedRatio;
          targetLookY = Math.sin(playerState.angle) * 56 * speedRatio;
        }
      }

      const zoomFactor = 1 - Math.exp(-3.8 * dt);
      camera.zoom += (targetZoom - camera.zoom) * zoomFactor;

      const lookFactor = 1 - Math.exp(-4.5 * dt);
      camera.lookX += (targetLookX - camera.lookX) * lookFactor;
      camera.lookY += (targetLookY - camera.lookY) * lookFactor;

      const targetX = focusX + camera.lookX;
      const targetY = focusY + camera.lookY;

      const followRate = activeVehicle ? 11.5 : 9.0;
      const followFactor = 1 - Math.exp(-followRate * dt);
      const rawX = camera.x + (targetX - camera.x) * followFactor;
      const rawY = camera.y + (targetY - camera.y) * followFactor;

      const clamped = clampToWorld(rawX, rawY, viewW, viewH);
      camera.x = clamped.x;
      camera.y = clamped.y;
    }

    function snapTo(x, y, viewW, viewH) {
      camera.lookX = 0;
      camera.lookY = 0;
      const clamped = clampToWorld(x, y, viewW, viewH);
      camera.x = clamped.x;
      camera.y = clamped.y;
    }

    function updateCutscene(dt, targetX, targetY, targetZoom, viewW, viewH) {
      const z = clamp(targetZoom || camera.baseZoom, 0.35, camera.maxZoom);
      camera.zoom += (z - camera.zoom) * (1 - Math.exp(-3.6 * dt));
      const rate = 1 - Math.exp(-4.8 * dt);
      const rawX = camera.x + (targetX - camera.x) * rate;
      const rawY = camera.y + (targetY - camera.y) * rate;
      const clamped = clampToWorld(rawX, rawY, viewW, viewH);
      camera.x = clamped.x;
      camera.y = clamped.y;
    }

    return {
      state: camera,
      setResponsiveDefaultZoom,
      setZoom,
      update,
      updateCutscene,
      snapTo,
    };
  }

  CC.Camera = {
    create: createCamera,
  };
})(typeof window !== "undefined" ? window : globalThis);
