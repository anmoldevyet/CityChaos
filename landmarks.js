/**
 * CITY CHAOS - Phase 1: Landmarks, Parks, Parking Lots, Airport & Harbour Structures
 * Defines major geographical landmarks, public parks, striped parking lots,
 * airport runways/taxiways, and named points of interest across all 7 districts.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function buildLandmarksAndZones() {
    // 1. Named Landmarks (displayed on Full-World Preview, Legend & District Quick-Jump)
    const landmarks = [
      {
        id: "apex_spire",
        name: "Apex Spire",
        districtId: "downtown",
        category: "skyscraper",
        x: 7575,
        y: 3750,
        description: "Tallest supertall financial tower in Solara Bay with rooftop helipad.",
      },
      {
        id: "city_hall",
        name: "Solara City Hall & Civic Plaza",
        districtId: "downtown",
        category: "civic",
        x: 7575,
        y: 4840,
        description: "Neoclassical domed government hall overlooking Grand Civic Plaza.",
      },
      {
        id: "grand_station",
        name: "Grand Central Transit Hub",
        districtId: "downtown",
        category: "transit",
        x: 8875,
        y: 6175,
        description: "Arched glass urban transit station near Riverfront Parkway.",
      },
      {
        id: "civic_roundabout",
        name: "Civic Grand Roundabout",
        districtId: "downtown",
        category: "junction",
        x: 7900,
        y: 5850,
        description: "Monumental landscaped traffic circle on Civic Way.",
      },
      {
        id: "oakridge_park",
        name: "Oakridge Central Park",
        districtId: "residential",
        category: "park",
        x: 3200,
        y: 5200,
        description: "Large neighbourhood park with duck pond, pathways and sports lawns.",
      },
      {
        id: "oakridge_high",
        name: "Oakridge High & Stadium",
        districtId: "residential",
        category: "civic",
        x: 3915,
        y: 5675,
        description: "Community high school campus with oval athletics track and field.",
      },
      {
        id: "oakridge_hospital",
        name: "Oakridge Medical Center",
        districtId: "residential",
        category: "civic",
        x: 4640,
        y: 3875,
        description: "Regional hospital complex with emergency helipad and parking.",
      },
      {
        id: "ironworks",
        name: "Ironworks Foundry",
        districtId: "industrial",
        category: "industrial",
        x: 12350,
        y: 4775,
        description: "Heavy steelworks complex with sawtooth factory halls and smokestacks.",
      },
      {
        id: "rail_yard",
        name: "Solara Freight Rail Yard",
        districtId: "industrial",
        category: "transit",
        x: 13900,
        y: 5750,
        description: "Multi-track freight switching yard linking Countryside to Port Solara.",
      },
      {
        id: "tank_farm",
        name: "East Tank Farm",
        districtId: "industrial",
        category: "industrial",
        x: 13225,
        y: 6715,
        description: "Bulk petrochemical cylindrical storage tanks within safety berms.",
      },
      {
        id: "mega_mall",
        name: "Solara Mega Mall",
        districtId: "commercial",
        category: "commercial",
        x: 2350,
        y: 8450,
        description: "Sprawling regional shopping complex with vast customer parking.",
      },
      {
        id: "sunset_pier",
        name: "Sunset Boardwalk & Pier",
        districtId: "commercial",
        category: "waterfront",
        x: 2650,
        y: 10050,
        description: "Iconic coastal wooden pier and beachfront promenade.",
      },
      {
        id: "sunset_roundabout",
        name: "Sunset Plaza Roundabout",
        districtId: "commercial",
        category: "junction",
        x: 3550,
        y: 8750,
        description: "Gateway roundabout connecting Commercial, Residential and Freeway.",
      },
      {
        id: "sia_terminal",
        name: "Solara International Terminal",
        districtId: "airport",
        category: "airport",
        x: 7900,
        y: 8900,
        description: "Main passenger terminal, jetway concourses and control tower.",
      },
      {
        id: "sia_runways",
        name: "Runways 09L/27R & 09R/27L",
        districtId: "airport",
        category: "airport",
        x: 7850,
        y: 10050,
        description: "Dual commercial jet runways with parallel and high-speed taxiways.",
      },
      {
        id: "port_containers",
        name: "Port Solara Container Terminal",
        districtId: "harbour",
        category: "harbour",
        x: 13150,
        y: 10300,
        description: "Deep-water container pier with gantry cranes and colour-coded stacks.",
      },
      {
        id: "harbour_bridge",
        name: "Port Solara Suspension Bridge",
        districtId: "harbour",
        category: "bridge",
        x: 10575,
        y: 8260,
        description: "Cable-stayed highway crossing spanning the San Solis River mouth.",
      },
      {
        id: "lighthouse",
        name: "Breakwater Lighthouse",
        districtId: "harbour",
        category: "waterfront",
        x: 14780,
        y: 11330,
        description: "Coastal navigation beacon guarding the outer harbour breakwater.",
      },
      {
        id: "pinecrest_tunnel",
        name: "Pinecrest Ridge Tunnel",
        districtId: "countryside",
        category: "tunnel",
        x: 7470,
        y: 1815,
        description: "Mountain highway tunnel carrying Interstate I-1 under Pinecrest Ridge.",
      },
      {
        id: "observatory",
        name: "Observatory Ridge",
        districtId: "countryside",
        category: "civic",
        x: 5050,
        y: 980,
        description: "Hilltop astronomical dome overlooking Lake Aurelia and Downtown.",
      },
      {
        id: "golden_farms",
        name: "Golden Valley Farms",
        districtId: "countryside",
        category: "rural",
        x: 13700,
        y: 2350,
        description: "Agricultural heartland with crop fields, red barns and grain silos.",
      },
      {
        id: "pinecrest_village",
        name: "Pinecrest Village",
        districtId: "countryside",
        category: "rural",
        x: 9550,
        y: 2450,
        description: "Small northern foothill settlement beside the Pinecrest roundabout.",
      },
    ];

    // 2. Parks & Plazas (with ponds, fountains, running tracks, paths)
    const parks = [
      {
        id: "oakridge_park_n",
        name: "Oakridge Park North",
        x: 2940,
        y: 4410,
        w: 520,
        h: 700,
        style: "park",
        pond: { cx: 3200, cy: 4780, rx: 135, ry: 95 },
      },
      {
        id: "oakridge_park_s",
        name: "Oakridge Park South",
        x: 2940,
        y: 5290,
        w: 520,
        h: 770,
        style: "park",
        fountain: { cx: 3200, cy: 5660, r: 44 },
      },
      {
        id: "oakridge_track",
        name: "Oakridge Athletics Field",
        x: 3635,
        y: 5620,
        w: 560,
        h: 440,
        style: "stadium",
      },
      {
        id: "dt_civic_plaza",
        name: "Grand Civic Plaza",
        x: 7985,
        y: 4705,
        w: 485,
        h: 405,
        style: "plaza",
        fountain: { cx: 8228, cy: 4910, r: 54 },
      },
      {
        id: "dt_civic_court",
        name: "City Hall Forecourt",
        x: 7335,
        y: 4705,
        w: 480,
        h: 405,
        style: "plaza",
      },
      {
        id: "dt_river_park",
        name: "Riverwalk Gardens",
        x: 9285,
        y: 4705,
        w: 480,
        h: 410,
        style: "park",
        fountain: { cx: 9525, cy: 4910, r: 36 },
      },
      {
        id: "dt_south_park",
        name: "Liberty Square Park",
        x: 6735,
        y: 6585,
        w: 430,
        h: 510,
        style: "park",
      },
      {
        id: "res_west_park",
        name: "Sunset Terrace Green",
        x: 2235,
        y: 5290,
        w: 530,
        h: 360,
        style: "park",
      },
      {
        id: "pinecrest_green",
        name: "Pinecrest Commons",
        x: 9120,
        y: 2350,
        w: 240,
        h: 220,
        style: "park",
      },
    ];

    // 3. Explicit Parking Lots (striped asphalt bays)
    const parkingLots = [
      // Commercial Mega Mall parking
      { x: 2040, y: 8235, w: 620, h: 210, rows: 2, dir: "h" },
      { x: 2040, y: 8515, w: 220, h: 165, rows: 1, dir: "h" },
      // Neon Mile retail parking
      { x: 2860, y: 8520, w: 510, h: 145, rows: 1, dir: "h" },
      { x: 3740, y: 8230, w: 590, h: 175, rows: 2, dir: "h" },
      // Beachfront parking
      { x: 1160, y: 8835, w: 680, h: 190, rows: 2, dir: "h" },
      { x: 3720, y: 8870, w: 580, h: 185, rows: 2, dir: "h" },
      // Airport Terminal Long-Term & Short-Term Parking
      { x: 7050, y: 8360, w: 740, h: 210, rows: 2, dir: "h" },
      { x: 8010, y: 8360, w: 740, h: 210, rows: 2, dir: "h" },
      // Residential School & Hospital & Apartment lots
      { x: 3635, y: 5280, w: 260, h: 280, rows: 2, dir: "v" },
      { x: 4360, y: 3980, w: 550, h: 225, rows: 2, dir: "h" },
      { x: 2235, y: 6680, w: 530, h: 240, rows: 2, dir: "h" },
      // Downtown Transit & Plaza lots
      { x: 8640, y: 6260, w: 470, h: 170, rows: 2, dir: "h" },
      { x: 6135, y: 5935, w: 430, h: 180, rows: 2, dir: "h" },
      // Harbour Staging Parking
      { x: 11380, y: 8740, w: 720, h: 250, rows: 2, dir: "h" },
      // Industrial Freight Staging
      { x: 11140, y: 6340, w: 670, h: 240, rows: 2, dir: "h" },
      // Countryside Lake & Village lots
      { x: 2460, y: 2010, w: 320, h: 145, rows: 1, dir: "h" },
      { x: 9690, y: 2160, w: 230, h: 145, rows: 1, dir: "h" },
    ];

    // 4. Airport Airfield Geometry (Apron, Taxiways, Runways)
    const airport = {
      apron: { x: 6000, y: 8960, w: 3720, h: 520 },
      taxiways: [
        // Parallel North Taxiway
        { x: 5950, y: 9440, w: 3730, h: 90 },
        // Parallel Mid Taxiway
        { x: 5950, y: 10110, w: 3730, h: 85 },
        // Cross connectors
        { x: 6040, y: 9440, w: 90, h: 1100 },
        { x: 6950, y: 9440, w: 80, h: 1100 },
        { x: 7850, y: 9440, w: 80, h: 1100 },
        { x: 8750, y: 9440, w: 80, h: 1100 },
        { x: 9590, y: 9440, w: 90, h: 1100 },
      ],
      runways: [
        {
          id: "09L/27R",
          x: 5920,
          y: 9660,
          w: 3800,
          h: 260,
          labelWest: "09L",
          labelEast: "27R",
        },
        {
          id: "09R/27L",
          x: 6220,
          y: 10360,
          w: 3240,
          h: 220,
          labelWest: "09R",
          labelEast: "27L",
        },
      ],
    };

    return {
      landmarks,
      parks,
      parkingLots,
      airport,
    };
  }

  CC.Landmarks = {
    build: buildLandmarksAndZones,
  };
})(typeof window !== "undefined" ? window : globalThis);
