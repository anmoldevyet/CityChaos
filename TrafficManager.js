/**
 * CITY CHAOS - Phase 4: Autonomous Traffic Simulation Manager
 * Spawns, steers, yields, brakes, avoids obstacles/pedestrians, recovers from
 * congestion, and recycles autonomous traffic vehicles across all 7 districts.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { clamp, dist, createRng } = CC.MathUtil;

  const DISTRICT_TRAFFIC_PROFILES = {
    downtown: {
      density: 1.45,
      targetRatio: 1.0,
      mix: [
        ["sedan", 0.36],
        ["compact", 0.24],
        ["sports", 0.18],
        ["suv", 0.14],
        ["van", 0.08],
      ],
    },
    commercial: {
      density: 1.28,
      targetRatio: 0.94,
      mix: [
        ["sedan", 0.3],
        ["compact", 0.26],
        ["sports", 0.16],
        ["suv", 0.16],
        ["van", 0.12],
      ],
    },
    industrial: {
      density: 1.15,
      targetRatio: 0.85,
      mix: [
        ["van", 0.52],
        ["suv", 0.24],
        ["sedan", 0.16],
        ["compact", 0.06],
        ["sports", 0.02],
      ],
    },
    harbour: {
      density: 0.95,
      targetRatio: 0.72,
      mix: [
        ["van", 0.56],
        ["suv", 0.22],
        ["sedan", 0.14],
        ["compact", 0.08],
      ],
    },
    airport: {
      density: 1.08,
      targetRatio: 0.78,
      mix: [
        ["sedan", 0.34],
        ["van", 0.28],
        ["suv", 0.22],
        ["compact", 0.12],
        ["sports", 0.04],
      ],
    },
    residential: {
      density: 0.58,
      targetRatio: 0.55,
      mix: [
        ["sedan", 0.38],
        ["compact", 0.3],
        ["suv", 0.24],
        ["van", 0.06],
        ["sports", 0.02],
      ],
    },
    countryside: {
      density: 0.42,
      targetRatio: 0.4,
      mix: [
        ["suv", 0.38],
        ["sedan", 0.3],
        ["van", 0.16],
        ["compact", 0.1],
        ["sports", 0.06],
      ],
    },
  };

  const DRIVER_PERSONALITIES = [
    { id: "cautious", speedScale: 0.82, followGap: 88, stopDist: 30, pedRange: 122 },
    { id: "normal", speedScale: 0.98, followGap: 72, stopDist: 25, pedRange: 108 },
    { id: "hurried", speedScale: 1.16, followGap: 58, stopDist: 21, pedRange: 94 },
  ];

  function shortestAngleDiff(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function createTrafficManager(world, collision, roadGraph, vehicleManager, opts) {
    const options = opts || {};
    const isMobile =
      typeof window !== "undefined" &&
      ((window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
        window.innerWidth <= 920);
    const maxTraffic = options.maxTraffic || (isMobile ? 52 : 76);
    const activeRadius = options.activeRadius || 2150;
    const despawnRadius = options.despawnRadius || 2420;
    const nearPhysicsRadius = options.nearPhysicsRadius || 1180;

    const rng = createRng(world.config.seed + 404);
    const agents = [];
    let spawnCooldown = 0;
    const lights = CC.TrafficLights ? CC.TrafficLights.create(world, roadGraph) : null;

    // 256px spatial grid for all vehicles (parked + player + traffic)
    const CELL = 256;
    const gridCols = Math.ceil(world.config.width / CELL);
    const gridRows = Math.ceil(world.config.height / CELL);
    const vehGrid = Array.from({ length: gridCols * gridRows }, () => []);
    const activeVehCells = [];

    function rebuildVehicleGrid() {
      for (let i = 0; i < activeVehCells.length; i++) {
        activeVehCells[i].length = 0;
      }
      activeVehCells.length = 0;

      const list = vehicleManager.list;
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        const s = v.state;
        const cx = clamp((s.x / CELL) | 0, 0, gridCols - 1);
        const cy = clamp((s.y / CELL) | 0, 0, gridRows - 1);
        const bucket = vehGrid[cy * gridCols + cx];
        if (bucket.length === 0) activeVehCells.push(bucket);
        bucket.push(v);
      }
    }

    function isSpawnSpotClear(px, py, angle) {
      const clearR = 110;
      const cx0 = clamp(((px - clearR) / CELL) | 0, 0, gridCols - 1);
      const cy0 = clamp(((py - clearR) / CELL) | 0, 0, gridRows - 1);
      const cx1 = clamp(((px + clearR) / CELL) | 0, 0, gridCols - 1);
      const cy1 = clamp(((py + clearR) / CELL) | 0, 0, gridRows - 1);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const bucket = vehGrid[cy * gridCols + cx];
          for (let i = 0; i < bucket.length; i++) {
            const o = bucket[i].state;
            const dx = o.x - px;
            const dy = o.y - py;
            const fwd = Math.abs(dx * cos + dy * sin);
            const lat = Math.abs(-dx * sin + dy * cos);
            if (lat < 30 && fwd < 105) return false;
            if (dx * dx + dy * dy < 68 * 68) return false;
          }
        }
      }
      return true;
    }

    function pickVehicleTypeForLane(lane) {
      const profile =
        DISTRICT_TRAFFIC_PROFILES[lane.districtId] || DISTRICT_TRAFFIC_PROFILES.downtown;
      let r = rng();
      for (let i = 0; i < profile.mix.length; i++) {
        r -= profile.mix[i][1];
        if (r <= 0) return profile.mix[i][0];
      }
      return profile.mix[0][0];
    }

    function pickNextLane(currentLane, personality, excludeLane) {
      const nodeId = currentLane.toNode;
      const candidates = roadGraph.lanesOutOfNode.get(nodeId) || [];
      if (candidates.length === 0) return null;

      // Filter out immediate U-turns unless dead-end
      const nonUturn = [];
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        if (c.edgeId === currentLane.edgeId) continue;
        if (excludeLane && c === excludeLane) continue;
        nonUturn.push(c);
      }
      const pool = nonUturn.length > 0 ? nonUturn : candidates;

      let totalWeight = 0;
      const weights = new Array(pool.length);
      const inCos = Math.cos(currentLane.endAngle);
      const inSin = Math.sin(currentLane.endAngle);

      for (let i = 0; i < pool.length; i++) {
        const c = pool[i];
        const outCos = Math.cos(c.startAngle);
        const outSin = Math.sin(c.startAngle);
        const dot = inCos * outCos + inSin * outSin;
        let w = c.weight * (dot > 0.7 ? 2.2 : dot > -0.2 ? 1.1 : 0.42);
        if (c.tier === currentLane.tier) w *= 1.35;
        if (c.laneCount > 1 && personality.id === "hurried" && c.laneIdx === 0) {
          w *= 1.6;
        }
        weights[i] = w;
        totalWeight += w;
      }

      let pick = rng() * totalWeight;
      for (let i = 0; i < pool.length; i++) {
        pick -= weights[i];
        if (pick <= 0) return pool[i];
      }
      return pool[pool.length - 1];
    }

    function getTargetTrafficCap(districtId) {
      const prof = DISTRICT_TRAFFIC_PROFILES[districtId] || DISTRICT_TRAFFIC_PROFILES.downtown;
      return Math.max(12, Math.round(maxTraffic * (prof.targetRatio || 1.0)));
    }

    function createAgentForVehicle(vehicle, lane, s) {
      const pRoll = rng();
      const personality =
        pRoll < 0.25
          ? DRIVER_PERSONALITIES[0]
          : pRoll < 0.8
          ? DRIVER_PERSONALITIES[1]
          : DRIVER_PERSONALITIES[2];

      const agent = {
        vehicle,
        personality,
        mode: "lane", // "lane" | "transition"
        lane,
        s,
        nextLane: null,
        transPts: null,
        transCumLen: null,
        transTotalLen: 0,
        transS: 0,
        transNodeId: null,
        bypassOffset: 0,
        targetBypassOffset: 0,
        waitTimer: 0,
        stationaryTimer: 0,
        progressX: vehicle.state.x,
        progressY: vehicle.state.y,
        progressWindow: 0,
        recoveryAttempts: 0,
        reverseTimer: 0,
        priorityPassTimer: 0,
        onOverpass: Boolean(lane.bridge),
      };
      agent.nextLane = pickNextLane(lane, personality, null);
      return agent;
    }

    function spawnOneTraffic(focusX, focusY, minDistFromFocus, maxDistFromFocus, focusDistrictId) {
      const candidateLanes = roadGraph.getLanesInArea(
        focusX - maxDistFromFocus,
        focusY - maxDistFromFocus,
        focusX + maxDistFromFocus,
        focusY + maxDistFromFocus
      );
      if (candidateLanes.length === 0) return false;

      for (let attempt = 0; attempt < 18; attempt++) {
        const lane = candidateLanes[(rng() * candidateLanes.length) | 0];
        if (lane.totalLen < 70) continue;

        const profile =
          DISTRICT_TRAFFIC_PROFILES[lane.districtId] || DISTRICT_TRAFFIC_PROFILES.downtown;
        const localBoost = focusDistrictId && lane.districtId === focusDistrictId ? 1.5 : 0.72;
        const acceptProb = clamp((profile.density * lane.weight * localBoost) / 1.85, 0.2, 1.0);
        if (rng() > acceptProb) continue;

        const s = 30 + rng() * Math.max(10, lane.totalLen - 60);
        const pt = roadGraph.sampleLanePoint(lane, s);
        const d = dist(focusX, focusY, pt.x, pt.y);
        if (d < minDistFromFocus || d > maxDistFromFocus) continue;
        if (!isSpawnSpotClear(pt.x, pt.y, pt.angle)) continue;

        const typeKey = pickVehicleTypeForLane(lane);
        const v = vehicleManager.createTrafficVehicle(typeKey, pt.x, pt.y, pt.angle);
        if (!v) continue;

        const initSpeed = Math.min(v.state.spec.maxSpeed * 0.6, lane.speedLimit * 0.68);
        v.state.vx = Math.cos(pt.angle) * initSpeed;
        v.state.vy = Math.sin(pt.angle) * initSpeed;
        v.state.speed = initSpeed;

        const agent = createAgentForVehicle(v, lane, s);
        agents.push(agent);
        return true;
      }
      return false;
    }

    function prewarm(focusX, focusY) {
      rebuildVehicleGrid();
      const focusDistrict = world.districts.getDistrictAt(focusX, focusY);
      const focusDistrictId = focusDistrict ? focusDistrict.id : "downtown";
      const targetCap = getTargetTrafficCap(focusDistrictId);
      const targetInitial = Math.min(targetCap, Math.round(targetCap * 0.88));
      let tries = 0;
      while (agents.length < targetInitial && tries < 260) {
        tries++;
        if (spawnOneTraffic(focusX, focusY, 240, activeRadius - 100, focusDistrictId)) {
          const v = agents[agents.length - 1].vehicle;
          const cx = clamp((v.state.x / CELL) | 0, 0, gridCols - 1);
          const cy = clamp((v.state.y / CELL) | 0, 0, gridRows - 1);
          const bucket = vehGrid[cy * gridCols + cx];
          if (bucket.length === 0) activeVehCells.push(bucket);
          bucket.push(v);
        }
      }
    }

    function despawnAgentAt(index) {
      const agent = agents[index];
      if (!agent.vehicle.state.occupied) {
        vehicleManager.removeVehicle(agent.vehicle);
      }
      const last = agents.length - 1;
      if (index !== last) agents[index] = agents[last];
      agents.pop();
    }

    function startTransition(agent) {
      if (!agent.nextLane) {
        agent.nextLane = pickNextLane(agent.lane, agent.personality, null);
      }
      if (!agent.nextLane) return false;

      const pts = roadGraph.buildTransitionCurve(agent.lane, agent.nextLane);
      const cum = [0];
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        total += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
        cum.push(total);
      }
      if (total < 4) {
        agent.lane = agent.nextLane;
        agent.s = 0;
        agent.nextLane = pickNextLane(agent.lane, agent.personality, null);
        agent.onOverpass = Boolean(agent.lane.bridge);
        return true;
      }

      agent.mode = "transition";
      agent.transNodeId = agent.lane.toNode;
      agent.transPts = pts;
      agent.transCumLen = cum;
      agent.transTotalLen = total;
      agent.transS = 0;
      agent.onOverpass = Boolean(agent.lane.bridge && agent.nextLane.bridge);
      return true;
    }

    function samplePolylineAtS(pts, cum, totalLen, s) {
      const cs = clamp(s, 0, totalLen);
      for (let i = 0; i < pts.length - 1; i++) {
        if (cs <= cum[i + 1] || i === pts.length - 2) {
          const segLen = Math.max(1e-6, cum[i + 1] - cum[i]);
          const t = clamp((cs - cum[i]) / segLen, 0, 1);
          const x = pts[i].x + (pts[i + 1].x - pts[i].x) * t;
          const y = pts[i].y + (pts[i + 1].y - pts[i].y) * t;
          const angle = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x);
          return { x, y, angle, segIdx: i };
        }
      }
      const n = pts.length;
      return {
        x: pts[n - 1].x,
        y: pts[n - 1].y,
        angle: Math.atan2(pts[n - 1].y - pts[n - 2].y, pts[n - 1].x - pts[n - 2].x),
        segIdx: n - 2,
      };
    }

    function projectOntoLocalCurve(px, py, pts, cum, currentS) {
      let bestS = currentS;
      let bestDistSq = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const s0 = cum[i];
        const s1 = cum[i + 1];
        if (s1 < currentS - 110 || s0 > currentS + 160) continue;
        const ax = pts[i].x;
        const ay = pts[i].y;
        const bx = pts[i + 1].x;
        const by = pts[i + 1].y;
        const dx = bx - ax;
        const dy = by - ay;
        const lenSq = dx * dx + dy * dy;
        const t = lenSq > 1e-6 ? clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1) : 0;
        const cx = ax + dx * t;
        const cy = ay + dy * t;
        const dSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestS = s0 + (s1 - s0) * t;
        }
      }
      return { s: bestS, offDist: Math.sqrt(bestDistSq) };
    }

    function sampleFuturePathPoint(agent, aheadDist) {
      if (agent.mode === "lane") {
        if (agent.s + aheadDist <= agent.lane.totalLen) {
          return roadGraph.sampleLanePoint(agent.lane, agent.s + aheadDist);
        }
        return roadGraph.sampleLanePoint(agent.lane, agent.lane.totalLen);
      }
      if (agent.transS + aheadDist <= agent.transTotalLen) {
        return samplePolylineAtS(
          agent.transPts,
          agent.transCumLen,
          agent.transTotalLen,
          agent.transS + aheadDist
        );
      }
      if (agent.nextLane) {
        const rem = agent.transS + aheadDist - agent.transTotalLen;
        return roadGraph.sampleLanePoint(agent.nextLane, rem);
      }
      return samplePolylineAtS(
        agent.transPts,
        agent.transCumLen,
        agent.transTotalLen,
        agent.transTotalLen
      );
    }

    const agentByVehicle = new Map();

    function isNextLaneEntryBlocked(agent, entryPt) {
      if (!agent.nextLane || !entryPt) return false;
      const nextCos = Math.cos(agent.nextLane.startAngle);
      const nextSin = Math.sin(agent.nextLane.startAngle);

      const ecx0 = clamp(((entryPt.x - 105) / CELL) | 0, 0, gridCols - 1);
      const ecy0 = clamp(((entryPt.y - 105) / CELL) | 0, 0, gridRows - 1);
      const ecx1 = clamp(((entryPt.x + 105) / CELL) | 0, 0, gridCols - 1);
      const ecy1 = clamp(((entryPt.y + 105) / CELL) | 0, 0, gridRows - 1);

      for (let cy = ecy0; cy <= ecy1; cy++) {
        for (let cx = ecx0; cx <= ecx1; cx++) {
          const bucket = vehGrid[cy * gridCols + cx];
          for (let i = 0; i < bucket.length; i++) {
            const other = bucket[i];
            if (other === agent.vehicle) continue;
            const o = other.state;
            if (Math.hypot(o.vx, o.vy) >= 16) continue;
            const otherAgent = agentByVehicle.get(other);

            // Check strictly along nextLane itself (either in lane or finishing transition onto entryPt)
            if (otherAgent) {
              if (otherAgent.mode === "lane" && otherAgent.lane === agent.nextLane && otherAgent.s < 65) {
                return true;
              }
              if (
                otherAgent.mode === "transition" &&
                otherAgent.nextLane === agent.nextLane &&
                dist(o.x, o.y, entryPt.x, entryPt.y) < 68
              ) {
                return true;
              }
            } else {
              // Parked / player vehicle physically sitting on nextLane entrance
              const dx = o.x - entryPt.x;
              const dy = o.y - entryPt.y;
              const fwd = dx * nextCos + dy * nextSin;
              const lat = -dx * nextSin + dy * nextCos;
              if (fwd >= -10 && fwd < 85 && Math.abs(lat) < o.halfWidth + 18) {
                return true;
              }
            }
          }
        }
      }
      return false;
    }

    function shouldYieldAtJunction(agent) {
      const v = agent.vehicle.state;
      const nodeId = agent.lane.toNode;
      const node = world.roads.nodes.get(nodeId);

      // Traffic signal: stop on red; on yellow stop unless already at the line
      if (lights) {
        const sig = lights.getState(agent.lane);
        if (sig === "red" || (sig === "yellow" && agent.lane.totalLen - agent.s > 30)) {
          agent.signalHold = true;
          return true;
        }
      }
      if (agent.priorityPassTimer > 0) return false;
      if (!node || node.type === "culdesac" || node.type === "pier_end" || node.type === "overlook") {
        return false;
      }

      const cos = Math.cos(v.angle);
      const sin = Math.sin(v.angle);
      const isRoundabout = node.type === "roundabout";
      const checkR = isRoundabout ? 240 : 145;

      // 1. Ensure exit lane is not blocked before entering intersection
      const entryPt = agent.nextLane ? agent.nextLane.points[0] : null;
      if (isNextLaneEntryBlocked(agent, entryPt)) {
        return true;
      }

      const ncx0 = clamp(((node.x - checkR) / CELL) | 0, 0, gridCols - 1);
      const ncy0 = clamp(((node.y - checkR) / CELL) | 0, 0, gridRows - 1);
      const ncx1 = clamp(((node.x + checkR) / CELL) | 0, 0, gridCols - 1);
      const ncy1 = clamp(((node.y + checkR) / CELL) | 0, 0, gridRows - 1);

      const straightOpposite =
        agent.nextLane &&
        Math.abs(shortestAngleDiff(agent.lane.endAngle, agent.nextLane.startAngle)) < 0.35;
      const myRemDist = agent.lane.totalLen - agent.s;

      for (let cy = ncy0; cy <= ncy1; cy++) {
        for (let cx = ncx0; cx <= ncx1; cx++) {
          const bucket = vehGrid[cy * gridCols + cx];
          for (let i = 0; i < bucket.length; i++) {
            const other = bucket[i];
            if (other === agent.vehicle) continue;
            const o = other.state;
            const otherAgent = agentByVehicle.get(other);

            if (isRoundabout) {
              // Yield to vehicles circulating upstream inside roundabout or exiting onto same exit lane
              if (otherAgent && otherAgent.mode === "transition" && otherAgent.transNodeId === nodeId) {
                const dOther = dist(v.x, v.y, o.x, o.y);
                const oFwdDot =
                  (v.x - o.x) * Math.cos(o.angle) + (v.y - o.y) * Math.sin(o.angle);
                if (dOther < 175 && oFwdDot > -20) return true;
                if (
                  entryPt &&
                  otherAgent.nextLane === agent.nextLane &&
                  dist(o.x, o.y, entryPt.x, entryPt.y) < 115
                ) {
                  return true;
                }
              }
              continue;
            }

            const dNode = dist(o.x, o.y, node.x, node.y);
            if (dNode > 105) continue;
            const oCos = Math.cos(o.angle);
            const oSin = Math.sin(o.angle);
            const dot = cos * oCos + sin * oSin;

            if (straightOpposite && dot < -0.78 && (!otherAgent || otherAgent.mode === "lane")) {
              continue;
            }

            // 2. Yield to active vehicle inside the junction box only if it actually conflicts with our path
            if (otherAgent && otherAgent.mode === "transition" && otherAgent.transNodeId === nodeId) {
              // Same incoming lane platoon: let smooth car-following handle spacing instead of stop-line halt
              if (otherAgent.lane === agent.lane) continue;
              // If other vehicle came from a different road and merges into our exit lane closely
              if (agent.nextLane && otherAgent.nextLane === agent.nextLane && dist(v.x, v.y, o.x, o.y) < 82) {
                return true;
              }
              // Crossing path: yield if other car is still near center or heading toward our path (not already exiting away)
              if (dot < 0.72) {
                const oMovingAway =
                  (v.x - o.x) * oCos + (v.y - o.y) * oSin < -16 &&
                  dist(v.x, v.y, o.x, o.y) > 74;
                if (!oMovingAway) return true;
              }
            }

            // 3. Yield to player / non-AI vehicle crossing inside the junction
            if (!otherAgent && Math.hypot(o.vx, o.vy) > 18 && Math.abs(dot) < 0.78) {
              return true;
            }

            // 4. Non-circular tie-breaker right at the stop lines (avoid premature yielding far from junction)
            if (
              otherAgent &&
              otherAgent.mode === "lane" &&
              otherAgent.lane.toNode === nodeId &&
              Math.abs(dot) < 0.72
            ) {
              const otherRemDist = otherAgent.lane.totalLen - otherAgent.s;
              if (otherRemDist < 40 && myRemDist < 44) {
                if (otherAgent.priorityPassTimer > 0) return true;
                if (otherRemDist < myRemDist - 6) return true;
                if (Math.abs(otherRemDist - myRemDist) <= 6 && other.state.id < v.id) {
                  return true;
                }
              }
            }
          }
        }
      }
      return false;
    }

    function isPathShiftClear(v, shiftLat) {
      const cos = Math.cos(v.angle);
      const sin = Math.sin(v.angle);
      const nx = -sin * shiftLat;
      const ny = cos * shiftLat;
      const testX = v.x + cos * 34 + nx;
      const testY = v.y + sin * 34 + ny;
      if (!collision.isVehicleAreaClear(testX, testY, v.angle, v.halfLength, v.halfWidth, null)) {
        return false;
      }
      const cx0 = clamp(((testX - 130) / CELL) | 0, 0, gridCols - 1);
      const cy0 = clamp(((testY - 130) / CELL) | 0, 0, gridRows - 1);
      const cx1 = clamp(((testX + 130) / CELL) | 0, 0, gridCols - 1);
      const cy1 = clamp(((testY + 130) / CELL) | 0, 0, gridRows - 1);
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const bucket = vehGrid[cy * gridCols + cx];
          for (let i = 0; i < bucket.length; i++) {
            const o = bucket[i].state;
            if (o === v) continue;
            const dx = o.x - testX;
            const dy = o.y - testY;
            if (Math.abs(dx) > 120 || Math.abs(dy) > 120) continue;
            const fwd = dx * cos + dy * sin;
            const lat = -dx * sin + dy * cos;
            if (fwd > -28 && fwd < 88 && Math.abs(lat) < v.halfWidth + o.halfWidth + 3) {
              return false;
            }
          }
        }
      }
      return true;
    }

    function getNearestFrontGap(v) {
      const cos = Math.cos(v.angle);
      const sin = Math.sin(v.angle);
      const range = 110;
      const cx0 = clamp(((v.x - range) / CELL) | 0, 0, gridCols - 1);
      const cy0 = clamp(((v.y - range) / CELL) | 0, 0, gridRows - 1);
      const cx1 = clamp(((v.x + range) / CELL) | 0, 0, gridCols - 1);
      const cy1 = clamp(((v.y + range) / CELL) | 0, 0, gridRows - 1);
      let minGap = Infinity;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const bucket = vehGrid[cy * gridCols + cx];
          for (let i = 0; i < bucket.length; i++) {
            const o = bucket[i].state;
            if (o === v) continue;
            const dx = o.x - v.x;
            const dy = o.y - v.y;
            const fwd = dx * cos + dy * sin;
            if (fwd <= 0 || fwd > range) continue;
            const lat = -dx * sin + dy * cos;
            if (Math.abs(lat) > v.halfWidth + o.halfWidth + 6) continue;
            const gap = fwd - v.halfLength - o.halfLength;
            if (gap < minGap) minGap = gap;
          }
        }
      }
      return minGap;
    }

    function evaluateSensors(agent, playerState, pedGridQuery) {
      const v = agent.vehicle.state;
      const cos = Math.cos(v.angle);
      const sin = Math.sin(v.angle);
      const p = agent.personality;

      const transTurnAng =
        agent.nextLane
          ? Math.abs(shortestAngleDiff(agent.lane.endAngle, agent.nextLane.startAngle))
          : 0;
      const isRoundaboutTrans = agent.mode === "transition" && agent.transTotalLen > 240;

      const baseLimit =
        agent.mode === "lane"
          ? agent.lane.speedLimit
          : transTurnAng < 0.35 && !isRoundaboutTrans
          ? Math.min(agent.lane.speedLimit, agent.nextLane ? agent.nextLane.speedLimit : agent.lane.speedLimit)
          : Math.min(agent.lane.speedLimit, agent.nextLane ? agent.nextLane.speedLimit : 220);

      let targetSpeed = Math.min(
        agent.vehicle.state.spec.maxSpeed * 0.85,
        baseLimit * p.speedScale
      );
      agent.targetBypassOffset = 0;

      if (agent.mode === "lane") {
        const ahead = roadGraph.sampleLanePoint(
          agent.lane,
          Math.min(agent.lane.totalLen, agent.s + 90)
        );
        const curveAng = Math.abs(shortestAngleDiff(v.angle, ahead.angle));
        if (curveAng > 0.25) {
          targetSpeed = Math.min(targetSpeed, clamp(285 - curveAng * 120, 145, targetSpeed));
        }
        if (agent.lane.totalLen - agent.s < 70 && transTurnAng >= 0.42) {
          const turnCap = clamp(245 - transTurnAng * 32, 165, 225);
          targetSpeed = Math.min(targetSpeed, turnCap);
        }
      } else if (isRoundaboutTrans) {
        targetSpeed = Math.min(targetSpeed, 205);
      } else if (transTurnAng >= 0.35) {
        const turnCap = clamp(245 - transTurnAng * 30, 170, 230);
        targetSpeed = Math.min(targetSpeed, turnCap);
      }

      const absSpd = Math.abs(v.speed);
      const sensorRange = clamp(absSpd * 0.72 + 125, 145, 310);
      const cx0 = clamp(((v.x - sensorRange) / CELL) | 0, 0, gridCols - 1);
      const cy0 = clamp(((v.y - sensorRange) / CELL) | 0, 0, gridRows - 1);
      const cx1 = clamp(((v.x + sensorRange) / CELL) | 0, 0, gridCols - 1);
      const cy1 = clamp(((v.y + sensorRange) / CELL) | 0, 0, gridRows - 1);

      const pathPt1 = sampleFuturePathPoint(agent, 56);
      const pathPt2 = agent.mode === "lane" ? sampleFuturePathPoint(agent, 110) : null;

      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const bucket = vehGrid[cy * gridCols + cx];
          for (let i = 0; i < bucket.length; i++) {
            const other = bucket[i];
            if (other === agent.vehicle) continue;
            const o = other.state;
            const otherAgent = agentByVehicle.get(other);
            const dx = o.x - v.x;
            const dy = o.y - v.y;
            if (Math.abs(dx) > sensorRange || Math.abs(dy) > sensorRange) continue;

            const fwd = dx * cos + dy * sin;
            if (fwd <= -4 || fwd > sensorRange) continue;
            const lat = -dx * sin + dy * cos;

            const laneCorridor = v.halfWidth + o.halfWidth + 2;
            const oCos = Math.cos(o.angle);
            const oSin = Math.sin(o.angle);
            const alignDot = cos * oCos + sin * oSin;

            // Inside transitions, only check curve path against vehicles actually in our path (not stopped cars waiting behind other stop lines)
            const ignoreWaiter =
              agent.mode === "transition" &&
              otherAgent &&
              otherAgent.mode === "lane" &&
              otherAgent.lane !== agent.nextLane;
            const ignoreOpposingLane = agent.mode === "lane" && alignDot < -0.55;

            const pathHit1 =
              !ignoreWaiter &&
              !ignoreOpposingLane &&
              dist(o.x, o.y, pathPt1.x, pathPt1.y) < v.halfWidth + o.halfWidth + 2.5;
            const pathHit2 =
              pathPt2 &&
              !ignoreWaiter &&
              !ignoreOpposingLane &&
              dist(o.x, o.y, pathPt2.x, pathPt2.y) < v.halfWidth + o.halfWidth + 2.5;

            if (Math.abs(lat) > laneCorridor && !pathHit1 && !pathHit2) continue;

            const gap = fwd - v.halfLength - o.halfLength;

            if ((pathHit1 || pathHit2) && Math.abs(lat) > laneCorridor) {
              const pathDist = pathHit1 ? 56 : 110;
              const pathGap = pathDist - v.halfLength - o.halfLength;
              if (pathGap <= p.stopDist + 4) {
                targetSpeed = 0;
              } else {
                targetSpeed = Math.min(targetSpeed, 105);
              }
              continue;
            }

            if (alignDot < -0.55) {
              // Only brake for oncoming vehicles actually intruding into our lane corridor
              if (Math.abs(lat) < v.halfWidth + o.halfWidth && gap < p.followGap + 35) {
                targetSpeed = Math.min(targetSpeed, gap < p.stopDist + 8 ? 0 : 75);
              }
              continue;
            }

            const effectiveFollowGap = p.followGap + clamp(absSpd * 0.16, 0, 75);
            if (gap < effectiveFollowGap) {
              const leadFwdSpeed = o.vx * cos + o.vy * sin;
              if (gap <= p.stopDist) {
                targetSpeed = 0;
              } else {
                const ratio = (gap - p.stopDist) / Math.max(1, effectiveFollowGap - p.stopDist);
                const followSpd = Math.max(0, leadFwdSpeed) + ratio * 85;
                targetSpeed = Math.min(targetSpeed, followSpd);
              }
            }
          }
        }
      }

      // Intersection / traffic-light braking. Start braking using the vehicle's
      // actual stopping distance instead of the old fixed 48-96px look-ahead.
      // The stop line is at the lane endpoint; keep the vehicle's front behind it.
      let holdingAtStopLine = false;
      agent.signalHold = false;
      if (agent.mode === "lane") {
        const spec = agent.vehicle.state.spec;
        const brakeDecel = Math.max(250, spec.brakeDecel || 850);
        const remainingToLaneEnd = agent.lane.totalLen - agent.s;
        const stopDistance = remainingToLaneEnd - v.halfLength - 10;
        const brakingDistance = (absSpd * absSpd) / (2 * brakeDecel) + 28;
        // Once the vehicle's front has crossed the stop bar, it is committed
        // to clearing the junction and must not brake for a phase change.
        if (stopDistance > 0 && remainingToLaneEnd <= brakingDistance && shouldYieldAtJunction(agent)) {
          holdingAtStopLine = true;
          // v.speed and distances use the same world-units/second scale.
          // This gives a physically plausible speed cap that reaches zero
          // before the front bumper crosses the stop bar.
          const safeStopSpeed = Math.sqrt(2 * brakeDecel * Math.max(0, stopDistance));
          targetSpeed = Math.min(targetSpeed, safeStopSpeed);
          if (stopDistance <= 1.5) targetSpeed = 0;
        }
      }
      agent.holdingAtStopLine = holdingAtStopLine;

      if (playerState && !playerState.inVehicle) {
        const pdx = playerState.x - v.x;
        const pdy = playerState.y - v.y;
        const pfwd = pdx * cos + pdy * sin;
        const pRange = agent.mode === "transition" ? Math.min(p.pedRange, v.halfLength + 50) : p.pedRange;
        if (pfwd > 0 && pfwd < pRange) {
          const plat = -pdx * sin + pdy * cos;
          if (Math.abs(plat) < v.halfWidth + playerState.radius + 4) {
            targetSpeed = Math.min(targetSpeed, pfwd < v.halfLength + 34 ? 0 : 75);
          }
        }
      }

      if (pedGridQuery) {
        const pedRange = agent.mode === "transition" ? Math.min(p.pedRange, v.halfLength + 46) : p.pedRange;
        const nearestPedFwd = pedGridQuery(v.x, v.y, cos, sin, v.halfWidth + 4, pedRange);
        if (nearestPedFwd !== null) {
          targetSpeed = Math.min(targetSpeed, nearestPedFwd < v.halfLength + 32 ? 0 : 75);
        }
      }

      // Priority recovery creep: if vehicle was granted deadlock-recovery pass and physical front is clear, go!
      if (agent.priorityPassTimer > 0 && targetSpeed < 70 && getNearestFrontGap(v) > 22) {
        targetSpeed = 85;
      }

      return targetSpeed;
    }

    function applyStuckVehicleRecovery(agent, dt, dCam) {
      const v = agent.vehicle.state;
      agent.progressWindow += dt;

      // Waiting at a red light is legitimate: never treat it as a stall
      if (agent.signalHold) {
        agent.stationaryTimer = 0;
        agent.recoveryAttempts = 0;
        agent.progressX = v.x;
        agent.progressY = v.y;
        agent.progressWindow = 0;
        return false;
      }

      if (agent.reverseTimer <= 0 && v.speed > 40) {
        agent.progressX = v.x;
        agent.progressY = v.y;
        agent.progressWindow = 0;
        agent.stationaryTimer = 0;
        agent.recoveryAttempts = 0;
        return false;
      }

      if (agent.progressWindow >= 2.0) {
        const moved = dist(v.x, v.y, agent.progressX, agent.progressY);
        agent.progressX = v.x;
        agent.progressY = v.y;
        agent.progressWindow = 0;
        if (agent.reverseTimer <= 0 && v.speed > 12 && moved >= 40) {
          agent.stationaryTimer = 0;
          agent.recoveryAttempts = 0;
          return false;
        }
      }

      agent.stationaryTimer += dt;

      // Legitimate short stop at intersection/traffic: do not interfere below 4.0s
      if (agent.stationaryTimer < 4.0) return false;

      // Hard cap: if recovery already tried twice or stalled > 9s off-screen / > 12s anywhere, recycle
      if (agent.recoveryAttempts >= 2) {
        if ((agent.stationaryTimer >= 8.5 && dCam > 580) || agent.stationaryTimer >= 12.0) {
          return true;
        }
        return false;
      }

      // Attempt 1: recalculate open exit lane or grant priority pass
      if (agent.recoveryAttempts === 0 && agent.stationaryTimer >= 4.2) {
        agent.recoveryAttempts = 1;
        if (agent.mode === "transition" && agent.transS < agent.transTotalLen * 0.55) {
          const alt = pickNextLane(agent.lane, agent.personality, agent.nextLane);
          if (alt && alt !== agent.nextLane && !isNextLaneEntryBlocked(agent, alt.points[0])) {
            agent.nextLane = alt;
            const p2 = alt.points[0];
            const midX = (v.x + p2.x) * 0.5;
            const midY = (v.y + p2.y) * 0.5;
            const d1 = dist(v.x, v.y, midX, midY);
            const d2 = dist(midX, midY, p2.x, p2.y);
            agent.transPts = [{ x: v.x, y: v.y }, { x: midX, y: midY }, { x: p2.x, y: p2.y }];
            agent.transCumLen = [0, d1, d1 + d2];
            agent.transTotalLen = d1 + d2;
            agent.transS = 0;
            agent.priorityPassTimer = 2.4;
            return false;
          }
        }
        if (agent.mode === "lane" && agent.lane.totalLen - agent.s < 105 && agent.nextLane) {
          const alt = pickNextLane(agent.lane, agent.personality, agent.nextLane);
          if (alt && alt !== agent.nextLane && !isNextLaneEntryBlocked(agent, alt.points[0])) {
            agent.nextLane = alt;
            return false;
          }
        }
        if (getNearestFrontGap(v) > 18) {
          agent.priorityPassTimer = 2.5;
          return false;
        }
      }

      // Attempt 2: brief reverse-and-steer if wedged in front, or priority pass
      if (agent.recoveryAttempts === 1 && agent.stationaryTimer >= 6.8) {
        agent.recoveryAttempts = 2;
        if (getNearestFrontGap(v) <= 18) {
          agent.reverseTimer = 0.65;
        } else {
          agent.priorityPassTimer = 2.5;
        }
        return false;
      }

      return false;
    }

    function updateKinematicFallback(agent, dt, targetSpeed) {
      const v = agent.vehicle.state;
      const spec = agent.vehicle.state.spec;
      const accel = targetSpeed < v.speed ? spec.brakeDecel : spec.accel * 0.85;
      const dv = targetSpeed - v.speed;
      const maxDv = accel * dt;
      v.braking = dv < -25;
      v.reversing = false;
      if (Math.abs(dv) <= maxDv) v.speed = targetSpeed;
      else v.speed += Math.sign(dv) * maxDv;

      const step = v.speed * dt;
      let pt;
      if (agent.mode === "lane") {
        agent.s += step;
        if (agent.s >= agent.lane.totalLen) {
          if (!agent.holdingAtStopLine && startTransition(agent)) {
            // transitioned cleanly
          } else {
            agent.s = agent.lane.totalLen;
            v.speed = 0;
          }
        }
        if (agent.mode === "lane") {
          pt = roadGraph.sampleLanePoint(agent.lane, agent.s);
        } else {
          pt = samplePolylineAtS(
            agent.transPts,
            agent.transCumLen,
            agent.transTotalLen,
            agent.transS
          );
        }
      } else {
        agent.transS += step;
        if (agent.transS >= agent.transTotalLen) {
          agent.mode = "lane";
          agent.lane = agent.nextLane;
          agent.s = 0;
          agent.nextLane = pickNextLane(agent.lane, agent.personality, null);
          agent.onOverpass = Boolean(agent.lane.bridge);
          pt = roadGraph.sampleLanePoint(agent.lane, 0);
        } else {
          pt = samplePolylineAtS(
            agent.transPts,
            agent.transCumLen,
            agent.transTotalLen,
            agent.transS
          );
        }
      }
      const nx = -Math.sin(pt.angle);
      const ny = Math.cos(pt.angle);
      v.x = pt.x + nx * agent.bypassOffset;
      v.y = pt.y + ny * agent.bypassOffset;
      v.angle = pt.angle;
      v.vx = Math.cos(v.angle) * v.speed;
      v.vy = Math.sin(v.angle) * v.speed;
      v.inTunnel = collision.isPointInTunnel(v.x, v.y);
    }

    function update(dt, cameraState, playerState, pedGridQuery) {
      const camX = cameraState.x;
      const camY = cameraState.y;
      if (lights) lights.update(dt);

      // 1. Hand off hijacked vehicles & despawn distant traffic
      for (let i = agents.length - 1; i >= 0; i--) {
        const agent = agents[i];
        if (agent.vehicle.state.occupied || !agent.vehicle.state.isTraffic) {
          agents.splice(i, 1);
          continue;
        }
        const dCam = dist(camX, camY, agent.vehicle.state.x, agent.vehicle.state.y);
        if (dCam > despawnRadius) {
          despawnAgentAt(i);
        }
      }

      // 2. Rebuild spatial vehicle grid & agent lookup once per frame
      rebuildVehicleGrid();
      agentByVehicle.clear();
      for (let i = 0; i < agents.length; i++) {
        agentByVehicle.set(agents[i].vehicle, agents[i]);
      }

      // 3. Spawn new traffic in outer annular ring outside visible viewport
      const focusDistrict = world.districts.getDistrictAt(camX, camY);
      const focusDistrictId = focusDistrict ? focusDistrict.id : "downtown";
      const localCap = getTargetTrafficCap(focusDistrictId);
      spawnCooldown -= dt;
      if (agents.length < localCap && spawnCooldown <= 0) {
        const minSpawnR = Math.max(700, 680 / Math.max(0.45, cameraState.zoom));
        let spawnedAny = false;
        const burst = localCap - agents.length > 10 ? 2 : 1;
        for (let b = 0; b < burst; b++) {
          if (
            spawnOneTraffic(
              camX,
              camY,
              Math.min(minSpawnR, activeRadius - 320),
              activeRadius,
              focusDistrictId
            )
          ) {
            spawnedAny = true;
          }
        }
        spawnCooldown = spawnedAny ? 0.05 : 0.12;
      }

      // 4. Update each active traffic vehicle
      for (let i = agents.length - 1; i >= 0; i--) {
        const agent = agents[i];
        const v = agent.vehicle.state;
        const dCam = dist(camX, camY, v.x, v.y);
        const isNear = dCam <= nearPhysicsRadius;

        if (agent.priorityPassTimer > 0) {
          agent.priorityPassTimer = Math.max(0, agent.priorityPassTimer - dt);
        }

        const targetSpeed = evaluateSensors(agent, playerState, isNear ? pedGridQuery : null);

        if (Math.abs(v.speed) < 15 && targetSpeed < 5) {
          agent.waitTimer += dt;
        } else {
          agent.waitTimer = 0;
        }

        // Stuck-vehicle detection & recovery
        if (applyStuckVehicleRecovery(agent, dt, dCam)) {
          despawnAgentAt(i);
          continue;
        }

        agent.bypassOffset +=
          (agent.targetBypassOffset - agent.bypassOffset) * Math.min(1, 5.0 * dt);

        if (!isNear) {
          updateKinematicFallback(agent, dt, targetSpeed);
          continue;
        }

        let targetPt;
        let offTrackDist = 0;

        if (agent.mode === "lane") {
          const proj = projectOntoLocalCurve(
            v.x,
            v.y,
            agent.lane.points,
            agent.lane.cumLen,
            agent.s
          );
          agent.s = proj.s;
          offTrackDist = proj.offDist;

          const lookDist = clamp(32 + Math.abs(v.speed) * 0.13, 32, 68);
          if (agent.s + lookDist >= agent.lane.totalLen) {
            if (
              agent.s >= agent.lane.totalLen - 12 &&
              !agent.holdingAtStopLine &&
              getNearestFrontGap(v) > 26
            ) {
              if (!startTransition(agent)) {
                targetPt = roadGraph.sampleLanePoint(agent.lane, agent.lane.totalLen);
              } else {
                targetPt = samplePolylineAtS(
                  agent.transPts,
                  agent.transCumLen,
                  agent.transTotalLen,
                  Math.min(agent.transTotalLen, lookDist)
                );
              }
            } else {
              targetPt = roadGraph.sampleLanePoint(agent.lane, agent.lane.totalLen);
            }
          } else {
            targetPt = roadGraph.sampleLanePoint(agent.lane, agent.s + lookDist);
          }
        } else {
          const proj = projectOntoLocalCurve(
            v.x,
            v.y,
            agent.transPts,
            agent.transCumLen,
            agent.transS
          );
          agent.transS = proj.s;
          offTrackDist = proj.offDist;

          const lookDist = clamp(28 + Math.abs(v.speed) * 0.11, 28, 54);
          if (agent.transS >= agent.transTotalLen - 10) {
            agent.mode = "lane";
            agent.lane = agent.nextLane;
            agent.s = 0;
            agent.nextLane = pickNextLane(agent.lane, agent.personality, null);
            agent.onOverpass = Boolean(agent.lane.bridge);
            targetPt = roadGraph.sampleLanePoint(agent.lane, lookDist);
          } else if (agent.transS + lookDist >= agent.transTotalLen && agent.nextLane) {
            const rem = agent.transS + lookDist - agent.transTotalLen;
            targetPt = roadGraph.sampleLanePoint(agent.nextLane, rem);
          } else {
            targetPt = samplePolylineAtS(
              agent.transPts,
              agent.transCumLen,
              agent.transTotalLen,
              agent.transS + lookDist
            );
          }
        }

        let aimX = targetPt.x;
        let aimY = targetPt.y;
        if (Math.abs(agent.bypassOffset) > 1) {
          const nx = -Math.sin(targetPt.angle);
          const ny = Math.cos(targetPt.angle);
          aimX += nx * agent.bypassOffset;
          aimY += ny * agent.bypassOffset;
        }

        // ---- Steering: speed-scaled gain + low-pass filter (no twitchy corrections)
        const absV = Math.abs(v.speed);
        const desiredAng = Math.atan2(aimY - v.y, aimX - v.x);
        const angErr = shortestAngleDiff(v.angle, desiredAng);
        const rawSteer = clamp(angErr / (0.5 + absV / 900), -1, 1);
        if (agent.steerCmd === undefined) agent.steerCmd = rawSteer;
        // faster response in tight/slow manoeuvres, calmer at speed
        const steerResp = clamp(11 - absV / 70, 5, 11);
        agent.steerCmd += (rawSteer - agent.steerCmd) * Math.min(1, steerResp * dt);

        // ---- Speed: ramp the target (smooth accel, comfortable braking), then
        //      drive throttle proportionally with a coast dead-band.
        if (agent.tgtSpeed === undefined) agent.tgtSpeed = Math.max(0, v.speed);
        if (targetSpeed >= agent.tgtSpeed) {
          agent.tgtSpeed = Math.min(targetSpeed, agent.tgtSpeed + 420 * dt);
        } else {
          const gapAhead = getNearestFrontGap(v);
          // emergency (something close ahead) -> no ramp limit; otherwise ease off
          const dropRate = gapAhead < 34 || targetSpeed < 1 && absV < 60 ? 4000 : 820;
          agent.tgtSpeed = Math.max(targetSpeed, agent.tgtSpeed - dropRate * dt);
        }
        const tgt = agent.tgtSpeed;

        let throttleCmd = 0;
        let finalSteer = agent.steerCmd;
        if (agent.reverseTimer > 0) {
          agent.reverseTimer = Math.max(0, agent.reverseTimer - dt);
          throttleCmd = -0.55;
          finalSteer = -agent.steerCmd;
        } else {
          const err = tgt - v.speed;
          if (err > 3) {
            throttleCmd = clamp(err / 90, 0.18, 1.0);
          } else if (err < -14) {
            // brake only while still rolling forward (below ~25 px/s the physics
            // would engage reverse gear, which caused creeping/jitter at stops)
            throttleCmd = v.speed > 26 ? -clamp((-err - 8) / 130, 0.12, 1.0) : 0;
          }
          if (tgt < 4 && v.speed > 26) throttleCmd = -clamp(v.speed / 160, 0.2, 1.0);
        }
        // Throttle slew: gentle pedal on, fast pedal off, firm but progressive brake
        if (agent.thr === undefined) agent.thr = 0;
        const slew = throttleCmd > agent.thr ? 2.6 : throttleCmd < 0 ? 7.0 : 5.0;
        const maxStep = slew * dt;
        agent.thr += clamp(throttleCmd - agent.thr, -maxStep, maxStep);
        const throttle = agent.reverseTimer > 0 ? throttleCmd : agent.thr;

        agent.vehicle.updatePhysics(dt, { throttle: throttle, steer: finalSteer }, collision, vehicleManager.list);

        if (offTrackDist > 180 && dCam > 850) {
          despawnAgentAt(i);
        }
      }
    }

    return {
      agents,
      prewarm,
      update,
      getActiveCount: () => agents.length,
      lights,
    };
  }

  CC.TrafficManager = {
    create: createTrafficManager,
  };
})(typeof window !== "undefined" ? window : globalThis);