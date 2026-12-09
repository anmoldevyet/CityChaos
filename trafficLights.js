/**
 * CITY CHAOS - Traffic Lights
 * Fixed-time signals at ordinary multi-way intersections. Incoming lanes are
 * split into two approach groups (A / B, roughly perpendicular); the groups
 * take turns: green -> yellow -> all-red. Traffic AI queries getState(lane).
 */
(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  var GREEN = 9.0;
  var YELLOW = 2.2;
  var ALL_RED = 1.4;
  var HALF = GREEN + YELLOW + ALL_RED;
  var CYCLE = HALF * 2;

  function createTrafficLights(world, roadGraph) {
    var signals = new Map(); // nodeId -> { node, offset, groupOf: Map(laneId->0|1), lanes: [] }
    var signalList = [];

    roadGraph.lanesIntoNode.forEach(function (lanes, nodeId) {
      var node = world.roads.nodes.get(nodeId);
      if (!node || node.type !== "intersection") return;
      // distinct approaching roads
      var edges = new Set();
      for (var i = 0; i < lanes.length; i++) edges.add(lanes[i].edgeId);
      if (edges.size < 3) return;
      // skip signals on bridges / tunnels
      if (lanes.some(function (l) { return l.bridge || l.tunnel; })) return;

      var ref = lanes[0].endAngle;
      var groupOf = new Map();
      var count = [0, 0];
      for (var j = 0; j < lanes.length; j++) {
        var along = Math.abs(Math.cos(lanes[j].endAngle - ref));
        var g = along > 0.7 ? 0 : 1;
        groupOf.set(lanes[j].id, g);
        count[g]++;
      }
      // A signal only makes sense when both axes exist
      if (count[0] === 0 || count[1] === 0) return;

      // Deterministic per-node phase offset so the whole city isn't in sync
      var h = 0;
      for (var k = 0; k < nodeId.length; k++) h = (h * 31 + nodeId.charCodeAt(k)) >>> 0;
      var sig = { nodeId: nodeId, node: node, offset: (h % 1000) / 1000 * CYCLE, groupOf: groupOf, lanes: lanes };
      signals.set(nodeId, sig);
      signalList.push(sig);
    });

    var clock = 0;

    // returns "green" | "yellow" | "red" for a group at the current time
    function groupState(sig, group) {
      var t = (clock + sig.offset + (group === 1 ? HALF : 0)) % CYCLE;
      if (t < GREEN) return "green";
      if (t < GREEN + YELLOW) return "yellow";
      return "red";
    }

    function getState(lane) {
      var sig = signals.get(lane.toNode);
      if (!sig) return null;
      var g = sig.groupOf.get(lane.id);
      if (g === undefined) return null;
      return groupState(sig, g);
    }

    function update(dt) { clock += dt; }

    var COLORS = { red: "#ff3b30", yellow: "#ffcc00", green: "#34c759" };

    function draw(ctx, minX, minY, maxX, maxY) {
      for (var i = 0; i < signalList.length; i++) {
        var sig = signalList[i];
        var n = sig.node;
        if (n.x < minX - 200 || n.x > maxX + 200 || n.y < minY - 200 || n.y > maxY + 200) continue;
        for (var j = 0; j < sig.lanes.length; j++) {
          var lane = sig.lanes[j];
          var st = groupState(sig, sig.groupOf.get(lane.id));
          var pts = lane.points;
          var e = pts[pts.length - 1];
          var p = pts[pts.length - 2];
          var dx = e.x - p.x, dy = e.y - p.y;
          var len = Math.hypot(dx, dy) || 1;
          dx /= len; dy /= len;
          var rx = -dy, ry = dx; // perpendicular
          var col = COLORS[st];
          // coloured stop bar across the lane
          ctx.save();
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = 3;
          ctx.lineCap = "butt";
          ctx.beginPath();
          ctx.moveTo(e.x + rx * -14 - dx * 6, e.y + ry * -14 - dy * 6);
          ctx.lineTo(e.x + rx * 14 - dx * 6, e.y + ry * 14 - dy * 6);
          ctx.stroke();
          ctx.restore();
          // signal head beside the road (only draw once per road: outermost lane)
          if (lane.laneIdx === lane.laneCount - 1) {
            var sx = e.x - dy * 30 - dx * 4;
            var sy = e.y + dx * 30 - dy * 4;
            ctx.save();
            ctx.fillStyle = "#15181d";
            ctx.beginPath();
            ctx.arc(sx, sy, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = col;
            ctx.shadowColor = col;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(sx, sy, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }

    return { update: update, getState: getState, draw: draw, signals: signalList, hasSignal: function (id) { return signals.has(id); } };
  }

  CC.TrafficLights = { create: createTrafficLights };
})(typeof window !== "undefined" ? window : globalThis);