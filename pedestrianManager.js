/**
 * CITY CHAOS - Phase 4: Pedestrian Population, Navigation & Environmental Awareness Manager
 * Manages sidewalk/park/promenade pedestrians with varied speeds, idle pauses,
 * crosswalk safety, vehicle/player evasion, crowd separation, and mobile LOD.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { clamp, dist, createRng } = CC.MathUtil;

  const DISTRICT_PED_PROFILES = {
    downtown: {
      density: 1.45,
      targetRatio: 1.0,
      shirts: ["#334155", "#1e3a5f", "#475569", "#7c2d12", "#3f3f46", "#0f766e", "#94a3b8"],
      hats: [null, null, null, "#1e293b"],
      backpackProb: 0.22,
    },
    commercial: {
      density: 1.25,
      targetRatio: 0.88,
      shirts: ["#ec4899", "#0ea5e9", "#eab308", "#10b981", "#f97316", "#8b5cf6", "#f8fafc"],
      hats: [null, null, "#facc15", "#ffffff"],
      backpackProb: 0.18,
    },
    airport: {
      density: 0.9,
      targetRatio: 0.45,
      shirts: ["#3b82f6", "#64748b", "#0f766e", "#dc2626", "#334155"],
      hats: [null, null, "#1d4ed8"],
      backpackProb: 0.72,
    },
    residential: {
      density: 0.48,
      targetRatio: 0.45,
      shirts: ["#22c55e", "#f59e0b", "#38bdf8", "#a855f7", "#ef4444", "#64748b"],
      hats: [null, null, "#334155"],
      backpackProb: 0.2,
    },
    harbour: {
      density: 0.36,
      targetRatio: 0.32,
      shirts: ["#eab308", "#f97316", "#334155", "#1d4ed8"],
      hats: ["#facc15", "#f8fafc", null],
      backpackProb: 0.08,
    },
    industrial: {
      density: 0.28,
      targetRatio: 0.22,
      shirts: ["#f97316", "#eab308", "#475569", "#78716c"],
      hats: ["#facc15", "#f8fafc", "#fb923c"],
      backpackProb: 0.05,
    },
    countryside: {
      density: 0.24,
      targetRatio: 0.2,
      shirts: ["#b91c1c", "#15803d", "#a16207", "#4d7c0f", "#57534e"],
      hats: [null, "#78350f", "#3f6212"],
      backpackProb: 0.45,
    },
  };

  const SKIN_TONES = ["#f3c6a5", "#eab38f", "#d2996c", "#9f6b47", "#6f442a"];
  const HAIR_COLORS = ["#1e1b18", "#3f2c20", "#7c4a26", "#a17d45", "#64748b"];
  const PANTS_COLORS = ["#0f172a", "#1e293b", "#334155", "#3f3f46", "#44403c"];

  function shortestAngleDiff(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function createPedestrianManager(world, collision, roadGraph, opts) {
    const options = opts || {};
    const isMobile =
      typeof window !== "undefined" &&
      ((window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
        window.innerWidth <= 920);
    const maxPeds = options.maxPedestrians || (isMobile ? 54 : 76);
    const activeRadius = options.activeRadius || 1680;
    const despawnRadius = options.despawnRadius || 1920;
    const nearPhysicsRadius = options.nearPhysicsRadius || 1150;

    const rng = createRng(world.config.seed + 505);
    const list = [];
    let idCounter = 0;
    let spawnCooldown = 0;

    // 128px spatial grid for fast crowd separation & vehicle pedestrian-sensing
    const CELL = 128;
    const gridCols = Math.ceil(world.config.width / CELL);
    const gridRows = Math.ceil(world.config.height / CELL);
    const pedGrid = Array.from({ length: gridCols * gridRows }, () => []);
    const activeCells = [];

    function rebuildGrid() {
      for (let i = 0; i < activeCells.length; i++) {
        activeCells[i].length = 0;
      }
      activeCells.length = 0;

      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const s = p.state;
        const cx = clamp((s.x / CELL) | 0, 0, gridCols - 1);
        const cy = clamp((s.y / CELL) | 0, 0, gridRows - 1);
        const bucket = pedGrid[cy * gridCols + cx];
        if (bucket.length === 0) activeCells.push(bucket);
        bucket.push(p);
      }
    }

    /**
     * Fast forward-corridor query used by autonomous traffic vehicles.
     * Returns forward distance to nearest pedestrian in corridor, or null.
     */
    function queryForwardCorridor(vx, vy, cos, sin, halfCorridor, maxRange) {
      const cx0 = clamp(((vx - maxRange) / CELL) | 0, 0, gridCols - 1);
      const cy0 = clamp(((vy - maxRange) / CELL) | 0, 0, gridRows - 1);
      const cx1 = clamp(((vx + maxRange) / CELL) | 0, 0, gridCols - 1);
      const cy1 = clamp(((vy + maxRange) / CELL) | 0, 0, gridRows - 1);

      let bestFwd = null;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const bucket = pedGrid[cy * gridCols + cx];
          for (let i = 0; i < bucket.length; i++) {
            const ps = bucket[i].state;
            const dx = ps.x - vx;
            const dy = ps.y - vy;
            const fwd = dx * cos + dy * sin;
            if (fwd <= 0 || fwd > maxRange) continue;
            const lat = -dx * sin + dy * cos;
            if (Math.abs(lat) > halfCorridor + ps.radius) continue;
            if (bestFwd === null || fwd < bestFwd) {
              bestFwd = fwd;
            }
          }
        }
      }
      return bestFwd;
    }

    function makeAppearance(districtId) {
      const prof = DISTRICT_PED_PROFILES[districtId] || DISTRICT_PED_PROFILES.downtown;
      return {
        shirt: prof.shirts[(rng() * prof.shirts.length) | 0],
        pants: PANTS_COLORS[(rng() * PANTS_COLORS.length) | 0],
        skin: SKIN_TONES[(rng() * SKIN_TONES.length) | 0],
        hair: HAIR_COLORS[(rng() * HAIR_COLORS.length) | 0],
        hatColor: prof.hats[(rng() * prof.hats.length) | 0],
        backpack: rng() < prof.backpackProb,
      };
    }

    function spawnOne(focusX, focusY, minDistFromFocus, maxDistFromFocus, vehicles) {
      const edges = roadGraph.getPedEdgesInArea(
        focusX - maxDistFromFocus,
        focusY - maxDistFromFocus,
        focusX + maxDistFromFocus,
        focusY + maxDistFromFocus
      );
      if (edges.length === 0) return false;

      for (let attempt = 0; attempt < 12; attempt++) {
        const edge = edges[(rng() * edges.length) | 0];
        if (edge.crosswalk) continue; // Don't pop in on middle of road crosswalk

        const prof = DISTRICT_PED_PROFILES[edge.districtId] || DISTRICT_PED_PROFILES.downtown;
        const acceptProb = clamp((prof.density * edge.weight) / 1.5, 0.14, 1.0);
        if (rng() > acceptProb) continue;

        const nodeA = roadGraph.pedNodes[edge.a];
        const nodeB = roadGraph.pedNodes[edge.b];
        const t = 0.12 + rng() * 0.76;
        const px = nodeA.x + (nodeB.x - nodeA.x) * t;
        const py = nodeA.y + (nodeB.y - nodeA.y) * t;

        const dFocus = dist(focusX, focusY, px, py);
        if (dFocus < minDistFromFocus || dFocus > maxDistFromFocus) continue;
        if (!collision.isCircleClear(px, py, 9.5, vehicles)) continue;

        const forward = rng() < 0.5;
        const fromNode = forward ? nodeA : nodeB;
        const toNode = forward ? nodeB : nodeA;
        const ang = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);

        // Varied walking speeds (with occasional brisk jogger on beaches/parks/sidewalks)
        const isJogger = rng() < 0.1;
        const walkSpeed = isJogger ? 105 + rng() * 18 : 50 + rng() * 36;

        const ped = CC.Pedestrian.create(`ped_${++idCounter}`, px, py, ang, {
          walkSpeed,
          evadeSpeed: 148 + rng() * 28,
          walkCycle: rng() * Math.PI * 2,
          fromNodeId: fromNode.id,
          toNodeId: toNode.id,
          laneOffset: (rng() - 0.5) * 11,
          districtId: edge.districtId,
          idleBias: rng() < 0.5 ? -1 : 1,
          appearance: makeAppearance(edge.districtId),
        });

        // Start a small fraction idle so plazas/sidewalks immediately look varied
        if (rng() < 0.12) {
          ped.state.mode = "idle";
          ped.state.idleTimer = 1.0 + rng() * 2.5;
        }
        list.push(ped);
        return true;
      }
      return false;
    }

    function getTargetPedCap(districtId) {
      const prof = DISTRICT_PED_PROFILES[districtId] || DISTRICT_PED_PROFILES.downtown;
      return Math.max(8, Math.round(maxPeds * (prof.targetRatio || 1.0)));
    }

    function prewarm(focusX, focusY, vehicles) {
      const focusDistrict = world.districts.getDistrictAt(focusX, focusY);
      const focusId = focusDistrict ? focusDistrict.id : "downtown";
      const cap = getTargetPedCap(focusId);
      const targetInitial = Math.min(cap, Math.round(cap * 0.85));
      let tries = 0;
      while (list.length < targetInitial && tries < 180) {
        tries++;
        spawnOne(focusX, focusY, 75, activeRadius - 100, vehicles);
      }
    }

    function despawnAt(index) {
      const last = list.length - 1;
      if (index !== last) list[index] = list[last];
      list.pop();
    }

    function pickNextWaypoint(ped) {
      const current = roadGraph.pedNodes[ped.toNodeId];
      if (!current || current.neighbors.length === 0) return null;

      const prevId = ped.fromNodeId;
      const choices = [];
      for (let i = 0; i < current.neighbors.length; i++) {
        const nb = current.neighbors[i];
        if (nb.toId !== prevId || current.neighbors.length === 1) {
          choices.push(nb);
        }
      }
      const pool = choices.length > 0 ? choices : current.neighbors;
      const pick = pool[(rng() * pool.length) | 0];

      ped.fromNodeId = current.id;
      ped.toNodeId = pick.toId;
      ped.onCrosswalk = Boolean(pick.crosswalk);
      return roadGraph.pedNodes[pick.toId];
    }

    function isCrosswalkThreatened(fromNode, toNode, vehicles) {
      if (!vehicles || !fromNode || !toNode) return false;
      const mx = (fromNode.x + toNode.x) * 0.5;
      const my = (fromNode.y + toNode.y) * 0.5;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i].state;
        const dx = mx - v.x;
        const dy = my - v.y;
        if (Math.abs(dx) > 195 || Math.abs(dy) > 195) continue;
        const speed = Math.hypot(v.vx, v.vy);
        if (speed < 28) continue;
        // Check if vehicle is heading toward crosswalk midpoint
        const dot = (dx * v.vx + dy * v.vy) / speed;
        if (dot > 15 && dist(v.x, v.y, mx, my) < 180) {
          return true;
        }
      }
      return false;
    }

    function checkVehicleThreat(ped, vehicles) {
      if (!vehicles) return null;
      let closestThreat = null;
      let minScore = Infinity;

      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i].state;
        const dx = ped.x - v.x;
        const dy = ped.y - v.y;
        if (Math.abs(dx) > 140 || Math.abs(dy) > 140) continue;

        const speed = Math.hypot(v.vx, v.vy);
        if (speed < 24) continue;

        const ux = v.vx / speed;
        const uy = v.vy / speed;
        const fwd = dx * ux + dy * uy;
        const lat = -dx * uy + dy * ux;

        // Threat if vehicle is behind/heading toward pedestrian within ~1s lookahead
        const lookRange = clamp(speed * 0.55 + v.halfLength + 30, 60, 145);
        if (fwd < -v.halfLength - 6 || fwd > lookRange) continue;
        const dangerWidth = v.halfWidth + ped.radius + 22;
        if (Math.abs(lat) > dangerWidth) continue;

        if (fwd < minScore) {
          minScore = fwd;
          // Dodge laterally away from vehicle's velocity axis
          const sideSign = lat >= 0 ? 1 : -1;
          closestThreat = {
            dirX: -uy * sideSign + ux * 0.25,
            dirY: ux * sideSign + uy * 0.25,
          };
        }
      }
      return closestThreat;
    }

    function pushPedestrianOutOfVehicles(ped, vehicles) {
      if (!vehicles) return false;
      let pushed = false;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i].state;
        if (Math.abs(v.x - ped.x) > 85 || Math.abs(v.y - ped.y) > 85) continue;
        const cos = Math.cos(v.angle);
        const sin = Math.sin(v.angle);
        const dx = ped.x - v.x;
        const dy = ped.y - v.y;
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        const nx = clamp(lx, -v.halfLength, v.halfLength);
        const ny = clamp(ly, -v.halfWidth, v.halfWidth);
        const px = lx - nx;
        const py = ly - ny;
        const dSq = px * px + py * py;
        const minR = ped.radius + 1;
        if (dSq >= minR * minR) continue;
        let pushLx = 0;
        let pushLy = 0;
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = minR - d;
          pushLx = (px / d) * push;
          pushLy = (py / d) * push;
        } else {
          pushLy = (ly >= 0 ? 1 : -1) * (v.halfWidth + minR);
        }
        ped.x += pushLx * cos - pushLy * sin;
        ped.y += pushLx * sin + pushLy * cos;
        pushed = true;
      }
      return pushed;
    }

    function update(dt, cameraState, playerState, vehicles) {
      const camX = cameraState.x;
      const camY = cameraState.y;

      // 1. Despawn distant pedestrians
      for (let i = list.length - 1; i >= 0; i--) {
        const s = list[i].state;
        if (dist(camX, camY, s.x, s.y) > despawnRadius) {
          despawnAt(i);
        }
      }

      // 2. Spawn pedestrians in outer ring outside visible viewport
      const focusDistrict = world.districts.getDistrictAt(camX, camY);
      const localPedCap = getTargetPedCap(focusDistrict ? focusDistrict.id : "downtown");
      spawnCooldown -= dt;
      if (list.length < localPedCap && spawnCooldown <= 0) {
        const minSpawnR = Math.max(620, 580 / Math.max(0.45, cameraState.zoom));
        const ok = spawnOne(
          camX,
          camY,
          Math.min(minSpawnR, activeRadius - 250),
          activeRadius,
          vehicles
        );
        spawnCooldown = ok ? 0.06 : 0.14;
      }

      // 3. Rebuild spatial hash grid for separation & traffic sensing
      rebuildGrid();

      // 4. Update each pedestrian
      for (let i = list.length - 1; i >= 0; i--) {
        const pedObj = list[i];
        const p = pedObj.state;
        const dCam = dist(camX, camY, p.x, p.y);
        const isNear = dCam <= nearPhysicsRadius;

        // Environmental awareness: detect approaching vehicles (player or AI)
        if (isNear) {
          const threat = checkVehicleThreat(p, vehicles);
          if (threat) {
            const len = Math.hypot(threat.dirX, threat.dirY) || 1;
            p.evadeDirX = threat.dirX / len;
            p.evadeDirY = threat.dirY / len;
            p.mode = "evade";
            p.evadeTimer = 0.65;
          }
        }

        let moveX = 0;
        let moveY = 0;
        let desiredSpeed = 0;

        if (p.mode === "evade") {
          p.evadeTimer -= dt;
          moveX = p.evadeDirX;
          moveY = p.evadeDirY;
          desiredSpeed = p.evadeSpeed;
          if (p.evadeTimer <= 0) {
            p.mode = "walk";
          }
        } else if (p.mode === "idle") {
          p.idleTimer -= dt;
          p.angle += Math.sin(p.idleTimer * 1.8) * 0.25 * p.idleBias * dt;
          p.speedRatio = Math.max(0, p.speedRatio - 5 * dt);
          if (p.idleTimer <= 0) {
            p.mode = "walk";
          }
        } else if (p.mode === "wait_cross") {
          p.waitTimer -= dt;
          p.speedRatio = Math.max(0, p.speedRatio - 5 * dt);
          const fromNode = roadGraph.pedNodes[p.fromNodeId];
          const toNode = roadGraph.pedNodes[p.toNodeId];
          if (p.waitTimer <= 0 || !isCrosswalkThreatened(fromNode, toNode, vehicles)) {
            p.mode = "walk";
          }
        } else {
          // Normal waypoint walking
          let targetNode = roadGraph.pedNodes[p.toNodeId];
          const fromNode = roadGraph.pedNodes[p.fromNodeId];
          if (!targetNode) {
            despawnAt(i);
            continue;
          }

          let tx = targetNode.x;
          let ty = targetNode.y;
          if (fromNode && !p.onCrosswalk) {
            const edx = targetNode.x - fromNode.x;
            const edy = targetNode.y - fromNode.y;
            const eLen = Math.hypot(edx, edy) || 1;
            tx += (-edy / eLen) * p.laneOffset;
            ty += (edx / eLen) * p.laneOffset;
          }

          const dx = tx - p.x;
          const dy = ty - p.y;
          const dTarget = Math.hypot(dx, dy);

          if (dTarget < 16) {
            const arrivedNode = targetNode;
            const nextNode = pickNextWaypoint(p);
            if (!nextNode) {
              despawnAt(i);
              continue;
            }
            // Wait at curb if about to step onto a busy crosswalk
            if (p.onCrosswalk && isCrosswalkThreatened(arrivedNode, nextNode, vehicles)) {
              p.mode = "wait_cross";
              p.waitTimer = 2.6;
              p.angle = Math.atan2(nextNode.y - arrivedNode.y, nextNode.x - arrivedNode.x);
            } else if (!p.onCrosswalk && arrivedNode.kind !== "sidewalk" && rng() < 0.28) {
              // Parks / plazas / boardwalk: higher chance to pause and enjoy scenery
              p.mode = "idle";
              p.idleTimer = 1.4 + rng() * 2.6;
            } else if (!p.onCrosswalk && rng() < 0.14) {
              p.mode = "idle";
              p.idleTimer = 1.1 + rng() * 2.0;
            }
          } else {
            moveX = dx / dTarget;
            moveY = dy / dTarget;
            desiredSpeed = p.onCrosswalk ? Math.max(p.walkSpeed, 84) : p.walkSpeed;
          }
        }

        // Pedestrian-to-pedestrian & walking-player crowd separation (near camera)
        if (isNear && desiredSpeed > 0) {
          let sepX = 0;
          let sepY = 0;
          const cx = clamp((p.x / CELL) | 0, 0, gridCols - 1);
          const cy = clamp((p.y / CELL) | 0, 0, gridRows - 1);

          for (let oy = -1; oy <= 1; oy++) {
            const ny = cy + oy;
            if (ny < 0 || ny >= gridRows) continue;
            for (let ox = -1; ox <= 1; ox++) {
              const nx = cx + ox;
              if (nx < 0 || nx >= gridCols) continue;
              const bucket = pedGrid[ny * gridCols + nx];
              for (let k = 0; k < bucket.length; k++) {
                const other = bucket[k].state;
                if (other === p) continue;
                const sdx = p.x - other.x;
                const sdy = p.y - other.y;
                const dSq = sdx * sdx + sdy * sdy;
                const minSep = 22;
                if (dSq > 0.01 && dSq < minSep * minSep) {
                  const d = Math.sqrt(dSq);
                  const w = (minSep - d) / minSep;
                  sepX += (sdx / d) * w;
                  sepY += (sdy / d) * w;
                }
              }
            }
          }

          // Gently steer around walking player
          if (playerState && !playerState.inVehicle) {
            const pdx = p.x - playerState.x;
            const pdy = p.y - playerState.y;
            const dSq = pdx * pdx + pdy * pdy;
            if (dSq > 0.01 && dSq < 25 * 25) {
              const d = Math.sqrt(dSq);
              const w = (25 - d) / 25;
              sepX += (pdx / d) * w * 1.3;
              sepY += (pdy / d) * w * 1.3;
            }
          }

          if (sepX !== 0 || sepY !== 0) {
            moveX += sepX * 1.15;
            moveY += sepY * 1.15;
            const mLen = Math.hypot(moveX, moveY);
            if (mLen > 1e-4) {
              moveX /= mLen;
              moveY /= mLen;
            }
          }
        }

        if (desiredSpeed > 0) {
          const stepX = moveX * desiredSpeed * dt;
          const stepY = moveY * desiredSpeed * dt;

          if (isNear) {
            const nextPos = collision.moveCircle(p.x, p.y, stepX, stepY, p.radius, vehicles);
            p.x = nextPos.x;
            p.y = nextPos.y;
            if (pushPedestrianOutOfVehicles(p, vehicles)) {
              const safePos = collision.moveCircle(p.x, p.y, 0, 0, p.radius, null);
              p.x = safePos.x;
              p.y = safePos.y;
            }
          } else {
            p.x += stepX;
            p.y += stepY;
          }

          const targetAng = Math.atan2(moveY, moveX);
          p.angle += shortestAngleDiff(p.angle, targetAng) * Math.min(1, 10 * dt);
          p.speedRatio = clamp(desiredSpeed / p.walkSpeed, 0.5, 1.4);
          p.walkCycle += desiredSpeed * dt * 0.16;

          // Anti-stuck check
          p.stuckTimer += dt;
          if (p.stuckTimer >= 1.3) {
            const moved = dist(p.x, p.y, p.lastCheckX, p.lastCheckY);
            p.lastCheckX = p.x;
            p.lastCheckY = p.y;
            p.stuckTimer = 0;

            if (moved < 10 && p.mode === "walk") {
              p.stuckCount++;
              // Reverse or pick alternate neighbor to unstick cleanly
              const tmp = p.fromNodeId;
              p.fromNodeId = p.toNodeId;
              p.toNodeId = tmp;
              pickNextWaypoint(p);
              if (p.stuckCount >= 3 && dCam > 700) {
                despawnAt(i);
                continue;
              }
            } else if (moved >= 10) {
              p.stuckCount = 0;
            }
          }
        } else {
          p.walkCycle = Math.round(p.walkCycle / Math.PI) * Math.PI;
          p.stuckTimer = 0;
        }
      }
    }

    function drawVisible(ctx, viewBounds) {
      const pad = 40;
      const zoom = viewBounds.zoom;
      for (let i = 0; i < list.length; i++) {
        const ped = list[i];
        const s = ped.state;
        if (
          s.x < viewBounds.minX - pad ||
          s.x > viewBounds.maxX + pad ||
          s.y < viewBounds.minY - pad ||
          s.y > viewBounds.maxY + pad
        ) {
          continue;
        }
        ped.draw(ctx, zoom);
      }
    }

    function alertPanic(x, y, radius) {
      const rSq = (radius || 280) * (radius || 280);
      for (let i = 0; i < list.length; i++) {
        const p = list[i].state;
        const dx = p.x - x;
        const dy = p.y - y;
        const dSq = dx * dx + dy * dy;
        if (dSq > 1 && dSq < rSq) {
          const d = Math.sqrt(dSq);
          p.evadeDirX = dx / d;
          p.evadeDirY = dy / d;
          p.mode = "evade";
          p.evadeTimer = 1.6;
        }
      }
    }

    function damageNear(x, y, radius) {
      const rSq = radius * radius;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i].state;
        const dx = p.x - x;
        const dy = p.y - y;
        if (dx * dx + dy * dy <= rSq) {
          despawnAt(i);
          alertPanic(x, y, 300);
          return true;
        }
      }
      return false;
    }

    return {
      list,
      prewarm,
      update,
      drawVisible,
      queryForwardCorridor,
      alertPanic,
      damageNear,
      getActiveCount: () => list.length,
    };
  }

  CC.PedestrianManager = {
    create: createPedestrianManager,
  };
})(typeof window !== "undefined" ? window : globalThis);
