/**
 * CITY CHAOS - Phase 1: District Definitions & Spatial Partitioning
 * Seven distinct districts forming the original coastal metropolis of Solara Bay.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { pointInPolygon, polyBounds } = CC.MathUtil;

  const DISTRICTS = [
    {
      id: "countryside",
      name: "Countryside",
      subtitle: "Redwood Valley & Pinecrest Hills",
      color: "#6ba353",
      groundColor: "#5c8447",
      sidewalkColor: "#9c947f",
      labelPos: { x: 8100, y: 1250 },
      secondaryLabels: [
        { x: 2500, y: 1400, text: "Lake Aurelia" },
        { x: 13200, y: 1450, text: "Golden Valley" },
      ],
      description:
        "Open terrain, mountain ridges, pine forests, Golden Valley Farms, Pinecrest Village and the northern highway tunnel.",
      polygon: [
        { x: 0, y: 0 },
        { x: 16384, y: 0 },
        { x: 16384, y: 7900 },
        { x: 14900, y: 7900 },
        { x: 14900, y: 3200 },
        { x: 11200, y: 3200 },
        { x: 10300, y: 3200 },
        { x: 5500, y: 3200 },
        { x: 1500, y: 3200 },
        { x: 1500, y: 7400 },
        { x: 0, y: 7400 },
      ],
    },
    {
      id: "residential",
      name: "Residential District",
      subtitle: "Oakridge & Sunset Hills",
      color: "#e09f3e",
      groundColor: "#658d50",
      sidewalkColor: "#c5c0b2",
      labelPos: { x: 3500, y: 5100 },
      description:
        "Detached homes, cul-de-sacs, mid-rise apartments, Oakridge Park, school campus and quiet neighbourhood streets.",
      polygon: [
        { x: 1500, y: 3200 },
        { x: 5500, y: 3200 },
        { x: 5500, y: 7400 },
        { x: 1500, y: 7400 },
      ],
    },
    {
      id: "downtown",
      name: "Downtown",
      subtitle: "Solara Civic & Financial Core",
      color: "#4ea8de",
      groundColor: "#6b7078",
      sidewalkColor: "#b4b0a5",
      labelPos: { x: 7900, y: 5300 },
      description:
        "Dense skyscrapers, office towers, narrow inner streets, Grand Civic Plaza, Apex Spire and riverfront avenues.",
      polygon: [
        { x: 5500, y: 3200 },
        { x: 10300, y: 3200 },
        { x: 10300, y: 7800 },
        { x: 5500, y: 7800 },
      ],
    },
    {
      id: "industrial",
      name: "Industrial District",
      subtitle: "Ironworks & Solara Rail Yard",
      color: "#d97742",
      groundColor: "#6e6a60",
      sidewalkColor: "#929599",
      labelPos: { x: 12650, y: 5450 },
      description:
        "Heavy factories, warehouses, storage tank farms, multi-track rail yard and wide freight corridors.",
      polygon: [
        { x: 10300, y: 3200 },
        { x: 14900, y: 3200 },
        { x: 14900, y: 7900 },
        { x: 10300, y: 7900 },
      ],
    },
    {
      id: "commercial",
      name: "Commercial District",
      subtitle: "Aurelia Plaza & Sunset Beach",
      color: "#e65c8a",
      groundColor: "#757774",
      sidewalkColor: "#c2b9a7",
      labelPos: { x: 3550, y: 8300 },
      description:
        "Mega shopping mall, retail boulevards, restaurants, large striped parking lots and beachfront boardwalk.",
      polygon: [
        { x: 0, y: 7400 },
        { x: 5500, y: 7400 },
        { x: 5500, y: 7800 },
        { x: 5300, y: 9900 },
        { x: 0, y: 9900 },
      ],
    },
    {
      id: "airport",
      name: "Airport District",
      subtitle: "Solara International (SIA)",
      color: "#a78bfa",
      groundColor: "#5e7d4c",
      sidewalkColor: "#a8adb5",
      labelPos: { x: 7800, y: 9650 },
      description:
        "Reclaimed coastal airfield with dual runways, taxiways, international terminal, control tower and hangars.",
      polygon: [
        { x: 5500, y: 7800 },
        { x: 10300, y: 7800 },
        { x: 10300, y: 11450 },
        { x: 5300, y: 11450 },
        { x: 5300, y: 9900 },
      ],
    },
    {
      id: "harbour",
      name: "Harbour District",
      subtitle: "Port Solara & Container Piers",
      color: "#38bdf8",
      groundColor: "#666b73",
      sidewalkColor: "#9a9ea4",
      labelPos: { x: 13200, y: 9100 },
      description:
        "Deep-water shipping basins, three cargo piers, stacked containers, gantry cranes, warehouses and breakwater lighthouse.",
      polygon: [
        { x: 10300, y: 7900 },
        { x: 16384, y: 7900 },
        { x: 16384, y: 11800 },
        { x: 10300, y: 11800 },
      ],
    },
  ];

  // Precompute bounding boxes for fast rejection
  for (const d of DISTRICTS) {
    d.bounds = polyBounds(d.polygon);
  }

  function getDistrictById(id) {
    return DISTRICTS.find((d) => d.id === id) || null;
  }

  function getDistrictAt(x, y) {
    for (let i = 0; i < DISTRICTS.length; i++) {
      const d = DISTRICTS[i];
      const b = d.bounds;
      if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
      if (pointInPolygon(x, y, d.polygon)) return d;
    }
    return null;
  }

  CC.Districts = {
    list: DISTRICTS,
    getDistrictById,
    getDistrictAt,
  };
})(typeof window !== "undefined" ? window : globalThis);
