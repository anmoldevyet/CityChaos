(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  function createPoliceSystem(deps) {
    var world = deps.world;
    var collision = deps.collision;
    var player = deps.player;
    var vehicles = deps.vehicles;
    var combat = deps.combat;
    var locations = null;
    var specs = CC.VehicleSpecs || {};
    var policeSpec = specs.sedan || specs.sports || Object.values(specs)[0];

    var wantedLevel = 0;
    var heat = 0; // 0..500 maps cleanly to 0..5 stars
    var escapeTimer = 0;
    var spawnCooldown = 0;
    var officers = [];
    var cruisers = [];
    var nextId = 1;
    var lockedFloor = 0;

    function setLocations(loc) { locations = loc; }

    function recalcStars() {
      var target = 0;
      if (heat >= 400) target = 5;
      else if (heat >= 280) target = 4;
      else if (heat >= 180) target = 3;
      else if (heat >= 95) target = 2;
      else if (heat >= 25) target = 1;
      wantedLevel = Math.max(lockedFloor, target);
    }

    function addWanted(starsOrHeat, isStars) {
      if (isStars) {
        var thresholds = [0, 40, 110, 200, 305, 430];
        var s = Math.max(0, Math.min(5, Math.floor(starsOrHeat)));
        heat = Math.max(heat, thresholds[s]);
      } else {
        heat = Math.min(500, heat + starsOrHeat);
      }
      escapeTimer = 0;
      recalcStars();
    }

    function setMinimumWanted(stars) {
      lockedFloor = Math.max(0, Math.min(5, Math.floor(stars || 0)));
      if (lockedFloor > wantedLevel) addWanted(lockedFloor, true);
      recalcStars();
    }

    function clearWanted() {
      lockedFloor = 0;
      heat = 0;
      wantedLevel = 0;
      escapeTimer = 0;
      despawnAll();
    }

    function reportCrime(type, x, y) {
      var gain = 14;
      if (type === "gunfire") gain = 12;
      else if (type === "assault_civilian") gain = 32;
      else if (type === "assault_guard") gain = 28;
      else if (type === "shoot_cop") gain = 48;
      else if (type === "bank_alarm") gain = 125;
      else if (type === "explosion") gain = 55;
      addWanted(gain, false);
    }

    function despawnAll() {
      officers = [];
      for (var i = 0; i < cruisers.length; i++) {
        vehicles.removeVehicle(cruisers[i].vehicle);
      }
      cruisers = [];
    }

    function spawnOfficerNear(px, py, interiorId) {
      for (var attempt = 0; attempt < 8; attempt++) {
        var ang = Math.random() * Math.PI * 2;
        var dist = interiorId ? (170 + Math.random() * 120) : (280 + Math.random() * 180);
        var sx = px + Math.cos(ang) * dist;
        var sy = py + Math.sin(ang) * dist;
        var clear = interiorId && locations
          ? locations.isInteriorPointClear(interiorId, sx, sy, 13)
          : (collision.isCircleClear(sx, sy, 13) && !collision.isBlockedByWater(sx, sy, 13));
        if (clear) {
          officers.push({
            id: "cop_" + (nextId++),
            x: sx,
            y: sy,
            angle: Math.atan2(py - sy, px - sx),
            radius: 12,
            hp: 75 + wantedLevel * 12,
            maxHp: 75 + wantedLevel * 12,
            cooldown: 0.6,
            hitFlash: 0,
            muzzleFlash: 0,
            anim: CC.CharAnimator ? CC.CharAnimator.createAnimState() : null,
            interiorId: interiorId || null
          });
          return true;
        }
      }
      return false;
    }

    function spawnCruiserNear(px, py) {
      var rg = global.CC && global.CC.RoadGraph;
      for (var attempt = 0; attempt < 10; attempt++) {
        var ang = Math.random() * Math.PI * 2;
        var dist = 420 + Math.random() * 240;
        var sx = px + Math.cos(ang) * dist;
        var sy = py + Math.sin(ang) * dist;
        var roadDist = world.roads ? world.roads.minDistToRoad(sx, sy) : 0;
        if (roadDist < 42 && !collision.isBlockedByWater(sx, sy, 16)) {
          var vAng = Math.atan2(py - sy, px - sx);
          var veh = vehicles.createTrafficVehicle("sedan", sx, sy, vAng, 0);
          if (!veh) continue;
          veh.state.color = "#0f172a";
          veh.state.isPolice = true;
          veh.state.maxHealth = 170 + wantedLevel * 30;
          veh.state.health = veh.state.maxHealth;
          cruisers.push({
            vehicle: veh,
            deployed: false,
            shootCooldown: 1.0
          });
          return true;
        }
      }
      return false;
    }

    function checkBulletHit(x, y, radius, damage, interiorId) {
      for (var i = officers.length - 1; i >= 0; i--) {
        var c = officers[i];
        if ((c.interiorId || null) !== (interiorId || null)) continue;
        if (Math.hypot(c.x - x, c.y - y) <= c.radius + radius) {
          c.hp -= damage;
          c.hitFlash = 0.16;
          if (CC.CharAnimator && c.anim) CC.CharAnimator.triggerHurt(c.anim);
          reportCrime("shoot_cop", x, y);
          if (c.hp <= 0) {
            combat.spawnDrop("ammo", c.x, c.y, 10, c.interiorId);
            officers.splice(i, 1);
          }
          return true;
        }
      }
      return false;
    }

    function damageInRadius(x, y, radius, damage) {
      for (var i = officers.length - 1; i >= 0; i--) {
        var c = officers[i];
        var d = Math.hypot(c.x - x, c.y - y);
        if (d <= radius) {
          c.hp -= damage * (1 - d / (radius * 1.4));
          c.hitFlash = 0.14;
          if (c.hp <= 0) officers.splice(i, 1);
        }
      }
    }

    function moveOfficer(c, dx, dy) {
      var interiorId = c.interiorId;
      var nx = c.x + dx;
      var ny = c.y + dy;
      var okBoth = interiorId && locations
        ? locations.isInteriorPointClear(interiorId, nx, ny, c.radius)
        : (collision.isCircleClear(nx, ny, c.radius) && !collision.isBlockedByWater(nx, ny, c.radius));
      if (okBoth) { c.x = nx; c.y = ny; return; }
      var okX = interiorId && locations
        ? locations.isInteriorPointClear(interiorId, nx, c.y, c.radius)
        : (collision.isCircleClear(nx, c.y, c.radius) && !collision.isBlockedByWater(nx, c.y, c.radius));
      if (okX) c.x = nx;
      var okY = interiorId && locations
        ? locations.isInteriorPointClear(interiorId, c.x, ny, c.radius)
        : (collision.isCircleClear(c.x, ny, c.radius) && !collision.isBlockedByWater(c.x, ny, c.radius));
      if (okY) c.y = ny;
    }

    function update(dt) {
      if (wantedLevel <= 0) {
        if (officers.length > 0 || cruisers.length > 0) despawnAll();
        return;
      }

      var activeInt = locations ? locations.getActiveInterior() : null;
      var activeIntId = activeInt ? activeInt.id : null;
      var px = player.state.x;
      var py = player.state.y;

      var targetOfficers = Math.min(7, 1 + wantedLevel);
      var targetCruisers = activeInt ? 0 : Math.min(4, Math.ceil(wantedLevel * 0.75));

      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        spawnCooldown = Math.max(1.2, 3.2 - wantedLevel * 0.4);
        var activeOfficers = officers.filter(function (c) { return (c.interiorId || null) === activeIntId; }).length;
        if (activeOfficers < targetOfficers) {
          spawnOfficerNear(px, py, activeIntId);
        }
        if (!activeInt && cruisers.length < targetCruisers) {
          spawnCruiserNear(px, py);
        }
      }

      var anyPoliceNear = false;

      // Update cruisers
      for (var ci = cruisers.length - 1; ci >= 0; ci--) {
        var cr = cruisers[ci];
        var vst = cr.vehicle.state;
        if (vst.health <= 0 || activeInt || Math.hypot(vst.x - px, vst.y - py) > 1500) {
          vehicles.removeVehicle(cr.vehicle);
          cruisers.splice(ci, 1);
          continue;
        }
        vst.sirenPhase += dt * 8;
        var dx = px - vst.x;
        var dy = py - vst.y;
        var dist = Math.hypot(dx, dy);
        if (dist < 420) anyPoliceNear = true;

        var targetAngle = Math.atan2(dy, dx);
        var diff = Math.atan2(Math.sin(targetAngle - vst.angle), Math.cos(targetAngle - vst.angle));
        var maxSteer = 2.4 * dt;
        vst.angle += Math.max(-maxSteer, Math.min(maxSteer, diff));

        var desiredSpeed = dist > 160 ? (190 + wantedLevel * 22) : 0;
        if (dist <= 165 && !cr.deployed && officers.length < targetOfficers + 2) {
          cr.deployed = true;
          spawnOfficerNear(vst.x + 26, vst.y, null);
        }
        vst.speed += (desiredSpeed - vst.speed) * Math.min(1, dt * 3.5);
        if (vst.speed > 5) {
          var mvx = Math.cos(vst.angle) * vst.speed * dt;
          var mvy = Math.sin(vst.angle) * vst.speed * dt;
          if (collision.isVehicleAreaClear(vst.x + mvx, vst.y + mvy, vst.angle, vst.halfLength, vst.halfWidth)) {
            vst.x += mvx;
            vst.y += mvy;
          } else {
            vst.angle += 0.65 * dt;
          }
        }
      }

      // Update foot officers
      for (var oi = officers.length - 1; oi >= 0; oi--) {
        var c = officers[oi];
        if ((c.interiorId || null) !== activeIntId) continue;
        if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
        if (c.muzzleFlash > 0) c.muzzleFlash = Math.max(0, c.muzzleFlash - dt);
        if (c.cooldown > 0) c.cooldown = Math.max(0, c.cooldown - dt);

        var prevCx = c.x;
        var prevCy = c.y;
        var d = Math.hypot(px - c.x, py - c.y);
        if (!c.interiorId && d > 1100) {
          officers.splice(oi, 1);
          continue;
        }
        if (d < 400) anyPoliceNear = true;

        var ang = Math.atan2(py - c.y, px - c.x);
        c.angle = ang;
        if (d > 155) {
          var spd = 102 + wantedLevel * 8;
          moveOfficer(c, Math.cos(ang) * spd * dt, Math.sin(ang) * spd * dt);
        }

        if (!player.state.downed && d < 320 && c.cooldown <= 0) {
          c.cooldown = Math.max(0.45, 1.05 - wantedLevel * 0.1);
          c.muzzleFlash = 0.08;
          if (CC.CharAnimator && c.anim) CC.CharAnimator.triggerShoot(c.anim);
          combat.spawnProjectile({
            x: c.x + Math.cos(ang) * 15,
            y: c.y + Math.sin(ang) * 15,
            angle: ang + (Math.random() - 0.5) * 0.14,
            speed: 580,
            range: 340,
            damage: 8 + wantedLevel * 2,
            ownerType: "police",
            color: "#38bdf8",
            interiorId: c.interiorId
          });
        }
        if (CC.CharAnimator && c.anim) {
          var cSpd = Math.hypot(c.x - prevCx, c.y - prevCy) / Math.max(0.001, dt);
          CC.CharAnimator.updateAnimState(c.anim, dt, {
            speed: cSpd,
            maxWalkSpeed: 75,
            isRunning: cSpd > 82,
            aimAngle: c.angle,
            moveAngle: c.angle
          });
        }
      }

      // Wanted decay when player escapes line of sight
      if (!anyPoliceNear && lockedFloor === 0) {
        escapeTimer += dt;
        if (escapeTimer > 5.5) {
          heat = Math.max(0, heat - dt * 22);
          recalcStars();
        }
      } else {
        escapeTimer = 0;
      }
    }

    function draw(ctx, viewMinX, viewMinY, viewMaxX, viewMaxY) {
      var activeInt = locations ? locations.getActiveInterior() : null;
      var activeIntId = activeInt ? activeInt.id : null;

      for (var i = 0; i < officers.length; i++) {
        var c = officers[i];
        if ((c.interiorId || null) !== activeIntId) continue;
        if (c.x < viewMinX - 30 || c.x > viewMaxX + 30 || c.y < viewMinY - 30 || c.y > viewMaxY + 30) continue;

        if (CC.CharAnimator && CC.Characters) {
          CC.CharAnimator.drawCharacter(ctx, {
            x: c.x,
            y: c.y,
            aimAngle: c.angle,
            anim: c.anim,
            role: CC.Characters.ROLES.officer,
            weaponId: "pistol",
            muzzleFlash: c.muzzleFlash,
            hitFlash: c.hitFlash,
            ringColor: "#38bdf8",
            zoom: 1
          });
        }
      }
    }

    return {
      setLocations: setLocations,
      addWanted: addWanted,
      setMinimumWanted: setMinimumWanted,
      clearWanted: clearWanted,
      reportCrime: reportCrime,
      getWantedLevel: function () { return wantedLevel; },
      getOfficers: function () { return officers; },
      isEvading: function () { return wantedLevel > 0 && escapeTimer > 2.0; },
      checkBulletHit: checkBulletHit,
      damageInRadius: damageInRadius,
      update: update,
      draw: draw
    };
  }

  CC.PoliceSystem = { create: createPoliceSystem };
})(typeof window !== "undefined" ? window : globalThis);
