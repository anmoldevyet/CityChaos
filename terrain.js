/**
 * CITY CHAOS - Phase 1: Terrain, Coastline, River, Hills & Farms
 * Defines landmass polygons, bay/ocean geometry, San Solis River, Lake Aurelia,
 * beaches, elevated countryside hills, and agricultural crop fields.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { WORLD } = CC.Config;
  const { smoothPolyline, pointInPolygon, polyBounds, createRng } = CC.MathUtil;

  function buildTerrain() {
    const rng = createRng(WORLD.seed + 101);

    // 1. Main landmass polygon (everything outside this on the south/southeast is Aurelia Bay / Ocean)
    // Tracing clockwise from top-left (0,0) -> top-right (16384,0) -> east coast -> harbour piers -> airport peninsula -> west beach -> (0,0)
    const landmass = [
      { x: 0, y: 0 },
      { x: WORLD.width, y: 0 },
      { x: WORLD.width, y: 8800 },
      // East rocky shore curving into Harbour breakwater
      { x: 15850, y: 9050 },
      { x: 15450, y: 9400 },
      // Pier 3 (East Bulk & Tanker Pier)
      { x: 15100, y: 9400 },
      { x: 15100, y: 11020 },
      { x: 14180, y: 11020 },
      { x: 14180, y: 9400 },
      // Basin 2
      { x: 13640, y: 9400 },
      // Pier 2 (Central Container Pier)
      { x: 13640, y: 11240 },
      { x: 12660, y: 11240 },
      { x: 12660, y: 9400 },
      // Basin 1
      { x: 12120, y: 9400 },
      // Pier 1 (West Cargo Pier)
      { x: 12120, y: 11140 },
      { x: 11220, y: 11140 },
      { x: 11220, y: 9380 },
      // Harbour Channel East Bank (River Mouth)
      { x: 10940, y: 9380 },
      { x: 10880, y: 8600 },
      { x: 10720, y: 7800 },
      // Channel crosses between Harbour & Airport Peninsula -> connect across river mouth in landmass?
      // Wait: landmass should represent dry land; if we split West Mainland+Airport and East Harbour or keep river separate,
      // let's make the landmass continuous up north and let the River + Bay Channel carve water cleanly on top!
    ];

    // Cleaner & more exact approach:
    // Landmass polygon covers the entire coast with the Airport Peninsula & Harbour Piers,
    // AND the San Solis River + Harbour Channel is drawn as a continuous water ribbon from North to Bay!
    const coastLandmass = [
      { x: 0, y: 0 },
      { x: WORLD.width, y: 0 },
      { x: WORLD.width, y: 8850 },
      { x: 15900, y: 9080 },
      { x: 15480, y: 9400 },
      // Pier 3
      { x: 15100, y: 9400 },
      { x: 15100, y: 11020 },
      { x: 14180, y: 11020 },
      { x: 14180, y: 9400 },
      // Pier 2
      { x: 13640, y: 9400 },
      { x: 13640, y: 11240 },
      { x: 12660, y: 11240 },
      { x: 12660, y: 9400 },
      // Pier 1
      { x: 12120, y: 9400 },
      { x: 12120, y: 11140 },
      { x: 11220, y: 11140 },
      { x: 11220, y: 9360 },
      { x: 10900, y: 9360 },
      // Harbour Channel Mouth (Water channel meets Bay)
      { x: 10900, y: 8650 },
      { x: 10180, y: 8650 },
      // Airport Peninsula
      { x: 10180, y: 11280 },
      { x: 5450, y: 11280 },
      { x: 5450, y: 9650 },
      // Sunset Cove & Commercial Waterfront
      { x: 4850, y: 9500 },
      { x: 4250, y: 9550 },
      { x: 3500, y: 9620 },
      { x: 2600, y: 9700 },
      { x: 1700, y: 9640 },
      { x: 850, y: 9460 },
      { x: 0, y: 9200 },
    ];

    // Breakwater jetty & Lighthouse island off Harbour District
    const breakwater = [
      { x: 15480, y: 9400 },
      { x: 15680, y: 9400 },
      { x: 15680, y: 11420 },
      { x: 14650, y: 11420 },
      { x: 14650, y: 11240 },
      { x: 15480, y: 11240 },
    ];

    // Sunset Boardwalk Recreational Pier (Commercial District)
    const boardwalkPier = [
      { x: 2560, y: 9690 },
      { x: 2740, y: 9690 },
      { x: 2740, y: 10420 },
      { x: 2560, y: 10420 },
    ];

    // Small scenic coastal island in Southwest Bay
    const bayIsland = smoothPolyline(
      [
        { x: 3820, y: 10800 },
        { x: 4160, y: 10720 },
        { x: 4380, y: 10940 },
        { x: 4240, y: 11240 },
        { x: 3860, y: 11260 },
        { x: 3680, y: 11020 },
        { x: 3820, y: 10800 },
      ],
      6
    );

    // 2. Sandy Beaches (Southwest Commercial coast & Bay island rim)
    const beaches = [
      {
        id: "sunset_beach",
        name: "Sunset Beach",
        polygon: [
          { x: 0, y: 8920 },
          { x: 920, y: 9160 },
          { x: 1750, y: 9320 },
          { x: 2650, y: 9380 },
          { x: 3550, y: 9320 },
          { x: 4320, y: 9280 },
          { x: 4920, y: 9260 },
          { x: 5450, y: 9440 },
          { x: 5450, y: 9650 },
          { x: 4850, y: 9500 },
          { x: 4250, y: 9550 },
          { x: 3500, y: 9620 },
          { x: 2600, y: 9700 },
          { x: 1700, y: 9640 },
          { x: 850, y: 9460 },
          { x: 0, y: 9200 },
        ],
      },
    ];

    // 3. San Solis River (flows from NE Countryside down between Downtown and Industrial into Harbour Channel)
    const riverControl = [
      { x: 13500, y: -100 },
      { x: 12950, y: 750 },
      { x: 11950, y: 1550 },
      { x: 11100, y: 2350 },
      { x: 10680, y: 3150 },
      { x: 10540, y: 4100 },
      { x: 10480, y: 5200 },
      { x: 10520, y: 6400 },
      { x: 10560, y: 7600 },
      { x: 10540, y: 8900 },
    ];
    const riverCenterline = smoothPolyline(riverControl, 10);
    const riverWidths = riverCenterline.map((pt) => {
      if (pt.y < 2400) return 180;
      if (pt.y < 3600) return 240;
      if (pt.y < 7600) return 310;
      return 520;
    });

    // 4. Lake Aurelia (Northwest Countryside)
    const lakeCenter = { x: 3150, y: 1520 };
    const lakePoly = smoothPolyline(
      [
        { x: 2520, y: 1360 },
        { x: 2920, y: 1140 },
        { x: 3520, y: 1180 },
        { x: 3860, y: 1460 },
        { x: 3740, y: 1840 },
        { x: 3240, y: 1960 },
        { x: 2680, y: 1840 },
        { x: 2420, y: 1580 },
        { x: 2520, y: 1360 },
      ],
      6
    );

    // 5. Countryside Elevated Hills & Ridges (multi-ring topographic contours)
    // Includes Pinecrest Ridge directly over the Highway Tunnel (X: 6700..8250, Y: 1450..2150)!
    const hills = [
      {
        id: "pinecrest_ridge",
        name: "Pinecrest Ridge",
        cx: 7450,
        cy: 1750,
        rx: 1080,
        ry: 560,
        rot: -0.06,
        tiers: 4,
      },
      {
        id: "observatory_peak",
        name: "Observatory Ridge",
        cx: 5050,
        cy: 980,
        rx: 780,
        ry: 460,
        rot: 0.22,
        tiers: 4,
      },
      {
        id: "west_highlands",
        name: "Redwood Bluff",
        cx: 780,
        cy: 4300,
        rx: 560,
        ry: 1120,
        rot: 0.08,
        tiers: 3,
      },
      {
        id: "nw_peaks",
        name: "Timberline Hills",
        cx: 1200,
        cy: 1150,
        rx: 760,
        ry: 540,
        rot: -0.25,
        tiers: 3,
      },
      {
        id: "east_mesa",
        name: "Solis Mesa",
        cx: 15620,
        cy: 4400,
        rx: 540,
        ry: 1280,
        rot: -0.05,
        tiers: 3,
      },
    ];

    // 6. Countryside Agricultural Crop Fields (Golden Valley Farms)
    const farmFields = [
      { x: 12650, y: 2050, w: 720, h: 460, color: "#7f9943", stripeColor: "#6c8437", angle: 0 },
      { x: 13480, y: 2050, w: 680, h: 460, color: "#a8984c", stripeColor: "#93833e", angle: 0 },
      { x: 14280, y: 2050, w: 740, h: 460, color: "#6d8f48", stripeColor: "#5c7b3b", angle: 0 },
      { x: 13480, y: 2610, w: 680, h: 410, color: "#98844c", stripeColor: "#85713d", angle: 0 },
      { x: 14280, y: 2610, w: 740, h: 410, color: "#7e9a45", stripeColor: "#6d8639", angle: 0 },
      { x: 9350, y: 540, w: 780, h: 420, color: "#8d9946", stripeColor: "#7a853a", angle: 0 },
      { x: 10250, y: 540, w: 740, h: 420, color: "#a5924a", stripeColor: "#8f7e3c", angle: 0 },
    ];

    // 7. Forest Regions (for clustered tree generation in Countryside & hills)
    const forestZones = [
      { cx: 1400, cy: 1150, rx: 950, ry: 750, density: 75, type: "pine" },
      { cx: 4950, cy: 1050, rx: 850, ry: 550, density: 60, type: "pine" },
      { cx: 7450, cy: 1750, rx: 980, ry: 500, density: 72, type: "pine" },
      { cx: 720, cy: 4200, rx: 520, ry: 1200, density: 68, type: "pine" },
      { cx: 750, cy: 6150, rx: 460, ry: 850, density: 42, type: "oak" },
      { cx: 15580, cy: 2000, rx: 580, ry: 1100, density: 58, type: "pine" },
      { cx: 15600, cy: 5200, rx: 560, ry: 1300, density: 62, type: "oak" },
      { cx: 2100, cy: 2450, rx: 700, ry: 420, density: 35, type: "oak" },
      { cx: 9800, cy: 2550, rx: 600, ry: 420, density: 32, type: "oak" },
    ];

    // Helper: check if point is inside water (Ocean/Bay, River, or Lake)
    const lakeBounds = polyBounds(lakePoly);

    function isPointInRiver(x, y) {
      if (y > 9000 || x < 10000 || x > 14200) return false;
      for (let i = 0; i < riverCenterline.length - 1; i++) {
        const a = riverCenterline[i];
        const b = riverCenterline[i + 1];
        const halfW = (riverWidths[i] + riverWidths[i + 1]) * 0.25;
        const d = CC.MathUtil.distToSegment(x, y, a.x, a.y, b.x, b.y);
        if (d <= halfW) return true;
      }
      return false;
    }

    function isWaterAt(x, y) {
      if (x < 0 || y < 0 || x >= WORLD.width || y >= WORLD.height) return true;
      if (
        x >= lakeBounds.minX &&
        x <= lakeBounds.maxX &&
        y >= lakeBounds.minY &&
        y <= lakeBounds.maxY &&
        pointInPolygon(x, y, lakePoly)
      ) {
        return true;
      }
      if (isPointInRiver(x, y)) return true;
      // Check if on boardwalk pier or breakwater or bay island
      if (pointInPolygon(x, y, breakwater)) return false;
      if (pointInPolygon(x, y, boardwalkPier)) return false;
      if (pointInPolygon(x, y, bayIsland)) return false;
      return !pointInPolygon(x, y, coastLandmass);
    }

    return {
      coastLandmass,
      breakwater,
      boardwalkPier,
      bayIsland,
      beaches,
      riverCenterline,
      riverWidths,
      lakeCenter,
      lakePoly,
      hills,
      farmFields,
      forestZones,
      rngSeed: rng(),
      isWaterAt,
      isPointInRiver,
    };
  }

  CC.Terrain = {
    build: buildTerrain,
  };
})(typeof window !== "undefined" ? window : globalThis);
