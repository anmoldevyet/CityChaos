/**
 * CITY CHAOS - Phase 2 & 3: Spatial World Collision System
 * Uses chunked spatial lookups in global world coordinates for:
 *   - Circle collision (player walking + safe exit validation)
 *   - Oriented Bounding Box (OBB) SAT collision (vehicles vs buildings, obstacles, water, bridges)
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { distToPolyline, clamp } = CC.MathUtil;

  function createCollisionSystem(world) {
    const W = world.config.width;
    const H = world.config.height;
    const bridges = world.roads.bridges;
    const tunnels = world.roads.tunnels;

    // =========================================================================
    // SHARED BUILDING SHAPE DECOMPOSITION
    // =========================================================================
    function forEachBuildingPart(b, onRect, onCircle) {
      if (b.shape === "tank" || b.shape === "lighthouse") {
        const rad = b.shape === "lighthouse" ? b.w * 0.44 : b.w * 0.48;
        onCircle(b.x + b.w * 0.5, b.y + b.h * 0.5, rad);
        return;
      }
      if (b.shape === "L") {
        onRect(b.x, b.y, b.w, b.h * 0.48);
        onRect(b.x, b.y, b.w * 0.48, b.h);
        return;
      }
      if (b.shape === "U") {
        onRect(b.x, b.y, b.w, b.h * 0.38);
        onRect(b.x, b.y, b.w * 0.28, b.h);
        onRect(b.x + b.w * 0.72, b.y, b.w * 0.28, b.h);
        return;
      }
      if (b.shape === "T") {
        onRect(b.x, b.y, b.w, b.h * 0.4);
        onRect(b.x + b.w * 0.32, b.y, b.w * 0.36, b.h);
        return;
      }
      if (b.shape === "H") {
        onRect(b.x, b.y, b.w * 0.28, b.h);
        onRect(b.x + b.w * 0.72, b.y, b.w * 0.28, b.h);
        onRect(b.x + b.w * 0.25, b.y + b.h * 0.34, b.w * 0.5, b.h * 0.32);
        return;
      }
      if (b.shape === "terminal") {
        onRect(b.x, b.y, b.w, b.h * 0.68);
        return;
      }
      onRect(b.x, b.y, b.w, b.h);
    }

    // =========================================================================
    // WATER, BRIDGE & TUNNEL QUERIES
    // =========================================================================
    function isPointOnBridge(x, y, pad) {
      const m = pad || 0;
      for (let i = 0; i < bridges.length; i++) {
        const br = bridges[i];
        if (distToPolyline(x, y, br.points) <= br.width * 0.5 - m) {
          return true;
        }
      }
      return false;
    }

    function isPointInTunnel(x, y) {
      if (x < 6780 || x > 8160 || y < 1500 || y > 2150) return false;
      for (let i = 0; i < tunnels.length; i++) {
        const tun = tunnels[i];
        if (distToPolyline(x, y, tun.points) <= tun.width * 0.6) {
          return true;
        }
      }
      return false;
    }

    function isBlockedByWater(x, y, r) {
      const probes = [
        [x, y],
        [x - r * 0.75, y],
        [x + r * 0.75, y],
        [x, y - r * 0.75],
        [x, y + r * 0.75],
      ];
      for (let i = 0; i < probes.length; i++) {
        const px = probes[i][0];
        const py = probes[i][1];
        if (world.terrain.isWaterAt(px, py) && !isPointOnBridge(px, py, 2)) {
          return true;
        }
      }
      return false;
    }

    // =========================================================================
    // CIRCLE PRIMITIVES (Player Walking & Exit Validation)
    // =========================================================================
    function resolveCircleAABB(pos, r, rx, ry, rw, rh) {
      const nearestX = clamp(pos.x, rx, rx + rw);
      const nearestY = clamp(pos.y, ry, ry + rh);
      const dx = pos.x - nearestX;
      const dy = pos.y - nearestY;
      const dSq = dx * dx + dy * dy;
      if (dSq >= r * r) return false;

      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        const push = r - d;
        pos.x += (dx / d) * push;
        pos.y += (dy / d) * push;
      } else {
        const left = pos.x - rx;
        const right = rx + rw - pos.x;
        const top = pos.y - ry;
        const bottom = ry + rh - pos.y;
        const minPen = Math.min(left, right, top, bottom);
        if (minPen === left) pos.x = rx - r;
        else if (minPen === right) pos.x = rx + rw + r;
        else if (minPen === top) pos.y = ry - r;
        else pos.y = ry + rh + r;
      }
      return true;
    }

    function resolveCircleCircle(pos, r, cx, cy, cr) {
      const dx = pos.x - cx;
      const dy = pos.y - cy;
      const minD = r + cr;
      const dSq = dx * dx + dy * dy;
      if (dSq >= minD * minD) return false;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        pos.x += (dx / d) * push;
        pos.y += (dy / d) * push;
      } else {
        pos.x += minD;
      }
      return true;
    }

    function resolveCircleEllipse(pos, r, cx, cy, rx, ry) {
      const nx = (pos.x - cx) / (rx + r);
      const ny = (pos.y - cy) / (ry + r);
      const magSq = nx * nx + ny * ny;
      if (magSq >= 1) return false;
      const mag = Math.sqrt(Math.max(1e-8, magSq));
      pos.x = cx + (nx / mag) * (rx + r);
      pos.y = cy + (ny / mag) * (ry + r);
      return true;
    }

    function resolveCircleOBB(pos, r, obb) {
      const cos = Math.cos(obb.angle);
      const sin = Math.sin(obb.angle);
      const dx = pos.x - obb.x;
      const dy = pos.y - obb.y;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;

      const nx = clamp(lx, -obb.halfLength, obb.halfLength);
      const ny = clamp(ly, -obb.halfWidth, obb.halfWidth);
      const px = lx - nx;
      const py = ly - ny;
      const dSq = px * px + py * py;
      if (dSq >= r * r) return false;

      let pushLx = 0;
      let pushLy = 0;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        const push = r - d;
        pushLx = (px / d) * push;
        pushLy = (py / d) * push;
      } else {
        const dl = obb.halfLength - Math.abs(lx);
        const dw = obb.halfWidth - Math.abs(ly);
        if (dl < dw) pushLx = (lx >= 0 ? 1 : -1) * (dl + r);
        else pushLy = (ly >= 0 ? 1 : -1) * (dw + r);
      }
      pos.x += pushLx * cos - pushLy * sin;
      pos.y += pushLx * sin + pushLy * cos;
      return true;
    }

    const seenB = new Set();
    const seenC = new Set();
    const seenT = new Set();
    const seenP = new Set();

    function resolveSolidObjects(pos, r, vehicles) {
      const S = world.chunks.size;
      const pad = r + 32;
      const cx0 = Math.max(0, Math.floor((pos.x - pad) / S));
      const cy0 = Math.max(0, Math.floor((pos.y - pad) / S));
      const cx1 = Math.min(world.chunks.cols - 1, Math.floor((pos.x + pad) / S));
      const cy1 = Math.min(world.chunks.rows - 1, Math.floor((pos.y + pad) / S));

      seenB.clear();
      seenC.clear();
      seenT.clear();
      seenP.clear();

      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const ch = world.chunks.getChunk(cx, cy);
          if (!ch) continue;

          for (let i = 0; i < ch.buildings.length; i++) {
            const b = ch.buildings[i];
            if (seenB.has(b)) continue;
            seenB.add(b);
            forEachBuildingPart(
              b,
              (rx, ry, rw, rh) => resolveCircleAABB(pos, r, rx, ry, rw, rh),
              (ccx, ccy, cr) => resolveCircleCircle(pos, r, ccx, ccy, cr)
            );
          }

          for (let i = 0; i < ch.containers.length; i++) {
            const c = ch.containers[i];
            if (seenC.has(c)) continue;
            seenC.add(c);
            resolveCircleAABB(pos, r, c.x, c.y, c.w, c.h);
          }

          for (let i = 0; i < ch.cranes.length; i++) {
            const cr = ch.cranes[i];
            resolveCircleAABB(pos, r, cr.x, cr.y, 18, cr.h);
            resolveCircleAABB(pos, r, cr.x + cr.w - 18, cr.y, 18, cr.h);
          }

          for (let i = 0; i < ch.trees.length; i++) {
            const t = ch.trees[i];
            if (seenT.has(t)) continue;
            seenT.add(t);
            resolveCircleCircle(pos, r, t.x, t.y, Math.max(5, t.r * 0.25));
          }

          for (let i = 0; i < ch.parks.length; i++) {
            const pk = ch.parks[i];
            if (seenP.has(pk)) continue;
            seenP.add(pk);
            if (pk.pond) {
              resolveCircleEllipse(pos, r, pk.pond.cx, pk.pond.cy, pk.pond.rx, pk.pond.ry);
            }
            if (pk.fountain) {
              resolveCircleCircle(pos, r, pk.fountain.cx, pk.fountain.cy, pk.fountain.r);
            }
          }
        }
      }

      if (vehicles) {
        for (let i = 0; i < vehicles.length; i++) {
          const v = vehicles[i].state;
          if (Math.abs(v.x - pos.x) > 90 || Math.abs(v.y - pos.y) > 90) continue;
          resolveCircleOBB(pos, r, v);
        }
      }
    }

    function moveCircle(x, y, dx, dy, r, vehicles) {
      const pos = { x, y };
      const targetX = clamp(x + dx, r, W - r);
      const targetY = clamp(y + dy, r, H - r);

      if (!isBlockedByWater(targetX, targetY, r)) {
        pos.x = targetX;
        pos.y = targetY;
      } else {
        if (!isBlockedByWater(targetX, y, r)) pos.x = targetX;
        if (!isBlockedByWater(pos.x, targetY, r)) pos.y = targetY;
      }

      resolveSolidObjects(pos, r, vehicles);
      resolveSolidObjects(pos, r, vehicles);

      pos.x = clamp(pos.x, r, W - r);
      pos.y = clamp(pos.y, r, H - r);
      if (isBlockedByWater(pos.x, pos.y, r) && !isBlockedByWater(x, y, r)) {
        pos.x = x;
        pos.y = y;
      }
      return pos;
    }

    function isCircleClear(x, y, r, vehicles) {
      if (x < r || y < r || x > W - r || y > H - r) return false;
      if (isBlockedByWater(x, y, r)) return false;
      const probe = { x, y };
      resolveSolidObjects(probe, r, vehicles);
      return Math.hypot(probe.x - x, probe.y - y) < 0.5;
    }

    // =========================================================================
    // ORIENTED BOUNDING BOX (OBB) COLLISION FOR VEHICLES
    // =========================================================================
    function resolveSATOBBs(ax, ay, aUx, aUy, aVx, aVy, aHL, aHW, bx, by, bUx, bUy, bVx, bVy, bHL, bHW, target, hitOut) {
      const dx = ax - bx;
      const dy = ay - by;
      const axes = [
        [aUx, aUy],
        [aVx, aVy],
        [bUx, bUy],
        [bVx, bVy],
      ];

      let minOverlap = Infinity;
      let bestNx = 0;
      let bestNy = 0;

      for (let i = 0; i < 4; i++) {
        const nx = axes[i][0];
        const ny = axes[i][1];
        const projA =
          Math.abs(aUx * nx + aUy * ny) * aHL +
          Math.abs(aVx * nx + aVy * ny) * aHW;
        const projB =
          Math.abs(bUx * nx + bUy * ny) * bHL +
          Math.abs(bVx * nx + bVy * ny) * bHW;
        const distCenter = Math.abs(dx * nx + dy * ny);
        const overlap = projA + projB - distCenter;
        if (overlap <= 0) return false;
        if (overlap < minOverlap) {
          minOverlap = overlap;
          const sign = dx * nx + dy * ny >= 0 ? 1 : -1;
          bestNx = nx * sign;
          bestNy = ny * sign;
        }
      }

      target.x += bestNx * minOverlap;
      target.y += bestNy * minOverlap;
      hitOut.hit = true;
      hitOut.nx = bestNx;
      hitOut.ny = bestNy;
      return true;
    }

    function resolveOBBvsAABB(v, rx, ry, rw, rh, hitOut) {
      const cos = Math.cos(v.angle);
      const sin = Math.sin(v.angle);
      return resolveSATOBBs(
        v.x,
        v.y,
        cos,
        sin,
        -sin,
        cos,
        v.halfLength,
        v.halfWidth,
        rx + rw * 0.5,
        ry + rh * 0.5,
        1,
        0,
        0,
        1,
        rw * 0.5,
        rh * 0.5,
        v,
        hitOut
      );
    }

    function resolveOBBvsCircle(v, cx, cy, cr, out) {
      const cos = Math.cos(v.angle);
      const sin = Math.sin(v.angle);
      const dx = cx - v.x;
      const dy = cy - v.y;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;

      const clx = clamp(lx, -v.halfLength, v.halfLength);
      const cly = clamp(ly, -v.halfWidth, v.halfWidth);
      const px = clx - lx;
      const py = cly - ly;
      const dSq = px * px + py * py;
      if (dSq >= cr * cr) return false;

      let nLx = 0;
      let nLy = 0;
      let pen = 0;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        pen = cr - d;
        nLx = px / d;
        nLy = py / d;
      } else {
        const dl = v.halfLength - Math.abs(lx);
        const dw = v.halfWidth - Math.abs(ly);
        if (dl < dw) {
          nLx = lx >= 0 ? -1 : 1;
          pen = dl + cr;
        } else {
          nLy = ly >= 0 ? -1 : 1;
          pen = dw + cr;
        }
      }
      const wx = nLx * cos - nLy * sin;
      const wy = nLx * sin + nLy * cos;
      v.x += wx * pen;
      v.y += wy * pen;
      out.hit = true;
      out.nx = wx;
      out.ny = wy;
      return true;
    }

    function isVehicleWaterBlocked(x, y, angle, hl, hw) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const pts = [
        [x, y],
        [x + hl * cos - hw * sin, y + hl * sin + hw * cos],
        [x + hl * cos + hw * sin, y + hl * sin - hw * cos],
        [x - hl * cos - hw * sin, y - hl * sin + hw * cos],
        [x - hl * cos + hw * sin, y - hl * sin - hw * cos],
      ];
      for (let i = 0; i < pts.length; i++) {
        const px = pts[i][0];
        const py = pts[i][1];
        if (world.terrain.isWaterAt(px, py) && !isPointOnBridge(px, py, 2)) {
          return true;
        }
      }
      return false;
    }

    function resolveVehicleStaticObstacles(v, otherVehicles, hitOut) {
      const S = world.chunks.size;
      const radiusBound = Math.hypot(v.halfLength, v.halfWidth) + 24;
      const cx0 = Math.max(0, Math.floor((v.x - radiusBound) / S));
      const cy0 = Math.max(0, Math.floor((v.y - radiusBound) / S));
      const cx1 = Math.min(world.chunks.cols - 1, Math.floor((v.x + radiusBound) / S));
      const cy1 = Math.min(world.chunks.rows - 1, Math.floor((v.y + radiusBound) / S));

      seenB.clear();
      seenC.clear();
      seenT.clear();
      seenP.clear();

      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const ch = world.chunks.getChunk(cx, cy);
          if (!ch) continue;

          for (let i = 0; i < ch.buildings.length; i++) {
            const b = ch.buildings[i];
            if (seenB.has(b)) continue;
            seenB.add(b);
            forEachBuildingPart(
              b,
              (rx, ry, rw, rh) => resolveOBBvsAABB(v, rx, ry, rw, rh, hitOut),
              (ccx, ccy, cr) => resolveOBBvsCircle(v, ccx, ccy, cr, hitOut)
            );
          }

          for (let i = 0; i < ch.containers.length; i++) {
            const c = ch.containers[i];
            if (seenC.has(c)) continue;
            seenC.add(c);
            resolveOBBvsAABB(v, c.x, c.y, c.w, c.h, hitOut);
          }

          for (let i = 0; i < ch.cranes.length; i++) {
            const cr = ch.cranes[i];
            resolveOBBvsAABB(v, cr.x, cr.y, 18, cr.h, hitOut);
            resolveOBBvsAABB(v, cr.x + cr.w - 18, cr.y, 18, cr.h, hitOut);
          }

          for (let i = 0; i < ch.trees.length; i++) {
            const t = ch.trees[i];
            if (seenT.has(t)) continue;
            seenT.add(t);
            resolveOBBvsCircle(v, t.x, t.y, Math.max(6, t.r * 0.28), hitOut);
          }

          for (let i = 0; i < ch.parks.length; i++) {
            const pk = ch.parks[i];
            if (seenP.has(pk)) continue;
            seenP.add(pk);
            if (pk.fountain) {
              resolveOBBvsCircle(v, pk.fountain.cx, pk.fountain.cy, pk.fountain.r, hitOut);
            }
            if (pk.pond) {
              const pr = Math.min(pk.pond.rx, pk.pond.ry);
              resolveOBBvsCircle(v, pk.pond.cx, pk.pond.cy, pr, hitOut);
            }
          }
        }
      }

      if (otherVehicles) {
        const vCos = Math.cos(v.angle);
        const vSin = Math.sin(v.angle);
        for (let i = 0; i < otherVehicles.length; i++) {
          const other = otherVehicles[i].state;
          if (other === v) continue;
          if (Math.abs(other.x - v.x) > 100 || Math.abs(other.y - v.y) > 100) continue;
          const oCos = Math.cos(other.angle);
          const oSin = Math.sin(other.angle);
          resolveSATOBBs(
            v.x,
            v.y,
            vCos,
            vSin,
            -vSin,
            vCos,
            v.halfLength,
            v.halfWidth,
            other.x,
            other.y,
            oCos,
            oSin,
            -oSin,
            oCos,
            other.halfLength,
            other.halfWidth,
            v,
            hitOut
          );
        }
      }
    }

    function moveVehicleOBB(v, dx, dy, otherVehicles) {
      const prevX = v.x;
      const prevY = v.y;
      const pad = Math.max(v.halfLength, v.halfWidth) + 2;
      const hitOut = { hit: false, nx: 0, ny: 0 };

      const targetX = clamp(v.x + dx, pad, W - pad);
      const targetY = clamp(v.y + dy, pad, H - pad);

      if (targetX !== v.x + dx) {
        hitOut.hit = true;
        hitOut.nx = dx > 0 ? -1 : 1;
        hitOut.ny = 0;
      }
      if (targetY !== v.y + dy) {
        hitOut.hit = true;
        hitOut.nx = 0;
        hitOut.ny = dy > 0 ? -1 : 1;
      }

      if (!isVehicleWaterBlocked(targetX, targetY, v.angle, v.halfLength, v.halfWidth)) {
        v.x = targetX;
        v.y = targetY;
      } else {
        let slidX = false;
        let slidY = false;
        if (!isVehicleWaterBlocked(targetX, prevY, v.angle, v.halfLength, v.halfWidth)) {
          v.x = targetX;
          slidX = true;
        }
        if (!isVehicleWaterBlocked(v.x, targetY, v.angle, v.halfLength, v.halfWidth)) {
          v.y = targetY;
          slidY = true;
        }
        hitOut.hit = true;
        if (!slidX && !slidY) {
          const dLen = Math.hypot(dx, dy) || 1;
          hitOut.nx = -dx / dLen;
          hitOut.ny = -dy / dLen;
        } else if (!slidX) {
          hitOut.nx = dx > 0 ? -1 : 1;
          hitOut.ny = 0;
        } else if (!slidY) {
          hitOut.nx = 0;
          hitOut.ny = dy > 0 ? -1 : 1;
        }
      }

      resolveVehicleStaticObstacles(v, otherVehicles, hitOut);
      v.x = clamp(v.x, pad, W - pad);
      v.y = clamp(v.y, pad, H - pad);

      // Second pass for clean corner sliding
      resolveVehicleStaticObstacles(v, otherVehicles, hitOut);
      v.x = clamp(v.x, pad, W - pad);
      v.y = clamp(v.y, pad, H - pad);

      if (isVehicleWaterBlocked(v.x, v.y, v.angle, v.halfLength, v.halfWidth)) {
        if (!isVehicleWaterBlocked(prevX, prevY, v.angle, v.halfLength, v.halfWidth)) {
          v.x = prevX;
          v.y = prevY;
          hitOut.hit = true;
        }
      }

      return hitOut;
    }

    function isVehicleAreaClear(x, y, angle, hl, hw, otherVehicles) {
      const pad = Math.hypot(hl, hw) + 4;
      if (x < pad || y < pad || x > W - pad || y > H - pad) return false;
      if (isVehicleWaterBlocked(x, y, angle, hl, hw)) return false;
      const probe = { x, y, angle, halfLength: hl, halfWidth: hw };
      const out = { hit: false, nx: 0, ny: 0 };
      resolveVehicleStaticObstacles(probe, otherVehicles, out);
      return !out.hit && Math.hypot(probe.x - x, probe.y - y) < 0.5;
    }

    return {
      moveCircle,
      moveVehicleOBB,
      isCircleClear,
      isVehicleAreaClear,
      isPointOnBridge,
      isPointInTunnel,
      isBlockedByWater,
    };
  }

  CC.Collision = {
    create: createCollisionSystem,
  };
})(typeof window !== "undefined" ? window : globalThis);
