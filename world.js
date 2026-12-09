/**
 * CITY CHAOS - Phase 1: World Assembly & Spatial Query API
 * Combines districts, terrain, roads, zones, structures, and chunks into one
 * immutable world model decoupled from rendering.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { WORLD } = CC.Config;

  function createWorld() {
    const districts = CC.Districts;
    const terrain = CC.Terrain.build();
    const roads = CC.Roads.build();
    const zones = CC.Landmarks.build();
    const structures = CC.Structures.build(terrain, roads, zones);
    const chunks = CC.Chunks.build({
      terrain,
      roads,
      zones,
      structures,
    });

    function getLocationInfo(x, y) {
      const clampedX = Math.max(0, Math.min(WORLD.width - 1, x));
      const clampedY = Math.max(0, Math.min(WORLD.height - 1, y));
      const district = districts.getDistrictAt(clampedX, clampedY);
      const isWater = terrain.isWaterAt(clampedX, clampedY);
      const cx = Math.floor(clampedX / chunks.size);
      const cy = Math.floor(clampedY / chunks.size);

      return {
        x: Math.round(clampedX),
        y: Math.round(clampedY),
        cx,
        cy,
        isWater,
        district,
      };
    }

    function getStats() {
      return {
        worldWidth: WORLD.width,
        worldHeight: WORLD.height,
        chunkSize: chunks.size,
        chunkCount: chunks.list.length,
        districtCount: districts.list.length,
        roadNodes: roads.audit.nodeCount,
        roadSegments: roads.audit.edgeCount,
        disconnectedNodes: roads.audit.disconnected.length,
        danglingNodes: roads.audit.dangling.length,
        roundabouts: roads.roundabouts.length,
        bridges: roads.bridges.length,
        tunnels: roads.tunnels.length,
        buildings: structures.buildings.length,
        trees: structures.trees.length,
        parks: zones.parks.length,
        parkingLots: zones.parkingLots.length,
        landmarks: zones.landmarks.length,
      };
    }

    return {
      config: WORLD,
      districts,
      terrain,
      roads,
      zones,
      structures,
      chunks,
      getLocationInfo,
      getStats,
    };
  }

  CC.World = {
    create: createWorld,
  };
})(typeof window !== "undefined" ? window : globalThis);
