/**
 * CITY CHAOS - Phase 4: Pedestrian Entity & Lightweight Top-Down Sprite
 * Renders district-varied pedestrians with smooth stride animation and
 * LOD simplification when zoomed out for mobile performance.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function createPedestrian(id, x, y, angle, opts) {
    const o = opts || {};
    const ped = {
      id,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: angle || 0,
      radius: o.radius || 8.5,
      walkSpeed: o.walkSpeed || 68,
      evadeSpeed: o.evadeSpeed || 158,
      walkCycle: o.walkCycle || 0,
      speedRatio: 0,
      mode: "walk", // "walk" | "idle" | "wait_cross" | "evade"
      idleTimer: 0,
      idleBias: o.idleBias || 1,
      evadeTimer: 0,
      evadeDirX: 0,
      evadeDirY: 0,
      waitTimer: 0,
      stuckTimer: 0,
      stuckCount: 0,
      lastCheckX: x,
      lastCheckY: y,
      fromNodeId: o.fromNodeId ?? -1,
      toNodeId: o.toNodeId ?? -1,
      onCrosswalk: Boolean(o.onCrosswalk),
      laneOffset: o.laneOffset || 0,
      districtId: o.districtId || "downtown",
      appearance: o.appearance || {
        shirt: "#475569",
        pants: "#1e293b",
        skin: "#eab38f",
        hair: "#1e1b18",
        hatColor: null,
        backpack: false,
      },
    };

    function draw(ctx, zoom) {
      const app = ped.appearance;
      const simpleLod = zoom < 0.48;

      ctx.save();
      ctx.translate(ped.x, ped.y);

      // Soft ground contact shadow
      ctx.fillStyle = "rgba(8, 12, 20, 0.30)";
      ctx.beginPath();
      ctx.ellipse(1.5, 2.2, 9.5, 7.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(ped.angle);

      if (!simpleLod) {
        const stride = Math.sin(ped.walkCycle) * ped.speedRatio;

        // Feet
        ctx.fillStyle = app.pants;
        ctx.beginPath();
        ctx.ellipse(stride * 5 + 1, -4.0, 3.3, 1.9, 0, 0, Math.PI * 2);
        ctx.ellipse(-stride * 5 + 1, 4.0, 3.3, 1.9, 0, 0, Math.PI * 2);
        ctx.fill();

        // Arms
        ctx.fillStyle = app.shirt;
        ctx.beginPath();
        ctx.ellipse(-stride * 4 + 0.8, -7.2, 3.4, 2.1, 0, 0, Math.PI * 2);
        ctx.ellipse(stride * 4 + 0.8, 7.2, 3.4, 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (app.backpack) {
        ctx.fillStyle = "#334155";
        ctx.fillRect(-6.8, -4.6, 4.2, 9.2);
      }

      // Shoulders / torso
      ctx.fillStyle = app.shirt;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.8, 7.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Head
      ctx.fillStyle = app.skin;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(1.0, 0, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hair or Hardhat/Cap
      if (app.hatColor) {
        ctx.fillStyle = app.hatColor;
        ctx.beginPath();
        ctx.arc(0.8, 0, 4.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = app.hair;
        ctx.beginPath();
        ctx.arc(-0.3, 0, 4.1, Math.PI * 0.45, Math.PI * 1.55);
        ctx.fill();
      }

      ctx.restore();
    }

    return {
      state: ped,
      draw,
    };
  }

  CC.Pedestrian = {
    create: createPedestrian,
  };
})(typeof window !== "undefined" ? window : globalThis);
