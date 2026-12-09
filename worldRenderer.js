/**
 * CITY CHAOS - Phase 1: Multi-LOD Chunked Canvas Renderer
 * Separates world data from rendering. Uses:
 *   1. Pre-rendered 2048x1536 Overview Canvas for instant full-world map view.
 *   2. Viewport-culled 512x512 LRU Chunk Cache for smooth mobile & desktop zoom/pan.
 *   3. Crisp dynamic overlay pass for district borders, labels, highway shields,
 *      landmark pins, and optional developer chunk grid.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { ROAD_TIERS, PALETTE } = CC.Config;

  function tracePolygon(ctx, poly) {
    if (!poly || poly.length === 0) return;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x, poly[i].y);
    }
    ctx.closePath();
  }

  function tracePolyline(ctx, pts) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
  }

  function createWorldRenderer(world, opts) {
    const options = opts || {};
    const maxCacheChunks = options.maxCacheChunks || 64;
    const chunkCache = new Map(); // key -> { canvas, lastUsed }
    let frameTick = 0;

    // 1. Pre-render Overview Canvas (2048 x 1536) for full-world view & instant fallback
    const overviewCanvas = document.createElement("canvas");
    overviewCanvas.width = world.config.overviewWidth;
    overviewCanvas.height = world.config.overviewHeight;
    const ovCtx = overviewCanvas.getContext("2d");
    const ovScale = world.config.overviewWidth / world.config.width; // 0.125

    renderOverview(ovCtx, ovScale);

    function renderOverview(ctx, scale) {
      ctx.save();
      ctx.scale(scale, scale);
      const W = world.config.width;
      const H = world.config.height;

      // Ocean base
      drawOceanBackground(ctx, W, H);
      // Landmass & districts
      drawLandAndDistricts(ctx, true);
      // Beaches, hills, farm fields
      drawBeachesAndFarms(ctx, world.terrain.beaches, world.terrain.farmFields, false);
      drawHills(ctx, world.terrain.hills, true);
      // River & Lake
      drawRiverAndLake(ctx);
      // Airport tarmac & runways
      drawAirport(ctx, world.zones.airport, false);
      // Parks & parking lots
      drawParks(ctx, world.zones.parks, false);
      drawParkingLots(ctx, world.zones.parkingLots, false);
      // Roads & bridges (simplified markings at overview scale)
      drawRoadEdgesPass(ctx, world.roads.edges, world.roads.roundabouts, [], false);
      drawRailways(ctx, world.roads.railways, false);
      // Tunnel ridge cover
      drawTunnelOverburden(ctx, true);
      // Buildings & containers simplified
      drawBuildingsSimple(ctx, world.structures.buildings);
      drawContainersSimple(ctx, world.structures.containers);
      // Trees simplified
      drawTreesSimple(ctx, world.structures.trees);

      ctx.restore();
    }

    function drawOceanBackground(ctx, w, h) {
      const grad = ctx.createLinearGradient(0, 8200, 0, h);
      grad.addColorStop(0, PALETTE.waterShallow);
      grad.addColorStop(0.45, PALETTE.waterMid);
      grad.addColorStop(1, PALETTE.waterDeep);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    function drawLandAndDistricts(ctx, includeShoreGlow) {
      const t = world.terrain;
      if (includeShoreGlow) {
        ctx.save();
        tracePolygon(ctx, t.coastLandmass);
        ctx.lineJoin = "round";
        ctx.lineWidth = 54;
        ctx.strokeStyle = "rgba(180, 232, 255, 0.22)";
        ctx.stroke();
        ctx.restore();
      }

      // Clip to landmass + islands + piers
      ctx.save();
      ctx.beginPath();
      const polys = [t.coastLandmass, t.breakwater, t.boardwalkPier, t.bayIsland];
      for (const poly of polys) {
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
        ctx.closePath();
      }
      ctx.clip();

      // Fill each district polygon with its distinct ground palette
      for (const d of world.districts.list) {
        tracePolygon(ctx, d.polygon);
        ctx.fillStyle = d.groundColor;
        ctx.fill();
      }

      // Boardwalk pier wood deck tint
      tracePolygon(ctx, t.boardwalkPier);
      ctx.fillStyle = "#9c7e5a";
      ctx.fill();

      // Breakwater stone tint
      tracePolygon(ctx, t.breakwater);
      ctx.fillStyle = "#7a7f87";
      ctx.fill();

      ctx.restore();

      // Crisp seawall / coastline edge
      ctx.save();
      ctx.lineWidth = 10;
      ctx.strokeStyle = "rgba(25, 36, 48, 0.45)";
      tracePolygon(ctx, t.coastLandmass);
      ctx.stroke();
      tracePolygon(ctx, t.breakwater);
      ctx.stroke();
      tracePolygon(ctx, t.boardwalkPier);
      ctx.stroke();
      tracePolygon(ctx, t.bayIsland);
      ctx.stroke();
      ctx.restore();
    }

    function drawBeachesAndFarms(ctx, beaches, fields, detailed) {
      for (const b of beaches) {
        tracePolygon(ctx, b.polygon);
        ctx.fillStyle = PALETTE.sand;
        ctx.fill();
        ctx.lineWidth = 14;
        ctx.strokeStyle = PALETTE.sandWet;
        ctx.stroke();
      }

      for (const f of fields) {
        ctx.fillStyle = f.color;
        ctx.fillRect(f.x, f.y, f.w, f.h);
        if (detailed) {
          ctx.strokeStyle = f.stripeColor;
          ctx.lineWidth = 8;
          ctx.beginPath();
          for (let y = f.y + 18; y < f.y + f.h - 10; y += 26) {
            ctx.moveTo(f.x + 12, y);
            ctx.lineTo(f.x + f.w - 12, y);
          }
          ctx.stroke();
        }
        ctx.strokeStyle = "#5a4d37";
        ctx.lineWidth = 6;
        ctx.strokeRect(f.x, f.y, f.w, f.h);
      }
    }

    function drawHills(ctx, hills, skipTunnelHill) {
      const shades = ["#68924f", "#749e5a", "#82ab67", "#91b676"];
      for (const h of hills) {
        if (skipTunnelHill && h.id === "pinecrest_ridge") continue;
        ctx.save();
        ctx.translate(h.cx, h.cy);
        ctx.rotate(h.rot || 0);
        for (let t = 0; t < h.tiers; t++) {
          const factor = 1 - t * 0.22;
          ctx.beginPath();
          ctx.ellipse(0, 0, h.rx * factor, h.ry * factor, 0, 0, Math.PI * 2);
          ctx.fillStyle = shades[Math.min(t, shades.length - 1)];
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = "rgba(38, 62, 30, 0.28)";
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawTunnelOverburden(ctx, simplified) {
      // Pinecrest Ridge sits directly over the middle of Pinecrest Highway Tunnel (x: 6820..8120)
      const h = world.terrain.hills.find((x) => x.id === "pinecrest_ridge");
      if (!h) return;

      const shades = ["#68924f", "#749e5a", "#82ab67", "#91b676"];
      ctx.save();
      // Clip overburden to middle section so portals at 6620 & 8320 remain clearly visible!
      ctx.beginPath();
      ctx.rect(6780, 1100, 1380, 1300);
      ctx.clip();

      ctx.translate(h.cx, h.cy);
      ctx.rotate(h.rot || 0);
      for (let t = 0; t < h.tiers; t++) {
        const factor = 1 - t * 0.22;
        ctx.beginPath();
        ctx.ellipse(0, 0, h.rx * factor, h.ry * factor, 0, 0, Math.PI * 2);
        ctx.fillStyle = shades[Math.min(t, shades.length - 1)];
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(38, 62, 30, 0.28)";
        ctx.stroke();
      }
      ctx.restore();

      // Subtle underground highway indicator + concrete tunnel portals
      ctx.save();
      ctx.setLineDash([28, 22]);
      ctx.lineWidth = 10;
      ctx.strokeStyle = "rgba(243, 193, 75, 0.52)";
      ctx.beginPath();
      ctx.moveTo(6780, 1842);
      ctx.lineTo(8160, 1788);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!simplified) {
        // West Portal & East Portal concrete retaining walls
        drawTunnelPortal(ctx, 6780, 1842, -0.04);
        drawTunnelPortal(ctx, 8160, 1788, Math.PI - 0.04);
      }
      ctx.restore();
    }

    function drawTunnelPortal(ctx, x, y, angle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = "#8c939e";
      ctx.fillRect(-16, -108, 34, 216);
      ctx.fillStyle = "#181c24";
      ctx.fillRect(0, -90, 20, 180);
      ctx.strokeStyle = "#cfd6e0";
      ctx.lineWidth = 4;
      ctx.strokeRect(-16, -108, 34, 216);
      ctx.restore();
    }

    function drawRiverAndLake(ctx) {
      const t = world.terrain;
      // Lake Aurelia
      ctx.save();
      tracePolygon(ctx, t.lakePoly);
      ctx.fillStyle = PALETTE.waterRiver;
      ctx.fill();
      ctx.lineWidth = 18;
      ctx.strokeStyle = "#8a9472";
      ctx.stroke();
      ctx.restore();

      // San Solis River (variable width smooth ribbon)
      const pts = t.riverCenterline;
      const ws = t.riverWidths;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // River banks
      for (let i = 0; i < pts.length - 1; i++) {
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        ctx.lineWidth = (ws[i] + ws[i + 1]) * 0.5 + 26;
        ctx.strokeStyle = "#6c7662";
        ctx.stroke();
      }
      // River water
      for (let i = 0; i < pts.length - 1; i++) {
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        ctx.lineWidth = (ws[i] + ws[i + 1]) * 0.5;
        ctx.strokeStyle = PALETTE.waterRiver;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawAirport(ctx, ap, detailed) {
      // Concrete Apron
      ctx.fillStyle = "#7e858f";
      ctx.fillRect(ap.apron.x, ap.apron.y, ap.apron.w, ap.apron.h);
      if (detailed) {
        ctx.strokeStyle = "rgba(255,255,255,0.14)";
        ctx.lineWidth = 2;
        for (let x = ap.apron.x + 120; x < ap.apron.x + ap.apron.w; x += 120) {
          ctx.beginPath();
          ctx.moveTo(x, ap.apron.y);
          ctx.lineTo(x, ap.apron.y + ap.apron.h);
          ctx.stroke();
        }
      }

      // Taxiways
      for (const tw of ap.taxiways) {
        ctx.fillStyle = "#484f59";
        ctx.fillRect(tw.x, tw.y, tw.w, tw.h);
        if (detailed) {
          ctx.strokeStyle = "#eab308";
          ctx.lineWidth = 4;
          ctx.beginPath();
          if (tw.w > tw.h) {
            ctx.moveTo(tw.x + 12, tw.y + tw.h * 0.5);
            ctx.lineTo(tw.x + tw.w - 12, tw.y + tw.h * 0.5);
          } else {
            ctx.moveTo(tw.x + tw.w * 0.5, tw.y + 12);
            ctx.lineTo(tw.x + tw.w * 0.5, tw.y + tw.h - 12);
          }
          ctx.stroke();
        }
      }

      // Runways
      for (const rw of ap.runways) {
        ctx.fillStyle = "#2b3038";
        ctx.fillRect(rw.x, rw.y, rw.w, rw.h);
        ctx.strokeStyle = "#d8dde6";
        ctx.lineWidth = 5;
        ctx.strokeRect(rw.x + 4, rw.y + 4, rw.w - 8, rw.h - 8);

        // Dashed Centerline
        ctx.save();
        ctx.strokeStyle = "#f1f5f9";
        ctx.lineWidth = 8;
        ctx.setLineDash([70, 50]);
        ctx.beginPath();
        ctx.moveTo(rw.x + 280, rw.y + rw.h * 0.5);
        ctx.lineTo(rw.x + rw.w - 280, rw.y + rw.h * 0.5);
        ctx.stroke();
        ctx.restore();

        // Threshold piano keys
        ctx.fillStyle = "#f1f5f9";
        for (let y = rw.y + 20; y < rw.y + rw.h - 24; y += 26) {
          ctx.fillRect(rw.x + 28, y, 86, 14);
          ctx.fillRect(rw.x + rw.w - 114, y, 86, 14);
        }

        if (detailed) {
          ctx.save();
          ctx.fillStyle = "#f8fafc";
          ctx.font = "700 44px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.translate(rw.x + 190, rw.y + rw.h * 0.5);
          ctx.rotate(Math.PI / 2);
          ctx.fillText(rw.labelWest, 0, 0);
          ctx.restore();

          ctx.save();
          ctx.fillStyle = "#f8fafc";
          ctx.font = "700 44px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.translate(rw.x + rw.w - 190, rw.y + rw.h * 0.5);
          ctx.rotate(-Math.PI / 2);
          ctx.fillText(rw.labelEast, 0, 0);
          ctx.restore();
        }
      }
    }

    function drawSidewalks(ctx, sidewalks, detailed) {
      for (const sw of sidewalks) {
        ctx.fillStyle =
          sw.district === "downtown"
            ? PALETTE.sidewalkUrban
            : sw.district === "commercial"
            ? PALETTE.sidewalkCommercial
            : PALETTE.sidewalkResidential;
        ctx.fillRect(sw.x, sw.y, sw.w, sw.h);

        if (detailed) {
          // Subtle sidewalk paving joint lines along perimeter walkway
          ctx.save();
          ctx.strokeStyle = "rgba(40, 44, 52, 0.14)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let x = sw.x + 36; x < sw.x + sw.w; x += 36) {
            ctx.moveTo(x, sw.y);
            ctx.lineTo(x, sw.y + 20);
            ctx.moveTo(x, sw.y + sw.h - 20);
            ctx.lineTo(x, sw.y + sw.h);
          }
          for (let y = sw.y + 36; y < sw.y + sw.h; y += 36) {
            ctx.moveTo(sw.x, y);
            ctx.lineTo(sw.x + 20, y);
            ctx.moveTo(sw.x + sw.w - 20, y);
            ctx.lineTo(sw.x + sw.w, y);
          }
          ctx.stroke();

          // Streetlights around urban/commercial/residential sidewalk curbs
          const lampStep = sw.district === "downtown" ? 190 : 240;
          for (let x = sw.x + 22; x <= sw.x + sw.w - 22; x += lampStep) {
            drawStreetlamp(ctx, x, sw.y + 8);
            drawStreetlamp(ctx, x, sw.y + sw.h - 8);
          }
          for (let y = sw.y + lampStep; y <= sw.y + sw.h - 40; y += lampStep) {
            drawStreetlamp(ctx, sw.x + 8, y);
            drawStreetlamp(ctx, sw.x + sw.w - 8, y);
          }

          // Street benches / planters on Downtown & Commercial corners
          if (sw.district === "downtown" || sw.district === "commercial") {
            ctx.fillStyle = "#5c4a38";
            ctx.fillRect(sw.x + 38, sw.y + 8, 22, 7);
            ctx.fillRect(sw.x + sw.w - 60, sw.y + sw.h - 15, 22, 7);
            ctx.fillStyle = "#4c8a42";
            ctx.beginPath();
            ctx.arc(sw.x + 24, sw.y + 24, 6, 0, Math.PI * 2);
            ctx.arc(sw.x + sw.w - 24, sw.y + sw.h - 24, 6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        ctx.strokeStyle = "rgba(0,0,0,0.24)";
        ctx.lineWidth = 3;
        ctx.strokeRect(sw.x, sw.y, sw.w, sw.h);

        // Residential blocks have green lawn inner courtyards
        if (sw.district === "residential") {
          ctx.fillStyle = "#699352";
          ctx.fillRect(sw.x + 20, sw.y + 20, sw.w - 40, sw.h - 40);
        }
      }
    }

    function drawStreetlamp(ctx, x, y) {
      ctx.fillStyle = "rgba(253, 224, 71, 0.16)";
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawParks(ctx, parks, detailed) {
      for (const pk of parks) {
        if (pk.style === "plaza") {
          ctx.fillStyle = "#c8c1b2";
          ctx.fillRect(pk.x, pk.y, pk.w, pk.h);
          ctx.strokeStyle = "#968f82";
          ctx.lineWidth = 4;
          ctx.strokeRect(pk.x, pk.y, pk.w, pk.h);
          if (detailed) {
            ctx.strokeStyle = "rgba(90,82,70,0.18)";
            ctx.lineWidth = 2;
            ctx.strokeRect(pk.x + 32, pk.y + 32, pk.w - 64, pk.h - 64);
          }
        } else if (pk.style === "stadium") {
          // Oakridge Athletics Field
          ctx.fillStyle = "#5f9149";
          ctx.fillRect(pk.x, pk.y, pk.w, pk.h);
          const cx = pk.x + pk.w * 0.5;
          const cy = pk.y + pk.h * 0.5;
          const rx = pk.w * 0.42;
          const ry = pk.h * 0.39;
          // Running track clay oval
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fillStyle = "#b55a45";
          ctx.fill();
          // Inner pitch
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx - 46, ry - 46, 0, 0, Math.PI * 2);
          ctx.fillStyle = "#4c8c40";
          ctx.fill();
          if (detailed) {
            ctx.strokeStyle = "rgba(255,255,255,0.6)";
            ctx.lineWidth = 3;
            ctx.strokeRect(cx - 125, cy - 70, 250, 140);
            ctx.beginPath();
            ctx.moveTo(cx, cy - 70);
            ctx.lineTo(cx, cy + 70);
            ctx.stroke();
          }
        } else {
          // Lush Green Park
          ctx.fillStyle = PALETTE.parkGrass;
          ctx.fillRect(pk.x, pk.y, pk.w, pk.h);
          ctx.fillStyle = PALETTE.parkLawn;
          ctx.fillRect(pk.x + 22, pk.y + 22, pk.w - 44, pk.h - 44);
          if (detailed) {
            ctx.strokeStyle = PALETTE.parkPath;
            ctx.lineWidth = 16;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(pk.x + 26, pk.y + pk.h * 0.5);
            ctx.lineTo(pk.x + pk.w - 26, pk.y + pk.h * 0.5);
            ctx.moveTo(pk.x + pk.w * 0.5, pk.y + 26);
            ctx.lineTo(pk.x + pk.w * 0.5, pk.y + pk.h - 26);
            ctx.stroke();
          }
        }

        if (pk.pond) {
          ctx.beginPath();
          ctx.ellipse(pk.pond.cx, pk.pond.cy, pk.pond.rx, pk.pond.ry, 0, 0, Math.PI * 2);
          ctx.fillStyle = "#2878a3";
          ctx.fill();
          ctx.lineWidth = 6;
          ctx.strokeStyle = "#b8ab92";
          ctx.stroke();
        }
        if (pk.fountain) {
          const f = pk.fountain;
          ctx.beginPath();
          ctx.arc(f.cx, f.cy, f.r, 0, Math.PI * 2);
          ctx.fillStyle = "#d9d2c5";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(f.cx, f.cy, f.r * 0.78, 0, Math.PI * 2);
          ctx.fillStyle = "#3ca4cc";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(f.cx, f.cy, f.r * 0.25, 0, Math.PI * 2);
          ctx.fillStyle = "#e6f6fc";
          ctx.fill();
        }
      }
    }

    function drawParkingLots(ctx, lots, detailed) {
      for (const lot of lots) {
        ctx.fillStyle = PALETTE.parkingLot;
        ctx.fillRect(lot.x, lot.y, lot.w, lot.h);
        ctx.strokeStyle = "#8a8f99";
        ctx.lineWidth = 4;
        ctx.strokeRect(lot.x, lot.y, lot.w, lot.h);
        if (!detailed) continue;

        ctx.strokeStyle = PALETTE.parkingLine;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const stallStep = 34;
        if (lot.dir === "h") {
          for (let x = lot.x + 24; x <= lot.x + lot.w - 24; x += stallStep) {
            ctx.moveTo(x, lot.y + 8);
            ctx.lineTo(x, lot.y + 44);
            ctx.moveTo(x, lot.y + lot.h - 8);
            ctx.lineTo(x, lot.y + lot.h - 44);
          }
          if (lot.rows >= 2) {
            const mid = lot.y + lot.h * 0.5;
            ctx.moveTo(lot.x + 28, mid);
            ctx.lineTo(lot.x + lot.w - 28, mid);
            for (let x = lot.x + 30; x <= lot.x + lot.w - 30; x += stallStep) {
              ctx.moveTo(x, mid - 34);
              ctx.lineTo(x, mid + 34);
            }
          }
        } else {
          for (let y = lot.y + 24; y <= lot.y + lot.h - 24; y += stallStep) {
            ctx.moveTo(lot.x + 8, y);
            ctx.lineTo(lot.x + 44, y);
            ctx.moveTo(lot.x + lot.w - 8, y);
            ctx.lineTo(lot.x + lot.w - 44, y);
          }
        }
        ctx.stroke();
      }
    }

    function drawRoadEdgesPass(ctx, edges, roundabouts, culdesacs, detailed) {
      // Split non-bridge edges vs bridge edges so bridges draw crisp over water/highways
      const normalEdges = [];
      const bridgeEdges = [];
      for (let i = 0; i < edges.length; i++) {
        if (edges[i].bridge) bridgeEdges.push(edges[i]);
        else normalEdges.push(edges[i]);
      }

      drawEdgeGroup(ctx, normalEdges, roundabouts, culdesacs, detailed, false);
      drawEdgeGroup(ctx, bridgeEdges, [], [], detailed, true);
    }

    function drawEdgeGroup(ctx, edges, roundabouts, culdesacs, detailed, isBridge) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Bridge water drop shadows
      if (isBridge) {
        for (const e of edges) {
          tracePolyline(ctx, e.points);
          ctx.lineWidth = e.width + 26;
          ctx.strokeStyle = "rgba(10, 18, 28, 0.35)";
          ctx.stroke();
        }
      }

      // Pass 1: Shoulders / Curbs / Bridge Parapets
      for (const e of edges) {
        const spec = ROAD_TIERS[e.tier] || ROAD_TIERS.secondary;
        tracePolyline(ctx, e.points);
        ctx.lineWidth = e.width + (spec.shoulder || 6) * 2;
        ctx.strokeStyle = isBridge ? PALETTE.bridgeRail : spec.shoulder ? spec.shoulderColor : spec.curbColor;
        ctx.stroke();
      }
      for (const rb of roundabouts) {
        ctx.beginPath();
        ctx.arc(rb.x, rb.y, rb.outerRadius + 6, 0, Math.PI * 2);
        ctx.fillStyle = "#a7a49a";
        ctx.fill();
      }
      for (const cds of culdesacs) {
        ctx.beginPath();
        ctx.arc(cds.x, cds.y, (cds.meta.radius || 74) + 6, 0, Math.PI * 2);
        ctx.fillStyle = "#b4b0a4";
        ctx.fill();
      }

      // Pass 2: Asphalt Bed
      for (const e of edges) {
        const spec = ROAD_TIERS[e.tier] || ROAD_TIERS.secondary;
        tracePolyline(ctx, e.points);
        ctx.lineWidth = e.width;
        ctx.strokeStyle = isBridge ? PALETTE.bridgeDeck : spec.asphalt;
        ctx.stroke();
      }
      for (const rb of roundabouts) {
        ctx.beginPath();
        ctx.arc(rb.x, rb.y, rb.outerRadius, 0, Math.PI * 2);
        ctx.fillStyle = "#363b45";
        ctx.fill();
      }
      for (const cds of culdesacs) {
        ctx.beginPath();
        ctx.arc(cds.x, cds.y, cds.meta.radius || 74, 0, Math.PI * 2);
        ctx.fillStyle = ROAD_TIERS.residential.asphalt;
        ctx.fill();
      }

      // Pass 3: Lane markings, medians & crosswalks
      for (const e of edges) {
        const spec = ROAD_TIERS[e.tier] || ROAD_TIERS.secondary;
        if (e.tier === "highway") {
          // Concrete median barrier
          tracePolyline(ctx, e.points);
          ctx.lineWidth = spec.median;
          ctx.strokeStyle = "#8a929e";
          ctx.stroke();

          // Yellow inner edge stripes
          tracePolyline(ctx, e.points);
          ctx.lineWidth = spec.median + 6;
          ctx.strokeStyle = spec.lineColor;
          ctx.globalCompositeOperation = "source-over";
          // Redraw thin concrete median inside yellow border
          ctx.stroke();
          ctx.lineWidth = spec.median - 4;
          ctx.strokeStyle = "#8f98a6";
          ctx.stroke();

          if (detailed) {
            // Outer white edge lines & dashed lane dividers
            ctx.save();
            ctx.setLineDash([28, 24]);
            ctx.lineWidth = 3;
            ctx.strokeStyle = spec.laneDashColor;
            // Approximate lane dividers visually
            tracePolyline(ctx, e.points);
            ctx.lineWidth = e.width * 0.56;
            ctx.strokeStyle = "rgba(229, 233, 240, 0.36)";
            ctx.stroke();
            tracePolyline(ctx, e.points);
            ctx.lineWidth = e.width * 0.56 - 6;
            ctx.strokeStyle = isBridge ? PALETTE.bridgeDeck : spec.asphalt;
            ctx.stroke();
            ctx.restore();
            // Re-stamp median over the mask
            tracePolyline(ctx, e.points);
            ctx.lineWidth = spec.median + 4;
            ctx.strokeStyle = spec.lineColor;
            ctx.stroke();
            ctx.lineWidth = spec.median - 4;
            ctx.strokeStyle = "#8f98a6";
            ctx.stroke();
          }
        } else if (e.tier === "avenue") {
          tracePolyline(ctx, e.points);
          ctx.lineWidth = 6;
          ctx.strokeStyle = spec.lineColor;
          ctx.stroke();
          if (detailed) {
            ctx.save();
            ctx.setLineDash([22, 22]);
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = "rgba(232,236,242,0.5)";
            tracePolyline(ctx, e.points);
            ctx.stroke();
            ctx.restore();
          }
        } else if (detailed) {
          ctx.save();
          ctx.setLineDash([18, 20]);
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = spec.lineColor;
          tracePolyline(ctx, e.points);
          ctx.stroke();
          ctx.restore();
        }

        // Suspension bridge towers & cables
        if (e.suspension && e.points.length >= 2) {
          const pA = e.points[0];
          const pB = e.points[e.points.length - 1];
          const mx1 = pA.x + (pB.x - pA.x) * 0.28;
          const my1 = pA.y + (pB.y - pA.y) * 0.28;
          const mx2 = pA.x + (pB.x - pA.x) * 0.72;
          const my2 = pA.y + (pB.y - pA.y) * 0.72;

          // Main suspension cables
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y - 78);
          ctx.lineTo(mx1, my1 - 84);
          ctx.lineTo(mx2, my2 - 84);
          ctx.lineTo(pB.x, pB.y - 78);
          ctx.moveTo(pA.x, pA.y + 78);
          ctx.lineTo(mx1, my1 + 84);
          ctx.lineTo(mx2, my2 + 84);
          ctx.lineTo(pB.x, pB.y + 78);
          ctx.stroke();

          // Bridge pylons
          for (const [tx, ty] of [
            [mx1, my1],
            [mx2, my2],
          ]) {
            ctx.fillStyle = "#d94e34";
            ctx.fillRect(tx - 18, ty - 115, 36, 230);
            ctx.strokeStyle = "#f8fafc";
            ctx.lineWidth = 3;
            ctx.strokeRect(tx - 18, ty - 115, 36, 230);
          }
        }
      }

      // Roundabout landscaped inner islands & dashed ring lines
      for (const rb of roundabouts) {
        if (detailed) {
          ctx.save();
          ctx.setLineDash([18, 16]);
          ctx.strokeStyle = "#e8ecf2";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(rb.x, rb.y, rb.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(rb.x, rb.y, rb.innerRadius, 0, Math.PI * 2);
        ctx.fillStyle = "#5b9248";
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = "#c2bcb0";
        ctx.stroke();

        // Center monument / plaza ring
        ctx.beginPath();
        ctx.arc(rb.x, rb.y, Math.max(18, rb.innerRadius * 0.35), 0, Math.PI * 2);
        ctx.fillStyle = "#d5cec0";
        ctx.fill();
      }

      // Cul-de-sac green center island or curb dot
      for (const cds of culdesacs) {
        ctx.beginPath();
        ctx.arc(cds.x, cds.y, 20, 0, Math.PI * 2);
        ctx.fillStyle = "#62944c";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#b8b4aa";
        ctx.stroke();
      }

      ctx.restore();
    }

    function drawRailways(ctx, railways, detailed) {
      ctx.save();
      ctx.lineCap = "butt";
      for (const rail of railways) {
        // Ballast bed
        tracePolyline(ctx, rail.points);
        ctx.lineWidth = 34;
        ctx.strokeStyle = PALETTE.railBallast;
        ctx.stroke();

        if (detailed) {
          // Wooden ties
          ctx.save();
          ctx.setLineDash([7, 15]);
          tracePolyline(ctx, rail.points);
          ctx.lineWidth = 24;
          ctx.strokeStyle = PALETTE.railTie;
          ctx.stroke();
          ctx.restore();
        }

        // Twin steel rails (center dark mask + wider steel stroke)
        tracePolyline(ctx, rail.points);
        ctx.lineWidth = 14;
        ctx.strokeStyle = PALETTE.railSteel;
        ctx.stroke();
        tracePolyline(ctx, rail.points);
        ctx.lineWidth = 8;
        ctx.strokeStyle = PALETTE.railBallast;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBuildingsSimple(ctx, buildings) {
      for (const b of buildings) {
        ctx.fillStyle = "rgba(15, 20, 28, 0.32)";
        ctx.fillRect(b.x + 8, b.y + 10, b.w, b.h);
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 3;
        ctx.strokeRect(b.x, b.y, b.w, b.h);
      }
    }

    function drawBuildingsDetailed(ctx, buildings) {
      for (const b of buildings) {
        const sh = Math.min(28, 6 + (b.floors || 2) * 1.15);
        // Drop shadow
        ctx.fillStyle = "rgba(12, 16, 24, 0.36)";
        if (b.shape === "tank" || b.shape === "lighthouse" || b.shape === "observatory") {
          ctx.beginPath();
          ctx.arc(b.x + b.w * 0.5 + sh * 0.8, b.y + b.h * 0.5 + sh, b.w * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(b.x + sh * 0.75, b.y + sh, b.w, b.h);
        }

        // Backyard pool for lucky residential homes
        if (b.pool) {
          ctx.fillStyle = "#3aa6d6";
          ctx.fillRect(b.x + b.w + 8, b.y + 10, 28, 44);
          ctx.strokeStyle = "#d9d4c7";
          ctx.lineWidth = 2;
          ctx.strokeRect(b.x + b.w + 8, b.y + 10, 28, 44);
        }

        // Shape-specific architectural roof
        ctx.save();
        switch (b.shape) {
          case "stepped": {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h);
            ctx.strokeStyle = "rgba(0,0,0,0.45)";
            ctx.lineWidth = 3;
            ctx.strokeRect(b.x, b.y, b.w, b.h);

            const p1 = Math.min(b.w, b.h) * 0.16;
            ctx.fillStyle = b.trimColor;
            ctx.fillRect(b.x + p1, b.y + p1, b.w - p1 * 2, b.h - p1 * 2);
            ctx.strokeRect(b.x + p1, b.y + p1, b.w - p1 * 2, b.h - p1 * 2);

            const p2 = Math.min(b.w, b.h) * 0.3;
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x + p2, b.y + p2, b.w - p2 * 2, b.h - p2 * 2);
            break;
          }
          case "L": {
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x + b.w, b.y);
            ctx.lineTo(b.x + b.w, b.y + b.h * 0.48);
            ctx.lineTo(b.x + b.w * 0.48, b.y + b.h * 0.48);
            ctx.lineTo(b.x + b.w * 0.48, b.y + b.h);
            ctx.lineTo(b.x, b.y + b.h);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = "rgba(0,0,0,0.45)";
            ctx.lineWidth = 3;
            ctx.stroke();
            break;
          }
          case "U": {
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x + b.w, b.y);
            ctx.lineTo(b.x + b.w, b.y + b.h);
            ctx.lineTo(b.x + b.w * 0.72, b.y + b.h);
            ctx.lineTo(b.x + b.w * 0.72, b.y + b.h * 0.38);
            ctx.lineTo(b.x + b.w * 0.28, b.y + b.h * 0.38);
            ctx.lineTo(b.x + b.w * 0.28, b.y + b.h);
            ctx.lineTo(b.x, b.y + b.h);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = "rgba(0,0,0,0.45)";
            ctx.lineWidth = 3;
            ctx.stroke();
            break;
          }
          case "T": {
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x + b.w, b.y);
            ctx.lineTo(b.x + b.w, b.y + b.h * 0.4);
            ctx.lineTo(b.x + b.w * 0.68, b.y + b.h * 0.4);
            ctx.lineTo(b.x + b.w * 0.68, b.y + b.h);
            ctx.lineTo(b.x + b.w * 0.32, b.y + b.h);
            ctx.lineTo(b.x + b.w * 0.32, b.y + b.h * 0.4);
            ctx.lineTo(b.x, b.y + b.h * 0.4);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = "rgba(0,0,0,0.45)";
            ctx.lineWidth = 3;
            ctx.stroke();
            break;
          }
          case "H": {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w * 0.28, b.h);
            ctx.fillRect(b.x + b.w * 0.72, b.y, b.w * 0.28, b.h);
            ctx.fillRect(b.x + b.w * 0.25, b.y + b.h * 0.34, b.w * 0.5, b.h * 0.32);
            ctx.strokeStyle = "rgba(0,0,0,0.45)";
            ctx.lineWidth = 3;
            ctx.strokeRect(b.x, b.y, b.w * 0.28, b.h);
            ctx.strokeRect(b.x + b.w * 0.72, b.y, b.w * 0.28, b.h);
            break;
          }
          case "gable": {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h);
            // Sunlit top/left facet
            ctx.fillStyle = b.trimColor;
            ctx.fillRect(b.x, b.y, b.w, b.h * 0.5);
            // Ridge line
            ctx.strokeStyle = "rgba(0,0,0,0.4)";
            ctx.lineWidth = 2.5;
            ctx.strokeRect(b.x, b.y, b.w, b.h);
            ctx.beginPath();
            ctx.moveTo(b.x, b.y + b.h * 0.5);
            ctx.lineTo(b.x + b.w, b.y + b.h * 0.5);
            ctx.stroke();
            break;
          }
          case "sawtooth":
          case "warehouse": {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h);
            ctx.strokeStyle = "rgba(0,0,0,0.45)";
            ctx.lineWidth = 3;
            ctx.strokeRect(b.x, b.y, b.w, b.h);
            ctx.fillStyle = b.trimColor;
            const ribs = b.shape === "sawtooth" ? 5 : 7;
            const step = b.w / ribs;
            for (let i = 0; i < ribs; i++) {
              ctx.fillRect(b.x + i * step + 6, b.y + 8, step * 0.36, b.h - 16);
            }
            if (b.smokestacks) {
              for (const sx of [b.x + b.w * 0.22, b.x + b.w * 0.78]) {
                ctx.beginPath();
                ctx.arc(sx, b.y + b.h * 0.28, 28, 0, Math.PI * 2);
                ctx.fillStyle = "#3f434a";
                ctx.fill();
                ctx.beginPath();
                ctx.arc(sx, b.y + b.h * 0.28, 14, 0, Math.PI * 2);
                ctx.fillStyle = "#181a1f";
                ctx.fill();
              }
            }
            break;
          }
          case "hangar": {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h);
            ctx.fillStyle = b.trimColor;
            ctx.fillRect(b.x + b.w * 0.12, b.y, b.w * 0.76, b.h);
            ctx.strokeStyle = "rgba(0,0,0,0.4)";
            ctx.lineWidth = 3;
            for (let y = b.y + 24; y < b.y + b.h; y += 36) {
              ctx.beginPath();
              ctx.moveTo(b.x, y);
              ctx.lineTo(b.x + b.w, y);
              ctx.stroke();
            }
            ctx.strokeRect(b.x, b.y, b.w, b.h);
            break;
          }
          case "terminal": {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h * 0.68);
            ctx.fillStyle = b.trimColor;
            ctx.fillRect(b.x + 28, b.y + 18, b.w - 56, b.h * 0.4);
            // Boarding jetways extending south onto apron
            ctx.fillStyle = "#94a3b8";
            for (let gx = b.x + 120; gx <= b.x + b.w - 120; gx += 220) {
              ctx.fillRect(gx - 18, b.y + b.h * 0.68, 36, b.h * 0.55);
              ctx.fillRect(gx - 34, b.y + b.h * 1.12, 68, 22);
            }
            ctx.strokeStyle = "rgba(0,0,0,0.45)";
            ctx.lineWidth = 3;
            ctx.strokeRect(b.x, b.y, b.w, b.h * 0.68);
            break;
          }
          case "dome":
          case "observatory": {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h);
            ctx.strokeStyle = "rgba(0,0,0,0.4)";
            ctx.lineWidth = 3;
            ctx.strokeRect(b.x, b.y, b.w, b.h);
            const r = Math.min(b.w, b.h) * 0.36;
            const cx = b.x + b.w * 0.5;
            const cy = b.y + b.h * 0.5;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = b.trimColor;
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            break;
          }
          case "tank": {
            const cx = b.x + b.w * 0.5;
            const cy = b.y + b.h * 0.5;
            const r = b.w * 0.48;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = b.color;
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = b.trimColor;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx - r * 0.2, cy - r * 0.2, r * 0.25, 0, Math.PI * 2);
            ctx.fillStyle = "#e8edf2";
            ctx.fill();
            break;
          }
          case "lighthouse": {
            const cx = b.x + b.w * 0.5;
            const cy = b.y + b.h * 0.5;
            // Warm beacon halo
            ctx.beginPath();
            ctx.arc(cx, cy, b.w * 0.85, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(255, 224, 102, 0.28)";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(cx, cy, b.w * 0.44, 0, Math.PI * 2);
            ctx.fillStyle = b.color;
            ctx.fill();
            ctx.lineWidth = 5;
            ctx.strokeStyle = b.trimColor;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, b.w * 0.18, 0, Math.PI * 2);
            ctx.fillStyle = "#ffe066";
            ctx.fill();
            break;
          }
          default: {
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h);
            ctx.fillStyle = b.trimColor;
            ctx.fillRect(b.x + 8, b.y + 8, b.w - 16, 12);
            ctx.strokeStyle = "rgba(0,0,0,0.45)";
            ctx.lineWidth = 3;
            ctx.strokeRect(b.x, b.y, b.w, b.h);
          }
        }

        // Helipad or HVAC rooftop details + Building Entrances & Windows
        if (b.helipad) {
          const cx = b.x + b.w * 0.5;
          const cy = b.y + b.h * 0.5;
          const hr = Math.min(b.w, b.h) * 0.18;
          ctx.beginPath();
          ctx.arc(cx, cy, hr, 0, Math.PI * 2);
          ctx.fillStyle = "#2b323d";
          ctx.fill();
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = "#facc15";
          ctx.font = `800 ${Math.round(hr * 1.1)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("H", cx, cy + 1);
        } else if (b.hvac && b.w > 110 && b.h > 110) {
          ctx.fillStyle = "rgba(210, 218, 226, 0.45)";
          ctx.fillRect(b.x + 18, b.y + 22, 22, 18);
          ctx.fillRect(b.x + 48, b.y + 22, 18, 18);
        }

        // Building entrance canopy & perimeter window slits (for urban/commercial/residential buildings)
        if (b.shape !== "tank" && b.shape !== "lighthouse" && b.shape !== "observatory") {
          // Subtle perimeter facade window bands along south edge
          if (b.w >= 70 && b.h >= 60) {
            ctx.fillStyle = "rgba(186, 230, 253, 0.35)";
            const winW = Math.min(10, b.w * 0.09);
            for (let wx = b.x + 14; wx < b.x + b.w - 18; wx += winW + 8) {
              ctx.fillRect(wx, b.y + b.h - 5, winW, 4);
              ctx.fillRect(wx, b.y + 1, winW, 4);
            }
          }
          // Street-facing entrance awning / mat on south or west edge
          const doorW = Math.min(26, Math.max(14, b.w * 0.2));
          const doorX = b.x + b.w * 0.5 - doorW * 0.5;
          ctx.fillStyle = "#242933";
          ctx.fillRect(doorX, b.y + b.h - 2, doorW, 6);
          ctx.fillStyle = b.district === "commercial" ? "#f59e0b" : b.trimColor;
          ctx.fillRect(doorX - 3, b.y + b.h + 1, doorW + 6, 6);
        }
        ctx.restore();
      }
    }

    function drawContainersSimple(ctx, containers) {
      for (const c of containers) {
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x, c.y, c.w, c.h);
      }
    }

    function drawContainersDetailed(ctx, containers, cranes) {
      for (const c of containers) {
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.fillRect(c.x + 4, c.y + 5, c.w, c.h);
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x, c.y, c.w, c.h);
        ctx.strokeStyle = "rgba(0,0,0,0.45)";
        ctx.lineWidth = 2;
        ctx.strokeRect(c.x, c.y, c.w, c.h);
      }
      for (const cr of cranes) {
        const boomX = cr.boomSide === "west" ? cr.x - 105 : cr.x;
        const boomW = cr.w + 105;
        ctx.fillStyle = "rgba(0,0,0,0.32)";
        ctx.fillRect(boomX + 10, cr.y + 12, boomW, 18);
        ctx.fillStyle = cr.color;
        ctx.fillRect(cr.x, cr.y, cr.w, cr.h);
        ctx.fillRect(boomX, cr.y + cr.h * 0.35, boomW, 18);
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 3;
        ctx.strokeRect(cr.x, cr.y, cr.w, cr.h);
      }
    }

    function drawTreesSimple(ctx, trees) {
      ctx.fillStyle = PALETTE.treeMid;
      for (const t of trees) {
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawTreesDetailed(ctx, trees) {
      for (const t of trees) {
        // Soft ground shadow
        ctx.beginPath();
        ctx.arc(t.x + 5, t.y + 7, t.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(12, 24, 14, 0.25)";
        ctx.fill();

        if (t.kind === "palm") {
          ctx.save();
          ctx.translate(t.x, t.y);
          ctx.fillStyle = PALETTE.treePalm;
          for (let a = 0; a < 6; a++) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath();
            ctx.ellipse(t.r * 0.48, 0, t.r * 0.55, t.r * 0.22, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(0, 0, t.r * 0.26, 0, Math.PI * 2);
          ctx.fillStyle = "#6ea858";
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
          ctx.fillStyle = t.kind === "pine" ? PALETTE.treeDark : PALETTE.treeMid;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(t.x - t.r * 0.22, t.y - t.r * 0.22, t.r * 0.62, 0, Math.PI * 2);
          ctx.fillStyle = t.kind === "pine" ? PALETTE.treeMid : PALETTE.treeLight;
          ctx.fill();
        }
      }
    }

    /**
     * Renders a single 512x512 chunk onto an offscreen canvas with exact world clipping.
     */
    function rasterizeChunk(chunk) {
      const S = world.chunks.size;
      const canvas = document.createElement("canvas");
      canvas.width = S;
      canvas.height = S;
      const ctx = canvas.getContext("2d");

      ctx.save();
      ctx.translate(-chunk.x, -chunk.y);

      drawOceanBackground(ctx, world.config.width, world.config.height);
      drawLandAndDistricts(ctx, true);
      drawBeachesAndFarms(ctx, world.terrain.beaches, chunk.farmFields, true);
      drawHills(ctx, chunk.hills, true);
      drawRiverAndLake(ctx);
      if (chunk.hasAirport) {
        drawAirport(ctx, world.zones.airport, true);
      }
      drawSidewalks(ctx, chunk.sidewalks, true);
      drawParks(ctx, chunk.parks, true);
      drawParkingLots(ctx, chunk.parkingLots, true);
      drawRoadEdgesPass(ctx, chunk.edges, chunk.roundabouts, chunk.culdesacs, true);
      drawCrosswalksInChunk(ctx, chunk);
      drawWaterfrontBollardsInChunk(ctx, chunk);
      drawRailways(ctx, chunk.railways, true);

      // Tunnel mountain overburden if overlapping Pinecrest Ridge
      if (chunk.hills.some((h) => h.id === "pinecrest_ridge")) {
        drawTunnelOverburden(ctx, false);
      }

      drawBuildingsDetailed(ctx, chunk.buildings);
      drawContainersDetailed(ctx, chunk.containers, chunk.cranes);
      drawTreesDetailed(ctx, chunk.trees);

      ctx.restore();
      return canvas;
    }

    function getOrQueueChunk(chunk, budgetObj) {
      const hit = chunkCache.get(chunk.key);
      if (hit) {
        hit.lastUsed = frameTick;
        return hit.canvas;
      }
      if (budgetObj.remaining <= 0) {
        budgetObj.pendingMore = true;
        return null;
      }
      budgetObj.remaining--;
      const canvas = rasterizeChunk(chunk);
      chunkCache.set(chunk.key, { canvas, lastUsed: frameTick });

      // Evict LRU if over mobile memory cap
      if (chunkCache.size > maxCacheChunks) {
        let oldestKey = null;
        let oldestTick = Infinity;
        for (const [k, entry] of chunkCache.entries()) {
          if (entry.lastUsed < oldestTick) {
            oldestTick = entry.lastUsed;
            oldestKey = k;
          }
        }
        if (oldestKey) chunkCache.delete(oldestKey);
      }
      return canvas;
    }

    function drawCrosswalksInChunk(ctx, chunk) {
      // Draw zebra crosswalks at urban intersections within or near this chunk
      const pad = 120;
      const minX = chunk.x - pad;
      const minY = chunk.y - pad;
      const maxX = chunk.x + chunk.w + pad;
      const maxY = chunk.y + chunk.h + pad;

      ctx.save();
      ctx.fillStyle = "rgba(241, 245, 249, 0.72)";
      for (const node of world.roads.nodes.values()) {
        if (node.type !== "intersection") continue;
        if (node.x < minX || node.x > maxX || node.y < minY || node.y > maxY) continue;
        // Only urban districts (Downtown, Commercial, Residential)
        if (node.y < 3200 || node.x < 1000 || node.x > 10200 || (node.y > 7400 && node.x > 5500)) {
          continue;
        }
        const off = 58;
        for (let i = -2; i <= 2; i++) {
          ctx.fillRect(node.x + i * 13 - 4, node.y - off - 12, 8, 16);
          ctx.fillRect(node.x + i * 13 - 4, node.y + off - 4, 8, 16);
          ctx.fillRect(node.x - off - 12, node.y + i * 13 - 4, 16, 8);
          ctx.fillRect(node.x + off - 4, node.y + i * 13 - 4, 16, 8);
        }
      }
      ctx.restore();
    }

    function drawWaterfrontBollardsInChunk(ctx, chunk) {
      if (chunk.y + chunk.h < 9200) return;
      ctx.save();
      // Sunset Boardwalk wooden planks & pilings
      if (chunk.x <= 2800 && chunk.x + chunk.w >= 2500) {
        ctx.strokeStyle = "rgba(74, 52, 32, 0.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let y = 9710; y <= 10400; y += 16) {
          ctx.moveTo(2565, y);
          ctx.lineTo(2735, y);
        }
        ctx.stroke();
        ctx.fillStyle = "#5c4028";
        for (let y = 9720; y <= 10400; y += 60) {
          ctx.beginPath();
          ctx.arc(2568, y, 5, 0, Math.PI * 2);
          ctx.arc(2732, y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Harbour Pier mooring bollards
      if (chunk.x + chunk.w >= 11180) {
        ctx.fillStyle = "#eab308";
        const pierXs = [11234, 12106, 12674, 13626, 14194, 15086];
        for (const px of pierXs) {
          if (px < chunk.x - 20 || px > chunk.x + chunk.w + 20) continue;
          for (let y = 9460; y <= 10980; y += 140) {
            ctx.beginPath();
            ctx.arc(px, y, 5.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    /**
     * Main viewport render entry point.
     * camera = { x, y, zoom } where (x, y) is world coordinate at screen center.
     */
    function render(ctx, width, height, camera, uiFlags, onDrawEntities) {
      frameTick++;
      const flags = uiFlags || {};
      const zoom = camera.zoom;

      // Clear viewport
      ctx.fillStyle = "#0e2236";
      ctx.fillRect(0, 0, width, height);

      // Compute visible world rectangle
      const halfW = width / (2 * zoom);
      const halfH = height / (2 * zoom);
      const viewMinX = camera.x - halfW;
      const viewMinY = camera.y - halfH;
      const viewMaxX = camera.x + halfW;
      const viewMaxY = camera.y + halfH;

      ctx.save();
      ctx.translate(width * 0.5, height * 0.5);
      ctx.scale(zoom, zoom);
      ctx.translate(-camera.x, -camera.y);

      // Always draw Overview Canvas first (instant full-world view & fallback for uncached chunks)
      ctx.drawImage(overviewCanvas, 0, 0, world.config.width, world.config.height);

      let pendingChunks = false;
      let visibleChunkCount = 0;

      // High-detail chunk layer when zoomed in
      if (zoom >= 0.22) {
        const S = world.chunks.size;
        const cx0 = Math.max(0, Math.floor(viewMinX / S));
        const cy0 = Math.max(0, Math.floor(viewMinY / S));
        const cx1 = Math.min(world.chunks.cols - 1, Math.floor(viewMaxX / S));
        const cy1 = Math.min(world.chunks.rows - 1, Math.floor(viewMaxY / S));

        const budget = { remaining: 6, pendingMore: false };
        for (let cy = cy0; cy <= cy1; cy++) {
          for (let cx = cx0; cx <= cx1; cx++) {
            visibleChunkCount++;
            const chunk = world.chunks.getChunk(cx, cy);
            const tile = getOrQueueChunk(chunk, budget);
            if (tile) {
              // Slight 0.5px overlap prevents subpixel seams on fractional zoom
              ctx.drawImage(tile, chunk.x, chunk.y, S + 0.5 / zoom, S + 0.5 / zoom);
            }
          }
        }
        pendingChunks = budget.pendingMore;
      }

      // Optional Developer Chunk Grid overlay
      if (flags.showChunks) {
        drawChunkGridOverlay(ctx, viewMinX, viewMinY, viewMaxX, viewMaxY, zoom);
      }

      // Optional District Boundaries overlay
      if (flags.showBoundaries) {
        drawDistrictBoundaries(ctx, zoom);
      }

      // Render dynamic world entities (e.g., player character in Phase 2)
      if (typeof onDrawEntities === "function") {
        onDrawEntities(ctx, {
          minX: viewMinX,
          minY: viewMinY,
          maxX: viewMaxX,
          maxY: viewMaxY,
          zoom,
        });
      }

      ctx.restore();

      // Screen-space crisp labels (Districts, Landmarks, Highway Shields)
      if (flags.showLabels !== false) {
        drawScreenSpaceLabels(ctx, width, height, camera, flags);
      }

      return {
        pendingChunks,
        visibleChunkCount,
        cachedChunks: chunkCache.size,
      };
    }

    function drawChunkGridOverlay(ctx, minX, minY, maxX, maxY, zoom) {
      const S = world.chunks.size;
      const cx0 = Math.max(0, Math.floor(minX / S));
      const cy0 = Math.max(0, Math.floor(minY / S));
      const cx1 = Math.min(world.chunks.cols, Math.ceil(maxX / S));
      const cy1 = Math.min(world.chunks.rows, Math.ceil(maxY / S));

      ctx.save();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      for (let cx = cx0; cx <= cx1; cx++) {
        ctx.moveTo(cx * S, cy0 * S);
        ctx.lineTo(cx * S, cy1 * S);
      }
      for (let cy = cy0; cy <= cy1; cy++) {
        ctx.moveTo(cx0 * S, cy * S);
        ctx.lineTo(cx1 * S, cy * S);
      }
      ctx.stroke();

      if (zoom >= 0.18) {
        ctx.fillStyle = "rgba(186, 230, 253, 0.72)";
        ctx.font = `600 ${Math.round(11 / zoom)}px monospace`;
        for (let cy = cy0; cy < cy1; cy++) {
          for (let cx = cx0; cx < cx1; cx++) {
            ctx.fillText(`${cx},${cy}`, cx * S + 14 / zoom, cy * S + 22 / zoom);
          }
        }
      }
      ctx.restore();
    }

    function drawDistrictBoundaries(ctx, zoom) {
      ctx.save();
      ctx.lineWidth = 3 / zoom;
      ctx.setLineDash([12 / zoom, 8 / zoom]);
      for (const d of world.districts.list) {
        tracePolygon(ctx, d.polygon);
        ctx.strokeStyle = d.color;
        ctx.stroke();
      }
      ctx.restore();
    }

    function worldToScreen(wx, wy, width, height, camera) {
      return {
        x: (wx - camera.x) * camera.zoom + width * 0.5,
        y: (wy - camera.y) * camera.zoom + height * 0.5,
      };
    }

    function drawScreenSpaceLabels(ctx, width, height, camera, flags) {
      const zoom = camera.zoom;
      ctx.save();

      // 1. District Labels (always readable in full-world view & mid zoom)
      for (const d of world.districts.list) {
        const p = worldToScreen(d.labelPos.x, d.labelPos.y, width, height, camera);
        if (p.x < -160 || p.y < -60 || p.x > width + 160 || p.y > height + 60) continue;

        const fontSize = zoom < 0.14 ? 13 : zoom < 0.35 ? 15 : 13;
        ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
        const text = d.name.toUpperCase();
        const tw = ctx.measureText(text).width;

        const padX = 10;
        const boxW = tw + padX * 2;
        const boxH = fontSize + 10;

        ctx.fillStyle = "rgba(12, 18, 28, 0.76)";
        roundRect(ctx, p.x - boxW * 0.5, p.y - boxH * 0.5, boxW, boxH, 6);
        ctx.fill();

        ctx.strokeStyle = d.color;
        ctx.lineWidth = 1.6;
        roundRect(ctx, p.x - boxW * 0.5, p.y - boxH * 0.5, boxW, boxH, 6);
        ctx.stroke();

        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, p.x, p.y + 0.5);
      }

      // 2. Landmark Markers & Adaptive Labels
      if (flags.showLandmarks !== false) {
        const showAllText = zoom >= 0.17;
        for (const lm of world.zones.landmarks) {
          const p = worldToScreen(lm.x, lm.y, width, height, camera);
          if (p.x < -100 || p.y < -40 || p.x > width + 100 || p.y > height + 40) continue;

          // Pin circle
          ctx.beginPath();
          ctx.arc(p.x, p.y, zoom < 0.15 ? 4.5 : 5.5, 0, Math.PI * 2);
          ctx.fillStyle = "#f59e0b";
          ctx.fill();
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = "#0f172a";
          ctx.stroke();

          if (showAllText) {
            ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
            const tw = ctx.measureText(lm.name).width;
            ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
            roundRect(ctx, p.x - tw * 0.5 - 6, p.y + 9, tw + 12, 18, 4);
            ctx.fill();
            ctx.fillStyle = "#fde68a";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(lm.name, p.x, p.y + 18.5);
          }
        }
      }

      // 3. Highway Route Shields (I-1) at overview & mid zoom
      const shields = [
        { x: 3000, y: 2350, label: "I-1" },
        { x: 13200, y: 2280, label: "I-1" },
        { x: 14450, y: 4450, label: "I-1E" },
        { x: 1700, y: 6350, label: "I-1W" },
        { x: 6750, y: 7830, label: "CF" },
        { x: 5650, y: 3900, label: "CX" },
      ];
      for (const sh of shields) {
        const p = worldToScreen(sh.x, sh.y, width, height, camera);
        if (p.x < -40 || p.y < -40 || p.x > width + 40 || p.y > height + 40) continue;
        ctx.fillStyle = "#1d4ed8";
        roundRect(ctx, p.x - 14, p.y - 9, 28, 18, 4);
        ctx.fill();
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 1.4;
        roundRect(ctx, p.x - 14, p.y - 9, 28, 18, 4);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "800 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(sh.label, p.x, p.y + 0.5);
      }

      ctx.restore();
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    return {
      render,
      overviewCanvas,
    };
  }

  CC.Renderer = {
    create: createWorldRenderer,
  };
})(typeof window !== "undefined" ? window : globalThis);
