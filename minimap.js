/**
 * CITY CHAOS - Phase 2: Geographical Minimap & Full-World Map Overlay
 * Directly renders from the Phase 1 Overview Canvas generated from real world data.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function createMinimap(world, renderer, miniCanvas, fullCanvas) {
    const miniCtx = miniCanvas.getContext("2d");
    const fullCtx = fullCanvas ? fullCanvas.getContext("2d") : null;
    const ov = renderer.overviewCanvas;
    const ovScale = world.config.overviewWidth / world.config.width; // 0.125

    function drawPlayerArrow(ctx, x, y, angle, size) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = "#38bdf8";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(-size * 0.72, -size * 0.68);
      ctx.lineTo(-size * 0.35, 0);
      ctx.lineTo(-size * 0.72, size * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function renderMini(playerState, markers) {
      const w = miniCanvas.width;
      const h = miniCanvas.height;

      // World radius shown in minimap
      const halfSpanW = 2100;
      const halfSpanH = halfSpanW * (h / w);

      const srcW = halfSpanW * 2 * ovScale;
      const srcH = halfSpanH * 2 * ovScale;
      const srcX = playerState.x * ovScale - srcW * 0.5;
      const srcY = playerState.y * ovScale - srcH * 0.5;

      miniCtx.fillStyle = "#123452";
      miniCtx.fillRect(0, 0, w, h);

      // Clip source rect safely against overviewCanvas bounds
      const clampX = Math.max(0, srcX);
      const clampY = Math.max(0, srcY);
      const clampRight = Math.min(ov.width, srcX + srcW);
      const clampBottom = Math.min(ov.height, srcY + srcH);

      if (clampRight > clampX && clampBottom > clampY) {
        const dx = ((clampX - srcX) / srcW) * w;
        const dy = ((clampY - srcY) / srcH) * h;
        const dw = ((clampRight - clampX) / srcW) * w;
        const dh = ((clampBottom - clampY) / srcH) * h;
        miniCtx.drawImage(
          ov,
          clampX,
          clampY,
          clampRight - clampX,
          clampBottom - clampY,
          dx,
          dy,
          dw,
          dh
        );
      }

      // Subtle crosshair & North pill
      miniCtx.strokeStyle = "rgba(255,255,255,0.12)";
      miniCtx.lineWidth = 1;
      miniCtx.strokeRect(0.5, 0.5, w - 1, h - 1);

      // Phase 5 GPS / Mission Markers on Minimap
      if (markers && markers.length > 0) {
        for (let i = 0; i < markers.length; i++) {
          const m = markers[i];
          const mx = ((m.x * ovScale - srcX) / srcW) * w;
          const my = ((m.y * ovScale - srcY) / srcH) * h;
          const clampedX = Math.max(6, Math.min(w - 6, mx));
          const clampedY = Math.max(6, Math.min(h - 6, my));
          const isClamped = clampedX !== mx || clampedY !== my;
          miniCtx.beginPath();
          miniCtx.arc(clampedX, clampedY, isClamped ? 4 : 5, 0, Math.PI * 2);
          miniCtx.fillStyle = m.color || "#facc15";
          miniCtx.fill();
          miniCtx.lineWidth = 1.5;
          miniCtx.strokeStyle = "#0f172a";
          miniCtx.stroke();
        }
      }

      drawPlayerArrow(miniCtx, w * 0.5, h * 0.5, playerState.angle, 8);

      miniCtx.fillStyle = "rgba(15, 23, 42, 0.82)";
      miniCtx.fillRect(w * 0.5 - 9, 3, 18, 13);
      miniCtx.fillStyle = "#f8fafc";
      miniCtx.font = "700 9px system-ui, sans-serif";
      miniCtx.textAlign = "center";
      miniCtx.textBaseline = "middle";
      miniCtx.fillText("N", w * 0.5, 9.5);
    }

    function renderFullOverlay(playerState, pulseTime, markers) {
      if (!fullCtx || !fullCanvas) return;
      const rect = fullCanvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(200, Math.floor(rect.width * dpr));
      const ch = Math.max(200, Math.floor(rect.height * dpr));
      if (fullCanvas.width !== cw || fullCanvas.height !== ch) {
        fullCanvas.width = cw;
        fullCanvas.height = ch;
      }

      const ctx = fullCtx;
      ctx.save();
      ctx.fillStyle = "#0b1929";
      ctx.fillRect(0, 0, cw, ch);

      const pad = 16 * dpr;
      const scale = Math.min(
        (cw - pad * 2) / world.config.width,
        (ch - pad * 2) / world.config.height
      );
      const drawW = world.config.width * scale;
      const drawH = world.config.height * scale;
      const offX = (cw - drawW) * 0.5;
      const offY = (ch - drawH) * 0.5;

      // Exact Phase 1 overview map
      ctx.drawImage(ov, offX, offY, drawW, drawH);

      // District boundary dashes
      ctx.save();
      ctx.translate(offX, offY);
      ctx.scale(scale, scale);
      ctx.lineWidth = 2.5 / scale;
      ctx.setLineDash([8 / scale, 6 / scale]);
      for (const d of world.districts.list) {
        ctx.beginPath();
        ctx.moveTo(d.polygon[0].x, d.polygon[0].y);
        for (let i = 1; i < d.polygon.length; i++) {
          ctx.lineTo(d.polygon[i].x, d.polygon[i].y);
        }
        ctx.closePath();
        ctx.strokeStyle = d.color;
        ctx.stroke();
      }
      ctx.restore();

      // District labels
      ctx.font = `700 ${Math.round(11 * dpr)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const d of world.districts.list) {
        const lx = offX + d.labelPos.x * scale;
        const ly = offY + d.labelPos.y * scale;
        const tw = ctx.measureText(d.name.toUpperCase()).width;
        ctx.fillStyle = "rgba(12, 18, 28, 0.78)";
        ctx.fillRect(lx - tw * 0.5 - 6 * dpr, ly - 9 * dpr, tw + 12 * dpr, 18 * dpr);
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(d.name.toUpperCase(), lx, ly);
      }

      // Mission / Objective Markers on Full City Map
      if (markers && markers.length > 0) {
        for (let i = 0; i < markers.length; i++) {
          const m = markers[i];
          const mx = offX + m.x * scale;
          const my = offY + m.y * scale;
          ctx.beginPath();
          ctx.arc(mx, my, (m.active ? 7.5 : 5.5) * dpr, 0, Math.PI * 2);
          ctx.fillStyle = m.color || "#facc15";
          ctx.fill();
          ctx.lineWidth = 2 * dpr;
          ctx.strokeStyle = "#0f172a";
          ctx.stroke();
          if (m.label) {
            ctx.font = `700 ${Math.round(9.5 * dpr)}px system-ui, sans-serif`;
            ctx.fillStyle = "#fde047";
            ctx.textAlign = "center";
            ctx.fillText(m.label, mx, my - 11 * dpr);
          }
        }
      }

      // Live pulsing player marker
      const px = offX + playerState.x * scale;
      const py = offY + playerState.y * scale;
      const pulse = 1 + Math.sin((pulseTime || 0) * 6) * 0.28;
      ctx.beginPath();
      ctx.arc(px, py, 14 * dpr * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
      ctx.fill();

      drawPlayerArrow(ctx, px, py, playerState.angle, 9 * dpr);
      ctx.restore();
    }

    return {
      renderMini,
      renderFullOverlay,
    };
  }

  CC.Minimap = {
    create: createMinimap,
  };
})(typeof window !== "undefined" ? window : globalThis);
