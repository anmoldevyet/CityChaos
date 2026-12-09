/**
 * CITY CHAOS - Phase 5: Unified Character Animation Engine & Visual Detail
 * Provides shared 8-direction movement/facing helpers, continuous state-blended
 * animation (idle, walk, run, shoot, reload, hurt, defeat), consistent
 * directional shadows, and detailed top-down sprites for Nico Patrov,
 * Steve Vercetti, rival gangs, police, and story NPCs.
 */
(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  var TWO_PI = Math.PI * 2;
  var OCTANT_STEP = Math.PI / 4;

  function shortestAngleDiff(from, to) {
    var d = (to - from) % TWO_PI;
    if (d > Math.PI) d -= TWO_PI;
    if (d < -Math.PI) d += TWO_PI;
    return d;
  }

  function lerpAngle(from, to, factor) {
    return from + shortestAngleDiff(from, to) * Math.min(1, Math.max(0, factor));
  }

  function getOctant(angle) {
    var norm = ((angle % TWO_PI) + TWO_PI) % TWO_PI;
    return Math.round(norm / OCTANT_STEP) % 8;
  }

  function quantizeAngle8(angle) {
    return getOctant(angle) * OCTANT_STEP;
  }

  function createAnimState() {
    return {
      state: "idle", // idle | walk | run | shoot | reload | hurt | defeat
      idlePhase: Math.random() * TWO_PI,
      stridePhase: 0,
      walkBlend: 0,
      runBlend: 0,
      moveAngle: 0,
      moveDir8: 0,
      aimDir8: 0,
      recoil: 0,
      reloadProgress: 0,
      reloadDuration: 0,
      reloadElapsed: 0,
      hurtTimer: 0,
      defeatProgress: 0,
      isDefeated: false
    };
  }

  function triggerShoot(anim) {
    if (!anim) return;
    anim.recoil = 1.0;
  }

  function triggerReload(anim, duration) {
    if (!anim) return;
    anim.reloadDuration = Math.max(0.25, duration || 1.0);
    anim.reloadElapsed = 0.001;
    anim.reloadProgress = 0.01;
  }

  function clearReload(anim) {
    if (!anim) return;
    anim.reloadElapsed = 0;
    anim.reloadProgress = 0;
  }

  function triggerHurt(anim) {
    if (!anim) return;
    anim.hurtTimer = 1.0;
  }

  function updateAnimState(anim, dt, params) {
    var speed = params.speed || 0;
    var maxWalkSpeed = params.maxWalkSpeed || 155;
    var isRunning = Boolean(params.isRunning);
    var downed = Boolean(params.downed);
    var aimAngle = typeof params.aimAngle === "number" ? params.aimAngle : 0;
    var moveAngle = typeof params.moveAngle === "number" ? params.moveAngle : aimAngle;

    anim.idlePhase = (anim.idlePhase + dt * 2.2) % TWO_PI;

    if (downed) {
      anim.isDefeated = true;
      anim.defeatProgress = Math.min(1, anim.defeatProgress + dt * 2.4);
      anim.state = "defeat";
      anim.walkBlend = Math.max(0, anim.walkBlend - dt * 6);
      anim.runBlend = Math.max(0, anim.runBlend - dt * 6);
      anim.recoil = Math.max(0, anim.recoil - dt * 6);
      anim.hurtTimer = Math.max(0, anim.hurtTimer - dt * 3);
      return;
    }

    anim.isDefeated = false;
    anim.defeatProgress = Math.max(0, anim.defeatProgress - dt * 4);

    var targetWalk = speed > 6 ? Math.min(1, speed / maxWalkSpeed) : 0;
    var targetRun = isRunning && speed > maxWalkSpeed * 0.78 ? 1 : 0;
    var smoothRate = 1 - Math.exp(-12 * dt);

    anim.walkBlend += (targetWalk - anim.walkBlend) * smoothRate;
    anim.runBlend += (targetRun - anim.runBlend) * smoothRate;

    if (speed > 6) {
      // Synchronize foot cadence cleanly with actual movement speed
      var cadence = anim.runBlend > 0.35 ? 0.125 : 0.145;
      anim.stridePhase = (anim.stridePhase + speed * dt * cadence) % TWO_PI;
      anim.moveAngle = lerpAngle(anim.moveAngle, moveAngle, 1 - Math.exp(-16 * dt));
    } else {
      // Smoothly return stride to neutral stance
      var nearestNeutral = Math.round(anim.stridePhase / Math.PI) * Math.PI;
      anim.stridePhase += (nearestNeutral - anim.stridePhase) * (1 - Math.exp(-10 * dt));
      anim.moveAngle = lerpAngle(anim.moveAngle, aimAngle, 1 - Math.exp(-8 * dt));
    }

    anim.moveDir8 = getOctant(anim.moveAngle);
    anim.aimDir8 = getOctant(aimAngle);

    if (anim.recoil > 0) anim.recoil = Math.max(0, anim.recoil - dt * 7.5);
    if (anim.hurtTimer > 0) anim.hurtTimer = Math.max(0, anim.hurtTimer - dt * 4.2);

    if (anim.reloadDuration > 0 && anim.reloadElapsed > 0) {
      anim.reloadElapsed += dt;
      anim.reloadProgress = Math.min(1, anim.reloadElapsed / anim.reloadDuration);
      if (anim.reloadElapsed >= anim.reloadDuration) {
        clearReload(anim);
      }
    }

    // Priority state classification for readability & testing
    if (anim.hurtTimer > 0.35) anim.state = "hurt";
    else if (anim.recoil > 0.35) anim.state = "shoot";
    else if (anim.reloadProgress > 0) anim.state = "reload";
    else if (anim.runBlend > 0.45 && speed > maxWalkSpeed * 0.65) anim.state = "run";
    else if (anim.walkBlend > 0.18 && speed > 6) anim.state = "walk";
    else anim.state = "idle";
  }

  var CHARACTER_ROLES = {
    nico: {
      name: "Nico Patrov",
      shirt: "#2563eb",
      jacket: "#1e3a8a",
      collar: "#f59e0b",
      pants: "#1e293b",
      boots: "#0f172a",
      skin: "#eab38f",
      hair: "#1e1b18",
      hatColor: null,
      shades: false,
      backpack: true,
      belt: "#334155",
      ringColor: "#38bdf8"
    },
    steve: {
      name: "Steve Vercetti",
      shirt: "#1e293b",
      jacket: "#0f172a",
      collar: "#f59e0b",
      pants: "#090d16",
      boots: "#020617",
      skin: "#e2a882",
      hair: "#94a3b8",
      hatColor: null,
      shades: true,
      backpack: false,
      belt: "#ca8a04",
      ringColor: "#f59e0b"
    },
    officer: {
      name: "Solara PD Officer",
      shirt: "#1d4ed8",
      jacket: "#1e3a8a",
      collar: "#93c5fd",
      pants: "#0f172a",
      boots: "#020617",
      skin: "#eab38f",
      hair: "#1f2937",
      hatColor: "#172554",
      hatBadge: "#facc15",
      shades: false,
      backpack: false,
      belt: "#0f172a",
      ringColor: "#38bdf8"
    },
    guard: {
      name: "Security Guard",
      shirt: "#475569",
      jacket: "#334155",
      collar: "#cbd5e1",
      pants: "#1e293b",
      boots: "#0f172a",
      skin: "#d2996c",
      hair: "#18181b",
      hatColor: "#1e293b",
      hatBadge: "#94a3b8",
      shades: true,
      backpack: false,
      belt: "#0f172a",
      ringColor: "#94a3b8"
    },
    vipers: {
      name: "Bay Vipers",
      shirt: "#16a34a",
      jacket: "#14532d",
      collar: "#4ade80",
      pants: "#18181b",
      boots: "#09090b",
      skin: "#d2996c",
      hair: "#1c1917",
      hatColor: null,
      bandana: "#15803d",
      shades: false,
      backpack: false,
      ringColor: "#22c55e"
    },
    hills: {
      name: "Hillside Syndicate",
      shirt: "#ca8a04",
      jacket: "#713f12",
      collar: "#fde047",
      pants: "#1e293b",
      boots: "#0f172a",
      skin: "#eab38f",
      hair: "#292524",
      hatColor: null,
      shades: true,
      backpack: false,
      ringColor: "#eab308"
    },
    neon: {
      name: "Neon Kings",
      shirt: "#db2777",
      jacket: "#831843",
      collar: "#f472b6",
      pants: "#171717",
      boots: "#0a0a0a",
      skin: "#e2a882",
      hair: "#09090b",
      hatColor: null,
      shades: true,
      backpack: false,
      ringColor: "#ec4899"
    },
    foundry: {
      name: "Ironworks Crew",
      shirt: "#ea580c",
      jacket: "#7c2d12",
      collar: "#fdba74",
      pants: "#27272a",
      boots: "#09090b",
      skin: "#d2996c",
      hair: "#1e1b18",
      hatColor: "#f59e0b",
      shades: false,
      backpack: false,
      ringColor: "#f97316"
    },
    docks: {
      name: "Port Cartel",
      shirt: "#0891b2",
      jacket: "#164e63",
      collar: "#67e8f9",
      pants: "#0f172a",
      boots: "#020617",
      skin: "#c68642",
      hair: "#171717",
      hatColor: "#0f172a",
      shades: false,
      backpack: false,
      ringColor: "#06b6d4"
    },
    redwood: {
      name: "Redwood Outfit",
      shirt: "#65a30d",
      jacket: "#365314",
      collar: "#bef264",
      pants: "#292524",
      boots: "#1c1917",
      skin: "#eab38f",
      hair: "#451a03",
      hatColor: "#78350f",
      shades: false,
      backpack: true,
      ringColor: "#84cc16"
    },
    vercetti: {
      name: "Vercetti Enforcer",
      shirt: "#3b82f6",
      jacket: "#1e3a8a",
      collar: "#93c5fd",
      pants: "#0f172a",
      boots: "#020617",
      skin: "#e2a882",
      hair: "#1f2937",
      hatColor: null,
      shades: true,
      backpack: false,
      ringColor: "#60a5fa"
    },
    boss: {
      name: "Syndicate Boss",
      shirt: "#dc2626",
      jacket: "#450a0a",
      collar: "#fbbf24",
      pants: "#09090b",
      boots: "#000000",
      skin: "#e2a882",
      hair: "#475569",
      hatColor: null,
      shades: true,
      backpack: false,
      ringColor: "#ef4444"
    },
    alexei: {
      name: "Alexei Volkov",
      shirt: "#0f766e",
      jacket: "#134e4a",
      collar: "#5eead4",
      pants: "#1e293b",
      boots: "#0f172a",
      skin: "#f3c6a5",
      hair: "#7c4a26",
      hatColor: null,
      backpack: false,
      ringColor: "#22c55e"
    },
    informant: {
      name: "Sergei (Informant)",
      shirt: "#6d28d9",
      jacket: "#3b0764",
      collar: "#c4b5fd",
      pants: "#18181b",
      boots: "#09090b",
      skin: "#d2996c",
      hair: "#1e1b18",
      hatColor: "#1f2937",
      backpack: false,
      ringColor: "#a855f7"
    },
    yuri: {
      name: "Yuri Antonov",
      shirt: "#92400e",
      jacket: "#451a03",
      collar: "#fbbf24",
      pants: "#292524",
      boots: "#1c1917",
      skin: "#e2a882",
      hair: "#64748b",
      hatColor: null,
      backpack: true,
      ringColor: "#38bdf8"
    },
    rival: {
      name: "Rival Enforcer",
      shirt: "#991b1b",
      jacket: "#450a0a",
      collar: "#fca5a5",
      pants: "#18181b",
      boots: "#09090b",
      skin: "#d2996c",
      hair: "#1e1b18",
      hatColor: null,
      backpack: false,
      ringColor: "#ef4444"
    }
  };

  function drawWeaponShape(ctx, weaponId, recoilPx, reloadT, skinColor, sleeveColor, muzzleFlash) {
    var spec = CC.Weapons ? CC.Weapons.getSpec(weaponId) : null;
    if (!weaponId || !spec) return;

    var twoHand = weaponId === "smg" || weaponId === "shotgun" || weaponId === "rifle" || weaponId === "heavy";
    var barrelLen = weaponId === "heavy" ? 16 : (weaponId === "rifle" ? 14 : (weaponId === "shotgun" ? 12 : (weaponId === "smg" ? 9 : 7)));
    var gunTilt = reloadT > 0 ? Math.sin(reloadT * Math.PI) * 0.65 : 0;

    ctx.save();
    ctx.rotate(-gunTilt * 0.5);
    ctx.translate(-recoilPx, 0);

    // Right arm aiming/gripping
    ctx.fillStyle = sleeveColor;
    ctx.beginPath();
    ctx.ellipse(5, 6.8, 4.8, 2.3, 0.25, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(8.8, 4.8, 2.0, 0, TWO_PI);
    ctx.fill();

    // Left arm either reaches forward to support 2-hand barrel OR dips for mag swap during reload
    if (reloadT > 0) {
      var relSwing = Math.sin(reloadT * Math.PI * 2) * 3.5;
      ctx.fillStyle = sleeveColor;
      ctx.beginPath();
      ctx.ellipse(5 + relSwing, -5.0, 4.4, 2.2, -0.5, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.arc(8.2 + relSwing, -2.5, 1.9, 0, TWO_PI);
      ctx.fill();
    } else if (twoHand) {
      ctx.fillStyle = sleeveColor;
      ctx.beginPath();
      ctx.ellipse(6.5, -5.2, 5.2, 2.2, -0.45, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.arc(10.5, -1.6, 1.9, 0, TWO_PI);
      ctx.fill();
    }

    // Weapon receiver & barrel silhouettes
    var gx = weaponId === "heavy" ? 3 : 7;
    var gy = weaponId === "heavy" ? 4.2 : 1.6;
    if (weaponId === "heavy") {
      // Shoulder-mounted rocket launcher tube
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.1;
      ctx.fillRect(gx - 8, gy - 2.6, 22, 5.2);
      ctx.strokeRect(gx - 8, gy - 2.6, 22, 5.2);
      ctx.fillStyle = "#ea580c";
      ctx.fillRect(gx + 11, gy - 2.9, 3.2, 5.8);
    } else if (weaponId === "shotgun") {
      ctx.fillStyle = "#78350f"; // wooden stock
      ctx.fillRect(gx - 3, gy - 1.5, 5, 3.0);
      ctx.fillStyle = "#1f2937";
      ctx.fillRect(gx + 1, gy - 1.6, barrelLen, 3.2);
    } else if (weaponId === "rifle") {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(gx - 2, gy - 1.6, barrelLen + 2, 3.2);
      ctx.fillStyle = "#475569";
      ctx.fillRect(gx + 3, gy - 2.4, 3, 1.4); // curved carbine mag peek
    } else if (weaponId === "smg") {
      ctx.fillStyle = "#111827";
      ctx.fillRect(gx, gy - 1.5, barrelLen, 3.0);
      ctx.fillStyle = "#334155";
      ctx.fillRect(gx + 2, gy + 1.4, 2.2, 2.6);
    } else {
      ctx.fillStyle = "#111827";
      ctx.fillRect(gx, gy - 1.3, barrelLen, 2.6);
    }

    // Directional Muzzle Flash Star Burst
    if (muzzleFlash > 0) {
      var mx = gx + barrelLen + (weaponId === "heavy" ? 4 : 1);
      var my = gy;
      ctx.fillStyle = spec.color || "#fde047";
      ctx.beginPath();
      ctx.moveTo(mx + 9, my);
      ctx.lineTo(mx + 3, my - 3.5);
      ctx.lineTo(mx + 5, my - 6.5);
      ctx.lineTo(mx, my - 2);
      ctx.lineTo(mx, my + 2);
      ctx.lineTo(mx + 5, my + 6.5);
      ctx.lineTo(mx + 3, my + 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(mx + 2, my, 2.3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCharacter(ctx, cfg) {
    var x = cfg.x;
    var y = cfg.y;
    var aimAngle = cfg.aimAngle || 0;
    var anim = cfg.anim;
    var role = cfg.role || CHARACTER_ROLES.nico;
    var zoom = cfg.zoom || 1;
    var hitFlash = cfg.hitFlash || 0;
    var scale = cfg.scale || 1;

    var stride = anim ? Math.sin(anim.stridePhase) * anim.walkBlend : 0;
    var runFactor = anim ? anim.runBlend : 0;
    var breathe = anim ? Math.sin(anim.idlePhase) * (1 - (anim.walkBlend || 0) * 0.7) * 0.45 : 0;
    var recoilPx = anim ? anim.recoil * 3.4 : 0;
    var hurtT = anim ? anim.hurtTimer : 0;
    var defeatT = anim ? anim.defeatProgress : 0;
    var reloadT = anim ? anim.reloadProgress : 0;
    var moveAngle = anim && (anim.walkBlend > 0.08) ? anim.moveAngle : aimAngle;

    var footSpan = 6.2 + runFactor * 3.0;
    var armSwing = stride * (4.8 + runFactor * 2.2);

    ctx.save();
    ctx.translate(x, y);
    if (scale !== 1) ctx.scale(scale, scale);

    if (defeatT > 0.02) {
      ctx.globalAlpha = 1 - defeatT * 0.42;
      ctx.scale(1 + defeatT * 0.12, 1 - defeatT * 0.14);
    }

    // Consistent directional ground shadow (+X, +Y sunlit cast)
    ctx.fillStyle = "rgba(6, 10, 18, 0.38)";
    ctx.beginPath();
    ctx.ellipse(3.0 + defeatT * 2, 4.0 + defeatT * 1.5, 11.8 + defeatT * 3, 9.4, aimAngle * 0.15, 0, TWO_PI);
    ctx.fill();

    // Scale-aware ring for player or labeled characters
    if (cfg.ringColor && defeatT < 0.25) {
      ctx.strokeStyle = cfg.ringColor;
      ctx.lineWidth = zoom < 0.65 ? (2.0 / Math.max(0.25, zoom)) : 1.7;
      ctx.beginPath();
      ctx.arc(0, 0, 14.8, 0, TWO_PI);
      ctx.stroke();
    }

    // 1. Lower Body Layer (aligned cleanly with movement octant/direction!)
    ctx.save();
    ctx.rotate(moveAngle);
    var leftFootX = stride * footSpan;
    var rightFootX = -stride * footSpan;
    ctx.fillStyle = role.pants;
    ctx.beginPath();
    ctx.ellipse(leftFootX + 1.0, -4.6, 3.8, 2.2, 0, 0, TWO_PI);
    ctx.ellipse(rightFootX + 1.0, 4.6, 3.8, 2.2, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = role.boots || "#0f172a";
    ctx.beginPath();
    ctx.ellipse(leftFootX + 2.8, -4.6, 2.2, 2.0, 0, 0, TWO_PI);
    ctx.ellipse(rightFootX + 2.8, 4.6, 2.2, 2.0, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // 2. Upper Body, Weapon & Head Layer (aligned with aimAngle + hit flinch)
    ctx.save();
    ctx.rotate(aimAngle);
    if (hurtT > 0.05) {
      ctx.translate(-hurtT * 2.8, 0);
      ctx.rotate(Math.sin(hurtT * Math.PI * 3) * 0.12);
    }
    // Forward athletic lean when sprinting
    if (runFactor > 0.1) {
      ctx.translate(runFactor * 1.6, 0);
    }

    var coat = hitFlash > 0 || hurtT > 0.5 ? "#ffffff" : (role.jacket || role.shirt);
    var shirt = hitFlash > 0 ? "#ffffff" : role.shirt;

    // Backpack if equipped (Nico, Yuri, Redwood)
    if (role.backpack) {
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-8.6, -5.8, 5.2, 11.6, 2.3);
      ctx.fill();
      ctx.stroke();
    }

    // Utility Belt
    if (role.belt) {
      ctx.fillStyle = role.belt;
      ctx.fillRect(-3.5, -7.8, 3.2, 15.6);
    }

    // Swinging idle/walking arms when unarmed; aiming arms drawn with weapon when armed
    if (cfg.weaponId && defeatT < 0.35) {
      drawWeaponShape(ctx, cfg.weaponId, recoilPx, reloadT, role.skin, shirt, cfg.muzzleFlash || 0);
      if (cfg.weaponId === "pistol") {
        // Off-hand balanced gently near chest/side when firing one-handed pistol
        ctx.fillStyle = shirt;
        ctx.beginPath();
        ctx.ellipse(-armSwing * 0.35 + 1.5, -8.5, 4.0, 2.2, 0.25, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = role.skin;
        ctx.beginPath();
        ctx.arc(-armSwing * 0.35 + 4.8, -8.0, 1.9, 0, TWO_PI);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.ellipse(-armSwing + 1.0, -8.8, 4.3, 2.4, 0, 0, TWO_PI);
      ctx.ellipse(armSwing + 1.0, 8.8, 4.3, 2.4, 0, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = role.skin;
      ctx.beginPath();
      ctx.arc(-armSwing + 4.3, -8.8, 2.0, 0, TWO_PI);
      ctx.arc(armSwing + 4.3, 8.8, 2.0, 0, TWO_PI);
      ctx.fill();
    }

    // Layered Shoulders & Jacket Torso
    ctx.fillStyle = coat;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.0 + breathe * 0.4, 9.2 + breathe * 0.5, 0, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // Inner Shirt & Collar Lapel Detail
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.ellipse(1.4, 0, 4.2, 6.2, 0, 0, TWO_PI);
    ctx.fill();

    if (role.collar) {
      ctx.fillStyle = role.collar;
      ctx.beginPath();
      ctx.ellipse(2.6, 0, 1.9, 4.6, 0, 0, TWO_PI);
      ctx.fill();
    }

    // Head + Rim Shading
    ctx.fillStyle = role.skin;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(1.4, 0, 5.1, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // Bandana / Shades / Cap / Hair
    if (role.bandana) {
      ctx.fillStyle = role.bandana;
      ctx.beginPath();
      ctx.arc(1.8, 0, 4.9, -0.75, 0.75);
      ctx.fill();
    }
    if (role.shades) {
      ctx.fillStyle = "#09090b";
      ctx.fillRect(4.3, -3.4, 1.9, 2.7);
      ctx.fillRect(4.3, 0.7, 1.9, 2.7);
    }
    if (role.hatColor) {
      ctx.fillStyle = role.hatColor;
      ctx.beginPath();
      ctx.arc(1.1, 0, 5.2, 0, TWO_PI);
      ctx.fill();
      if (role.hatBadge) {
        ctx.fillStyle = role.hatBadge;
        ctx.beginPath();
        ctx.arc(4.2, 0, 1.3, 0, TWO_PI);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = role.hair;
      ctx.beginPath();
      ctx.arc(-0.3, 0, 4.8, Math.PI * 0.38, Math.PI * 1.62);
      ctx.fill();
    }

    ctx.restore();

    // Damage ring / Tunnel ring
    if (hitFlash > 0 || hurtT > 0.4) {
      ctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 14.5, 0, TWO_PI);
      ctx.stroke();
    } else if (cfg.inTunnel) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, TWO_PI);
      ctx.stroke();
    }

    // World-space nameplate (for story characters & allies)
    if (cfg.showLabel && cfg.name && zoom >= 0.52 && defeatT < 0.5) {
      var label = cfg.name.toUpperCase();
      ctx.font = "800 9.5px system-ui, -apple-system, sans-serif";
      var tw = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(10, 16, 28, 0.84)";
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5 - 5, -28, tw + 10, 14, 4);
      ctx.fill();
      ctx.fillStyle = cfg.ringColor || "#f8fafc";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 0, -20.8);
    }

    ctx.restore();
  }

  function createActor(roleId, x, y, angle, opts) {
    var role = CHARACTER_ROLES[roleId] || CHARACTER_ROLES.steve;
    var o = opts || {};

    var actor = {
      id: o.id || "actor_" + roleId,
      roleId: roleId,
      name: o.name || role.name,
      x: x,
      y: y,
      angle: angle || 0,
      radius: 10.5,
      walkCycle: 0,
      speedRatio: 0,
      anim: createAnimState(),
      weaponId: o.weaponId || null,
      showLabel: o.showLabel !== false,
      ringColor: o.ringColor || role.ringColor,
      active: true,
      role: role
    };

    function moveToward(tx, ty, speed, dt) {
      var dx = tx - actor.x;
      var dy = ty - actor.y;
      var d = Math.hypot(dx, dy);
      if (d <= 3) {
        actor.speedRatio = 0;
        updateAnimState(actor.anim, dt, { speed: 0, aimAngle: actor.angle });
        return true;
      }
      var spd = speed || 75;
      var step = Math.min(d, spd * dt);
      actor.x += (dx / d) * step;
      actor.y += (dy / d) * step;
      var targetAng = Math.atan2(dy, dx);
      actor.angle = lerpAngle(actor.angle, targetAng, 10 * dt);
      actor.speedRatio = Math.min(1, spd / 150);
      updateAnimState(actor.anim, dt, {
        speed: spd,
        maxWalkSpeed: 130,
        isRunning: spd > 140,
        aimAngle: actor.angle,
        moveAngle: targetAng
      });
      actor.walkCycle = actor.anim.stridePhase;
      return d <= step + 1;
    }

    function faceToward(tx, ty, dt) {
      var targetAng = Math.atan2(ty - actor.y, tx - actor.x);
      actor.angle = lerpAngle(actor.angle, targetAng, 10 * dt);
      updateAnimState(actor.anim, dt, { speed: 0, aimAngle: actor.angle });
    }

    function draw(ctx, zoom) {
      if (!actor.active) return;
      drawCharacter(ctx, {
        x: actor.x,
        y: actor.y,
        aimAngle: actor.angle,
        anim: actor.anim,
        role: actor.role,
        weaponId: actor.weaponId,
        zoom: zoom,
        ringColor: actor.ringColor,
        showLabel: actor.showLabel,
        name: actor.name
      });
    }

    return {
      state: actor,
      moveToward: moveToward,
      faceToward: faceToward,
      draw: draw
    };
  }

  CC.CharAnimator = {
    shortestAngleDiff: shortestAngleDiff,
    lerpAngle: lerpAngle,
    getOctant: getOctant,
    quantizeAngle8: quantizeAngle8,
    createAnimState: createAnimState,
    updateAnimState: updateAnimState,
    triggerShoot: triggerShoot,
    triggerReload: triggerReload,
    clearReload: clearReload,
    triggerHurt: triggerHurt,
    drawCharacter: drawCharacter
  };

  CC.Characters = {
    ROLES: CHARACTER_ROLES,
    createActor: createActor
  };
})(typeof window !== "undefined" ? window : globalThis);
