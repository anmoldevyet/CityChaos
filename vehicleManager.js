/**
 * CITY CHAOS - Phase 3: Vehicle Spawning, Proximity Interaction & Entry/Exit Manager
 * Distributes all 5 vehicle types cleanly across parking spaces and roadsides
 * in all 7 districts, handles safe entry/exit, and updates active/coasting vehicles.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { createRng, dist } = CC.MathUtil;

  function createVehicleManager(world, collision) {
    const specs = CC.VehicleSpecs;
    const rng = createRng(world.config.seed + 303);
    const vehicles = [];
    let idCounter = 0;

    function trySpawn(typeKey, x, y, angle, colorIdx) {
      const spec = specs[typeKey];
      if (!spec) return null;
      const hl = spec.length * 0.5;
      const hw = spec.width * 0.5;
      if (!collision.isVehicleAreaClear(x, y, angle, hl, hw, vehicles)) {
        return null;
      }
      const colors = spec.colors;
      const color = colors[(colorIdx != null ? colorIdx : (rng() * colors.length) | 0) % colors.length];
      const v = CC.Vehicle.create(`veh_${++idCounter}`, spec, x, y, angle, color);
      vehicles.push(v);
      return v;
    }

    // =========================================================================
    // CURATED & GEOGRAPHICALLY APPROPRIATE OFF-ROAD PARKING LOT PLACEMENTS
    // (Roadways kept clear for flowing autonomous traffic)
    // =========================================================================
    const placements = [
      // --- DOWNTOWN (Transit & Plaza Parking Lots) ---
      ["sports", 8690, 6295, Math.PI * 0.5, 1],
      ["compact", 8830, 6295, Math.PI * 0.5, 0],
      ["sedan", 8970, 6295, -Math.PI * 0.5, 3],
      ["sedan", 6190, 5975, Math.PI * 0.5, 2],
      ["compact", 6330, 5975, -Math.PI * 0.5, 3],

      // --- RESIDENTIAL DISTRICT (School, Hospital & Apartment Lots) ---
      ["sedan", 3675, 5330, 0, 1],
      ["compact", 3675, 5430, 0, 0],
      ["suv", 4425, 4015, Math.PI * 0.5, 0],
      ["sedan", 4565, 4015, Math.PI * 0.5, 4],
      ["compact", 4705, 4015, -Math.PI * 0.5, 1],
      ["suv", 2310, 6720, Math.PI * 0.5, 2],
      ["sedan", 2450, 6720, Math.PI * 0.5, 2],
      ["compact", 2590, 6720, -Math.PI * 0.5, 4],

      // --- COMMERCIAL DISTRICT (Mega Mall, Neon Mile, Beachfront Lots) ---
      ["sedan", 2100, 8270, Math.PI * 0.5, 0],
      ["sports", 2240, 8270, Math.PI * 0.5, 4],
      ["compact", 2380, 8270, -Math.PI * 0.5, 1],
      ["suv", 2520, 8270, -Math.PI * 0.5, 3],
      ["sedan", 2930, 8555, Math.PI * 0.5, 1],
      ["sports", 3120, 8555, -Math.PI * 0.5, 2],
      ["van", 3810, 8265, Math.PI * 0.5, 1],
      ["compact", 3980, 8265, -Math.PI * 0.5, 3],
      ["sedan", 1230, 8870, Math.PI * 0.5, 4],
      ["sports", 1420, 8870, -Math.PI * 0.5, 0],
      ["compact", 3810, 8910, Math.PI * 0.5, 0],

      // --- INDUSTRIAL DISTRICT (Freight Staging Lot) ---
      ["van", 11220, 6380, Math.PI * 0.5, 0],
      ["van", 11380, 6380, Math.PI * 0.5, 1],
      ["suv", 11540, 6380, -Math.PI * 0.5, 1],

      // --- AIRPORT DISTRICT (Terminal Parking Lots) ---
      ["sedan", 7120, 8395, Math.PI * 0.5, 0],
      ["sports", 7290, 8395, Math.PI * 0.5, 1],
      ["suv", 7460, 8395, -Math.PI * 0.5, 0],
      ["compact", 8090, 8395, Math.PI * 0.5, 2],
      ["van", 8280, 8395, -Math.PI * 0.5, 0],

      // --- HARBOUR DISTRICT (Staging Yard Lot) ---
      ["van", 11460, 8780, Math.PI * 0.5, 3],
      ["van", 11640, 8780, Math.PI * 0.5, 1],
      ["suv", 11820, 8780, -Math.PI * 0.5, 1],

      // --- COUNTRYSIDE (Lake Aurelia & Pinecrest Village Lots) ---
      ["suv", 2520, 2045, Math.PI * 0.5, 2],
      ["compact", 2680, 2045, -Math.PI * 0.5, 0],
      ["sedan", 9745, 2200, Math.PI * 0.5, 1],
      ["van", 9845, 2200, -Math.PI * 0.5, 1],
    ];

    for (const [typeKey, x, y, angle, colorIdx] of placements) {
      trySpawn(typeKey, x, y, angle, colorIdx);
    }

    function findNearestEnterable(px, py) {
      let best = null;
      let bestDist = Infinity;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (v.state.occupied) continue;
        if (v.state.isTraffic && Math.abs(v.state.speed) > 135) continue;
        const d = dist(px, py, v.state.x, v.state.y);
        const maxRange = v.state.halfLength + 34;
        if (d <= maxRange && d < bestDist) {
          bestDist = d;
          best = v;
        }
      }
      return best;
    }

    function enterVehicle(player, vehicle) {
      if (!vehicle || player.state.inVehicle || vehicle.state.occupied) return false;
      vehicle.state.occupied = true;
      vehicle.state.isTraffic = false;
      player.state.inVehicle = vehicle;
      player.state.vx = 0;
      player.state.vy = 0;
      player.state.speedRatio = 0;
      player.state.x = vehicle.state.x;
      player.state.y = vehicle.state.y;
      return true;
    }

    function createTrafficVehicle(typeKey, x, y, angle, colorIdx) {
      const v = trySpawn(typeKey, x, y, angle, colorIdx);
      if (v) v.state.isTraffic = true;
      return v;
    }

    function removeVehicle(vehicle) {
      const idx = vehicles.indexOf(vehicle);
      if (idx !== -1) vehicles.splice(idx, 1);
    }

    function findSafeExitPosition(vState, playerRadius) {
      const cos = Math.cos(vState.angle);
      const sin = Math.sin(vState.angle);
      const sideOff = vState.halfWidth + playerRadius + 10;
      const endOff = vState.halfLength + playerRadius + 10;

      // Candidate offsets in vehicle-local space (driver left, passenger right, rear, front, diagonals)
      const localCandidates = [
        [0, -sideOff],
        [0, sideOff],
        [-endOff, 0],
        [endOff, 0],
        [-endOff * 0.7, -sideOff],
        [-endOff * 0.7, sideOff],
        [endOff * 0.7, -sideOff],
        [endOff * 0.7, sideOff],
        [0, -(sideOff + 18)],
        [0, sideOff + 18],
      ];

      for (let i = 0; i < localCandidates.length; i++) {
        const lx = localCandidates[i][0];
        const ly = localCandidates[i][1];
        const wx = vState.x + lx * cos - ly * sin;
        const wy = vState.y + lx * sin + ly * cos;
        if (collision.isCircleClear(wx, wy, playerRadius, vehicles)) {
          return { x: wx, y: wy };
        }
      }

      // Fallback spiral search near vehicle if wedged in tight alley
      for (let rad = sideOff + 16; rad <= 120; rad += 18) {
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          const wx = vState.x + Math.cos(ang) * rad;
          const wy = vState.y + Math.sin(ang) * rad;
          if (collision.isCircleClear(wx, wy, playerRadius, vehicles)) {
            return { x: wx, y: wy };
          }
        }
      }
      return { x: vState.x, y: vState.y - sideOff };
    }

    function exitVehicle(player) {
      const vehicle = player.state.inVehicle;
      if (!vehicle) return false;
      const exitPos = findSafeExitPosition(vehicle.state, player.state.radius);
      vehicle.state.occupied = false;
      vehicle.state.braking = false;
      player.state.inVehicle = null;
      player.state.x = exitPos.x;
      player.state.y = exitPos.y;
      player.state.vx = 0;
      player.state.vy = 0;
      player.state.speedRatio = 0;
      return true;
    }

    function updateAll(dt, activeVehicle, driveControls) {
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (v === activeVehicle) {
          v.updatePhysics(dt, driveControls, collision, vehicles);
        } else if (!v.state.isTraffic && (Math.abs(v.state.vx) > 0.5 || Math.abs(v.state.vy) > 0.5)) {
          // Coast exited vehicles smoothly to a stop via drag
          v.updatePhysics(dt, null, collision, vehicles);
        }
      }
    }

    function drawVisible(ctx, viewBounds, nearbyVehicle) {
      const pad = 90;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const s = v.state;
        if (
          s.x < viewBounds.minX - pad ||
          s.x > viewBounds.maxX + pad ||
          s.y < viewBounds.minY - pad ||
          s.y > viewBounds.maxY + pad
        ) {
          continue;
        }
        v.draw(ctx, v === nearbyVehicle);
      }
    }

    return {
      list: vehicles,
      findNearestEnterable,
      enterVehicle,
      exitVehicle,
      createTrafficVehicle,
      removeVehicle,
      updateAll,
      drawVisible,
    };
  }

  CC.VehicleManager = {
    create: createVehicleManager,
  };
})(typeof window !== "undefined" ? window : globalThis);
