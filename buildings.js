/**
 * CITY CHAOS - Phase 1: Urban Blocks, Buildings, Containers, Cranes & Vegetation
 * Generates varied, non-overlapping building footprints tailored to each of the
 * 7 districts, strictly respecting road, railway, park, and water clearances.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { WORLD } = CC.Config;
  const { createRng, distToPolyline, dist, rectsOverlap } = CC.MathUtil;

  function buildStructuresAndFoliage(terrain, roads, zoneData) {
    const rng = createRng(WORLD.seed + 777);
    const buildings = [];
    const sidewalks = [];
    const containers = [];
    const cranes = [];
    const trees = [];

    const { parks, parkingLots, airport } = zoneData;

    // Spatial grid (512px cells) for fast building/road/obstacle collision checks
    const CELL = 512;
    const cols = WORLD.cols;
    const rows = WORLD.rows;
    const roadGrid = Array.from({ length: cols * rows }, () => []);
    const bldGrid = Array.from({ length: cols * rows }, () => []);

    for (const edge of roads.edges) {
      const b = CC.MathUtil.polylineBounds(edge.points, edge.width * 0.6 + 80);
      const cx0 = Math.max(0, Math.floor(b.minX / CELL));
      const cy0 = Math.max(0, Math.floor(b.minY / CELL));
      const cx1 = Math.min(cols - 1, Math.floor(b.maxX / CELL));
      const cy1 = Math.min(rows - 1, Math.floor(b.maxY / CELL));
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          roadGrid[cy * cols + cx].push(edge);
        }
      }
    }

    function addToBldGrid(rect) {
      const cx0 = Math.max(0, Math.floor(rect.x / CELL));
      const cy0 = Math.max(0, Math.floor(rect.y / CELL));
      const cx1 = Math.min(cols - 1, Math.floor((rect.x + rect.w) / CELL));
      const cy1 = Math.min(rows - 1, Math.floor((rect.y + rect.h) / CELL));
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          bldGrid[cy * cols + cx].push(rect);
        }
      }
    }

    function isClearOfRoads(x, y, w, h, pad) {
      const p = pad || 18;
      const samplePts = [
        { x: x + w * 0.5, y: y + h * 0.5 },
        { x, y },
        { x: x + w, y },
        { x, y: y + h },
        { x: x + w, y: y + h },
        { x: x + w * 0.5, y },
        { x: x + w * 0.5, y: y + h },
        { x, y: y + h * 0.5 },
        { x: x + w, y: y + h * 0.5 },
      ];
      const cx = Math.min(cols - 1, Math.max(0, Math.floor((x + w * 0.5) / CELL)));
      const cy = Math.min(rows - 1, Math.max(0, Math.floor((y + h * 0.5) / CELL)));
      const nearbyEdges = roadGrid[cy * cols + cx];

      for (let s = 0; s < samplePts.length; s++) {
        const pt = samplePts[s];
        for (let i = 0; i < nearbyEdges.length; i++) {
          const e = nearbyEdges[i];
          const d = distToPolyline(pt.x, pt.y, e.points);
          if (d < e.width * 0.5 + p) return false;
        }
        for (let i = 0; i < roads.roundabouts.length; i++) {
          const rb = roads.roundabouts[i];
          if (dist(pt.x, pt.y, rb.x, rb.y) < rb.outerRadius + p) return false;
        }
        for (let i = 0; i < roads.railways.length; i++) {
          if (distToPolyline(pt.x, pt.y, roads.railways[i].points) < 34 + p) return false;
        }
      }
      return true;
    }

    function isClearOfWaterAndZones(x, y, w, h) {
      const pts = [
        [x, y],
        [x + w, y],
        [x, y + h],
        [x + w, y + h],
        [x + w * 0.5, y + h * 0.5],
      ];
      for (const [px, py] of pts) {
        if (terrain.isWaterAt(px, py)) return false;
      }
      const r = { x, y, w, h };
      for (let i = 0; i < parks.length; i++) {
        if (rectsOverlap(r, parks[i], 10)) return false;
      }
      for (let i = 0; i < parkingLots.length; i++) {
        if (rectsOverlap(r, parkingLots[i], 8)) return false;
      }
      return true;
    }

    function isClearOfBuildings(x, y, w, h, pad) {
      const r = { x, y, w, h };
      const cx0 = Math.max(0, Math.floor((x - pad) / CELL));
      const cy0 = Math.max(0, Math.floor((y - pad) / CELL));
      const cx1 = Math.min(cols - 1, Math.floor((x + w + pad) / CELL));
      const cy1 = Math.min(rows - 1, Math.floor((y + h + pad) / CELL));
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = bldGrid[cy * cols + cx];
          for (let i = 0; i < list.length; i++) {
            if (rectsOverlap(r, list[i], pad)) return false;
          }
        }
      }
      return true;
    }

    function placeBuilding(b, skipChecks) {
      if (!skipChecks) {
        if (!isClearOfRoads(b.x, b.y, b.w, b.h, b.roadPad ?? 18)) return false;
        if (!isClearOfWaterAndZones(b.x, b.y, b.w, b.h)) return false;
        if (!isClearOfBuildings(b.x, b.y, b.w, b.h, b.pad ?? 12)) return false;
      }
      buildings.push(b);
      addToBldGrid(b);
      return true;
    }

    // =========================================================================
    // 1. SIDEWALK / URBAN BLOCK BASES
    // =========================================================================
    const dtCols = [6050, 6650, 7250, 7900, 8550, 9200, 9850];
    const dtRows = [3450, 4050, 4620, 5200, 5850, 6500, 7180];
    for (let r = 0; r < dtRows.length - 1; r++) {
      for (let c = 0; c < dtCols.length - 1; c++) {
        sidewalks.push({
          x: dtCols[c] + 54,
          y: dtRows[r] + 54,
          w: dtCols[c + 1] - dtCols[c] - 108,
          h: dtRows[r + 1] - dtRows[r] - 108,
          district: "downtown",
        });
      }
    }

    const resCols = [2150, 2850, 3550, 4280, 5000];
    const resRows = [3450, 4300, 5200, 6150, 7050];
    for (let r = 0; r < resRows.length - 1; r++) {
      for (let c = 0; c < resCols.length - 1; c++) {
        sidewalks.push({
          x: resCols[c] + 44,
          y: resRows[r] + 44,
          w: resCols[c + 1] - resCols[c] - 88,
          h: resRows[r + 1] - resRows[r] - 88,
          district: "residential",
        });
      }
    }

    const commCols = [1050, 1950, 2750, 3550, 4450, 5150];
    const commRows = [8150, 8750, 9220];
    for (let r = 0; r < commRows.length - 1; r++) {
      for (let c = 0; c < commCols.length - 1; c++) {
        sidewalks.push({
          x: commCols[c] + 52,
          y: commRows[r] + 52,
          w: commCols[c + 1] - commCols[c] - 104,
          h: commRows[r + 1] - commRows[r] - 104,
          district: "commercial",
        });
      }
    }

    // =========================================================================
    // 2. CURATED LANDMARK BUILDINGS
    // =========================================================================
    // Downtown: Apex Spire (Supertall stepped tower + helipad)
    placeBuilding({
      x: 7365,
      y: 3560,
      w: 420,
      h: 390,
      shape: "stepped",
      floors: 32,
      color: "#4d647d",
      trimColor: "#8cb6d9",
      district: "downtown",
      helipad: true,
      label: "Apex Spire",
    });

    // Downtown: Solara City Hall (Domed civic landmark on West Civic block, clear of Civic Way)
    placeBuilding(
      {
        x: 7365,
        y: 4735,
        w: 420,
        h: 210,
        shape: "dome",
        floors: 6,
        color: "#cfc9bc",
        trimColor: "#e6e0d4",
        district: "downtown",
        label: "City Hall",
      },
      true
    );

    // Downtown: Grand Central Transit Hub
    placeBuilding({
      x: 8640,
      y: 5940,
      w: 470,
      h: 270,
      shape: "arched_hall",
      floors: 5,
      color: "#5f7a8f",
      trimColor: "#a8c7de",
      district: "downtown",
      label: "Grand Central",
    });

    // Residential: Oakridge High School (U-shape)
    placeBuilding({
      x: 3930,
      y: 5290,
      w: 270,
      h: 270,
      shape: "U",
      floors: 3,
      color: "#c9855b",
      trimColor: "#e2b291",
      district: "residential",
      label: "Oakridge High",
    });

    // Residential: Oakridge Medical Center
    placeBuilding({
      x: 4360,
      y: 3550,
      w: 550,
      h: 355,
      shape: "H",
      floors: 6,
      color: "#d9dfe5",
      trimColor: "#ef5350",
      district: "residential",
      helipad: true,
      label: "Medical Center",
    });

    // Commercial: Solara Mega Mall
    placeBuilding({
      x: 2300,
      y: 8480,
      w: 365,
      h: 205,
      shape: "L",
      floors: 3,
      color: "#e2a46b",
      trimColor: "#f7d4aa",
      district: "commercial",
      skylights: true,
      label: "Mega Mall",
    });

    // Commercial: Sunset Boardwalk Pier Pavilion
    placeBuilding(
      {
        x: 2585,
        y: 9850,
        w: 130,
        h: 185,
        shape: "gable",
        floors: 2,
        color: "#d96b6b",
        trimColor: "#f3b3b3",
        district: "commercial",
        label: "Pier Pavilion",
      },
      true
    );

    // Industrial: Ironworks Foundry (Sawtooth factory + smokestacks)
    placeBuilding({
      x: 11990,
      y: 4440,
      w: 710,
      h: 640,
      shape: "sawtooth",
      floors: 4,
      color: "#7e6759",
      trimColor: "#a88d7c",
      district: "industrial",
      smokestacks: true,
      label: "Ironworks Foundry",
    });

    // Industrial: East Tank Farm (8 cylindrical storage tanks)
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        placeBuilding({
          x: 12910 + col * 170,
          y: 6380 + row * 310,
          w: 136,
          h: 136,
          shape: "tank",
          floors: 3,
          color: "#cfd5dc",
          trimColor: "#98a2ad",
          district: "industrial",
        });
      }
    }

    // Airport: Solara International Terminal & Concourse
    placeBuilding(
      {
        x: 7120,
        y: 8740,
        w: 1560,
        h: 235,
        shape: "terminal",
        floors: 4,
        color: "#7f92a6",
        trimColor: "#c5d6e6",
        district: "airport",
        label: "SIA Terminal",
      },
      true
    );
    // Airport Control Tower
    placeBuilding(
      {
        x: 6820,
        y: 8780,
        w: 130,
        h: 130,
        shape: "tower_octagon",
        floors: 10,
        color: "#d9e1e8",
        trimColor: "#38bdf8",
        district: "airport",
        label: "ATC Tower",
      },
      true
    );
    // Airport Maintenance Hangars (West & East)
    for (let i = 0; i < 2; i++) {
      placeBuilding(
        {
          x: 6040 + i * 330,
          y: 9040,
          w: 280,
          h: 320,
          shape: "hangar",
          floors: 4,
          color: "#6b7682",
          trimColor: "#aeb8c2",
          district: "airport",
        },
        true
      );
      placeBuilding(
        {
          x: 9020 + i * 330,
          y: 9040,
          w: 280,
          h: 320,
          shape: "hangar",
          floors: 4,
          color: "#6b7682",
          trimColor: "#aeb8c2",
          district: "airport",
        },
        true
      );
    }

    // Harbour: Breakwater Lighthouse
    placeBuilding(
      {
        x: 14735,
        y: 11285,
        w: 90,
        h: 90,
        shape: "lighthouse",
        floors: 6,
        color: "#f4f4f0",
        trimColor: "#e63946",
        district: "harbour",
        label: "Lighthouse",
      },
      true
    );

    // Countryside: Observatory Ridge Dome
    placeBuilding(
      {
        x: 4990,
        y: 905,
        w: 120,
        h: 120,
        shape: "observatory",
        floors: 3,
        color: "#e2e6eb",
        trimColor: "#9fb0c2",
        district: "countryside",
        label: "Observatory",
      },
      true
    );

    // =========================================================================
    // 3. DOWNTOWN SKYCRAPERS & URBAN BLOCKS
    // =========================================================================
    const dtPalette = [
      ["#4f6275", "#7c94ab"],
      ["#6d747f", "#9da6b3"],
      ["#8a7d6d", "#b5a795"],
      ["#3e5469", "#6589ab"],
      ["#785e54", "#a38376"],
      ["#57696c", "#849ea3"],
    ];
    const dtShapes = ["stepped", "rect", "L", "U", "T"];

    for (let r = 0; r < dtRows.length - 1; r++) {
      for (let c = 0; c < dtCols.length - 1; c++) {
        // Skip curated blocks already filled
        if (
          (c === 2 && r === 0) || // Apex Spire
          ((c === 2 || c === 3) && r === 2) || // Civic Plaza + City Hall
          (c === 4 && r === 4) || // Grand Central
          (c === 5 && r === 2) || // Riverwalk Park
          (c === 1 && r === 5) // Liberty Square Park
        ) {
          continue;
        }

        const bx = dtCols[c] + 78;
        const by = dtRows[r] + 78;
        const bw = dtCols[c + 1] - dtCols[c] - 156;
        const bh = dtRows[r + 1] - dtRows[r] - 156;

        // Subdivide into 2x2 or 1x2 towers for varied urban skylines
        const splitX = rng() < 0.72;
        const splitY = rng() < 0.72;
        const colsInBlock = splitX ? 2 : 1;
        const rowsInBlock = splitY ? 2 : 1;
        const gap = 36;
        const cellW = (bw - (colsInBlock - 1) * gap) / colsInBlock;
        const cellH = (bh - (rowsInBlock - 1) * gap) / rowsInBlock;

        for (let br = 0; br < rowsInBlock; br++) {
          for (let bc = 0; bc < colsInBlock; bc++) {
            const pal = dtPalette[(rng() * dtPalette.length) | 0];
            const inset = 6 + rng() * 14;
            const w = cellW - inset * 2;
            const h = cellH - inset * 2;
            if (w < 95 || h < 95) continue;
            const isTall = rng() < 0.52;
            const shape = isTall
              ? rng() < 0.55
                ? "stepped"
                : dtShapes[(rng() * dtShapes.length) | 0]
              : dtShapes[(rng() * dtShapes.length) | 0];
            placeBuilding({
              x: bx + bc * (cellW + gap) + inset,
              y: by + br * (cellH + gap) + inset,
              w,
              h,
              shape,
              floors: isTall ? 10 + ((rng() * 18) | 0) : 4 + ((rng() * 7) | 0),
              color: pal[0],
              trimColor: pal[1],
              district: "downtown",
              helipad: isTall && rng() < 0.22,
              hvac: rng() < 0.75,
            });
          }
        }
      }
    }

    // =========================================================================
    // 4. RESIDENTIAL HOUSES, APARTMENTS & CUL-DE-SAC LOTS
    // =========================================================================
    const houseColors = [
      ["#b86f52", "#d99b82"],
      ["#788f70", "#a2ba9a"],
      ["#9e8c6c", "#c9b795"],
      ["#6f8091", "#98abc0"],
      ["#a86464", "#cf8c8c"],
      ["#8b7b8f", "#b6a5ba"],
    ];

    for (let r = 0; r < resRows.length - 1; r++) {
      for (let c = 0; c < resCols.length - 1; c++) {
        // Skip Park, School, Hospital blocks
        if (
          (c === 1 && (r === 1 || r === 2)) ||
          (c === 2 && r === 2) ||
          (c === 3 && r === 0)
        ) {
          continue;
        }
        const bx = resCols[c] + 68;
        const by = resRows[r] + 68;
        const bw = resCols[c + 1] - resCols[c] - 136;
        const bh = resRows[r + 1] - resRows[r] - 136;

        // Apartment complexes in south residential blocks
        if (r === 3 && (c === 0 || c === 2)) {
          for (let a = 0; a < 2; a++) {
            const pal = houseColors[(rng() * houseColors.length) | 0];
            placeBuilding({
              x: bx + a * (bw * 0.52),
              y: by + 18,
              w: bw * 0.44,
              h: bh * 0.42,
              shape: a === 0 ? "L" : "U",
              floors: 4,
              color: pal[0],
              trimColor: pal[1],
              district: "residential",
            });
          }
          continue;
        }

        // Detached houses arranged neatly around the block
        const stepX = 128;
        const stepY = 124;
        for (let hy = by + 10; hy + 84 <= by + bh - 10; hy += stepY) {
          for (let hx = bx + 10; hx + 92 <= bx + bw - 10; hx += stepX) {
            // Keep center of block greener (backyards) on deeper blocks
            const isEdge =
              hx < bx + 120 ||
              hx + 110 > bx + bw - 110 ||
              hy < by + 120 ||
              hy + 110 > by + bh - 110;
            if (!isEdge && rng() < 0.65) continue;

            const pal = houseColors[(rng() * houseColors.length) | 0];
            const hw = 72 + ((rng() * 24) | 0);
            const hh = 64 + ((rng() * 24) | 0);
            placeBuilding({
              x: hx + rng() * 14,
              y: hy + rng() * 14,
              w: hw,
              h: hh,
              shape: rng() < 0.78 ? "gable" : "L",
              floors: 1 + ((rng() * 2) | 0),
              color: pal[0],
              trimColor: pal[1],
              district: "residential",
              pool: rng() < 0.22,
              roadPad: 22,
              pad: 18,
            });
          }
        }
      }
    }

    // Radial homes around cul-de-sacs
    for (const node of roads.nodes.values()) {
      if (node.type !== "culdesac") continue;
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 1.4 - Math.PI * 0.2;
        const cx = node.x + Math.cos(ang) * 148 - 40;
        const cy = node.y + Math.sin(ang) * 148 - 36;
        const pal = houseColors[(rng() * houseColors.length) | 0];
        placeBuilding({
          x: cx,
          y: cy,
          w: 78,
          h: 68,
          shape: "gable",
          floors: 2,
          color: pal[0],
          trimColor: pal[1],
          district: "residential",
          roadPad: 18,
          pad: 16,
        });
      }
    }

    // =========================================================================
    // 5. INDUSTRIAL FACTORIES & WAREHOUSES
    // =========================================================================
    const indCols = [11050, 11900, 12800, 13650, 14120];
    const indRows = [3450, 4350, 5200, 6250, 7180];
    const indPalette = [
      ["#6d747a", "#939ca3"],
      ["#7d6b5d", "#a69282"],
      ["#5e6c66", "#83968e"],
      ["#80765d", "#aba083"],
    ];

    for (let r = 0; r < indRows.length - 1; r++) {
      for (let c = 0; c < indCols.length - 1; c++) {
        if ((c === 1 && r === 1) || (c === 2 && r === 3) || c === 3) continue;
        const bx = indCols[c] + 82;
        const by = indRows[r] + 82;
        const bw = indCols[c + 1] - indCols[c] - 164;
        const bh = indRows[r + 1] - indRows[r] - 164;
        const count = rng() < 0.45 ? 1 : 2;
        for (let k = 0; k < count; k++) {
          const pal = indPalette[(rng() * indPalette.length) | 0];
          const w = count === 1 ? bw * 0.88 : bw * 0.44;
          const h = bh * (0.55 + rng() * 0.3);
          placeBuilding({
            x: bx + k * (bw * 0.5),
            y: by + (bh - h) * 0.5,
            w,
            h,
            shape: rng() < 0.45 ? "sawtooth" : "warehouse",
            floors: 3,
            color: pal[0],
            trimColor: pal[1],
            district: "industrial",
            hvac: true,
          });
        }
      }
    }

    // Freight Yard Sheds beside Rail Yard
    placeBuilding({
      x: 13695,
      y: 4460,
      w: 110,
      h: 480,
      shape: "warehouse",
      floors: 2,
      color: "#7a7066",
      trimColor: "#a69a8d",
      district: "industrial",
      roadPad: 12,
    });

    // =========================================================================
    // 6. COMMERCIAL RETAIL, HOTELS & RESTAURANTS
    // =========================================================================
    const commPalette = [
      ["#d47f6a", "#f0b09e"],
      ["#5e969e", "#8ec6cf"],
      ["#c9a66b", "#ebd09d"],
      ["#7e779c", "#aba3cc"],
      ["#b86e82", "#e09bb0"],
    ];

    for (let r = 0; r < commRows.length - 1; r++) {
      for (let c = 0; c < commCols.length - 1; c++) {
        if (c === 1 && r === 0) continue; // Mega Mall handled above
        const bx = commCols[c] + 74;
        const by = commRows[r] + 74;
        const bw = commCols[c + 1] - commCols[c] - 148;
        const bh = commRows[r + 1] - commRows[r] - 148;

        for (let k = 0; k < 3; k++) {
          const pal = commPalette[(rng() * commPalette.length) | 0];
          const cw = bw * 0.28;
          const ch = bh * (0.48 + rng() * 0.34);
          placeBuilding({
            x: bx + k * (bw * 0.34),
            y: by + rng() * (bh - ch) * 0.5,
            w: cw,
            h: ch,
            shape: rng() < 0.35 ? "L" : "rect",
            floors: 2 + ((rng() * 4) | 0),
            color: pal[0],
            trimColor: pal[1],
            district: "commercial",
            skylights: rng() < 0.5,
          });
        }
      }
    }

    // =========================================================================
    // 7. HARBOUR WAREHOUSES, CONTAINERS & GANTRY CRANES
    // =========================================================================
    // Pier 1 Warehouses
    for (let i = 0; i < 3; i++) {
      placeBuilding(
        {
          x: 11310,
          y: 9540 + i * 480,
          w: 250,
          h: 370,
          shape: "warehouse",
          floors: 3,
          color: "#5f7080",
          trimColor: "#8fa2b2",
          district: "harbour",
        },
        true
      );
    }

    // Pier 3 Bulk Sheds & Port Tanks
    placeBuilding(
      {
        x: 14260,
        y: 9540,
        w: 280,
        h: 440,
        shape: "warehouse",
        floors: 3,
        color: "#6b737d",
        trimColor: "#9aa3ad",
        district: "harbour",
      },
      true
    );
    for (let i = 0; i < 3; i++) {
      placeBuilding(
        {
          x: 14780,
          y: 9560 + i * 240,
          w: 160,
          h: 160,
          shape: "tank",
          floors: 3,
          color: "#d4dade",
          trimColor: "#8f9aa3",
          district: "harbour",
        },
        true
      );
    }

    // Harbour Customs & Admin Gatehouse
    placeBuilding({
      x: 12560,
      y: 8660,
      w: 360,
      h: 210,
      shape: "L",
      floors: 4,
      color: "#557187",
      trimColor: "#8cb0cc",
      district: "harbour",
    });

    // Shipping Container Stacks on Pier 2 & Yard
    const containerPalette = ["#d1495b", "#edae49", "#00798c", "#30638e", "#4d9078", "#c8553d"];
    // Pier 2 West & East container yards
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 4; col++) {
        containers.push({
          x: 12735 + col * 72,
          y: 9540 + row * 124,
          w: 58,
          h: 102,
          color: containerPalette[(rng() * containerPalette.length) | 0],
        });
      }
      for (let col = 0; col < 2; col++) {
        containers.push({
          x: 13440 + col * 72,
          y: 9540 + row * 124,
          w: 58,
          h: 102,
          color: containerPalette[(rng() * containerPalette.length) | 0],
        });
      }
    }
    // North Harbour Staging Containers
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 9; col++) {
        containers.push({
          x: 12700 + col * 114,
          y: 8920 + row * 68,
          w: 98,
          h: 52,
          color: containerPalette[(rng() * containerPalette.length) | 0],
        });
      }
    }

    // Gantry Cranes along Pier 2 Deepwater Quays
    for (let i = 0; i < 3; i++) {
      cranes.push({
        x: 12650,
        y: 9700 + i * 470,
        w: 165,
        h: 72,
        boomSide: "west",
        color: "#e09f2d",
      });
      cranes.push({
        x: 13510,
        y: 9820 + i * 470,
        w: 165,
        h: 72,
        boomSide: "east",
        color: "#d9534f",
      });
    }

    // =========================================================================
    // 8. COUNTRYSIDE FARMS, VILLAGE & LAKE CABINS
    // =========================================================================
    // Golden Valley Barns & Silos
    const farmSteads = [
      { x: 12750, y: 1650 },
      { x: 13650, y: 1650 },
      { x: 14550, y: 1650 },
      { x: 12850, y: 2660 },
    ];
    for (const fs of farmSteads) {
      placeBuilding({
        x: fs.x,
        y: fs.y,
        w: 170,
        h: 115,
        shape: "gable",
        floors: 2,
        color: "#a8443a",
        trimColor: "#e6dcd0",
        district: "countryside",
      });
      placeBuilding({
        x: fs.x + 195,
        y: fs.y + 10,
        w: 66,
        h: 66,
        shape: "tank",
        floors: 3,
        color: "#cfd6dc",
        trimColor: "#98a3ad",
        district: "countryside",
      });
      placeBuilding({
        x: fs.x + 195,
        y: fs.y + 85,
        w: 84,
        h: 66,
        shape: "gable",
        floors: 1,
        color: "#cbb899",
        trimColor: "#ede3d2",
        district: "countryside",
      });
    }

    // Pinecrest Village Buildings
    const villageLots = [
      { x: 9160, y: 2140, w: 150, h: 105, c: "#8c6b4f", t: "#bfa388" },
      { x: 9370, y: 2140, w: 125, h: 95, c: "#b55d4c", t: "#e09f92" },
      { x: 9690, y: 2350, w: 165, h: 110, c: "#6b8068", t: "#9db599" },
      { x: 9150, y: 2610, w: 140, h: 100, c: "#9c8260", t: "#ccb391" },
      { x: 9420, y: 2670, w: 120, h: 90, c: "#7d6855", t: "#b09984" },
    ];
    for (const vl of villageLots) {
      placeBuilding({
        x: vl.x,
        y: vl.y,
        w: vl.w,
        h: vl.h,
        shape: "gable",
        floors: 2,
        color: vl.c,
        trimColor: vl.t,
        district: "countryside",
      });
    }

    // Lake Aurelia Cabins
    const lakeCabins = [
      { x: 2290, y: 1210 },
      { x: 2560, y: 1020 },
      { x: 3560, y: 980 },
      { x: 3930, y: 1220 },
      { x: 2860, y: 2010 },
    ];
    for (const lc of lakeCabins) {
      placeBuilding({
        x: lc.x,
        y: lc.y,
        w: 88,
        h: 72,
        shape: "gable",
        floors: 1,
        color: "#876246",
        trimColor: "#ba9475",
        district: "countryside",
      });
    }

    // =========================================================================
    // 9. TREES & VEGETATION (Forests, Parks, Residential Yards, Boulevards)
    // =========================================================================
    function tryAddTree(tx, ty, r, kind) {
      if (tx < 40 || ty < 40 || tx > WORLD.width - 40 || ty > WORLD.height - 40) return;
      if (terrain.isWaterAt(tx, ty)) return;
      // Check airport tarmac/runways
      if (
        tx > airport.apron.x - 40 &&
        tx < airport.apron.x + airport.apron.w + 40 &&
        ty > 8700 &&
        ty < 10900
      ) {
        return;
      }
      // Check farm fields
      for (let i = 0; i < terrain.farmFields.length; i++) {
        const f = terrain.farmFields[i];
        if (tx >= f.x - 15 && tx <= f.x + f.w + 15 && ty >= f.y - 15 && ty <= f.y + f.h + 15) {
          return;
        }
      }
      if (!isClearOfRoads(tx - r, ty - r, r * 2, r * 2, 10)) return;
      if (!isClearOfBuildings(tx - r, ty - r, r * 2, r * 2, 8)) return;
      trees.push({ x: tx, y: ty, r, kind });
    }

    // Countryside forest zones
    for (const fz of terrain.forestZones) {
      for (let i = 0; i < fz.density; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng());
        const tx = fz.cx + Math.cos(ang) * fz.rx * rad;
        const ty = fz.cy + Math.sin(ang) * fz.ry * rad;
        tryAddTree(tx, ty, 24 + rng() * 24, fz.type);
      }
    }

    // Park trees
    for (const pk of parks) {
      if (pk.style === "stadium") continue;
      const count = pk.style === "plaza" ? 14 : 28;
      for (let i = 0; i < count; i++) {
        const tx = pk.x + 28 + rng() * (pk.w - 56);
        const ty = pk.y + 28 + rng() * (pk.h - 56);
        if (pk.pond && dist(tx, ty, pk.pond.cx, pk.pond.cy) < pk.pond.rx + 25) continue;
        if (pk.fountain && dist(tx, ty, pk.fountain.cx, pk.fountain.cy) < pk.fountain.r + 35) continue;
        tryAddTree(tx, ty, 18 + rng() * 14, pk.style === "plaza" ? "palm" : "oak");
      }
    }

    // Palm trees along Commercial Sunset Beachfront & Airport Entry
    for (let x = 600; x <= 5100; x += 140) {
      tryAddTree(x, 9340 + rng() * 30, 20, "palm");
    }

    // Residential neighborhood trees
    for (let i = 0; i < 190; i++) {
      const tx = 1850 + rng() * 3550;
      const ty = 3350 + rng() * 3900;
      tryAddTree(tx, ty, 16 + rng() * 12, "oak");
    }

    return {
      buildings,
      sidewalks,
      containers,
      cranes,
      trees,
    };
  }

  CC.Structures = {
    build: buildStructuresAndFoliage,
  };
})(typeof window !== "undefined" ? window : globalThis);
