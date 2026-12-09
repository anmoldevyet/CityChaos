// Headless Chaos City traffic harness.
// Usage: node sim.js <gameDir> [--seconds 90] [--dt 0.016667] [--patch <file.js>] [--json out.json]
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const args = process.argv.slice(2);
const gameDir = args[0];
function opt(name, def) {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : def;
}
const SECONDS = Number(opt("seconds", 90));
const DT = Number(opt("dt", 1 / 60));
const STALL_SPEED = 8; // px/s
const STALL_TIME = Number(opt("stall", 5)); // continuous seconds below STALL_SPEED

const FILES = [
  "config.js", "math.js", "districts.js", "terrain.js", "roads.js", "landmarks.js",
  "buildings.js", "chunks.js", "world.js", "collision.js", "vehicleSpecs.js",
  "vehicle.js", "vehicleManager.js", "player.js", "camera.js", "roadGraph.js",
  "trafficManager.js", "pedestrian.js", "pedestrianManager.js",
];

const ctx = { console, Math, Map, Set, Array, Object, Number, Float32Array, Float64Array, Uint8Array, Uint16Array, Int32Array, Uint32Array, JSON, Infinity, NaN, isFinite };
ctx.globalThis = ctx;
vm.createContext(ctx);

// Instrumentation: wrap trafficManager so every early "targetSpeed = 0 / return true"
// records *why* the car is held. Applied to an in-memory copy only.
function instrumentTraffic(src) {
  let s = src;
  const rep = (a, b) => {
    if (!s.includes(a)) throw new Error("instrument anchor missing: " + a.slice(0, 60));
    s = s.split(a).join(b);
  };
  // yield reasons
  rep(
    "if (entryPt && Math.hypot(o.vx, o.vy) < 25 && dist(o.x, o.y, entryPt.x, entryPt.y) < 82) {\n              return true;",
    "if (entryPt && Math.hypot(o.vx, o.vy) < 25 && dist(o.x, o.y, entryPt.x, entryPt.y) < 82) {\n              agent._why = 'yield:exit_blocked'; agent._blocker = other; return true;"
  );
  rep("if (dist(v.x, v.y, o.x, o.y) < 150) return true;",
      "if (dist(v.x, v.y, o.x, o.y) < 150) { agent._why = 'yield:roundabout'; agent._blocker = other; return true; }");
  rep("if (dot < 0.72) return true;",
      "if (dot < 0.72) { agent._why = 'yield:box_occupied'; agent._blocker = other; return true; }");
  rep("if (agent.nextLane && otherAgent.nextLane === agent.nextLane && dist(v.x, v.y, o.x, o.y) < 110) {\n                return true;",
      "if (agent.nextLane && otherAgent.nextLane === agent.nextLane && dist(v.x, v.y, o.x, o.y) < 110) {\n                agent._why = 'yield:merge_same_lane'; agent._blocker = other; return true;");
  rep("if (!otherAgent && Math.hypot(o.vx, o.vy) > 18 && Math.abs(dot) < 0.78) {\n              return true;",
      "if (!otherAgent && Math.hypot(o.vx, o.vy) > 18 && Math.abs(dot) < 0.78) {\n              agent._why = 'yield:non_ai_crossing'; agent._blocker = other; return true;");
  rep("if (otherAgent.waitTimer > agent.waitTimer + 0.15) return true;",
      "if (otherAgent.waitTimer > agent.waitTimer + 0.15) { agent._why = 'yield:tiebreak_waited_longer'; agent._blocker = other; return true; }");
  rep("other.state.id < v.id\n              ) {\n                return true;",
      "other.state.id < v.id\n              ) {\n                agent._why = 'yield:tiebreak_id'; agent._blocker = other; return true;");
  // sensor reasons (only record when they actually zero the speed)
  rep("if (pathGap <= p.stopDist + 8 && !hasWaitedOut) {\n                targetSpeed = 0;",
      "if (pathGap <= p.stopDist + 8 && !hasWaitedOut) {\n                targetSpeed = 0; agent._sens = 'sensor:path_hit'; agent._sensBlocker = other;");
  rep("if (gap < p.stopDist + 10 && !hasWaitedOut) {\n                  targetSpeed = 0;",
      "if (gap < p.stopDist + 10 && !hasWaitedOut) {\n                  targetSpeed = 0; agent._sens = 'sensor:oncoming'; agent._sensBlocker = other;");
  rep("if (gap <= p.stopDist && !hasWaitedOut) {\n                targetSpeed = 0;",
      "if (gap <= p.stopDist && !hasWaitedOut) {\n                targetSpeed = 0; agent._sens = 'sensor:follow_stop'; agent._sensBlocker = other;");
  rep("targetSpeed = Math.min(targetSpeed, hasWaitedOut ? Math.max(35, followSpd) : followSpd);",
      "targetSpeed = Math.min(targetSpeed, hasWaitedOut ? Math.max(35, followSpd) : followSpd); if (followSpd <= 12 && !agent._sens) { agent._sens = 'sensor:follow_creep_below_deadband'; agent._sensBlocker = other; }");
  rep("targetSpeed = Math.min(targetSpeed, pfwd < v.halfLength + 36 ? 0 : 70);",
      "targetSpeed = Math.min(targetSpeed, pfwd < v.halfLength + 36 ? 0 : 70); agent._sens = agent._sens || 'sensor:player_on_foot';");
  rep("targetSpeed = Math.min(targetSpeed, nearestPedFwd < v.halfLength + 34 ? 0 : 70);",
      "targetSpeed = Math.min(targetSpeed, nearestPedFwd < v.halfLength + 34 ? 0 : 70); if (nearestPedFwd < v.halfLength + 34) agent._sens = agent._sens || 'sensor:pedestrian';");
  // reset per-eval + capture
  rep("const absSpd = Math.abs(v.speed);\n      const sensorRange",
      "agent._sens = null; agent._sensBlocker = null; agent._why = null; agent._blocker = null; agent._yielding = false;\n      const absSpd = Math.abs(v.speed);\n      const sensorRange");
  rep("if (shouldYieldAtJunction(agent)) {", "if (shouldYieldAtJunction(agent)) { agent._yielding = true;");
  rep("return targetSpeed;\n    }\n\n    function updateKinematicFallback",
      "agent._target = targetSpeed; return targetSpeed;\n    }\n\n    function updateKinematicFallback");
  // expose despawns
  rep("function despawnAgentAt(index) {\n      const agent = agents[index];",
      "function despawnAgentAt(index) {\n      const agent = agents[index]; if (global.__onDespawn) global.__onDespawn(agent);");
  return s;
}

const patchFile = opt("patch", null);
for (const f of FILES) {
  let src = fs.readFileSync(path.join(gameDir, f), "utf8");
  if (f === "trafficManager.js") src = instrumentTraffic(src);
  vm.runInContext(src, ctx, { filename: f });
}
if (patchFile) vm.runInContext(fs.readFileSync(patchFile, "utf8"), ctx, { filename: patchFile });

const CC = ctx.CityChaos;
const t0 = Date.now();
const world = CC.World.create();
const collision = CC.Collision.create(world);
const vehicles = CC.VehicleManager.create(world, collision);
const player = CC.Player.create(world, collision);
const camera = CC.Camera.create(world, player.state.x, player.state.y);
const roadGraph = CC.RoadGraph.build(world, collision);
const traffic = CC.TrafficManager.create(world, collision, roadGraph, vehicles);
const peds = CC.PedestrianManager.create(world, collision, roadGraph);
const VW = 1280, VH = 720;
camera.setResponsiveDefaultZoom && camera.setResponsiveDefaultZoom(VW, VH);
camera.snapTo(player.state.x, player.state.y, VW, VH);
traffic.prewarm(player.state.x, player.state.y);
peds.prewarm(player.state.x, player.state.y, vehicles.list);
const buildMs = Date.now() - t0;

// Track every traffic car that ever existed.
const track = new Map(); // vehicle -> record
const despawned = [];
ctx.__onDespawn = (agent) => {
  const r = track.get(agent.vehicle);
  if (r) { r.despawnedAt = time; r.despawnStalled = r.stallRun >= STALL_TIME; }
};
let time = 0;

function nodeOf(agent) {
  return agent.mode === "transition" ? agent.transNodeId : agent.lane.toNode;
}

const steps = Math.round(SECONDS / DT);
for (let step = 0; step < steps; step++) {
  time += DT;
  vehicles.updateAll(DT, null, null);
  player.update(DT, { x: 0, y: 0 }, vehicles.list);
  peds.update(DT, camera.state, player.state, vehicles.list);
  traffic.update(DT, camera.state, player.state, peds.queryForwardCorridor);
  camera.update(DT, player.state, VW, VH);

  for (const a of traffic.agents) {
    let r = track.get(a.vehicle);
    if (!r) {
      r = { id: a.vehicle.state.id, born: time, stallRun: 0, maxStall: 0, firstStallAt: null, snap: null };
      track.set(a.vehicle, r);
    }
    const sp = Math.abs(a.vehicle.state.speed);
    if (sp < STALL_SPEED) r.stallRun += DT; else r.stallRun = 0;
    if (r.stallRun > r.maxStall) r.maxStall = r.stallRun;
    if (r.stallRun >= STALL_TIME && r.firstStallAt === null) r.firstStallAt = time - STALL_TIME;
    // keep a fresh snapshot while stalled (so the snapshot reflects the stall, not a transient)
    if (r.stallRun >= STALL_TIME) {
      const s = a.vehicle.state;
      r.snap = {
        t: +time.toFixed(2), x: Math.round(s.x), y: Math.round(s.y), mode: a.mode,
        node: nodeOf(a), distToEnd: a.mode === "lane" ? +(a.lane.totalLen - a.s).toFixed(1) : null,
        transS: a.mode === "transition" ? +a.transS.toFixed(1) : null,
        target: a._target, yielding: a._yielding, why: a._why, sens: a._sens,
        blockerId: a._blocker ? a._blocker.state.id : null,
        sensBlockerId: a._sensBlocker ? a._sensBlocker.state.id : null,
        stuckTimer: +a.stuckTimer.toFixed(2), waitTimer: +a.waitTimer.toFixed(2),
        hasNext: !!a.nextLane, nodeType: (world.roads.nodes.get(nodeOf(a)) || {}).type,
        personality: a.personality.id,
      };
    }
  }
}

// ---------- classify ----------
const live = new Set(traffic.agents.map((a) => a.vehicle));
const recs = [...track.entries()].map(([v, r]) => ({ ...r, alive: live.has(v) }));
const alive = recs.filter((r) => r.alive);
const stalledNow = alive.filter((r) => r.stallRun >= STALL_TIME);
const everStalled = recs.filter((r) => r.firstStallAt !== null);

// Build wait-for graph among currently-stalled cars to find deadlock cycles.
const byId = new Map(stalledNow.map((r) => [r.id, r]));
function waitsOn(r) {
  const s = r.snap;
  return s.yielding && s.blockerId != null ? s.blockerId : s.sensBlockerId;
}
function category(r) {
  const s = r.snap;
  // follow chain
  const seen = [];
  let cur = r;
  while (cur && !seen.includes(cur.id)) {
    seen.push(cur.id);
    const nxt = waitsOn(cur);
    if (nxt == null) break;
    if (seen.includes(nxt)) return { cat: "junction_deadlock_cycle", chainLen: seen.length };
    cur = byId.get(nxt);
    if (!cur) return { cat: "queued_behind_moving_or_untracked", chainLen: seen.length };
  }
  if (!s.yielding && !s.sens) {
    if (s.target > 25) return { cat: "UNTAGGED:wants_to_move_but_cannot" };
    return { cat: "UNTAGGED:target_zero_no_reason" };
  }
  if (cur && cur !== r && waitsOn(cur) == null) return { cat: "queued_behind_untagged_root", root: cur.id };
  if (cur && cur !== r) return { cat: "chain_root:" + (cur.snap.yielding ? cur.snap.why : cur.snap.sens), root: cur.id };
  return { cat: "tagged_no_cycle" };
}
for (const r of stalledNow) Object.assign(r, category(r));

const cats = {};
for (const r of stalledNow) cats[r.cat] = (cats[r.cat] || 0) + 1;
const whyCounts = {};
for (const r of stalledNow) {
  const k = r.snap.yielding ? r.snap.why || "yield:?" : r.snap.sens || "none";
  whyCounts[k] = (whyCounts[k] || 0) + 1;
}

const summary = {
  buildMs, seconds: SECONDS, dt: +DT.toFixed(5),
  maxTraffic: 76,
  aliveAtEnd: alive.length,
  stalledAtEnd: stalledNow.length,
  everStalled: everStalled.length,
  totalTracked: recs.length,
  despawnedWhileStalled: recs.filter((r) => r.despawnStalled).length,
  stallCategories: cats,
  heldReasonAtEnd: whyCounts,
  medianFirstStall: (() => {
    const t = everStalled.map((r) => r.firstStallAt).sort((a, b) => a - b);
    return t.length ? +t[t.length >> 1].toFixed(1) : null;
  })(),
};
console.log(JSON.stringify(summary, null, 2));
const out = opt("json", null);
if (out) fs.writeFileSync(out, JSON.stringify({ summary, stalled: stalledNow, all: recs }, null, 1));
