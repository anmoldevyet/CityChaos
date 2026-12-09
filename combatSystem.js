(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  var FACTIONS = {
    vipers: { id: "vipers", name: "Bay Vipers", color: "#16a34a", weapon: "pistol", hp: 70, range: 280, fireRate: 1.4 },
    hills: { id: "hills", name: "Hillside Syndicate", color: "#eab308", weapon: "smg", hp: 85, range: 300, fireRate: 3.0 },
    neon: { id: "neon", name: "Neon Kings", color: "#ec4899", weapon: "smg", hp: 90, range: 300, fireRate: 3.2 },
    foundry: { id: "foundry", name: "Ironworks Crew", color: "#ea580c", weapon: "shotgun", hp: 110, range: 230, fireRate: 1.1 },
    docks: { id: "docks", name: "Port Cartel", color: "#06b6d4", weapon: "rifle", hp: 115, range: 360, fireRate: 2.6 },
    redwood: { id: "redwood", name: "Redwood Outfit", color: "#84cc16", weapon: "rifle", hp: 125, range: 380, fireRate: 2.8 },
    vercetti: { id: "vercetti", name: "Vercetti Family", color: "#3b82f6", weapon: "smg", hp: 120, range: 320, fireRate: 3.0 },
    guard: { id: "guard", name: "Security Guard", color: "#64748b", weapon: "pistol", hp: 80, range: 290, fireRate: 1.5 },
    boss: { id: "boss", name: "Syndicate Boss", color: "#dc2626", weapon: "rifle", hp: 280, range: 390, fireRate: 3.8 }
  };

  var TERRITORIES = [
    { id: "t_vipers", faction: "vipers", townId: "downtown", x: 9525, y: 5165, radius: 520, hostile: false },
    { id: "t_hills", faction: "hills", townId: "residential", x: 4640, y: 5690, radius: 520, hostile: false },
    { id: "t_neon", faction: "neon", townId: "commercial", x: 2930, y: 8555, radius: 500, hostile: false },
    { id: "t_foundry", faction: "foundry", townId: "industrial", x: 11900, y: 5200, radius: 560, hostile: false },
    { id: "t_docks", faction: "docks", townId: "harbour", x: 11670, y: 10650, radius: 560, hostile: true },
    { id: "t_redwood", faction: "redwood", townId: "countryside", x: 12600, y: 1750, radius: 580, hostile: true }
  ];

  function createCombatSystem(deps) {
    var world = deps.world;
    var collision = deps.collision;
    var player = deps.player;
    var vehicles = deps.vehicles;
    var pedestrians = deps.pedestrians;
    var saveSystem = deps.saveSystem;
    var audio = deps.audio;
    var policeSystem = null;
    var locations = null;
    var onEvent = null;

    var projectiles = [];
    var explosions = [];
    var particles = [];
    var casings = [];
    var scorches = [];
    var popups = [];
    var drops = [];
    var enemies = [];
    var nextId = 1;
    var screenShake = 0;

    var fireCooldown = 0;
    var reloadTimer = 0;
    var reloadingWeaponId = null;
    var territoryTimer = 0;
    var hostileFactions = {};
    var killedTotal = 0;

    function setPoliceSystem(ps) { policeSystem = ps; }
    function setLocations(loc) { locations = loc; }
    function setEventHandler(fn) { onEvent = fn; }

    function emit(type, payload) {
      if (onEvent) onEvent(type, payload);
    }

    function getEquippedSpec() {
      var id = saveSystem.getState().equippedWeapon || "pistol";
      return CC.Weapons.getSpec(id);
    }

    function getWeaponState(id) {
      var st = saveSystem.getState();
      return st.weapons[id || st.equippedWeapon];
    }

    function selectWeapon(idOrSlot) {
      var targetId = idOrSlot;
      if (typeof idOrSlot === "number") {
        targetId = CC.Weapons.ORDER[idOrSlot - 1] || null;
      }
      if (!targetId) return false;
      var st = saveSystem.getState();
      if (!st.weapons[targetId] || !st.weapons[targetId].unlocked) return false;
      if (st.equippedWeapon !== targetId) {
        st.equippedWeapon = targetId;
        player.state.equippedWeapon = targetId;
        reloadTimer = 0;
        reloadingWeaponId = null;
        saveSystem.save();
      }
      return true;
    }

    function cycleWeapon() {
      var st = saveSystem.getState();
      var order = CC.Weapons.ORDER;
      var idx = order.indexOf(st.equippedWeapon);
      for (var i = 1; i <= order.length; i++) {
        var next = order[(idx + i) % order.length];
        if (st.weapons[next] && st.weapons[next].unlocked) {
          return selectWeapon(next);
        }
      }
      return false;
    }

    function startReload() {
      var spec = getEquippedSpec();
      var w = getWeaponState(spec.id);
      if (!w || reloadTimer > 0) return false;
      if (w.mag >= spec.magSize || w.reserve <= 0) return false;
      reloadTimer = spec.reloadTime;
      reloadingWeaponId = spec.id;
      if (player && player.triggerReloadAnim) player.triggerReloadAnim(spec.reloadTime);
      if (audio) audio.playReload();
      return true;
    }

    function finishReload() {
      if (!reloadingWeaponId) return;
      var spec = CC.Weapons.getSpec(reloadingWeaponId);
      var w = getWeaponState(reloadingWeaponId);
      if (w) {
        var needed = Math.max(0, spec.magSize - w.mag);
        var take = Math.min(needed, w.reserve);
        w.mag += take;
        w.reserve -= take;
        saveSystem.save();
      }
      reloadingWeaponId = null;
      reloadTimer = 0;
    }

    function spawnExplosion(x, y, radius, damage, ownerType) {
      explosions.push({ x: x, y: y, radius: radius, life: 0.48, maxLife: 0.48 });
      if (scorches.length < 18) scorches.push({ x: x, y: y, radius: radius * 0.55, life: 14 });
      screenShake = Math.max(screenShake, 8);
      spawnSparkBurst(x, y, 14, "#f97316");
      if (audio) audio.playExplosion();
      for (var i = 0; i < enemies.length; i++) {
        var en = enemies[i];
        if (!en.alive || (ownerType === "player" && en.isAlly)) continue;
        var d = Math.hypot(en.x - x, en.y - y);
        if (d <= radius) {
          damageEnemy(en, damage * (1 - d / (radius * 1.4)), ownerType);
        }
      }
      if (policeSystem) {
        policeSystem.damageInRadius(x, y, radius, damage);
      }
      var pd = Math.hypot(player.state.x - x, player.state.y - y);
      if (pd <= radius && ownerType !== "player") {
        player.takeDamage(damage * 0.65 * (1 - pd / (radius * 1.3)));
      }
      if (!locations || !locations.getActiveInterior()) {
        for (var v = 0; v < vehicles.list.length; v++) {
          var veh = vehicles.list[v];
          var vd = Math.hypot(veh.state.x - x, veh.state.y - y);
          if (vd <= radius + 30) {
            veh.takeDamage(damage * 0.8);
          }
        }
      }
      if (ownerType === "player" && policeSystem) {
        policeSystem.reportCrime("explosion", x, y);
      }
    }

    function spawnSparkBurst(x, y, count, color) {
      for (var i = 0; i < count; i++) {
        if (particles.length >= 90) particles.shift();
        var a = Math.random() * Math.PI * 2;
        var spd = 45 + Math.random() * 140;
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.18 + Math.random() * 0.16,
          maxLife: 0.34,
          color: color || "#fde047"
        });
      }
    }

    function spawnPopup(x, y, text, color) {
      if (popups.length >= 22) popups.shift();
      popups.push({ x: x, y: y, vy: -32, text: text, color: color || "#f8fafc", life: 0.72, maxLife: 0.72 });
    }

    function spawnProjectile(opts) {
      projectiles.push({
        x: opts.x,
        y: opts.y,
        prevX: opts.x,
        prevY: opts.y,
        vx: Math.cos(opts.angle) * opts.speed,
        vy: Math.sin(opts.angle) * opts.speed,
        distLeft: opts.range,
        damage: opts.damage,
        ownerType: opts.ownerType || "player",
        color: opts.color || "#fde047",
        explosiveRadius: opts.explosiveRadius || 0,
        radius: opts.explosiveRadius > 0 ? 5 : 2.6,
        interiorId: opts.interiorId || null
      });
    }

    function tryFire(aimAngle, held, justPressed) {
      if (player.state.downed || player.state.inVehicle) return false;
      var spec = getEquippedSpec();
      var w = getWeaponState(spec.id);
      if (!w) return false;
      if (!spec.auto && !justPressed) return false;
      if (spec.auto && !held && !justPressed) return false;
      if (reloadTimer > 0 || fireCooldown > 0) return false;

      if (w.mag <= 0) {
        if (w.reserve > 0) startReload();
        return false;
      }

      w.mag -= 1;
      fireCooldown = spec.fireRate;
      player.state.aimAngle = aimAngle;
      if (player.triggerShootAnim) player.triggerShootAnim();
      else player.state.muzzleFlash = 0.08;
      screenShake = Math.max(screenShake, spec.id === "heavy" ? 5 : (spec.id === "shotgun" ? 3 : 1.4));
      if (audio) audio.playShot(spec.id);

      if (spec.id !== "heavy" && casings.length < 38) {
        var ejectAng = aimAngle + Math.PI * 0.5 + (Math.random() - 0.5) * 0.4;
        var ejectSpd = 45 + Math.random() * 40;
        casings.push({
          x: player.state.x + Math.cos(aimAngle) * 8,
          y: player.state.y + Math.sin(aimAngle) * 8,
          vx: Math.cos(ejectAng) * ejectSpd,
          vy: Math.sin(ejectAng) * ejectSpd,
          rot: Math.random() * Math.PI,
          life: 2.2
        });
      }

      var activeInt = locations ? locations.getActiveInterior() : null;
      var muzzleX = player.state.x + Math.cos(aimAngle) * 18;
      var muzzleY = player.state.y + Math.sin(aimAngle) * 18;

      for (var p = 0; p < spec.pellets; p++) {
        var spreadOffset = (Math.random() - 0.5) * spec.spread;
        spawnProjectile({
          x: muzzleX,
          y: muzzleY,
          angle: aimAngle + spreadOffset,
          speed: spec.projSpeed,
          range: spec.range,
          damage: spec.damage,
          ownerType: "player",
          color: spec.color,
          explosiveRadius: spec.explosiveRadius,
          interiorId: activeInt ? activeInt.id : null
        });
      }

      if (w.mag === 0 && w.reserve > 0) {
        startReload();
      } else {
        saveSystem.save();
      }

      // Noise alert for nearby enemies, gangs, pedestrians & police
      alertNearbyOnGunshot(player.state.x, player.state.y, spec.noiseRadius);
      if (!activeInt && policeSystem && Math.random() < 0.35) {
        policeSystem.reportCrime("gunfire", player.state.x, player.state.y);
      }
      return true;
    }

    function alertNearbyOnGunshot(x, y, radius) {
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (!e.alive || e.isAlly) continue;
        if (Math.hypot(e.x - x, e.y - y) <= radius) {
          e.aggro = true;
          e.alertTimer = 14;
        }
      }
      if (!locations || !locations.getActiveInterior()) {
        if (pedestrians && typeof pedestrians.alertPanic === "function") {
          pedestrians.alertPanic(x, y, Math.min(420, radius * 0.6));
        }
      }
    }

    function spawnEnemy(opts) {
      var fac = FACTIONS[opts.faction || "vipers"] || FACTIONS.vipers;
      var hp = opts.hp || fac.hp;
      var enemy = {
        id: "en_" + (nextId++),
        faction: fac.id,
        name: opts.name || fac.name,
        color: opts.color || fac.color,
        x: opts.x,
        y: opts.y,
        angle: opts.angle || 0,
        radius: opts.radius || 12,
        hp: hp,
        maxHp: hp,
        weapon: opts.weapon || fac.weapon,
        range: opts.range || fac.range,
        fireRate: opts.fireRate || fac.fireRate,
        speed: opts.speed || (opts.isAlly ? 115 : 88 + Math.random() * 22),
        aggro: Boolean(opts.aggro !== undefined ? opts.aggro : true),
        isAlly: Boolean(opts.isAlly),
        missionTag: opts.missionTag || null,
        interiorId: opts.interiorId || null,
        isAmbient: Boolean(opts.isAmbient),
        territoryId: opts.territoryId || null,
        patrolOriginX: opts.x,
        patrolOriginY: opts.y,
        patrolTargetX: opts.x,
        patrolTargetY: opts.y,
        patrolTimer: 1 + Math.random() * 2,
        cooldown: 0.4 + Math.random() * 0.6,
        hitFlash: 0,
        muzzleFlash: 0,
        alertTimer: 0,
        alive: true,
        defeatTimer: 0,
        knockVx: 0,
        knockVy: 0,
        anim: CC.CharAnimator ? CC.CharAnimator.createAnimState() : null,
        cashDrop: opts.cashDrop !== undefined ? opts.cashDrop : (25 + Math.floor(Math.random() * 35))
      };
      enemies.push(enemy);
      return enemy;
    }

    function clearMissionEnemies(tag) {
      enemies = enemies.filter(function (e) {
        if (!e.missionTag) return true;
        if (tag && e.missionTag !== tag) return true;
        return false;
      });
    }

    function clearInteriorEntities(interiorId) {
      enemies = enemies.filter(function (e) {
        return e.interiorId !== interiorId;
      });
      projectiles = projectiles.filter(function (p) {
        return p.interiorId !== interiorId;
      });
      drops = drops.filter(function (d) {
        return d.interiorId !== interiorId;
      });
    }

    function spawnDrop(type, x, y, value, interiorId) {
      drops.push({
        id: "drp_" + (nextId++),
        type: type,
        x: x,
        y: y,
        value: value,
        life: 45,
        interiorId: interiorId || null
      });
    }

    function damageEnemy(enemy, amount, attackerType) {
      if (!enemy.alive) return;
      enemy.hp -= amount;
      enemy.hitFlash = 0.16;
      if (CC.CharAnimator && enemy.anim) CC.CharAnimator.triggerHurt(enemy.anim);
      var kAng = Math.atan2(enemy.y - player.state.y, enemy.x - player.state.x);
      enemy.knockVx = Math.cos(kAng) * 95;
      enemy.knockVy = Math.sin(kAng) * 95;
      spawnSparkBurst(enemy.x, enemy.y, 4, "#ef4444");
      spawnPopup(enemy.x, enemy.y - 22, "-" + Math.max(1, Math.round(amount)), "#fca5a5");
      if (attackerType === "player") {
        enemy.aggro = true;
        hostileFactions[enemy.faction] = 28;
        for (var i = 0; i < enemies.length; i++) {
          var peer = enemies[i];
          if (peer.alive && !peer.isAlly && peer.faction === enemy.faction && Math.hypot(peer.x - enemy.x, peer.y - enemy.y) < 420) {
            peer.aggro = true;
          }
        }
      }
      if (audio) audio.playHit();
      if (enemy.hp <= 0) {
        enemy.hp = 0;
        enemy.alive = false;
        enemy.defeatTimer = 0.65;
        spawnPopup(enemy.x, enemy.y - 30, "KO!", "#fde047");
        killedTotal++;
        if (enemy.cashDrop > 0) {
          spawnDrop("cash", enemy.x + (Math.random() - 0.5) * 14, enemy.y + (Math.random() - 0.5) * 14, enemy.cashDrop, enemy.interiorId);
        }
        if (Math.random() < 0.42) {
          spawnDrop("ammo", enemy.x + (Math.random() - 0.5) * 16, enemy.y + (Math.random() - 0.5) * 16, 12, enemy.interiorId);
        } else if (Math.random() < 0.25) {
          spawnDrop("health", enemy.x, enemy.y, 25, enemy.interiorId);
        }
        emit("enemy_killed", enemy);
        if (attackerType === "player" && policeSystem && enemy.faction === "guard") {
          policeSystem.reportCrime("assault_guard", enemy.x, enemy.y);
        }
      }
    }

    function isPointClear(x, y, radius, interiorId) {
      if (interiorId && locations) {
        return locations.isInteriorPointClear(interiorId, x, y, radius);
      }
      return collision.isCircleClear(x, y, radius) && !collision.isBlockedByWater(x, y, radius || 10);
    }

    function isProjectileClear(x, y, radius, interiorId) {
      if (interiorId && locations) {
        return locations.isInteriorPointClear(interiorId, x, y, radius);
      }
      return collision.isCircleClear(x, y, radius);
    }

    function moveActor(actor, dx, dy, interiorId) {
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return;
      var nx = actor.x + dx;
      var ny = actor.y + dy;
      if (isPointClear(nx, ny, actor.radius, interiorId)) {
        actor.x = nx;
        actor.y = ny;
        return;
      }
      if (isPointClear(nx, actor.y, actor.radius, interiorId)) {
        actor.x = nx;
      }
      if (isPointClear(actor.x, ny, actor.radius, interiorId)) {
        actor.y = ny;
      }
    }

    function updateAmbientGangs(dt) {
      var activeInt = locations ? locations.getActiveInterior() : null;
      if (activeInt) return;
      var px = player.state.x;
      var py = player.state.y;

      var fKeys = Object.keys(hostileFactions);
      for (var fi = 0; fi < fKeys.length; fi++) {
        hostileFactions[fKeys[fi]] -= dt;
        if (hostileFactions[fKeys[fi]] <= 0) delete hostileFactions[fKeys[fi]];
      }

      // Despawn distant ambient gang members
      enemies = enemies.filter(function (e) {
        if (!e.isAmbient) return e.alive;
        if (!e.alive) return false;
        return Math.hypot(e.x - px, e.y - py) < 1750;
      });

      territoryTimer -= dt;
      if (territoryTimer > 0) return;
      territoryTimer = 2.0;

      for (var t = 0; t < TERRITORIES.length; t++) {
        var ter = TERRITORIES[t];
        var dist = Math.hypot(ter.x - px, ter.y - py);
        if (dist > 1300) continue;
        var count = 0;
        for (var i = 0; i < enemies.length; i++) {
          if (enemies[i].isAmbient && enemies[i].territoryId === ter.id) count++;
        }
        while (count < 3) {
          var ang = Math.random() * Math.PI * 2;
          var r = 60 + Math.random() * 210;
          var sx = ter.x + Math.cos(ang) * r;
          var sy = ter.y + Math.sin(ang) * r;
          if (isPointClear(sx, sy, 14, null)) {
            spawnEnemy({
              faction: ter.faction,
              x: sx,
              y: sy,
              isAmbient: true,
              territoryId: ter.id,
              aggro: ter.hostile || Boolean(hostileFactions[ter.faction])
            });
          }
          count++;
        }
      }
    }

    function updateEnemies(dt) {
      var activeInt = locations ? locations.getActiveInterior() : null;
      var activeIntId = activeInt ? activeInt.id : null;
      var px = player.state.x;
      var py = player.state.y;

      for (var i = enemies.length - 1; i >= 0; i--) {
        var e = enemies[i];
        if (!e.alive) {
          if (e.defeatTimer > 0) {
            e.defeatTimer -= dt;
            if (CC.CharAnimator && e.anim) {
              CC.CharAnimator.updateAnimState(e.anim, dt, { speed: 0, downed: true, aimAngle: e.angle, moveAngle: e.angle });
            }
            continue;
          }
          enemies.splice(i, 1);
          continue;
        }
        if ((e.interiorId || null) !== activeIntId) continue;

        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
        if (e.muzzleFlash > 0) e.muzzleFlash = Math.max(0, e.muzzleFlash - dt);
        if (e.cooldown > 0) e.cooldown = Math.max(0, e.cooldown - dt);
        if (Math.abs(e.knockVx) > 2 || Math.abs(e.knockVy) > 2) {
          moveActor(e, e.knockVx * dt, e.knockVy * dt, e.interiorId);
          e.knockVx *= Math.exp(-10 * dt);
          e.knockVy *= Math.exp(-10 * dt);
        }

        var prevEx = e.x;
        var prevEy = e.y;

        if (e.isAlly) {
          // Allies help player fight nearest hostile enemy
          var targetEn = null;
          var bestD = 480;
          for (var j = 0; j < enemies.length; j++) {
            var cand = enemies[j];
            if (!cand.alive || cand.isAlly || (cand.interiorId || null) !== activeIntId) continue;
            var cd = Math.hypot(cand.x - e.x, cand.y - e.y);
            if (cd < bestD) { bestD = cd; targetEn = cand; }
          }
          if (targetEn) {
            var aAng = Math.atan2(targetEn.y - e.y, targetEn.x - e.x);
            e.angle = aAng;
            if (bestD > 190) {
              moveActor(e, Math.cos(aAng) * e.speed * dt, Math.sin(aAng) * e.speed * dt, e.interiorId);
            }
            if (bestD <= e.range && e.cooldown <= 0) {
              e.cooldown = 1 / e.fireRate;
              e.muzzleFlash = 0.08;
              if (CC.CharAnimator && e.anim) CC.CharAnimator.triggerShoot(e.anim);
              spawnProjectile({
                x: e.x + Math.cos(aAng) * 16,
                y: e.y + Math.sin(aAng) * 16,
                angle: aAng + (Math.random() - 0.5) * 0.09,
                speed: 620,
                range: e.range,
                damage: 14,
                ownerType: "ally",
                color: "#60a5fa",
                interiorId: e.interiorId
              });
            }
          } else {
            var dp = Math.hypot(px - e.x, py - e.y);
            if (dp > 110) {
              var fpAng = Math.atan2(py - e.y, px - e.x);
              e.angle = fpAng;
              moveActor(e, Math.cos(fpAng) * e.speed * dt, Math.sin(fpAng) * e.speed * dt, e.interiorId);
            }
          }
          continue;
        }

        var dToPlayer = Math.hypot(px - e.x, py - e.y);
        if (!e.aggro && hostileFactions[e.faction]) e.aggro = true;
        if (!e.aggro && e.isAmbient && dToPlayer < 165) {
          // Warning zone: armed player in gang turf provokes hostility
          if (player.state.muzzleFlash > 0) e.aggro = true;
        }

        if (!e.aggro) {
          e.patrolTimer -= dt;
          if (e.patrolTimer <= 0) {
            e.patrolTimer = 2.5 + Math.random() * 2.5;
            var pa = Math.random() * Math.PI * 2;
            e.patrolTargetX = e.patrolOriginX + Math.cos(pa) * 95;
            e.patrolTargetY = e.patrolOriginY + Math.sin(pa) * 95;
          }
          var pdx = e.patrolTargetX - e.x;
          var pdy = e.patrolTargetY - e.y;
          var pdist = Math.hypot(pdx, pdy);
          if (pdist > 10) {
            e.angle = Math.atan2(pdy, pdx);
            moveActor(e, (pdx / pdist) * 38 * dt, (pdy / pdist) * 38 * dt, e.interiorId);
          }
          if (CC.CharAnimator && e.anim) {
            CC.CharAnimator.updateAnimState(e.anim, dt, { speed: Math.hypot(e.x - prevEx, e.y - prevEy) / Math.max(0.001, dt), maxWalkSpeed: 70, isRunning: false, aimAngle: e.angle, moveAngle: e.angle });
          }
          continue;
        }

        if (dToPlayer > 920) continue;
        var angToP = Math.atan2(py - e.y, px - e.x);
        e.angle = angToP;
        var preferredMin = e.range * 0.45;
        if (dToPlayer > preferredMin) {
          moveActor(e, Math.cos(angToP) * e.speed * dt, Math.sin(angToP) * e.speed * dt, e.interiorId);
        } else if (dToPlayer < preferredMin * 0.65) {
          moveActor(e, -Math.cos(angToP) * e.speed * 0.55 * dt, -Math.sin(angToP) * e.speed * 0.55 * dt, e.interiorId);
        } else {
          var strafe = (e.id.charCodeAt(3) % 2 === 0 ? 1 : -1) * Math.PI * 0.5;
          moveActor(e, Math.cos(angToP + strafe) * e.speed * 0.45 * dt, Math.sin(angToP + strafe) * e.speed * 0.45 * dt, e.interiorId);
        }

        if (!player.state.downed && dToPlayer <= e.range && e.cooldown <= 0) {
          var spec = CC.Weapons.getSpec(e.weapon);
          e.cooldown = Math.max(0.32, spec.fireRate * 2.2);
          e.muzzleFlash = 0.08;
          if (CC.CharAnimator && e.anim) CC.CharAnimator.triggerShoot(e.anim);
          var pellets = e.weapon === "shotgun" ? 3 : 1;
          var dmg = e.weapon === "rifle" ? 13 : (e.weapon === "shotgun" ? 9 : 10);
          for (var sp = 0; sp < pellets; sp++) {
            spawnProjectile({
              x: e.x + Math.cos(angToP) * 16,
              y: e.y + Math.sin(angToP) * 16,
              angle: angToP + (Math.random() - 0.5) * 0.18,
              speed: Math.min(620, spec.projSpeed * 0.75),
              range: e.range,
              damage: dmg,
              ownerType: "enemy",
              color: "#fb7185",
              interiorId: e.interiorId
            });
          }
        }
        if (CC.CharAnimator && e.anim) {
          var mvDist = Math.hypot(e.x - prevEx, e.y - prevEy);
          var mvSpd = mvDist / Math.max(0.001, dt);
          var mvAng = mvDist > 0.2 ? Math.atan2(e.y - prevEy, e.x - prevEx) : e.angle;
          CC.CharAnimator.updateAnimState(e.anim, dt, {
            speed: mvSpd,
            maxWalkSpeed: 75,
            isRunning: mvSpd > 82,
            aimAngle: e.angle,
            moveAngle: mvAng
          });
        }
      }
    }

    function updateProjectiles(dt) {
      var activeInt = locations ? locations.getActiveInterior() : null;
      var activeIntId = activeInt ? activeInt.id : null;

      for (var i = projectiles.length - 1; i >= 0; i--) {
        var pr = projectiles[i];
        if ((pr.interiorId || null) !== activeIntId) {
          projectiles.splice(i, 1);
          continue;
        }
        var stepX = pr.vx * dt;
        var stepY = pr.vy * dt;
        pr.prevX = pr.x;
        pr.prevY = pr.y;
        pr.x += stepX;
        pr.y += stepY;
        pr.distLeft -= Math.hypot(stepX, stepY);

        var hit = false;
        if (pr.distLeft <= 0) {
          hit = true;
        } else if (!isProjectileClear(pr.x, pr.y, pr.radius, pr.interiorId)) {
          hit = true;
        }

        // Check actors
        if (!hit && (pr.ownerType === "player" || pr.ownerType === "ally")) {
          for (var ei = 0; ei < enemies.length; ei++) {
            var en = enemies[ei];
            if (!en.alive || en.isAlly || (en.interiorId || null) !== activeIntId) continue;
            if (Math.hypot(en.x - pr.x, en.y - pr.y) <= en.radius + pr.radius) {
              damageEnemy(en, pr.damage, pr.ownerType);
              hit = true;
              break;
            }
          }
          if (!hit && policeSystem && pr.ownerType === "player") {
            if (policeSystem.checkBulletHit(pr.x, pr.y, pr.radius, pr.damage, pr.interiorId)) {
              hit = true;
            }
          }
        }

        if (!hit && (pr.ownerType === "enemy" || pr.ownerType === "police")) {
          var pDist = Math.hypot(player.state.x - pr.x, player.state.y - pr.y);
          if (!player.state.inVehicle && pDist <= player.state.radius + pr.radius) {
            player.takeDamage(pr.damage);
            hit = true;
          } else if (player.state.inVehicle) {
            var pv = player.state.inVehicle;
            if (Math.hypot(pv.state.x - pr.x, pv.state.y - pr.y) <= Math.max(pv.state.halfLength, pv.state.halfWidth)) {
              pv.takeDamage(pr.damage * 0.7);
              player.takeDamage(pr.damage * 0.25);
              hit = true;
            }
          }
        }

        // Vehicle hit in exterior
        if (!hit && !activeInt) {
          for (var vi = 0; vi < vehicles.list.length; vi++) {
            var veh = vehicles.list[vi];
            if (player.state.inVehicle === veh) continue;
            var dx = pr.x - veh.state.x;
            var dy = pr.y - veh.state.y;
            if (Math.abs(dx) < veh.state.halfLength && Math.abs(dy) < veh.state.halfWidth) {
              var destroyed = veh.takeDamage(pr.damage);
              if (destroyed) {
                spawnExplosion(veh.state.x, veh.state.y, 85, 55, pr.ownerType);
              }
              if (pr.ownerType === "player" && policeSystem && veh.isPolice) {
                policeSystem.reportCrime("shoot_cop", pr.x, pr.y);
              }
              hit = true;
              break;
            }
          }
        }

        // Civilian pedestrian collateral hit (exterior only)
        if (!hit && !activeInt && pr.ownerType === "player" && pedestrians && typeof pedestrians.damageNear === "function") {
          if (pedestrians.damageNear(pr.x, pr.y, pr.radius + 10)) {
            if (policeSystem) policeSystem.reportCrime("assault_civilian", pr.x, pr.y);
            hit = true;
          }
        }

        if (hit) {
          if (pr.explosiveRadius > 0) {
            spawnExplosion(pr.x, pr.y, pr.explosiveRadius, pr.damage, pr.ownerType);
          } else {
            spawnSparkBurst(pr.x, pr.y, 4, pr.color);
          }
          projectiles.splice(i, 1);
        }
      }
    }

    function updateDropsAndFX(dt) {
      var activeInt = locations ? locations.getActiveInterior() : null;
      var activeIntId = activeInt ? activeInt.id : null;

      for (var i = drops.length - 1; i >= 0; i--) {
        var d = drops[i];
        d.life -= dt;
        if (d.life <= 0) {
          drops.splice(i, 1);
          continue;
        }
        if ((d.interiorId || null) !== activeIntId) continue;
        if (Math.hypot(player.state.x - d.x, player.state.y - d.y) <= 26) {
          if (d.type === "cash") {
            saveSystem.addCash(d.value);
            emit("pickup", { type: "cash", value: d.value });
          } else if (d.type === "ammo") {
            var wid = saveSystem.getState().equippedWeapon || "pistol";
            saveSystem.addAmmo(wid, d.value);
            emit("pickup", { type: "ammo", value: d.value });
          } else if (d.type === "health") {
            player.restore(d.value, 0);
            emit("pickup", { type: "health", value: d.value });
          }
          if (audio) audio.playPickup();
          drops.splice(i, 1);
        }
      }

      for (var j = explosions.length - 1; j >= 0; j--) {
        explosions[j].life -= dt;
        if (explosions[j].life <= 0) explosions.splice(j, 1);
      }
      for (var k = particles.length - 1; k >= 0; k--) {
        var pt = particles[k];
        pt.x += (pt.vx || 0) * dt;
        pt.y += (pt.vy || 0) * dt;
        if (pt.vx) pt.vx *= Math.exp(-8 * dt);
        if (pt.vy) pt.vy *= Math.exp(-8 * dt);
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(k, 1);
      }
      for (var c = casings.length - 1; c >= 0; c--) {
        var cs = casings[c];
        cs.x += cs.vx * dt;
        cs.y += cs.vy * dt;
        cs.vx *= Math.exp(-9 * dt);
        cs.vy *= Math.exp(-9 * dt);
        cs.life -= dt;
        if (cs.life <= 0) casings.splice(c, 1);
      }
      for (var s = scorches.length - 1; s >= 0; s--) {
        scorches[s].life -= dt;
        if (scorches[s].life <= 0) scorches.splice(s, 1);
      }
      for (var p = popups.length - 1; p >= 0; p--) {
        var pp = popups[p];
        pp.y += pp.vy * dt;
        pp.life -= dt;
        if (pp.life <= 0) popups.splice(p, 1);
      }
      if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 26);
    }

    function update(dt) {
      if (fireCooldown > 0) fireCooldown = Math.max(0, fireCooldown - dt);
      if (reloadTimer > 0) {
        reloadTimer -= dt;
        if (reloadTimer <= 0) finishReload();
      }
      updateAmbientGangs(dt);
      updateEnemies(dt);
      updateProjectiles(dt);
      updateDropsAndFX(dt);
    }

    function draw(ctx, viewMinX, viewMinY, viewMaxX, viewMaxY) {
      var activeInt = locations ? locations.getActiveInterior() : null;
      var activeIntId = activeInt ? activeInt.id : null;

      // Drops
      for (var di = 0; di < drops.length; di++) {
        var d = drops[di];
        if ((d.interiorId || null) !== activeIntId) continue;
        if (d.x < viewMinX - 30 || d.x > viewMaxX + 30 || d.y < viewMinY - 30 || d.y > viewMaxY + 30) continue;
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.fillStyle = d.type === "cash" ? "#22c55e" : (d.type === "health" ? "#ef4444" : "#f59e0b");
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(d.type === "cash" ? "$" : (d.type === "health" ? "+" : "A"), 0, 0.5);
        ctx.restore();
      }

      // Ground scorch marks & brass casings
      for (var sc = 0; sc < scorches.length; sc++) {
        var sr = scorches[sc];
        if (sr.x < viewMinX - 80 || sr.x > viewMaxX + 80 || sr.y < viewMinY - 80 || sr.y > viewMaxY + 80) continue;
        ctx.save();
        ctx.fillStyle = "rgba(15, 23, 42, " + Math.min(0.45, sr.life * 0.15) + ")";
        ctx.beginPath();
        ctx.arc(sr.x, sr.y, sr.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (var ci = 0; ci < casings.length; ci++) {
        var cs = casings[ci];
        if (cs.x < viewMinX - 20 || cs.x > viewMaxX + 20 || cs.y < viewMinY - 20 || cs.y > viewMaxY + 20) continue;
        ctx.save();
        ctx.translate(cs.x, cs.y);
        ctx.rotate(cs.rot);
        ctx.fillStyle = "rgba(250, 204, 21, " + Math.min(1, cs.life) + ")";
        ctx.fillRect(-1.8, -0.8, 3.6, 1.6);
        ctx.restore();
      }

      // Enemies & Allies (unified animated renderer)
      for (var ei = 0; ei < enemies.length; ei++) {
        var e = enemies[ei];
        if ((!e.alive && e.defeatTimer <= 0) || (e.interiorId || null) !== activeIntId) continue;
        if (e.x < viewMinX - 40 || e.x > viewMaxX + 40 || e.y < viewMinY - 40 || e.y > viewMaxY + 40) continue;

        if (CC.CharAnimator && CC.Characters) {
          var roleSpec = CC.Characters.ROLES[e.faction] || CC.Characters.ROLES.vipers;
          CC.CharAnimator.drawCharacter(ctx, {
            x: e.x,
            y: e.y,
            aimAngle: e.angle,
            anim: e.anim,
            role: roleSpec,
            weaponId: e.alive ? e.weapon : null,
            muzzleFlash: e.muzzleFlash,
            hitFlash: e.hitFlash,
            ringColor: e.isAlly ? "#60a5fa" : (e.aggro ? "#ef4444" : null),
            showLabel: e.isAlly && e.alive,
            name: e.name,
            zoom: 1
          });
        }

        // Health bar when alive & hurt or mission target
        if (e.alive && (e.hp < e.maxHp || e.missionTag)) {
          var bw = 26;
          var pct = Math.max(0, e.hp / e.maxHp);
          ctx.fillStyle = "rgba(15,23,42,0.85)";
          ctx.fillRect(e.x - bw / 2, e.y - 21, bw, 4);
          ctx.fillStyle = e.isAlly ? "#60a5fa" : "#ef4444";
          ctx.fillRect(e.x - bw / 2, e.y - 21, bw * pct, 4);
        }
      }

      // Projectiles with crisp tracer trails
      for (var pi = 0; pi < projectiles.length; pi++) {
        var pr = projectiles[pi];
        if ((pr.interiorId || null) !== activeIntId) continue;
        ctx.save();
        ctx.strokeStyle = pr.color;
        ctx.lineWidth = pr.explosiveRadius > 0 ? 3.8 : 2.1;
        ctx.beginPath();
        var tx = pr.x - (pr.vx * 0.022);
        var ty = pr.y - (pr.vy * 0.022);
        ctx.moveTo(tx, ty);
        ctx.lineTo(pr.x, pr.y);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Explosions, impact sparks & floating hit indicators
      for (var xi = 0; xi < explosions.length; xi++) {
        var ex = explosions[xi];
        var alpha = Math.max(0, ex.life / ex.maxLife);
        var rad = ex.radius * (1.15 - alpha * 0.5);
        ctx.save();
        ctx.strokeStyle = "rgba(254, 240, 138, " + (alpha * 0.75) + ")";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ex.x, ex.y, rad * 1.08, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(249, 115, 22, " + (alpha * 0.55) + ")";
        ctx.beginPath();
        ctx.arc(ex.x, ex.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(253, 224, 71, " + (alpha * 0.82) + ")";
        ctx.beginPath();
        ctx.arc(ex.x, ex.y, rad * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (var si = 0; si < particles.length; si++) {
        var sp = particles[si];
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life / (sp.maxLife || 0.25));
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x - 1.6, sp.y - 1.6, 3.2, 3.2);
        ctx.restore();
      }
      for (var ui = 0; ui < popups.length; ui++) {
        var pp = popups[ui];
        ctx.save();
        ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
        ctx.font = "900 10.5px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#090d16";
        ctx.fillText(pp.text, pp.x + 1, pp.y + 1);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
        ctx.restore();
      }
    }

    function countAliveMissionEnemies(tag) {
      var n = 0;
      for (var i = 0; i < enemies.length; i++) {
        if (enemies[i].alive && !enemies[i].isAlly && (!tag || enemies[i].missionTag === tag)) n++;
      }
      return n;
    }

    return {
      FACTIONS: FACTIONS,
      TERRITORIES: TERRITORIES,
      setPoliceSystem: setPoliceSystem,
      setLocations: setLocations,
      setEventHandler: setEventHandler,
      getEquippedSpec: getEquippedSpec,
      getWeaponState: getWeaponState,
      selectWeapon: selectWeapon,
      cycleWeapon: cycleWeapon,
      startReload: startReload,
      isReloading: function () { return reloadTimer > 0; },
      tryFire: tryFire,
      spawnEnemy: spawnEnemy,
      clearMissionEnemies: clearMissionEnemies,
      clearInteriorEntities: clearInteriorEntities,
      countAliveMissionEnemies: countAliveMissionEnemies,
      spawnDrop: spawnDrop,
      spawnProjectile: spawnProjectile,
      spawnExplosion: spawnExplosion,
      getEnemies: function () { return enemies; },
      getKilledTotal: function () { return killedTotal; },
      getScreenShake: function () { return screenShake; },
      update: update,
      draw: draw
    };
  }

  CC.CombatSystem = { create: createCombatSystem };
})(typeof window !== "undefined" ? window : globalThis);
