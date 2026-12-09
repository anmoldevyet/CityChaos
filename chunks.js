/**
 * CITY CHAOS - Phase 1: Spatial Chunk Partitioning
 * Organizes the 16384x12288 world into 32x24 chunks (512x512 world units each)
 * for viewport culling, mobile-friendly lazy chunk caching, and Phase 2 streaming.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { WORLD } = CC.Config;
  const { polylineBounds } = CC.MathUtil;

  function buildChunkIndex(data) {
    const size = WORLD.chunkSize;
    const cols = WORLD.cols;
    const rows = WORLD.rows;
    const chunks = new Array(cols * rows);

    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        chunks[cy * cols + cx] = {
          cx,
          cy,
          key: `${cx},${cy}`,
          x: cx * size,
          y: cy * size,
          w: size,
          h: size,
          edges: [],
          roundabouts: [],
          railways: [],
          culdesacs: [],
          sidewalks: [],
          parks: [],
          parkingLots: [],
          buildings: [],
          containers: [],
          cranes: [],
          trees: [],
          farmFields: [],
          hills: [],
          hasAirport: false,
        };
      }
    }

    function insertAABB(minX, minY, maxX, maxY, bucketName, item) {
      const cx0 = Math.max(0, Math.floor(minX / size));
      const cy0 = Math.max(0, Math.floor(minY / size));
      const cx1 = Math.min(cols - 1, Math.floor(maxX / size));
      const cy1 = Math.min(rows - 1, Math.floor(maxY / size));
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          chunks[cy * cols + cx][bucketName].push(item);
        }
      }
    }

    // Index road edges
    for (const e of data.roads.edges) {
      const b = polylineBounds(e.points, e.width * 0.7 + 40);
      insertAABB(b.minX, b.minY, b.maxX, b.maxY, "edges", e);
    }

    // Index roundabouts
    for (const rb of data.roads.roundabouts) {
      const pad = rb.outerRadius + 40;
      insertAABB(rb.x - pad, rb.y - pad, rb.x + pad, rb.y + pad, "roundabouts", rb);
    }

    // Index cul-de-sacs
    for (const node of data.roads.nodes.values()) {
      if (node.type === "culdesac") {
        const r = (node.meta.radius || 74) + 30;
        insertAABB(node.x - r, node.y - r, node.x + r, node.y + r, "culdesacs", node);
      }
    }

    // Index railways
    for (const rail of data.roads.railways) {
      const b = polylineBounds(rail.points, 50);
      insertAABB(b.minX, b.minY, b.maxX, b.maxY, "railways", rail);
    }

    // Index sidewalks, parks, parking lots
    for (const sw of data.structures.sidewalks) {
      insertAABB(sw.x - 10, sw.y - 10, sw.x + sw.w + 10, sw.y + sw.h + 10, "sidewalks", sw);
    }
    for (const pk of data.zones.parks) {
      insertAABB(pk.x - 10, pk.y - 10, pk.x + pk.w + 10, pk.y + pk.h + 10, "parks", pk);
    }
    for (const lot of data.zones.parkingLots) {
      insertAABB(lot.x - 8, lot.y - 8, lot.x + lot.w + 8, lot.y + lot.h + 8, "parkingLots", lot);
    }

    // Index buildings (pad for drop shadow)
    for (const b of data.structures.buildings) {
      const shadowPad = Math.max(24, (b.floors || 2) * 3 + 18);
      insertAABB(
        b.x - 12,
        b.y - 12,
        b.x + b.w + shadowPad,
        b.y + b.h + shadowPad,
        "buildings",
        b
      );
    }

    // Index containers, cranes, trees
    for (const c of data.structures.containers) {
      insertAABB(c.x - 8, c.y - 8, c.x + c.w + 8, c.y + c.h + 8, "containers", c);
    }
    for (const cr of data.structures.cranes) {
      insertAABB(cr.x - 120, cr.y - 20, cr.x + cr.w + 120, cr.y + cr.h + 20, "cranes", cr);
    }
    for (const t of data.structures.trees) {
      const pad = t.r + 16;
      insertAABB(t.x - pad, t.y - pad, t.x + pad, t.y + pad, "trees", t);
    }

    // Index terrain farm fields & hills
    for (const f of data.terrain.farmFields) {
      insertAABB(f.x - 10, f.y - 10, f.x + f.w + 10, f.y + f.h + 10, "farmFields", f);
    }
    for (const h of data.terrain.hills) {
      const pad = Math.max(h.rx, h.ry) + 60;
      insertAABB(h.cx - pad, h.cy - pad, h.cx + pad, h.cy + pad, "hills", h);
    }

    // Flag airport chunks
    const ap = data.zones.airport.apron;
    const ax0 = Math.max(0, Math.floor((ap.x - 200) / size));
    const ay0 = Math.max(0, Math.floor((ap.y - 200) / size));
    const ax1 = Math.min(cols - 1, Math.floor((ap.x + ap.w + 200) / size));
    const ay1 = Math.min(rows - 1, Math.floor(10900 / size));
    for (let cy = ay0; cy <= ay1; cy++) {
      for (let cx = ax0; cx <= ax1; cx++) {
        chunks[cy * cols + cx].hasAirport = true;
      }
    }

    function getChunk(cx, cy) {
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return null;
      return chunks[cy * cols + cx];
    }

    function getChunkAtWorld(x, y) {
      const cx = Math.floor(x / size);
      const cy = Math.floor(y / size);
      return getChunk(cx, cy);
    }

    return {
      size,
      cols,
      rows,
      list: chunks,
      getChunk,
      getChunkAtWorld,
    };
  }

  CC.Chunks = {
    build: buildChunkIndex,
  };
})(typeof window !== "undefined" ? window : globalThis);
