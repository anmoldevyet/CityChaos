/**
 * CITY CHAOS - Phase 1: Connected Road, Highway, Bridge, Tunnel & Rail Network
 * Graph-based road architecture with exact node connectivity, roundabouts,
 * highway interchanges/ramps, bridges, mountain tunnel, and cul-de-sacs.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { ROAD_TIERS } = CC.Config;
  const { smoothPolyline, dist } = CC.MathUtil;

  function buildRoadNetwork() {
    const nodes = new Map();
    const edges = [];
    const roundabouts = [];
    const bridges = [];
    const tunnels = [];
    const railways = [];
    let edgeCounter = 0;

    function addNode(id, x, y, type, meta) {
      if (nodes.has(id)) {
        const existing = nodes.get(id);
        return existing;
      }
      const node = {
        id,
        x,
        y,
        type: type || "intersection", // intersection | interchange | roundabout | culdesac | pier_end | overlook | tunnel_portal
        meta: meta || {},
      };
      nodes.set(id, node);
      return node;
    }

    function addEdge(fromId, toId, tier, opts) {
      const a = nodes.get(fromId);
      const b = nodes.get(toId);
      if (!a || !b) {
        throw new Error(`Missing road node: ${fromId} -> ${toId}`);
      }
      const o = opts || {};
      let points;
      if (o.via && o.via.length > 0) {
        const raw = [{ x: a.x, y: a.y }, ...o.via, { x: b.x, y: b.y }];
        points = o.smooth !== false ? smoothPolyline(raw, o.samples || 8) : raw;
      } else {
        points = [
          { x: a.x, y: a.y },
          { x: b.x, y: b.y },
        ];
      }
      const spec = ROAD_TIERS[tier] || ROAD_TIERS.secondary;
      const edge = {
        id: `e_${++edgeCounter}`,
        from: fromId,
        to: toId,
        tier,
        width: spec.width,
        points,
        bridge: Boolean(o.bridge),
        tunnel: Boolean(o.tunnel),
        name: o.name || "",
        suspension: Boolean(o.suspension),
      };
      edges.push(edge);
      if (edge.bridge) {
        bridges.push({
          edgeId: edge.id,
          name: edge.name || "Bridge",
          points: edge.points,
          width: edge.width,
          suspension: edge.suspension,
        });
      }
      if (edge.tunnel) {
        tunnels.push({
          edgeId: edge.id,
          name: edge.name || "Tunnel",
          points: edge.points,
          width: edge.width,
        });
      }
      return edge;
    }

    /**
     * Creates a circular roundabout node with explicit ring geometry and radial spoke nodes.
     */
    function addRoundabout(id, cx, cy, radius, roadWidth, name) {
      addNode(id, cx, cy, "roundabout", { radius, roadWidth, name });
      const rb = {
        id,
        x: cx,
        y: cy,
        radius,
        roadWidth,
        innerRadius: Math.max(24, radius - roadWidth * 0.55),
        outerRadius: radius + roadWidth * 0.55,
        name: name || id,
      };
      roundabouts.push(rb);
      return rb;
    }

    // =========================================================================
    // 1. HIGHWAY BELTWAY & CENTRAL SPINE (Interstate Ring + Crosstown)
    // =========================================================================
    addNode("hw_nw", 1700, 2400, "interchange", { label: "NW Beltway" });
    addNode("hw_lake", 4350, 2150, "interchange", { label: "Lake Aurelia Exit" });
    addNode("hw_tun_w", 6620, 1850, "tunnel_portal", { label: "Pinecrest Tunnel West" });
    addNode("hw_tun_e", 8320, 1780, "tunnel_portal", { label: "Pinecrest Tunnel East" });
    addNode("hw_n_spine", 9100, 1950, "interchange", { label: "North Spine Interchange" });
    addNode("hw_n_river_w", 10720, 2150, "interchange");
    addNode("hw_n_river_e", 11680, 2180, "interchange");
    addNode("hw_ne", 14450, 2450, "interchange", { label: "Golden Valley Exit" });
    addNode("hw_ind_n", 14450, 3900, "interchange", { label: "North Industrial Exit" });
    addNode("hw_ind_s", 14450, 6650, "interchange", { label: "Ironworks East Exit" });
    addNode("hw_se", 14450, 8250, "interchange", { label: "Port Expressway" });
    addNode("hw_harb_n", 12400, 8000, "interchange", { label: "Port Solara Exit" });
    addNode("hw_port_br_e", 11100, 8260, "interchange");
    addNode("hw_port_br_w", 10050, 8260, "interchange");
    addNode("hw_air_int", 7900, 7920, "interchange", { label: "Airport Interchange" });
    addNode("hw_mid_int", 5650, 7750, "interchange", { label: "Sunset / Midtown Interchange" });
    addNode("hw_comm_w", 1700, 7750, "interchange", { label: "West Coast Interchange" });
    addNode("hw_res_mid", 1700, 5200, "interchange", { label: "Oakridge West Exit" });

    // Central Crosstown Expressway (N-S corridor between Residential and Downtown)
    addNode("hw_dt_nw", 5650, 2650, "interchange", { label: "North Central Interchange" });
    addNode("hw_dt_mid", 5650, 5200, "interchange", { label: "Downtown West Exit" });

    // Beltway Segments
    addEdge("hw_nw", "hw_lake", "highway", {
      via: [{ x: 3000, y: 2350 }],
      name: "Northern Interstate I-1",
    });
    addEdge("hw_lake", "hw_dt_nw", "highway", {
      via: [{ x: 5100, y: 2350 }],
      name: "Northern Interstate I-1",
    });
    addEdge("hw_dt_nw", "hw_tun_w", "highway", {
      via: [{ x: 6150, y: 2100 }],
      name: "Northern Interstate I-1",
    });
    addEdge("hw_tun_w", "hw_tun_e", "highway", {
      tunnel: true,
      name: "Pinecrest Ridge Tunnel",
    });
    addEdge("hw_tun_e", "hw_n_spine", "highway", {
      name: "Northern Interstate I-1",
    });
    addEdge("hw_n_spine", "hw_n_river_w", "highway", {
      via: [{ x: 9950, y: 2080 }],
      name: "Northern Interstate I-1",
    });
    addEdge("hw_n_river_w", "hw_n_river_e", "highway", {
      bridge: true,
      name: "Upper Solis River Bridge",
    });
    addEdge("hw_n_river_e", "hw_ne", "highway", {
      via: [{ x: 13200, y: 2280 }],
      name: "Northern Interstate I-1",
    });
    addEdge("hw_ne", "hw_ind_n", "highway", { name: "East Freight Beltway" });
    addEdge("hw_ind_n", "hw_ind_s", "highway", { name: "East Freight Beltway" });
    addEdge("hw_ind_s", "hw_se", "highway", { name: "East Freight Beltway" });
    addEdge("hw_se", "hw_harb_n", "highway", {
      via: [{ x: 13550, y: 8080 }],
      name: "Coastal Freeway",
    });
    addEdge("hw_harb_n", "hw_port_br_e", "highway", {
      via: [{ x: 11750, y: 8140 }],
      name: "Coastal Freeway",
    });
    addEdge("hw_port_br_e", "hw_port_br_w", "highway", {
      bridge: true,
      suspension: true,
      name: "Port Solara Suspension Bridge",
    });
    addEdge("hw_port_br_w", "hw_air_int", "highway", {
      via: [{ x: 9100, y: 8040 }],
      name: "Coastal Freeway",
    });
    addEdge("hw_air_int", "hw_mid_int", "highway", {
      via: [{ x: 6750, y: 7830 }],
      name: "Coastal Freeway",
    });
    addEdge("hw_mid_int", "hw_comm_w", "highway", {
      name: "Sunset Freeway",
    });
    addEdge("hw_comm_w", "hw_res_mid", "highway", {
      name: "West Beltway",
    });
    addEdge("hw_res_mid", "hw_nw", "highway", {
      name: "West Beltway",
    });

    // Central Crosstown Spine connecting North Beltway -> Downtown -> Coastal Freeway
    addEdge("hw_dt_nw", "hw_dt_mid", "highway", {
      name: "Crosstown Expressway",
    });
    addEdge("hw_dt_mid", "hw_mid_int", "highway", {
      name: "Crosstown Expressway",
    });

    // =========================================================================
    // 2. DOWNTOWN DISTRICT (Dense Grid, Skyscraper Streets, Civic Roundabout)
    // =========================================================================
    const dtCols = [6050, 6650, 7250, 7900, 8550, 9200, 9850];
    const dtRows = [3450, 4050, 4620, 5200, 5850, 6500, 7180];

    for (let r = 0; r < dtRows.length; r++) {
      for (let c = 0; c < dtCols.length; c++) {
        const id = `dt_${c}_${r}`;
        if (c === 3 && r === 4) {
          // Civic Grand Roundabout at (7900, 5850)
          addRoundabout(id, dtCols[c], dtRows[r], 165, 92, "Civic Grand Roundabout");
        } else {
          addNode(id, dtCols[c], dtRows[r], "intersection");
        }
      }
    }

    for (let r = 0; r < dtRows.length; r++) {
      const y = dtRows[r];
      const tier = y === 5200 || y === 3450 || y === 7180 ? "avenue" : "secondary";
      for (let c = 0; c < dtCols.length - 1; c++) {
        // Leave Civic Plaza pedestrian courtyard open around (7900, 4900..5200) -> keep road continuous at 5200 around plaza or frame it cleanly
        addEdge(`dt_${c}_${r}`, `dt_${c + 1}_${r}`, tier, {
          name: y === 5200 ? "Grand Solara Blvd" : "",
        });
      }
    }
    for (let c = 0; c < dtCols.length; c++) {
      const x = dtCols[c];
      const tier = x === 7900 || x === 9850 || x === 6050 ? "avenue" : "secondary";
      for (let r = 0; r < dtRows.length - 1; r++) {
        addEdge(`dt_${c}_${r}`, `dt_${c}_${r + 1}`, tier, {
          name: x === 7900 ? "Civic Way" : x === 9850 ? "Riverfront Pkwy" : "",
        });
      }
    }

    // Highway Ramps connecting Downtown to Beltway & Crosstown Expressway
    addEdge("hw_dt_nw", "dt_0_0", "ramp", {
      via: [{ x: 5850, y: 3080 }],
      name: "North Downtown Ramp",
    });
    addEdge("hw_n_spine", "dt_3_0", "ramp", {
      via: [{ x: 8600, y: 2700 }],
      name: "Civic Way North Ramp",
    });
    addEdge("hw_dt_mid", "dt_0_3", "ramp", { name: "Grand Solara West Ramp" });
    addEdge("hw_mid_int", "dt_0_6", "ramp", {
      via: [{ x: 5820, y: 7420 }],
      name: "South Downtown Ramp",
    });
    addEdge("hw_air_int", "dt_3_6", "ramp", {
      via: [{ x: 7900, y: 7540 }],
      name: "Civic South Ramp",
    });

    // =========================================================================
    // 3. RESIDENTIAL DISTRICT (Collectors, Neighbourhood Streets, Cul-de-sacs)
    // =========================================================================
    const resCols = [2150, 2850, 3550, 4280, 5000];
    const resRows = [3450, 4300, 5200, 6150, 7050];

    for (let r = 0; r < resRows.length; r++) {
      for (let c = 0; c < resCols.length; c++) {
        addNode(`res_${c}_${r}`, resCols[c], resRows[r], "intersection");
      }
    }

    // Primary residential collectors
    for (let r = 0; r < resRows.length; r++) {
      const tier = r === 2 ? "avenue" : r === 0 || r === 4 ? "secondary" : "residential";
      for (let c = 0; c < resCols.length - 1; c++) {
        // Create organic park gap inside Oakridge Park (between cols 1..2 at row 2..3? Keep row 2 continuous, break secondary at (2850..3550, 6150) or curve around!)
        if (r === 1 && c === 1) {
          addEdge(`res_${c}_${r}`, `res_${c + 1}_${r}`, "residential", {
            via: [{ x: 3200, y: 4160 }],
          });
        } else {
          addEdge(`res_${c}_${r}`, `res_${c + 1}_${r}`, tier, {
            name: r === 2 ? "Oakridge Blvd" : "",
          });
        }
      }
    }
    for (let c = 0; c < resCols.length; c++) {
      const tier = c === 2 ? "avenue" : c === 0 || c === 4 ? "secondary" : "residential";
      for (let r = 0; r < resRows.length - 1; r++) {
        addEdge(`res_${c}_${r}`, `res_${c}_${r + 1}`, tier, {
          name: c === 2 ? "Sunset Hills Ave" : "",
        });
      }
    }

    // Extra curved neighbourhood street & 5 cul-de-sacs (dead-end bulbs)
    addNode("res_mid_1a", 2500, 4300, "intersection");
    addNode("res_cds_1", 2500, 4760, "culdesac", { radius: 74 });
    addEdge("res_0_1", "res_mid_1a", "residential");
    addEdge("res_mid_1a", "res_1_1", "residential");
    addEdge("res_mid_1a", "res_cds_1", "residential");

    addNode("res_mid_2a", 3920, 4300, "intersection");
    addNode("res_cds_2", 3920, 4780, "culdesac", { radius: 74 });
    addEdge("res_2_1", "res_mid_2a", "residential");
    addEdge("res_mid_2a", "res_3_1", "residential");
    addEdge("res_mid_2a", "res_cds_2", "residential");

    addNode("res_mid_3a", 4640, 5200, "intersection");
    addNode("res_cds_3", 4640, 5690, "culdesac", { radius: 74 });
    addEdge("res_3_2", "res_mid_3a", "residential");
    addEdge("res_mid_3a", "res_4_2", "residential");
    addEdge("res_mid_3a", "res_cds_3", "residential");

    addNode("res_mid_4a", 2500, 6150, "intersection");
    addNode("res_cds_4", 2500, 6630, "culdesac", { radius: 74 });
    addEdge("res_0_3", "res_mid_4a", "residential");
    addEdge("res_mid_4a", "res_1_3", "residential");
    addEdge("res_mid_4a", "res_cds_4", "residential");

    addNode("res_mid_5a", 4640, 7050, "intersection");
    addNode("res_cds_5", 4640, 6600, "culdesac", { radius: 74 });
    addEdge("res_3_4", "res_mid_5a", "residential");
    addEdge("res_mid_5a", "res_4_4", "residential");
    addEdge("res_mid_5a", "res_cds_5", "residential");

    // Residential <-> Highway & Downtown Overpass connections
    addEdge("hw_res_mid", "res_0_2", "ramp", { name: "Oakridge West Ramp" });
    addEdge("hw_lake", "res_2_0", "ramp", {
      via: [{ x: 3850, y: 2850 }],
      name: "Oakridge North Ramp",
    });
    // Overpass connecting Residential (5000,5200) directly across Crosstown Expressway to Downtown (6050,5200)
    addEdge("res_4_2", "dt_0_3", "avenue", {
      bridge: true,
      name: "Grand Solara Overpass",
    });
    addEdge("res_4_0", "dt_0_0", "secondary", {
      bridge: true,
      name: "North Midtown Overpass",
    });

    // =========================================================================
    // 4. INDUSTRIAL DISTRICT & BRIDGES ACROSS SAN SOLIS RIVER
    // =========================================================================
    const indCols = [11050, 11900, 12800, 13650, 14120];
    const indRows = [3450, 4350, 5200, 6250, 7180];

    for (let r = 0; r < indRows.length; r++) {
      for (let c = 0; c < indCols.length; c++) {
        addNode(`ind_${c}_${r}`, indCols[c], indRows[r], "intersection");
      }
    }

    for (let r = 0; r < indRows.length; r++) {
      const tier = r === 2 || r === 4 ? "avenue" : "secondary";
      for (let c = 0; c < indCols.length - 1; c++) {
        addEdge(`ind_${c}_${r}`, `ind_${c + 1}_${r}`, tier, {
          name: r === 2 ? "Foundry Blvd" : "",
        });
      }
    }
    for (let c = 0; c < indCols.length; c++) {
      const tier = c === 1 || c === 3 ? "avenue" : "secondary";
      for (let r = 0; r < indRows.length - 1; r++) {
        addEdge(`ind_${c}_${r}`, `ind_${c}_${r + 1}`, tier, {
          name: c === 1 ? "Freightway Ave" : "",
        });
      }
    }

    // 3 Urban Bridges across San Solis River (Downtown <-> Industrial)
    addEdge("dt_6_0", "ind_0_0", "avenue", {
      bridge: true,
      name: "North River Bridge",
    });
    addEdge("dt_6_3", "ind_0_2", "avenue", {
      bridge: true,
      name: "Grand Solara River Bridge",
    });
    addEdge("dt_6_6", "ind_0_4", "avenue", {
      bridge: true,
      name: "South Foundry Bridge",
    });

    // Industrial <-> East Beltway Ramps
    addEdge("hw_ind_n", "ind_4_1", "ramp", {
      via: [{ x: 14280, y: 4120 }],
      name: "North Foundry Ramp",
    });
    addEdge("hw_ind_s", "ind_4_3", "ramp", {
      via: [{ x: 14280, y: 6450 }],
      name: "Ironworks South Ramp",
    });

    // =========================================================================
    // 5. COMMERCIAL DISTRICT (Wide Boulevards, Sunset Roundabout, Beachfront)
    // =========================================================================
    const commCols = [1050, 1950, 2750, 3550, 4450, 5150];
    const commRows = [8150, 8750, 9220];

    for (let r = 0; r < commRows.length; r++) {
      for (let c = 0; c < commCols.length; c++) {
        const id = `comm_${c}_${r}`;
        if (c === 3 && r === 1) {
          addRoundabout(id, commCols[c], commRows[r], 155, 88, "Sunset Plaza Roundabout");
        } else {
          addNode(id, commCols[c], commRows[r], "intersection");
        }
      }
    }

    for (let r = 0; r < commRows.length; r++) {
      const tier = r === 1 ? "avenue" : "secondary";
      for (let c = 0; c < commCols.length - 1; c++) {
        addEdge(`comm_${c}_${r}`, `comm_${c + 1}_${r}`, tier, {
          name: r === 1 ? "Neon Mile Blvd" : r === 2 ? "Sunset Beachfront Ave" : "",
        });
      }
    }
    for (let c = 0; c < commCols.length; c++) {
      const tier = c === 3 ? "avenue" : "secondary";
      for (let r = 0; r < commRows.length - 1; r++) {
        addEdge(`comm_${c}_${r}`, `comm_${c}_${r + 1}`, tier, {
          name: c === 3 ? "Aurelia Plaza Blvd" : "",
        });
      }
    }

    // Commercial <-> Residential & Highway connections
    addEdge("res_2_4", "comm_3_0", "avenue", {
      bridge: true,
      name: "Sunset Hills Overpass",
    });
    addEdge("res_0_4", "comm_1_0", "secondary", {
      bridge: true,
      name: "Westside Overpass",
    });
    addEdge("hw_comm_w", "comm_1_0", "ramp", { name: "West Commercial Ramp" });
    addEdge("hw_mid_int", "comm_5_0", "ramp", { name: "Midtown Commercial Ramp" });
    addEdge("comm_5_1", "dt_0_6", "secondary", {
      bridge: true,
      name: "Bayfront Connector",
    });

    // Sunset Boardwalk Pier access stub (terminates cleanly at pier apron)
    addNode("comm_pier_end", 2650, 10280, "pier_end", { label: "Sunset Pier" });
    addEdge("comm_2_2", "comm_pier_end", "service", {
      via: [{ x: 2650, y: 9550 }],
      name: "Sunset Boardwalk Pier",
    });

    // =========================================================================
    // 6. AIRPORT DISTRICT (Airport Access Loop & Perimeter Service Road)
    // =========================================================================
    addNode("air_entry", 7900, 8260, "intersection", { label: "Airport Entry" });
    addNode("air_term_w", 6850, 8620, "intersection");
    addNode("air_term_c", 7900, 8620, "intersection", { label: "Terminal Concourse" });
    addNode("air_term_e", 8950, 8620, "intersection");
    addNode("air_hangar_w", 6050, 8980, "intersection");
    addNode("air_hangar_e", 9750, 8980, "intersection");
    addNode("air_perim_sw", 5750, 10960, "intersection");
    addNode("air_perim_se", 9880, 10960, "intersection");

    addEdge("hw_air_int", "air_entry", "avenue", { name: "Airport Expressway" });
    addEdge("air_entry", "air_term_c", "avenue", { name: "Terminal Loop" });
    addEdge("air_entry", "air_term_w", "secondary", {
      via: [{ x: 7200, y: 8380 }],
      name: "Departures Loop",
    });
    addEdge("air_entry", "air_term_e", "secondary", {
      via: [{ x: 8600, y: 8380 }],
      name: "Arrivals Loop",
    });
    addEdge("air_term_w", "air_term_c", "secondary");
    addEdge("air_term_c", "air_term_e", "secondary");
    addEdge("air_term_w", "air_hangar_w", "service");
    addEdge("air_term_e", "air_hangar_e", "service");
    addEdge("air_hangar_w", "air_perim_sw", "service", {
      via: [{ x: 5750, y: 9850 }],
      name: "Airfield West Perimeter",
    });
    addEdge("air_perim_sw", "air_perim_se", "service", {
      name: "Airfield South Perimeter",
    });
    addEdge("air_perim_se", "air_hangar_e", "service", {
      via: [{ x: 9880, y: 9850 }],
      name: "Airfield East Perimeter",
    });

    // =========================================================================
    // 7. HARBOUR DISTRICT (Port Gate Roundabout, Waterfront Ave & 3 Piers)
    // =========================================================================
    addRoundabout("harb_rb", 12400, 8620, 155, 88, "Port Gate Roundabout");
    addNode("harb_w", 11420, 9160, "intersection");
    addNode("harb_p1_top", 11670, 9160, "intersection");
    addNode("harb_c", 12400, 9160, "intersection");
    addNode("harb_p2_top", 13150, 9160, "intersection");
    addNode("harb_p3_top", 14640, 9160, "intersection");
    addNode("harb_e", 15380, 9160, "intersection");

    addNode("harb_p1_end", 11670, 10980, "pier_end", { label: "West Pier Apron" });
    addNode("harb_p2_end", 13150, 11080, "pier_end", { label: "Container Pier Apron" });
    addNode("harb_p3_end", 14640, 10860, "pier_end", { label: "Tanker Pier Apron" });
    addNode("harb_light", 14780, 11330, "pier_end", { label: "Breakwater Lighthouse" });

    addEdge("ind_1_4", "harb_rb", "avenue", {
      via: [{ x: 12150, y: 7850 }],
      name: "Freightway Port Link",
    });
    addEdge("hw_harb_n", "harb_rb", "ramp", { name: "Port Solara Ramp" });
    addEdge("ind_3_4", "harb_p3_top", "secondary", {
      via: [{ x: 14100, y: 8500 }],
      name: "East Port Access",
    });

    addEdge("harb_rb", "harb_c", "avenue", { name: "Port Gate Ave" });
    addEdge("harb_rb", "harb_w", "secondary", {
      via: [{ x: 11320, y: 8620 }],
      name: "West Staging Loop",
    });
    addEdge("harb_w", "harb_p1_top", "avenue", { name: "Harbourfront Ave" });
    addEdge("harb_p1_top", "harb_c", "avenue", { name: "Harbourfront Ave" });
    addEdge("harb_c", "harb_p2_top", "avenue", { name: "Harbourfront Ave" });
    addEdge("harb_p2_top", "harb_p3_top", "avenue", { name: "Harbourfront Ave" });
    addEdge("harb_p3_top", "harb_e", "secondary", { name: "Breakwater Access" });

    addEdge("harb_p1_top", "harb_p1_end", "service", { name: "Pier 1 Road" });
    addEdge("harb_p2_top", "harb_p2_end", "service", { name: "Pier 2 Container Road" });
    addEdge("harb_p3_top", "harb_p3_end", "service", { name: "Pier 3 Bulk Road" });
    addEdge("harb_e", "harb_light", "service", {
      via: [
        { x: 15580, y: 9420 },
        { x: 15580, y: 11330 },
      ],
      smooth: false,
      name: "Breakwater Causeway",
    });

    // =========================================================================
    // 8. COUNTRYSIDE (Scenic Rural Roads, Lake Loop, Village & Overlook)
    // =========================================================================
    addNode("cs_west_top", 1050, 750, "intersection");
    addNode("cs_lake_w", 2150, 1550, "intersection");
    addNode("cs_lake_n", 3200, 920, "intersection");
    addNode("cs_lake_e", 4180, 1550, "intersection");
    addNode("cs_obs_base", 5050, 1680, "intersection");
    addNode("cs_obs_top", 5050, 980, "overlook", { label: "Observatory Ridge" });

    addRoundabout("cs_village_rb", 9550, 2450, 130, 72, "Pinecrest Village Roundabout");
    addNode("cs_farm_w", 12350, 2450, "intersection");
    addNode("cs_farm_n", 12350, 1350, "intersection");
    addNode("cs_farm_ne", 15250, 1350, "intersection");
    addNode("cs_farm_e", 15250, 2850, "intersection");
    addNode("cs_east_s", 15350, 6650, "intersection");
    addNode("cs_west_mid", 920, 5200, "intersection");

    // Lake Aurelia Scenic Loop & NW Timberline
    addEdge("cs_west_top", "cs_lake_w", "rural", {
      via: [{ x: 1350, y: 1200 }],
      name: "Timberline Trail",
    });
    addEdge("cs_west_top", "cs_lake_n", "rural", {
      via: [{ x: 2150, y: 650 }],
      name: "North Ridge Rd",
    });
    addEdge("cs_lake_w", "cs_lake_n", "rural", {
      via: [{ x: 2450, y: 1050 }],
      name: "Lake Aurelia Loop",
    });
    addEdge("cs_lake_n", "cs_lake_e", "rural", {
      via: [{ x: 3920, y: 1060 }],
      name: "Lake Aurelia Loop",
    });
    addEdge("cs_lake_w", "hw_nw", "rural", {
      via: [{ x: 1900, y: 2050 }],
    });
    addEdge("cs_lake_e", "hw_lake", "rural");
    addEdge("cs_lake_e", "cs_obs_base", "rural", {
      via: [{ x: 4650, y: 1580 }],
    });
    addEdge("cs_obs_base", "cs_obs_top", "rural", {
      via: [
        { x: 5280, y: 1420 },
        { x: 4860, y: 1180 },
      ],
      name: "Observatory Switchback",
    });

    // West Rural Road running beside Redwood Bluff to Residential & Commercial
    addEdge("cs_lake_w", "cs_west_mid", "rural", {
      via: [{ x: 1120, y: 3400 }],
      name: "Redwood Valley Rd",
    });
    addEdge("cs_west_mid", "res_0_2", "rural", {
      bridge: true,
      name: "Westbelt Overpass",
    });
    addEdge("cs_west_mid", "comm_0_0", "rural", {
      via: [{ x: 960, y: 7100 }],
      name: "Redwood Coast Rd",
    });

    // Pinecrest Village & Golden Valley Farms
    addEdge("hw_n_spine", "cs_village_rb", "ramp", { name: "Pinecrest Village Exit" });
    addEdge("cs_village_rb", "dt_4_0", "secondary", {
      via: [{ x: 9050, y: 2950 }],
      name: "Pinecrest Ave",
    });
    addEdge("cs_village_rb", "cs_farm_w", "rural", {
      via: [{ x: 11050, y: 2560 }],
      bridge: true,
      name: "Golden Valley Rd",
    });
    addEdge("cs_farm_w", "cs_farm_n", "rural", { name: "Valley North Rd" });
    addEdge("cs_farm_n", "cs_farm_ne", "rural", {
      via: [{ x: 13800, y: 1220 }],
      name: "Mesa Foothills Rd",
    });
    addEdge("cs_farm_ne", "cs_farm_e", "rural", { name: "East Valley Rd" });
    addEdge("cs_farm_e", "cs_farm_w", "rural", {
      via: [{ x: 13750, y: 2880 }],
      name: "Farmstead Lane",
    });
    addEdge("cs_farm_w", "ind_1_0", "rural", {
      via: [{ x: 12100, y: 3000 }],
    });
    addEdge("cs_farm_e", "cs_east_s", "rural", {
      via: [{ x: 15380, y: 4700 }],
      name: "Solis Mesa Trail",
    });
    addEdge("cs_east_s", "ind_4_3", "rural", {
      bridge: true,
      name: "East Beltway Overpass",
    });

    // =========================================================================
    // 9. RAILWAY INFRASTRUCTURE (Countryside -> Industrial Rail Yard -> Harbour)
    // =========================================================================
    const railMain = smoothPolyline(
      [
        { x: 13980, y: 0 },
        { x: 13960, y: 1850 },
        { x: 13920, y: 3450 },
        { x: 13900, y: 5200 },
        { x: 13880, y: 7400 },
        { x: 13750, y: 8450 },
        { x: 13400, y: 8950 },
        { x: 13400, y: 10980 },
      ],
      6
    );
    const railYardSpur1 = smoothPolyline(
      [
        { x: 13910, y: 4400 },
        { x: 13780, y: 4850 },
        { x: 13780, y: 6600 },
        { x: 13885, y: 7050 },
      ],
      5
    );
    const railYardSpur2 = smoothPolyline(
      [
        { x: 13905, y: 4650 },
        { x: 14030, y: 5050 },
        { x: 14030, y: 6450 },
        { x: 13885, y: 6900 },
      ],
      5
    );
    const railPortWest = smoothPolyline(
      [
        { x: 13750, y: 8450 },
        { x: 12900, y: 8820 },
        { x: 11920, y: 8960 },
        { x: 11920, y: 10860 },
      ],
      5
    );

    railways.push(
      { id: "rail_main", name: "Solara Freight Mainline", points: railMain },
      { id: "rail_yard_1", name: "Rail Yard Track A", points: railYardSpur1 },
      { id: "rail_yard_2", name: "Rail Yard Track B", points: railYardSpur2 },
      { id: "rail_port_w", name: "Harbour Pier 1 Spur", points: railPortWest }
    );

    // =========================================================================
    // 10. TOPOLOGY AUDIT (Ensure zero unintended disconnected components)
    // =========================================================================
    const adj = new Map();
    for (const id of nodes.keys()) adj.set(id, []);
    for (const e of edges) {
      adj.get(e.from).push(e.to);
      adj.get(e.to).push(e.from);
    }

    const visited = new Set();
    const queue = ["dt_3_3"];
    visited.add("dt_3_3");
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const nxt of adj.get(cur) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    const disconnected = [];
    const dangling = [];
    for (const [id, node] of nodes.entries()) {
      if (!visited.has(id)) disconnected.push(id);
      const deg = (adj.get(id) || []).length;
      if (
        deg < 2 &&
        node.type !== "culdesac" &&
        node.type !== "pier_end" &&
        node.type !== "overlook"
      ) {
        dangling.push({ id, deg, type: node.type });
      }
    }

    function minDistToRoad(x, y) {
      let best = Infinity;
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const d = CC.MathUtil.distToPolyline(x, y, e.points) - e.width * 0.5;
        if (d < best) best = d;
      }
      for (let i = 0; i < roundabouts.length; i++) {
        const rb = roundabouts[i];
        const d = dist(x, y, rb.x, rb.y) - rb.outerRadius;
        if (d < best) best = d;
      }
      return best;
    }

    return {
      nodes,
      edges,
      roundabouts,
      bridges,
      tunnels,
      railways,
      audit: {
        nodeCount: nodes.size,
        edgeCount: edges.length,
        connectedCount: visited.size,
        disconnected,
        dangling,
      },
      minDistToRoad,
    };
  }

  CC.Roads = {
    build: buildRoadNetwork,
  };
})(typeof window !== "undefined" ? window : globalThis);
