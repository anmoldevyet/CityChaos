/**
 * CITY CHAOS - Phase 2 & 5: Playable Character (Nico Patrov) & Combat Controller
 * Supports 8-direction movement & facing, walking vs sprinting speed blending,
 * independent twin-stick/mouse aiming, shooting/reloading/hurt/defeat animation hooks,
 * and collision handling.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function createPlayer(world, collision) {
    // Spawn on Grand Civic Plaza in Downtown, right by Civic Way & City Hall
    const startX = 8228;
    const startY = 5050;

    const animState = CC.CharAnimator ? CC.CharAnimator.createAnimState() : null;

    const player = {
      name: "Nico Patrov",
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      angle: -Math.PI * 0.5, // Upper-body / aim angle
      moveAngle: -Math.PI * 0.5, // Lower-body stride direction (independent from aim!)
      aimAngle: -Math.PI * 0.5,
      dir8: 6, // 8-direction octant (6 = North)
      aimDir8: 6,
      radius: 11,
      walkSpeed: 215,
      runSpeed: 295,
      maxSpeed: 255, // Preserved nominal speed baseline
      accel: 1850,
      decel: 2200,
      walkCycle: 0,
      speedRatio: 0,
      isRunning: false,
      animState,
      health: 100,
      maxHealth: 100,
      armor: 0,
      maxArmor: 100,
      damageFlash: 0,
      muzzleFlash: 0,
      equippedWeapon: "pistol",
      downed: false,
      inTunnel: false,
      onBridge: false,
      inVehicle: null,
    };

    function takeDamage(amount) {
      if (player.downed || amount <= 0) return false;
      let rem = amount;
      if (player.armor > 0) {
        const absorbed = Math.min(player.armor, rem * 0.7);
        player.armor = Math.max(0, player.armor - absorbed);
        rem -= absorbed;
      }
      player.health = Math.max(0, player.health - rem);
      player.damageFlash = 0.28;
      if (CC.CharAnimator && player.animState) {
        CC.CharAnimator.triggerHurt(player.animState);
      }
      if (player.health <= 0) {
        player.downed = true;
      }
      return true;
    }

    function restore(hp, armorVal) {
      player.health = Math.min(player.maxHealth, hp != null ? hp : player.maxHealth);
      if (armorVal != null) player.armor = Math.min(player.maxArmor, armorVal);
      player.downed = false;
      player.damageFlash = 0;
      if (CC.CharAnimator && player.animState) {
        CC.CharAnimator.clearReload(player.animState);
        player.animState.defeatProgress = 0;
        player.animState.isDefeated = false;
        player.animState.hurtTimer = 0;
      }
    }

    function triggerShootAnim() {
      player.muzzleFlash = 0.085;
      if (CC.CharAnimator && player.animState) {
        CC.CharAnimator.triggerShoot(player.animState);
      }
    }

    function triggerReloadAnim(duration) {
      if (CC.CharAnimator && player.animState) {
        CC.CharAnimator.triggerReload(player.animState, duration);
      }
    }

    function shortestAngleDiff(from, to) {
      let d = (to - from) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return d;
    }

    function update(dt, inputVec, vehicles, combatAimAngle, customMover) {
      if (player.damageFlash > 0) player.damageFlash = Math.max(0, player.damageFlash - dt);
      if (player.muzzleFlash > 0) player.muzzleFlash = Math.max(0, player.muzzleFlash - dt);

      if (player.inVehicle) {
        const vs = player.inVehicle.state;
        player.x = vs.x;
        player.y = vs.y;
        player.angle = vs.angle;
        player.moveAngle = vs.angle;
        player.aimAngle = vs.angle;
        player.inTunnel = vs.inTunnel;
        player.onBridge = collision.isPointOnBridge(vs.x, vs.y, 0);
        return;
      }

      if (player.downed) {
        player.vx = 0;
        player.vy = 0;
        player.speedRatio = 0;
        if (CC.CharAnimator && player.animState) {
          CC.CharAnimator.updateAnimState(player.animState, dt, {
            speed: 0,
            downed: true,
            aimAngle: player.aimAngle,
            moveAngle: player.moveAngle,
          });
        }
        return;
      }

      // Normalize 8-direction movement vector
      let ix = inputVec.x || 0;
      let iy = inputVec.y || 0;
      const rawMag = Math.hypot(ix, iy);
      if (rawMag > 1) {
        ix /= rawMag;
        iy /= rawMag;
      }

      player.isRunning = Boolean(inputVec.sprint && rawMag > 0.12);
      const topSpeed = player.isRunning ? player.runSpeed : player.walkSpeed;

      const targetVx = ix * topSpeed;
      const targetVy = iy * topSpeed;
      const rate = rawMag > 0.05 ? player.accel : player.decel;
      const dvx = targetVx - player.vx;
      const dvy = targetVy - player.vy;
      const dMag = Math.hypot(dvx, dvy);
      const maxStep = rate * dt;

      if (dMag <= maxStep) {
        player.vx = targetVx;
        player.vy = targetVy;
      } else if (dMag > 1e-6) {
        player.vx += (dvx / dMag) * maxStep;
        player.vy += (dvy / dMag) * maxStep;
      }

      const speed = Math.hypot(player.vx, player.vy);
      player.speedRatio = Math.min(1, speed / player.runSpeed);

      if (speed > 8) {
        const targetMoveAng = Math.atan2(player.vy, player.vx);
        player.moveAngle += shortestAngleDiff(player.moveAngle, targetMoveAng) * (1 - Math.exp(-16 * dt));
        if (CC.CharAnimator) {
          player.dir8 = CC.CharAnimator.getOctant(targetMoveAng);
        }
      }

      if (typeof combatAimAngle === "number" && !Number.isNaN(combatAimAngle)) {
        player.aimAngle = combatAimAngle;
        player.angle += shortestAngleDiff(player.angle, combatAimAngle) * (1 - Math.exp(-18 * dt));
      } else if (speed > 8) {
        // Snap cleanly to movement heading when no separate manual aim is active
        player.aimAngle = player.moveAngle;
        player.angle += shortestAngleDiff(player.angle, player.moveAngle) * (1 - Math.exp(-16 * dt));
      }

      if (CC.CharAnimator) {
        player.aimDir8 = CC.CharAnimator.getOctant(player.aimAngle);
      }

      // Move with collision detection (split into sub-steps for high dt safety)
      if (speed > 0.1) {
        const totalDx = player.vx * dt;
        const totalDy = player.vy * dt;
        const steps = Math.max(1, Math.ceil(Math.hypot(totalDx, totalDy) / 6));
        const stepDx = totalDx / steps;
        const stepDy = totalDy / steps;

        let cx = player.x;
        let cy = player.y;
        const moveFn =
          customMover ||
          function (x, y, dx, dy, r) {
            return collision.moveCircle(x, y, dx, dy, r, vehicles);
          };
        for (let s = 0; s < steps; s++) {
          const next = moveFn(cx, cy, stepDx, stepDy, player.radius);
          cx = next.x;
          cy = next.y;
        }
        if (Math.abs(cx - player.x) < Math.abs(totalDx) * 0.25) player.vx *= 0.25;
        if (Math.abs(cy - player.y) < Math.abs(totalDy) * 0.25) player.vy *= 0.25;
        player.x = cx;
        player.y = cy;
      }

      if (CC.CharAnimator && player.animState) {
        CC.CharAnimator.updateAnimState(player.animState, dt, {
          speed,
          maxWalkSpeed: player.walkSpeed,
          isRunning: player.isRunning,
          downed: false,
          aimAngle: player.angle,
          moveAngle: player.moveAngle,
        });
        player.walkCycle = player.animState.stridePhase;
      } else if (speed > 8) {
        player.walkCycle += speed * dt * 0.14;
      }

      player.inTunnel = collision.isPointInTunnel(player.x, player.y);
      player.onBridge = collision.isPointOnBridge(player.x, player.y, 0);
    }

    function draw(ctx, zoom) {
      if (player.inVehicle) return;
      if (CC.CharAnimator && CC.Characters) {
        CC.CharAnimator.drawCharacter(ctx, {
          x: player.x,
          y: player.y,
          aimAngle: player.angle,
          anim: player.animState,
          role: CC.Characters.ROLES.nico,
          weaponId: player.equippedWeapon,
          muzzleFlash: player.muzzleFlash,
          hitFlash: player.damageFlash > 0.16 ? 1 : 0,
          inTunnel: player.inTunnel,
          ringColor: zoom < 0.65 ? "rgba(56, 189, 248, 0.75)" : null,
          zoom,
        });
      }
    }

    return {
      state: player,
      takeDamage,
      restore,
      triggerShootAnim,
      triggerReloadAnim,
      update,
      draw,
    };
  }

  CC.Player = {
    create: createPlayer,
  };
})(typeof window !== "undefined" ? window : globalThis);
