(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  // Interior coordinate center sits cleanly inside WORLD bounds so camera tracking works effortlessly
  var INT_CX = 8192;
  var INT_CY = 6144;

  function makeBoxRoom(id, name, w, h, floorColor, wallColor, innerWalls, props) {
    var x = INT_CX - w * 0.5;
    var y = INT_CY - h * 0.5;
    var t = 22;
    var walls = [
      { x: x, y: y, w: w, h: t },
      { x: x, y: y + h - t, w: w, h: t },
      { x: x, y: y, w: t, h: h },
      { x: x + w - t, y: y, w: t, h: h }
    ];
    for (var i = 0; i < (innerWalls || []).length; i++) {
      var iw = innerWalls[i];
      walls.push({ x: x + iw.dx, y: y + iw.dy, w: iw.w, h: iw.h });
    }
    var mappedProps = [];
    for (var p = 0; p < (props || []).length; p++) {
      var pr = props[p];
      mappedProps.push({
        id: pr.id,
        type: pr.type,
        label: pr.label,
        x: x + pr.dx,
        y: y + pr.dy,
        w: pr.w || 36,
        h: pr.h || 28,
        color: pr.color || "#94a3b8",
        used: false
      });
    }
    return {
      id: id,
      name: name,
      bounds: { x: x, y: y, w: w, h: h },
      floorColor: floorColor || "#1e293b",
      wallColor: wallColor || "#475569",
      walls: walls,
      props: mappedProps,
      spawn: { x: INT_CX, y: y + h - 62 },
      exitDoor: { x: INT_CX, y: y + h - 34, radius: 28 }
    };
  }

  var INTERIORS = {
    int_bank_solara: makeBoxRoom(
      "int_bank_solara", "Solara Reserve Bank — Interior", 540, 440,
      "#1f2937", "#64748b",
      [
        { dx: 22, dy: 160, w: 195, h: 18 },
        { dx: 325, dy: 160, w: 193, h: 18 },
        { dx: 180, dy: 300, w: 180, h: 18 }
      ],
      [
        { id: "teller_desk", type: "desk", label: "Teller Counter", dx: 95, dy: 280, w: 80, h: 20, color: "#78350f" },
        { id: "security_panel", type: "alarm_panel", label: "Override Alarm", dx: 455, dy: 210, w: 34, h: 34, color: "#f59e0b" },
        { id: "vault_door", type: "vault", label: "Breach Vault", dx: 270, dy: 65, w: 68, h: 36, color: "#facc15" }
      ]
    ),
    int_bank_aurelia: makeBoxRoom(
      "int_bank_aurelia", "Aurelia Commerce Bank — Interior", 600, 460,
      "#172554", "#3b82f6",
      [
        { dx: 22, dy: 150, w: 220, h: 18 },
        { dx: 358, dy: 150, w: 220, h: 18 },
        { dx: 110, dy: 270, w: 18, h: 95 },
        { dx: 472, dy: 270, w: 18, h: 95 }
      ],
      [
        { id: "security_panel_l", type: "alarm_panel", label: "Security Node", dx: 70, dy: 200, w: 34, h: 34, color: "#38bdf8" },
        { id: "security_panel_r", type: "alarm_panel", label: "Keycard Reader", dx: 520, dy: 200, w: 34, h: 34, color: "#f59e0b" },
        { id: "vault_door_great", type: "vault", label: "Open Main Vault", dx: 300, dy: 64, w: 78, h: 38, color: "#fbbf24" }
      ]
    ),
    int_warehouse_iron: makeBoxRoom(
      "int_warehouse_iron", "Sector 4 Freight Warehouse", 620, 460,
      "#1c1917", "#78716c",
      [
        { dx: 120, dy: 110, w: 72, h: 68 },
        { dx: 420, dy: 110, w: 72, h: 68 },
        { dx: 265, dy: 210, w: 90, h: 52 },
        { dx: 120, dy: 300, w: 72, h: 55 }
      ],
      [
        { id: "wh_ledger", type: "intel", label: "Smuggling Manifest", dx: 530, dy: 70, w: 42, h: 32, color: "#22d3ee" },
        { id: "wh_crate", type: "stash", label: "Contraband Crate", dx: 310, dy: 74, w: 46, h: 34, color: "#22c55e" }
      ]
    ),
    int_club_neon: makeBoxRoom(
      "int_club_neon", "Club Neon — VIP Lounge", 520, 420,
      "#2e1065", "#a855f7",
      [
        { dx: 95, dy: 140, w: 18, h: 140 },
        { dx: 405, dy: 140, w: 18, h: 140 },
        { dx: 180, dy: 245, w: 160, h: 20 }
      ],
      [
        { id: "vip_table", type: "deal_table", label: "VIP Booth", dx: 260, dy: 82, w: 68, h: 32, color: "#ec4899" },
        { id: "bar_counter", type: "bar", label: "Neon Bar", dx: 260, dy: 245, w: 140, h: 18, color: "#06b6d4" }
      ]
    ),
    int_hideout_vipers: makeBoxRoom(
      "int_hideout_vipers", "Vipers Back-Alley Hideout", 500, 400,
      "#14261c", "#16a34a",
      [
        { dx: 150, dy: 130, w: 48, h: 90 },
        { dx: 310, dy: 130, w: 48, h: 90 }
      ],
      [
        { id: "vipers_stash", type: "stash", label: "Gang Cash Stash", dx: 250, dy: 72, w: 46, h: 32, color: "#22c55e" }
      ]
    ),
    int_hideout_hills: makeBoxRoom(
      "int_hideout_hills", "Hillside Syndicate Compound", 520, 420,
      "#27220e", "#ca8a04",
      [
        { dx: 135, dy: 120, w: 64, h: 64 },
        { dx: 320, dy: 120, w: 64, h: 64 },
        { dx: 215, dy: 250, w: 90, h: 24 }
      ],
      [
        { id: "hills_stash", type: "stash", label: "Syndicate Safe", dx: 260, dy: 72, w: 46, h: 34, color: "#eab308" }
      ]
    )
  };

  var LOCATIONS = [
    // Banks (Enterable Interiors + Heists)
    { id: "bank_solara", kind: "bank", name: "Solara Reserve Bank", townId: "downtown", x: 7575, y: 4620, color: "#fbbf24", badge: "BANK", interiorId: "int_bank_solara" },
    { id: "bank_aurelia", kind: "bank", name: "Aurelia Commerce Bank", townId: "commercial", x: 3550, y: 8680, color: "#fbbf24", badge: "BANK", interiorId: "int_bank_aurelia" },
    { id: "bank_ironworks", kind: "bank", name: "Ironworks Union Vault", townId: "industrial", x: 12350, y: 4420, color: "#fbbf24", badge: "BANK", interiorId: "int_bank_aurelia" },

    // Weapon Shops
    { id: "shop_solara", kind: "weapon_shop", name: "Solara Arms & Ammo", townId: "downtown", x: 6650, y: 5200, color: "#f97316", badge: "GUNS" },
    { id: "shop_oakridge", kind: "weapon_shop", name: "Oakridge Arms", townId: "residential", x: 2520, y: 6720, color: "#f97316", badge: "GUNS" },
    { id: "shop_port", kind: "weapon_shop", name: "Dockyard Armory", townId: "harbour", x: 12460, y: 8660, color: "#f97316", badge: "GUNS" },

    // Garages / Pay & Spray
    { id: "garage_solara", kind: "garage", name: "Metro Mod Garage", townId: "downtown", x: 6190, y: 5975, color: "#38bdf8", badge: "MOD" },
    { id: "garage_sunset", kind: "garage", name: "Sunset Customs", townId: "commercial", x: 1450, y: 8920, color: "#38bdf8", badge: "MOD" },
    { id: "garage_rail", kind: "garage", name: "Rail Yard Garage", townId: "industrial", x: 11380, y: 6380, color: "#38bdf8", badge: "MOD" },

    // Safehouses
    { id: "safe_solara", kind: "safehouse", name: "Steve's Downtown Loft", townId: "downtown", x: 6820, y: 6560, color: "#22c55e", badge: "HOME", safehouseKey: "solara_safehouse", price: 0 },
    { id: "safe_oakridge", kind: "safehouse", name: "Oakridge Townhouse", townId: "residential", x: 4640, y: 4080, color: "#22c55e", badge: "HOME", safehouseKey: "oakridge_safehouse", price: 1200 },
    { id: "safe_port", kind: "safehouse", name: "Harbourside Berth", townId: "harbour", x: 14880, y: 11260, color: "#22c55e", badge: "HOME", safehouseKey: "port_safehouse", price: 2000 },
    { id: "safe_pinecrest", kind: "safehouse", name: "Pinecrest Cabin", townId: "countryside", x: 9550, y: 2450, color: "#22c55e", badge: "HOME", safehouseKey: "pinecrest_safehouse", price: 2500 },

    // Nightclub & Warehouses (Enterable Interiors)
    { id: "club_neon", kind: "nightclub", name: "Club Neon", townId: "commercial", x: 2930, y: 8555, color: "#ec4899", badge: "CLUB", interiorId: "int_club_neon" },
    { id: "wh_ironworks", kind: "warehouse", name: "Sector 4 Warehouse", townId: "industrial", x: 11900, y: 5200, color: "#a8a29e", badge: "WH", interiorId: "int_warehouse_iron" },
    { id: "wh_port", kind: "warehouse", name: "Pier 1 Customs Depot", townId: "harbour", x: 11670, y: 10650, color: "#06b6d4", badge: "WH", interiorId: "int_warehouse_iron" },

    // Gang Hideouts (Enterable Interiors + Side Activity Raid!)
    { id: "hideout_vipers", kind: "hideout", name: "Vipers Back-Alley Hideout", townId: "downtown", x: 9525, y: 5165, color: "#16a34a", badge: "GANG", interiorId: "int_hideout_vipers", bounty: 450, faction: "vipers" },
    { id: "hideout_hills", kind: "hideout", name: "Hillside Syndicate Compound", townId: "residential", x: 4640, y: 5690, color: "#eab308", badge: "GANG", interiorId: "int_hideout_hills", bounty: 650, faction: "hills" }
  ];

  function createLocationsSystem(deps) {
    var player = deps.player;
    var saveSystem = deps.saveSystem;
    var activeInterior = null;
    var returnPos = null;
    var exitCooldown = 0;

    function isInteriorPointClear(interiorId, x, y, radius) {
      var room = INTERIORS[interiorId] || activeInterior;
      if (!room) return true;
      var b = room.bounds;
      if (x - radius < b.x + 22 || x + radius > b.x + b.w - 22 || y - radius < b.y + 22 || y + radius > b.y + b.h - 22) {
        return false;
      }
      for (var i = 0; i < room.walls.length; i++) {
        var w = room.walls[i];
        var cx = Math.max(w.x, Math.min(x, w.x + w.w));
        var cy = Math.max(w.y, Math.min(y, w.y + w.h));
        if (Math.hypot(x - cx, y - cy) < radius) return false;
      }
      return true;
    }

    function moveCircleInterior(x, y, dx, dy, radius) {
      if (!activeInterior) return { x: x + dx, y: y + dy };
      var nx = x + dx;
      var ny = y + dy;
      if (isInteriorPointClear(activeInterior.id, nx, ny, radius)) {
        return { x: nx, y: ny };
      }
      var resX = x;
      var resY = y;
      if (isInteriorPointClear(activeInterior.id, nx, y, radius)) resX = nx;
      if (isInteriorPointClear(activeInterior.id, resX, ny, radius)) resY = ny;
      return { x: resX, y: resY };
    }

    function enterInterior(loc, combat) {
      var template = INTERIORS[loc.interiorId];
      if (!template) return null;
      if (player.state.inVehicle) return null;

      // Reset prop states on fresh entry
      for (var i = 0; i < template.props.length; i++) {
        template.props[i].used = false;
      }
      returnPos = { x: loc.x, y: loc.y + 28, locId: loc.id };
      activeInterior = {
        id: template.id,
        locId: loc.id,
        locKind: loc.kind,
        name: loc.name,
        bounds: template.bounds,
        floorColor: template.floorColor,
        wallColor: template.wallColor,
        walls: template.walls,
        props: template.props,
        spawn: template.spawn,
        exitDoor: template.exitDoor
      };
      player.state.x = template.spawn.x;
      player.state.y = template.spawn.y - 12;
      player.state.vx = 0;
      player.state.vy = 0;
      exitCooldown = 0.8;

      if (combat) {
        combat.clearInteriorEntities(activeInterior.id);
        if (loc.kind === "hideout") {
          for (var g = 0; g < 4; g++) {
            combat.spawnEnemy({
              faction: loc.faction || "vipers",
              x: template.bounds.x + 120 + g * 85,
              y: template.bounds.y + 100 + (g % 2) * 80,
              interiorId: activeInterior.id,
              missionTag: "hideout_" + loc.id,
              aggro: true
            });
          }
        } else if (loc.kind === "bank") {
          for (var b = 0; b < 3; b++) {
            combat.spawnEnemy({
              faction: "guard",
              x: template.bounds.x + 140 + b * 125,
              y: template.bounds.y + 115,
              interiorId: activeInterior.id,
              aggro: false
            });
          }
        }
      }
      return activeInterior;
    }

    function exitInterior(combat) {
      if (!activeInterior) return null;
      var intId = activeInterior.id;
      var ret = returnPos || { x: 7575, y: 4650 };
      player.state.x = ret.x;
      player.state.y = ret.y;
      player.state.vx = 0;
      player.state.vy = 0;
      if (combat) combat.clearInteriorEntities(intId);
      activeInterior = null;
      returnPos = null;
      exitCooldown = 0.8;
      return ret;
    }

    function findNearbyLocation() {
      if (activeInterior) return null;
      var px = player.state.x;
      var py = player.state.y;
      var best = null;
      var bestDist = 54;
      for (var i = 0; i < LOCATIONS.length; i++) {
        var loc = LOCATIONS[i];
        var d = Math.hypot(px - loc.x, py - loc.y);
        if (d < bestDist) {
          bestDist = d;
          best = loc;
        }
      }
      return best;
    }

    function findNearbyInteriorProp() {
      if (!activeInterior) return null;
      var px = player.state.x;
      var py = player.state.y;
      for (var i = 0; i < activeInterior.props.length; i++) {
        var pr = activeInterior.props[i];
        if (Math.hypot(px - pr.x, py - pr.y) < 52) {
          return pr;
        }
      }
      var ex = activeInterior.exitDoor;
      if (Math.hypot(px - ex.x, py - ex.y) <= ex.radius + 12) {
        return { id: "exit_door", type: "exit", label: "Exit to Street" };
      }
      return null;
    }

    function update(dt) {
      if (exitCooldown > 0) exitCooldown = Math.max(0, exitCooldown - dt);
    }

    function drawWorldMarkers(ctx, viewMinX, viewMinY, viewMaxX, viewMaxY, pulse) {
      if (activeInterior) return;
      for (var i = 0; i < LOCATIONS.length; i++) {
        var loc = LOCATIONS[i];
        if (loc.x < viewMinX - 80 || loc.x > viewMaxX + 80 || loc.y < viewMinY - 80 || loc.y > viewMaxY + 80) continue;

        ctx.save();
        ctx.translate(loc.x, loc.y);
        var r = 18 + Math.sin(pulse * 3 + i) * 2.5;
        ctx.strokeStyle = loc.color;
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = loc.color;
        ctx.font = "bold 8px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(loc.badge, 0, 0.5);
        ctx.restore();
      }
    }

    function drawInterior(ctx, viewW, viewH, camera) {
      if (!activeInterior) return;
      ctx.save();
      ctx.fillStyle = "#060913";
      ctx.fillRect(0, 0, viewW, viewH);

      ctx.translate(viewW * 0.5, viewH * 0.5);
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-camera.x, -camera.y);

      var b = activeInterior.bounds;
      ctx.fillStyle = activeInterior.floorColor;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      // Subtle floor tile grid
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      for (var gx = b.x; gx <= b.x + b.w; gx += 40) {
        ctx.beginPath(); ctx.moveTo(gx, b.y); ctx.lineTo(gx, b.y + b.h); ctx.stroke();
      }
      for (var gy = b.y; gy <= b.y + b.h; gy += 40) {
        ctx.beginPath(); ctx.moveTo(b.x, gy); ctx.lineTo(b.x + b.w, gy); ctx.stroke();
      }

      // Walls
      ctx.fillStyle = activeInterior.wallColor;
      for (var i = 0; i < activeInterior.walls.length; i++) {
        var w = activeInterior.walls[i];
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = "rgba(15,23,42,0.7)";
        ctx.lineWidth = 2;
        ctx.strokeRect(w.x, w.y, w.w, w.h);
      }

      // Props
      for (var p = 0; p < activeInterior.props.length; p++) {
        var pr = activeInterior.props[p];
        ctx.fillStyle = pr.used ? "#475569" : pr.color;
        ctx.fillRect(pr.x - pr.w * 0.5, pr.y - pr.h * 0.5, pr.w, pr.h);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(pr.x - pr.w * 0.5, pr.y - pr.h * 0.5, pr.w, pr.h);
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(pr.used ? "DONE" : pr.label, pr.x, pr.y - pr.h * 0.5 - 6);
      }

      // Exit Door
      var ex = activeInterior.exitDoor;
      ctx.fillStyle = "rgba(34, 197, 94, 0.25)";
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "#bbf7d0";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("EXIT", ex.x, ex.y + 3);
      ctx.restore();
    }

    return {
      LOCATIONS: LOCATIONS,
      INTERIORS: INTERIORS,
      getActiveInterior: function () { return activeInterior; },
      canExitNow: function () { return exitCooldown <= 0; },
      getReturnWorldPos: function () { return returnPos; },
      isInteriorPointClear: isInteriorPointClear,
      moveCircleInterior: moveCircleInterior,
      enterInterior: enterInterior,
      exitInterior: exitInterior,
      findNearbyLocation: findNearbyLocation,
      findNearbyInteriorProp: findNearbyInteriorProp,
      update: update,
      drawWorldMarkers: drawWorldMarkers,
      drawInterior: drawInterior
    };
  }

  CC.Locations = { create: createLocationsSystem };
})(typeof window !== "undefined" ? window : globalThis);
