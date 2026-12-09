/**
 * CITY CHAOS - Phase 4: Compiled Road Lane & Pedestrian Navigation Graphs
 * Builds directed vehicle lanes (with right-hand offsets, intersection Bezier turns,
 * roundabout arcs, and cul-de-sac loops) and pedestrian sidewalk/crosswalk/park
 * waypoint graphs directly from the Phase 1 world geometry.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { clamp, dist, distToPolyline } = CC.MathUtil;

  const TIER_TRAFFIC_SPECS = {
    highway: {
      offsets: [44],
      speedLimit: 500,
      trim: 112,
      weight: 1.4,
    },
    avenue: {
      offsets: [27],
      speedLimit: 285,
      trim: 78,
      weight: 1.25,
    },
    ramp: {
      offsets: [19],
      speedLimit: 255,
      trim: 56,
      weight: 0.75,
    },
    secondary: {
      offsets: [22],
      speedLimit: 225,
      trim: 56,
      weight: 1.0,
    },
    residential: {
      offsets: [16],
      speedLimit: 160,
      trim: 44,
      weight: 0.72,
    },
    rural: {
      offsets: [15],
      speedLimit: 235,
      trim: 46,
      weight: 0.65,
    },
    service: {
      offsets: [16],
      speedLimit: 150,
      trim: 44,
      weight: 0.55,
    },
  };

  // Dead-end nodes whose terminal stubs pass directly into landmark buildings
  const EXCLUDED_VEHICLE_NODES = new Set(["comm_pier_end", "harb_light", "cs_obs_top"]);

  function buildRoadGraph(world, collision) {
    const W = world.config.width;
    const H = world.config.height;
    const CHUNK_SIZE = world.chunks.size;
    const cols = world.chunks.cols;
    const rows = world.chunks.rows;

    // =========================================================================
    // 1. COMPILE VEHICLE LANE GRAPH
    // =========================================================================
    const lanes = [];
    const laneById = new Map();
    const lanesOutOfNode = new Map(); // nodeId -> Lane[]
    const lanesIntoNode = new Map();  // nodeId -> Lane[]
    const roundaboutById = new Map();
    const nodeMaxHalfWidth = new Map();
    const laneGrid = Array.from({ length: cols * rows }, () => []);

    for (const rb of world.roads.roundabouts) {
      roundaboutById.set(rb.id, rb);
    }
    for (const id of world.roads.nodes.keys()) {
      lanesOutOfNode.set(id, []);
      lanesIntoNode.set(id, []);
      nodeMaxHalfWidth.set(id, 34);
    }
    for (const e of world.roads.edges) {
      const hw = e.width * 0.5;
      if (hw > (nodeMaxHalfWidth.get(e.from) || 0)) nodeMaxHalfWidth.set(e.from, hw);
      if (hw > (nodeMaxHalfWidth.get(e.to) || 0)) nodeMaxHalfWidth.set(e.to, hw);
    }

    function trimPolylineEnds(pts, startTrim, endTrim) {
      if (pts.length < 2) return pts.slice();
      // Compute cumulative lengths
      const lens = [0];
      let total = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        total += dist(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
        lens.push(total);
      }
      if (total <= 12) return pts.slice();

      let sTrim = Math.min(startTrim, total * 0.35);
      let eTrim = Math.min(endTrim, total * 0.35);
      if (total - sTrim - eTrim < 28) {
        const scale = Math.max(0, (total - 28) / Math.max(1, sTrim + eTrim));
        sTrim *= scale;
        eTrim *= scale;
      }

      const startDist = sTrim;
      const endDist = total - eTrim;

      function sampleAtDist(d) {
        for (let i = 0; i < pts.length - 1; i++) {
          if (d <= lens[i + 1] || i === pts.length - 2) {
            const segLen = Math.max(1e-6, lens[i + 1] - lens[i]);
            const t = clamp((d - lens[i]) / segLen, 0, 1);
            return {
              x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
              y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
              segIdx: i,
            };
          }
        }
        return { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y, segIdx: pts.length - 2 };
      }

      const pStart = sampleAtDist(startDist);
      const pEnd = sampleAtDist(endDist);
      const out = [{ x: pStart.x, y: pStart.y }];
      for (let i = 1; i < pts.length - 1; i++) {
        if (lens[i] > startDist + 6 && lens[i] < endDist - 6) {
          out.push({ x: pts[i].x, y: pts[i].y });
        }
      }
      out.push({ x: pEnd.x, y: pEnd.y });
      return out;
    }

    function offsetPolylineRight(pts, offset) {
      const n = pts.length;
      if (n < 2) return pts.slice();
      const out = new Array(n);

      for (let i = 0; i < n; i++) {
        let tx = 0;
        let ty = 0;
        let miterScale = 1;

        if (i === 0) {
          const dx = pts[1].x - pts[0].x;
          const dy = pts[1].y - pts[0].y;
          const len = Math.hypot(dx, dy) || 1;
          tx = dx / len;
          ty = dy / len;
        } else if (i === n - 1) {
          const dx = pts[n - 1].x - pts[n - 2].x;
          const dy = pts[n - 1].y - pts[n - 2].y;
          const len = Math.hypot(dx, dy) || 1;
          tx = dx / len;
          ty = dy / len;
        } else {
          const dx1 = pts[i].x - pts[i - 1].x;
          const dy1 = pts[i].y - pts[i - 1].y;
          const l1 = Math.hypot(dx1, dy1) || 1;
          const dx2 = pts[i + 1].x - pts[i].x;
          const dy2 = pts[i + 1].y - pts[i].y;
          const l2 = Math.hypot(dx2, dy2) || 1;
          const u1x = dx1 / l1;
          const u1y = dy1 / l1;
          const u2x = dx2 / l2;
          const u2y = dy2 / l2;
          const sx = u1x + u2x;
          const sy = u1y + u2y;
          const sLen = Math.hypot(sx, sy);
          if (sLen < 1e-4) {
            tx = u1x;
            ty = u1y;
          } else {
            tx = sx / sLen;
            ty = sy / sLen;
            const dot = clamp(u1x * tx + u1y * ty, 0.65, 1);
            miterScale = Math.min(1.4, 1 / dot);
          }
        }

        // Right-hand normal in screen coordinates (+X right, +Y down) is (-ty, tx)
        const nx = -ty;
        const ny = tx;
        out[i] = {
          x: pts[i].x + nx * offset * miterScale,
          y: pts[i].y + ny * offset * miterScale,
        };
      }
      return out;
    }

    function computeTrimForNode(nodeId, edgeTierSpec) {
      const node = world.roads.nodes.get(nodeId);
      if (!node) return edgeTierSpec.trim;
      if (node.type === "roundabout") {
        const rb = roundaboutById.get(nodeId);
        return rb ? rb.outerRadius + 14 : 180;
      }
      if (node.type === "culdesac") {
        return (node.meta.radius || 74) + 8;
      }
      if (node.type === "pier_end" || node.type === "overlook") {
        return 34;
      }
      const maxHW = nodeMaxHalfWidth.get(nodeId) || 46;
      return Math.max(40, Math.min(96, maxHW + 18));
    }

    function isLaneClearOfStatic(points) {
      if (!collision) return true;
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const b = points[i + 1];
        const segLen = dist(a.x, a.y, b.x, b.y);
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const steps = Math.max(1, Math.ceil(segLen / 95));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const px = a.x + (b.x - a.x) * t;
          const py = a.y + (b.y - a.y) * t;
          if (!collision.isVehicleAreaClear(px, py, angle, 24, 13, null)) {
            return false;
          }
        }
      }
      return true;
    }

    function nudgeLanePointsClear(pts, trimmedPts) {
      if (!collision) return pts;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const prev = pts[Math.max(0, i - 1)];
        const ang = Math.atan2(next.y - prev.y, next.x - prev.x);
        if (!collision.isVehicleAreaClear(p.x, p.y, ang, 24, 13, null)) {
          // Pull point toward road centerline (trimmedPts[i]) or slightly opposite offset
          const base = trimmedPts[i];
          if (base && collision.isVehicleAreaClear(base.x, base.y, ang, 24, 13, null)) {
            pts[i] = { x: base.x, y: base.y };
          } else {
            const nx = -Math.sin(ang);
            const ny = Math.cos(ang);
            for (const shift of [-16, -28, 16, -40]) {
              if (collision.isVehicleAreaClear(p.x + nx * shift, p.y + ny * shift, ang, 24, 13, null)) {
                pts[i] = { x: p.x + nx * shift, y: p.y + ny * shift };
                break;
              }
            }
          }
        }
      }
      return pts;
    }

    function buildPolylineMetrics(pts) {
      const cumLen = [0];
      let totalLen = 0;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
        if (i > 0) {
          totalLen += dist(pts[i - 1].x, pts[i - 1].y, p.x, p.y);
          cumLen.push(totalLen);
        }
      }
      return {
        cumLen,
        totalLen,
        bounds: { minX, minY, maxX, maxY },
      };
    }

    let laneCounter = 0;
    for (const edge of world.roads.edges) {
      if (EXCLUDED_VEHICLE_NODES.has(edge.from) || EXCLUDED_VEHICLE_NODES.has(edge.to)) {
        continue;
      }
      const tierSpec = TIER_TRAFFIC_SPECS[edge.tier] || TIER_TRAFFIC_SPECS.secondary;

      for (const dir of [1, -1]) {
        const startId = dir === 1 ? edge.from : edge.to;
        const endId = dir === 1 ? edge.to : edge.from;
        const rawPts = dir === 1 ? edge.points : edge.points.slice().reverse();

        const startTrim = computeTrimForNode(startId, tierSpec);
        const endTrim = computeTrimForNode(endId, tierSpec);
        const trimmed = trimPolylineEnds(rawPts, startTrim, endTrim);

        // Determine valid lane offsets (fall back to single inner lane if outer clips containers)
        let offsets = tierSpec.offsets;
        if (offsets.length > 1) {
          const outerPts = offsetPolylineRight(trimmed, offsets[offsets.length - 1]);
          if (!isLaneClearOfStatic(outerPts)) {
            offsets = [24];
          }
        }

        const siblingIds = [];
        const createdLanes = [];

        for (let laneIdx = 0; laneIdx < offsets.length; laneIdx++) {
          const off = offsets[laneIdx];
          const pts = nudgeLanePointsClear(offsetPolylineRight(trimmed, off), trimmed);
          const metrics = buildPolylineMetrics(pts);
          if (metrics.totalLen < 12) continue;

          const midPt = pts[(pts.length * 0.5) | 0];
          const district = world.districts.getDistrictAt(midPt.x, midPt.y);

          const s0 = pts[0];
          const s1 = pts[1];
          const e0 = pts[pts.length - 2];
          const e1 = pts[pts.length - 1];
          const startAngle = Math.atan2(s1.y - s0.y, s1.x - s0.x);
          const endAngle = Math.atan2(e1.y - e0.y, e1.x - e0.x);

          const lane = {
            id: `lane_${++laneCounter}`,
            edgeId: edge.id,
            dir,
            laneIdx,
            laneCount: offsets.length,
            offset: off,
            fromNode: startId,
            toNode: endId,
            tier: edge.tier,
            bridge: edge.bridge,
            tunnel: edge.tunnel,
            speedLimit: tierSpec.speedLimit,
            weight: tierSpec.weight,
            districtId: district ? district.id : "downtown",
            points: pts,
            cumLen: metrics.cumLen,
            totalLen: metrics.totalLen,
            bounds: metrics.bounds,
            startAngle,
            endAngle,
            siblingLaneIds: siblingIds,
          };

          lanes.push(lane);
          laneById.set(lane.id, lane);
          lanesOutOfNode.get(startId).push(lane);
          lanesIntoNode.get(endId).push(lane);
          siblingIds.push(lane.id);
          createdLanes.push(lane);

          // Register into spatial chunk grid
          const cx0 = Math.max(0, Math.floor((metrics.bounds.minX - 40) / CHUNK_SIZE));
          const cy0 = Math.max(0, Math.floor((metrics.bounds.minY - 40) / CHUNK_SIZE));
          const cx1 = Math.min(cols - 1, Math.floor((metrics.bounds.maxX + 40) / CHUNK_SIZE));
          const cy1 = Math.min(rows - 1, Math.floor((metrics.bounds.maxY + 40) / CHUNK_SIZE));
          for (let cy = cy0; cy <= cy1; cy++) {
            for (let cx = cx0; cx <= cx1; cx++) {
              laneGrid[cy * cols + cx].push(lane);
            }
          }
        }
      }
    }

    function sampleLanePoint(lane, s) {
      const clampedS = clamp(s, 0, lane.totalLen);
      const pts = lane.points;
      const cum = lane.cumLen;
      for (let i = 0; i < pts.length - 1; i++) {
        if (clampedS <= cum[i + 1] || i === pts.length - 2) {
          const segLen = Math.max(1e-6, cum[i + 1] - cum[i]);
          const t = clamp((clampedS - cum[i]) / segLen, 0, 1);
          const x = pts[i].x + (pts[i + 1].x - pts[i].x) * t;
          const y = pts[i].y + (pts[i + 1].y - pts[i].y) * t;
          const angle = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x);
          return { x, y, angle, s: clampedS };
        }
      }
      const last = pts[pts.length - 1];
      return { x: last.x, y: last.y, angle: lane.endAngle, s: lane.totalLen };
    }

    function buildTransitionCurve(fromLane, toLane) {
      const nodeId = fromLane.toNode;
      const node = world.roads.nodes.get(nodeId);
      const p0 = fromLane.points[fromLane.points.length - 1];
      const p2 = toLane.points[0];

      // 1. Roundabout counter-clockwise arc transition
      if (node && node.type === "roundabout") {
        const rb = roundaboutById.get(nodeId);
        if (rb) {
          const ringR = rb.radius + 4;
          let a0 = Math.atan2(p0.y - rb.y, p0.x - rb.x);
          let a1 = Math.atan2(p2.y - rb.y, p2.x - rb.x);
          // Counter-clockwise in screen coordinates (+Y down) means angle DECREASES
          let dAng = a1 - a0;
          while (dAng > 0) dAng -= Math.PI * 2;
          while (dAng <= -Math.PI * 2) dAng += Math.PI * 2;
          if (dAng > -0.22) dAng -= Math.PI * 2; // full loop if exiting same spoke

          const arcSteps = Math.max(4, Math.ceil((Math.abs(dAng) * ringR) / 45));
          const pts = [{ x: p0.x, y: p0.y }];
          for (let i = 0; i <= arcSteps; i++) {
            const ang = a0 + dAng * (i / arcSteps);
            pts.push({
              x: rb.x + Math.cos(ang) * ringR,
              y: rb.y + Math.sin(ang) * ringR,
            });
          }
          pts.push({ x: p2.x, y: p2.y });
          return pts;
        }
      }

      // 2. Cul-de-sac turnaround loop
      if (node && node.type === "culdesac") {
        const loopR = 42;
        const a0 = Math.atan2(p0.y - node.y, p0.x - node.x);
        let a1 = Math.atan2(p2.y - node.y, p2.x - node.x);
        let dAng = a1 - a0;
        while (dAng > 0) dAng -= Math.PI * 2;
        if (dAng > -0.35) dAng -= Math.PI * 2;
        const pts = [{ x: p0.x, y: p0.y }];
        const steps = 8;
        for (let i = 0; i <= steps; i++) {
          const ang = a0 + dAng * (i / steps);
          pts.push({
            x: node.x + Math.cos(ang) * loopR,
            y: node.y + Math.sin(ang) * loopR,
          });
        }
        pts.push({ x: p2.x, y: p2.y });
        return pts;
      }

      // 3. Pier end turnaround (tight loop on open apron)
      if (node && (node.type === "pier_end" || node.type === "overlook")) {
        const midX = (p0.x + p2.x) * 0.5 + Math.cos(fromLane.endAngle) * 24;
        const midY = (p0.y + p2.y) * 0.5 + Math.sin(fromLane.endAngle) * 24;
        return [
          { x: p0.x, y: p0.y },
          { x: midX, y: midY },
          { x: p2.x, y: p2.y },
        ];
      }

      // 4. Standard Intersection Quadratic Bezier
      const d1x = Math.cos(fromLane.endAngle);
      const d1y = Math.sin(fromLane.endAngle);
      const d2x = Math.cos(toLane.startAngle);
      const d2y = Math.sin(toLane.startAngle);
      const dot = d1x * d2x + d1y * d2y;

      let cx = (p0.x + p2.x) * 0.5;
      let cy = (p0.y + p2.y) * 0.5;

      if (dot < 0.88 && dot > -0.88) {
        // Intersect ray p0 + t*d1 and p2 - s*d2
        const denom = d1x * d2y - d1y * d2x;
        if (Math.abs(denom) > 0.08) {
          const rx = p2.x - p0.x;
          const ry = p2.y - p0.y;
          const t = clamp((rx * d2y - ry * d2x) / denom, 8, 120);
          const candX = p0.x + d1x * t;
          const candY = p0.y + d1y * t;
          if (node && dist(candX, candY, node.x, node.y) < 130) {
            cx = candX;
            cy = candY;
          }
        }
      }

      const segCount = dot > 0.9 ? 3 : 6;
      const pts = [];
      for (let i = 0; i <= segCount; i++) {
        const t = i / segCount;
        const inv = 1 - t;
        let px = inv * inv * p0.x + 2 * inv * t * cx + t * t * p2.x;
        let py = inv * inv * p0.y + 2 * inv * t * cy + t * t * p2.y;
        if (collision && i > 0 && i < segCount && node) {
          const ang = Math.atan2(p2.y - p0.y, p2.x - p0.x);
          if (!collision.isVehicleAreaClear(px, py, ang, 22, 12, null)) {
            // Pull interior turn point slightly toward node center if corner clips a tree/edge
            px = px * 0.65 + node.x * 0.35;
            py = py * 0.65 + node.y * 0.35;
          }
        }
        pts.push({ x: px, y: py });
      }
      return pts;
    }

    function getLanesInArea(minX, minY, maxX, maxY) {
      const cx0 = Math.max(0, Math.floor(minX / CHUNK_SIZE));
      const cy0 = Math.max(0, Math.floor(minY / CHUNK_SIZE));
      const cx1 = Math.min(cols - 1, Math.floor(maxX / CHUNK_SIZE));
      const cy1 = Math.min(rows - 1, Math.floor(maxY / CHUNK_SIZE));
      const seen = new Set();
      const out = [];
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = laneGrid[cy * cols + cx];
          for (let i = 0; i < list.length; i++) {
            const lane = list[i];
            if (seen.has(lane)) continue;
            seen.add(lane);
            out.push(lane);
          }
        }
      }
      return out;
    }

    // =========================================================================
    // 2. COMPILE PEDESTRIAN SIDEWALK, CROSSWALK & PARK WAYPOINT GRAPH
    // =========================================================================
    const pedNodes = [];
    const pedEdges = [];
    const pedEdgeGrid = Array.from({ length: cols * rows }, () => []);
    const drivableEdges = world.roads.edges.filter(
      (e) => !EXCLUDED_VEHICLE_NODES.has(e.from) && !EXCLUDED_VEHICLE_NODES.has(e.to)
    );

    function isOnDrivableAsphalt(x, y, margin) {
      const m = margin || 0;
      const ch = world.chunks.getChunkAtWorld(x, y);
      if (ch) {
        const edges = ch.edges;
        for (let i = 0; i < edges.length; i++) {
          const e = edges[i];
          if (EXCLUDED_VEHICLE_NODES.has(e.from) || EXCLUDED_VEHICLE_NODES.has(e.to)) continue;
          if (distToPolyline(x, y, e.points) < e.width * 0.5 + m) {
            return true;
          }
        }
        const rbs = ch.roundabouts;
        for (let i = 0; i < rbs.length; i++) {
          const rb = rbs[i];
          if (dist(x, y, rb.x, rb.y) < rb.outerRadius + m) return true;
        }
      }
      return false;
    }

    function isPedPointValid(x, y, allowRoad) {
      if (x < 30 || y < 30 || x > W - 30 || y > H - 30) return false;
      if (world.terrain.isWaterAt(x, y)) return false;
      if (!allowRoad && isOnDrivableAsphalt(x, y, 2)) return false;
      if (collision && !collision.isCircleClear(x, y, 10, null)) return false;
      return true;
    }

    function addPedNode(x, y, kind, districtId, allowRoad) {
      if (!isPedPointValid(x, y, allowRoad)) return null;
      const d = districtId || (world.districts.getDistrictAt(x, y)?.id || "downtown");
      const node = {
        id: pedNodes.length,
        x,
        y,
        kind: kind || "sidewalk", // sidewalk | plaza | park | beach | transit | village
        districtId: d,
        neighbors: [], // { toId, edgeId }
      };
      pedNodes.push(node);
      return node;
    }

    function isPedSegmentClear(a, b, isCrosswalk) {
      const length = dist(a.x, a.y, b.x, b.y);
      if (length < 8) return false;
      const steps = Math.max(2, Math.ceil(length / 28));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        if (world.terrain.isWaterAt(px, py)) return false;
        if (collision && !collision.isCircleClear(px, py, 9, null)) return false;
        if (!isCrosswalk && isOnDrivableAsphalt(px, py, -1)) return false;
      }
      return true;
    }

    function addPedEdge(nodeA, nodeB, opts) {
      if (!nodeA || !nodeB || nodeA.id === nodeB.id) return null;
      for (let i = 0; i < nodeA.neighbors.length; i++) {
        if (nodeA.neighbors[i].toId === nodeB.id) return null;
      }
      const o = opts || {};
      const isCrosswalk = Boolean(o.crosswalk);
      if (!o.skipCheck && !isPedSegmentClear(nodeA, nodeB, isCrosswalk)) {
        return null;
      }
      const length = dist(nodeA.x, nodeA.y, nodeB.x, nodeB.y);
      const edge = {
        id: pedEdges.length,
        a: nodeA.id,
        b: nodeB.id,
        length,
        crosswalk: isCrosswalk,
        districtId: nodeA.districtId,
        weight: o.weight || 1.0,
      };
      pedEdges.push(edge);
      nodeA.neighbors.push({ toId: nodeB.id, edgeId: edge.id, crosswalk: isCrosswalk });
      nodeB.neighbors.push({ toId: nodeA.id, edgeId: edge.id, crosswalk: isCrosswalk });

      const minX = Math.min(nodeA.x, nodeB.x) - 20;
      const minY = Math.min(nodeA.y, nodeB.y) - 20;
      const maxX = Math.max(nodeA.x, nodeB.x) + 20;
      const maxY = Math.max(nodeA.y, nodeB.y) + 20;
      const cx0 = Math.max(0, Math.floor(minX / CHUNK_SIZE));
      const cy0 = Math.max(0, Math.floor(minY / CHUNK_SIZE));
      const cx1 = Math.min(cols - 1, Math.floor(maxX / CHUNK_SIZE));
      const cy1 = Math.min(rows - 1, Math.floor(maxY / CHUNK_SIZE));
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          pedEdgeGrid[cy * cols + cx].push(edge);
        }
      }
      return edge;
    }

    function findNearestValidOffset(x, y) {
      if (isPedPointValid(x, y, false)) return { x, y };
      const offsets = [
        [8, 0], [-8, 0], [0, 8], [0, -8],
        [10, 10], [-10, 10], [10, -10], [-10, -10],
        [16, 0], [-16, 0], [0, 16], [0, -16],
      ];
      for (const [ox, oy] of offsets) {
        if (isPedPointValid(x + ox, y + oy, false)) return { x: x + ox, y: y + oy };
      }
      return null;
    }

    // 2a. Urban Sidewalk Block Perimeters (Downtown, Residential, Commercial)
    const blockLoops = [];
    for (const sw of world.structures.sidewalks) {
      const inset = sw.district === "residential" ? 13 : 14;
      const x0 = sw.x + inset;
      const y0 = sw.y + inset;
      const x1 = sw.x + sw.w - inset;
      const y1 = sw.y + sw.h - inset;

      const cornersRaw = [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ];
      const corners = cornersRaw.map((pt) => {
        const valid = findNearestValidOffset(pt.x, pt.y);
        return valid ? addPedNode(valid.x, valid.y, "sidewalk", sw.district) : null;
      });
      for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        if (a && b) {
          addPedEdge(a, b, { weight: sw.district === "downtown" ? 1.4 : 1.0 });
        }
      }
      blockLoops.push({ sw, corners });
    }

    // 2b. Crosswalks connecting nearby sidewalk corners across non-highway streets
    for (let i = 0; i < pedNodes.length; i++) {
      const a = pedNodes[i];
      if (a.kind !== "sidewalk") continue;
      for (let j = i + 1; j < pedNodes.length; j++) {
        const b = pedNodes[j];
        if (b.kind !== "sidewalk") continue;
        const dx = Math.abs(a.x - b.x);
        const dy = Math.abs(a.y - b.y);
        // Connect straight across streets (width ~ 68..126 + sidewalk insets ~ 100..160)
        const isHorizontalCross = dx >= 75 && dx <= 170 && dy <= 28;
        const isVerticalCross = dy >= 75 && dy <= 170 && dx <= 28;
        if (!isHorizontalCross && !isVerticalCross) continue;

        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        // Never allow pedestrians to cross a 4-lane highway at-grade
        let crossesHighway = false;
        for (let k = 0; k < drivableEdges.length; k++) {
          const e = drivableEdges[k];
          if (e.tier === "highway" && distToPolyline(mx, my, e.points) < e.width * 0.65) {
            crossesHighway = true;
            break;
          }
        }
        if (crossesHighway) continue;
        addPedEdge(a, b, { crosswalk: true, weight: 0.85 });
      }
    }

    // 2c. Parks & Plazas (Grand Civic Plaza, City Hall Forecourt, Oakridge Park, etc.)
    for (const pk of world.zones.parks) {
      if (pk.style === "stadium") continue;
      const cx = pk.x + pk.w * 0.5;
      const cy = pk.y + pk.h * 0.5;
      const pad = 26;

      // Perimeter ring inside park
      const pNodes = [
        addPedNode(pk.x + pad, pk.y + pad, pk.style === "plaza" ? "plaza" : "park"),
        addPedNode(pk.x + pk.w - pad, pk.y + pad, pk.style === "plaza" ? "plaza" : "park"),
        addPedNode(pk.x + pk.w - pad, pk.y + pk.h - pad, pk.style === "plaza" ? "plaza" : "park"),
        addPedNode(pk.x + pad, pk.y + pk.h - pad, pk.style === "plaza" ? "plaza" : "park"),
      ];
      const midTop = addPedNode(cx, pk.y + pad, pk.style === "plaza" ? "plaza" : "park");
      const midBot = addPedNode(cx, pk.y + pk.h - pad, pk.style === "plaza" ? "plaza" : "park");
      const midL = addPedNode(pk.x + pad, cy, pk.style === "plaza" ? "plaza" : "park");
      const midR = addPedNode(pk.x + pk.w - pad, cy, pk.style === "plaza" ? "plaza" : "park");

      const ring = [pNodes[0], midTop, pNodes[1], midR, pNodes[2], midBot, pNodes[3], midL].filter(Boolean);
      for (let i = 0; i < ring.length; i++) {
        addPedEdge(ring[i], ring[(i + 1) % ring.length], { weight: 1.35 });
      }

      // Connect plaza/park cross paths around fountains/ponds
      if (pk.fountain) {
        const fr = pk.fountain.r + 36;
        const fN = addPedNode(pk.fountain.cx, pk.fountain.cy - fr, "plaza");
        const fS = addPedNode(pk.fountain.cx, pk.fountain.cy + fr, "plaza");
        const fW = addPedNode(pk.fountain.cx - fr, pk.fountain.cy, "plaza");
        const fE = addPedNode(pk.fountain.cx + fr, pk.fountain.cy, "plaza");
        addPedEdge(fN, fE);
        addPedEdge(fE, fS);
        addPedEdge(fS, fW);
        addPedEdge(fW, fN);
        if (midTop) addPedEdge(midTop, fN);
        if (midBot) addPedEdge(midBot, fS);
        if (midL) addPedEdge(midL, fW);
        if (midR) addPedEdge(midR, fE);
      } else if (!pk.pond) {
        if (midL && midR) addPedEdge(midL, midR);
        if (midTop && midBot) addPedEdge(midTop, midBot);
      }

      // Connect park corners to nearby sidewalk corners
      for (const pn of ring) {
        let bestSw = null;
        let bestD = 90;
        for (let i = 0; i < pedNodes.length; i++) {
          const cand = pedNodes[i];
          if (cand.kind !== "sidewalk") continue;
          const d = dist(pn.x, pn.y, cand.x, cand.y);
          if (d < bestD) {
            bestD = d;
            bestSw = cand;
          }
        }
        if (bestSw) addPedEdge(pn, bestSw);
      }
    }

    // 2d. Commercial Sunset Beach Promenade & Boardwalk Pier
    const beachXs = [1120, 1950, 2575, 2725, 3550, 4450, 5080];
    const beachNodes = beachXs.map((bx) => addPedNode(bx, 9285, "beach", "commercial"));
    for (let i = 0; i < beachNodes.length - 1; i++) {
      if (beachNodes[i] && beachNodes[i + 1]) {
        addPedEdge(beachNodes[i], beachNodes[i + 1], { weight: 1.15 });
      }
    }
    // Crosswalk connections from Commercial southern blocks to Sunset Beach promenade
    for (const bn of beachNodes) {
      if (!bn) continue;
      let bestSw = null;
      let bestD = 165;
      for (let i = 0; i < pedNodes.length; i++) {
        const cand = pedNodes[i];
        if (cand.kind !== "sidewalk") continue;
        const d = dist(bn.x, bn.y, cand.x, cand.y);
        if (d < bestD) {
          bestD = d;
          bestSw = cand;
        }
      }
      if (bestSw) addPedEdge(bn, bestSw, { crosswalk: true, weight: 0.9 });
    }
    // Boardwalk pier walkways alongside Pier Pavilion
    const pierW1 = addPedNode(2574, 9650, "beach", "commercial", true);
    const pierE1 = addPedNode(2726, 9650, "beach", "commercial", true);
    const pierW2 = addPedNode(2574, 10260, "beach", "commercial", true);
    const pierE2 = addPedNode(2726, 10260, "beach", "commercial", true);
    if (beachNodes[2] && pierW1) addPedEdge(beachNodes[2], pierW1, { skipCheck: true });
    if (beachNodes[3] && pierE1) addPedEdge(beachNodes[3], pierE1, { skipCheck: true });
    if (pierW1 && pierW2) addPedEdge(pierW1, pierW2, { skipCheck: true });
    if (pierE1 && pierE2) addPedEdge(pierE1, pierE2, { skipCheck: true });
    if (pierW2 && pierE2) addPedEdge(pierW2, pierE2, { skipCheck: true });

    // 2e. Airport Terminal Concourse Walkway
    const airXs = [7000, 7450, 7900, 8350, 8750];
    const airNodes = airXs.map((ax) => addPedNode(ax, 8705, "transit", "airport"));
    for (let i = 0; i < airNodes.length - 1; i++) {
      addPedEdge(airNodes[i], airNodes[i + 1], { weight: 1.0 });
    }

    // 2f. Harbourfront Walkway & Piers
    const harbXs = [11420, 11850, 12400, 13060, 13800, 14560, 15100];
    const harbNodes = harbXs.map((hx) => addPedNode(hx, 9242, "transit", "harbour"));
    for (let i = 0; i < harbNodes.length - 1; i++) {
      addPedEdge(harbNodes[i], harbNodes[i + 1], { weight: 0.65 });
    }
    // Pier 1 & Pier 2 apron walks
    const hp1 = addPedNode(11610, 9320, "transit", "harbour");
    const hp1End = addPedNode(11610, 10850, "transit", "harbour");
    if (harbNodes[0] && hp1) addPedEdge(harbNodes[0], hp1, { crosswalk: true });
    if (hp1 && hp1End) addPedEdge(hp1, hp1End, { weight: 0.45 });

    // 2g. Industrial Sidewalks (Foundry Blvd & Freightway Ave)
    const indPts = [
      [11120, 5280],
      [11830, 5280],
      [11970, 5280],
      [12730, 5280],
      [12870, 5280],
      [13580, 5280],
      [11970, 4420],
      [11970, 5130],
      [11970, 5280],
      [11970, 6180],
    ];
    const indNodes = indPts.map(([ix, iy]) => addPedNode(ix, iy, "sidewalk", "industrial"));
    addPedEdge(indNodes[0], indNodes[1], { weight: 0.65 });
    addPedEdge(indNodes[1], indNodes[2], { crosswalk: true, weight: 0.45 });
    addPedEdge(indNodes[2], indNodes[3], { weight: 0.65 });
    addPedEdge(indNodes[3], indNodes[4], { crosswalk: true, weight: 0.45 });
    addPedEdge(indNodes[4], indNodes[5], { weight: 0.65 });
    addPedEdge(indNodes[6], indNodes[7], { weight: 0.55 });
    addPedEdge(indNodes[7], indNodes[8], { crosswalk: true, weight: 0.4 });
    addPedEdge(indNodes[8], indNodes[9], { weight: 0.55 });

    // 2h. Countryside Village & Lakeside Walkways
    const villA = addPedNode(9140, 2320, "village", "countryside");
    const villB = addPedNode(9360, 2320, "village", "countryside");
    const villC = addPedNode(9360, 2580, "village", "countryside");
    const villD = addPedNode(9140, 2580, "village", "countryside");
    addPedEdge(villA, villB, { weight: 0.45 });
    addPedEdge(villB, villC, { weight: 0.45 });
    addPedEdge(villC, villD, { weight: 0.45 });
    addPedEdge(villD, villA, { weight: 0.45 });

    const lakeA = addPedNode(2480, 1985, "village", "countryside");
    const lakeB = addPedNode(2780, 1985, "village", "countryside");
    addPedEdge(lakeA, lakeB, { weight: 0.4 });

    // Remove isolated pedestrian nodes (0 neighbors) from spawn consideration
    const connectedPedEdges = pedEdges.filter((e) => {
      const a = pedNodes[e.a];
      const b = pedNodes[e.b];
      return a && b && a.neighbors.length > 0 && b.neighbors.length > 0;
    });

    function getPedEdgesInArea(minX, minY, maxX, maxY) {
      const cx0 = Math.max(0, Math.floor(minX / CHUNK_SIZE));
      const cy0 = Math.max(0, Math.floor(minY / CHUNK_SIZE));
      const cx1 = Math.min(cols - 1, Math.floor(maxX / CHUNK_SIZE));
      const cy1 = Math.min(rows - 1, Math.floor(maxY / CHUNK_SIZE));
      const seen = new Set();
      const out = [];
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = pedEdgeGrid[cy * cols + cx];
          for (let i = 0; i < list.length; i++) {
            const e = list[i];
            if (seen.has(e)) continue;
            seen.add(e);
            out.push(e);
          }
        }
      }
      return out;
    }

    return {
      lanes,
      laneById,
      lanesOutOfNode,
      lanesIntoNode,
      roundaboutById,
      sampleLanePoint,
      buildTransitionCurve,
      getLanesInArea,
      pedNodes,
      pedEdges: connectedPedEdges,
      getPedEdgesInArea,
    };
  }

  CC.RoadGraph = {
    build: buildRoadGraph,
  };
})(typeof window !== "undefined" ? window : globalThis);
