/**
 * CITY CHAOS - Phase 3: Vehicle Entity, Arcade Physics & Original Top-Down Sprites
 * Each vehicle tracks position, rotation, velocity, steering, braking state,
 * and renders a detailed original top-down sprite tailored to its vehicle class.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});
  const { clamp } = CC.MathUtil;

  function createVehicle(id, spec, x, y, angle, color) {
    const halfL = spec.length * 0.5;
    const halfW = spec.width * 0.5;

    const vehicle = {
      id,
      type: spec.type,
      name: spec.name,
      category: spec.category,
      spec,
      x,
      y,
      angle: angle || 0,
      vx: 0,
      vy: 0,
      speed: 0, // signed forward speed
      halfLength: halfL,
      halfWidth: halfW,
      color: color || spec.colors[0],
      occupied: false,
      isTraffic: false,
      isPolice: false,
      sirenPhase: 0,
      health: 220,
      maxHealth: 220,
      speedMult: 1.0,
      braking: false,
      reversing: false,
      steerVisual: 0,
      inTunnel: false,
    };

    function takeDamage(amount) {
      vehicle.health = Math.max(0, vehicle.health - (amount || 0));
      return vehicle.health <= 0;
    }

    function updatePhysics(dt, controls, collision, otherVehicles) {
      const throttle = controls ? clamp(controls.throttle || 0, -1, 1) : 0;
      const steer = controls ? clamp(controls.steer || 0, -1, 1) : 0;
      vehicle.steerVisual += (steer - vehicle.steerVisual) * Math.min(1, 14 * dt);

      const cos = Math.cos(vehicle.angle);
      const sin = Math.sin(vehicle.angle);

      // Decompose current velocity into forward & lateral components
      let fwd = vehicle.vx * cos + vehicle.vy * sin;
      let lat = -vehicle.vx * sin + vehicle.vy * cos;

      vehicle.braking = false;
      vehicle.reversing = false;

      const maxFwd = spec.maxSpeed * (vehicle.speedMult || 1.0);
      if (throttle > 0.05) {
        if (fwd < -25) {
          // Braking out of reverse
          fwd += spec.brakeDecel * throttle * dt;
          vehicle.braking = true;
        } else {
          fwd += spec.accel * (vehicle.speedMult || 1.0) * throttle * dt;
        }
      } else if (throttle < -0.05) {
        if (fwd > 25) {
          // Braking forward motion
          fwd += spec.brakeDecel * throttle * dt;
          vehicle.braking = true;
        } else {
          // Reverse gear
          fwd += spec.accel * 0.68 * throttle * dt;
          vehicle.reversing = true;
        }
      } else {
        // Natural rolling friction / drag
        const dragStep = spec.drag * dt;
        if (Math.abs(fwd) <= dragStep) fwd = 0;
        else fwd -= Math.sign(fwd) * dragStep;
      }

      fwd = clamp(fwd, -spec.reverseSpeed, maxFwd);
      if (vehicle.isPolice) vehicle.sirenPhase += dt * 8;

      // Speed-dependent steering (cars must move to turn; reverses steer angle)
      const absFwd = Math.abs(fwd);
      if (absFwd > 8 && Math.abs(steer) > 0.02) {
        const speedFactor = clamp(absFwd / 150, 0.12, 1.0);
        // Slightly tighten/soften turning at top speed for stability
        const highSpeedStability = 1 - clamp(absFwd / spec.maxSpeed, 0, 1) * 0.22;
        const dirSign = fwd >= 0 ? 1 : -1;
        vehicle.angle += steer * spec.steerRate * speedFactor * highSpeedStability * dirSign * dt;
      }

      // Lateral tire grip (damps sideways skid smoothly for arcade feel)
      const gripFactor = Math.exp(-spec.grip * dt);
      lat *= gripFactor;

      const nCos = Math.cos(vehicle.angle);
      const nSin = Math.sin(vehicle.angle);
      vehicle.vx = fwd * nCos - lat * nSin;
      vehicle.vy = fwd * nSin + lat * nCos;

      // Sub-step motion & OBB world collision resolution
      const totalDx = vehicle.vx * dt;
      const totalDy = vehicle.vy * dt;
      const moveDist = Math.hypot(totalDx, totalDy);

      if (moveDist > 0.01) {
        const steps = Math.max(1, Math.ceil(moveDist / 8));
        const stepDx = totalDx / steps;
        const stepDy = totalDy / steps;

        for (let s = 0; s < steps; s++) {
          const res = collision.moveVehicleOBB(
            vehicle,
            stepDx,
            stepDy,
            otherVehicles
          );
          if (res.hit) {
            // Dampen impact component into the wall normal while allowing wall scraping
            const vn = vehicle.vx * res.nx + vehicle.vy * res.ny;
            if (vn < 0) {
              vehicle.vx -= vn * res.nx * 1.12;
              vehicle.vy -= vn * res.ny * 1.12;
              // Slight scrape friction
              vehicle.vx *= 0.92;
              vehicle.vy *= 0.92;
            }
          }
        }
      }

      const fCos = Math.cos(vehicle.angle);
      const fSin = Math.sin(vehicle.angle);
      vehicle.speed = vehicle.vx * fCos + vehicle.vy * fSin;
      vehicle.inTunnel = collision.isPointInTunnel(vehicle.x, vehicle.y);
    }

    /**
     * Draws original top-down vehicle artwork tailored to each of the 5 types.
     */
    function draw(ctx, highlightPrompt) {
      const L = spec.length;
      const W = spec.width;
      const hl = halfL;
      const hw = halfW;

      ctx.save();
      ctx.translate(vehicle.x, vehicle.y);
      ctx.rotate(vehicle.angle);

      // Ground contact shadow
      ctx.fillStyle = "rgba(6, 10, 18, 0.42)";
      ctx.beginPath();
      ctx.roundRect(-hl + 3, -hw + 4, L, W, 6);
      ctx.fill();

      // Proximity interaction glow ring when player can enter
      if (highlightPrompt && !vehicle.occupied) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-hl - 5, -hw - 5, L + 10, W + 10, 9);
        ctx.stroke();
      }

      // Four tires (front tires turn visually with steerVisual!)
      const wheelW = 9;
      const wheelH = 4;
      const frontX = hl * 0.56;
      const rearX = -hl * 0.56;
      const wheelY = hw - 0.5;
      drawWheel(ctx, frontX, -wheelY, wheelW, wheelH, vehicle.steerVisual * 0.35);
      drawWheel(ctx, frontX, wheelY, wheelW, wheelH, vehicle.steerVisual * 0.35);
      drawWheel(ctx, rearX, -wheelY, wheelW, wheelH, 0);
      drawWheel(ctx, rearX, wheelY, wheelW, wheelH, 0);

      // Chassis & class-specific bodywork
      if (vehicle.type === "sports") {
        drawSportsBody(ctx, hl, hw, vehicle.color);
      } else if (vehicle.type === "suv") {
        drawSuvBody(ctx, hl, hw, vehicle.color);
      } else if (vehicle.type === "van") {
        drawVanBody(ctx, hl, hw, vehicle.color);
      } else if (vehicle.type === "compact") {
        drawCompactBody(ctx, hl, hw, vehicle.color);
      } else {
        drawSedanBody(ctx, hl, hw, vehicle.color);
      }

      // Police Cruiser roof lightbar & stripe
      if (vehicle.isPolice) {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(-hl * 0.25, -hw + 2, hl * 0.5, (hw - 2) * 2);
        const flashRed = Math.sin(vehicle.sirenPhase) >= 0;
        ctx.fillStyle = flashRed ? "#ef4444" : "#3b82f6";
        ctx.fillRect(-2, -hw + 4, 5, hw - 4);
        ctx.fillStyle = flashRed ? "#3b82f6" : "#ef4444";
        ctx.fillRect(-2, 0, 5, hw - 4);
      }

      // Low-health smoke tint
      if (vehicle.health < vehicle.maxHealth * 0.35) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
        ctx.beginPath();
        ctx.arc(hl * 0.5, 0, 10, 0, Math.PI * 2);
        ctx.fill();
      }

      // Headlights (+X front)
      const lightsOn = vehicle.occupied || vehicle.isTraffic;
      const headColor = lightsOn ? "#fef08a" : "#e2e8f0";
      ctx.fillStyle = headColor;
      ctx.fillRect(hl - 3, -hw + 3, 3, 5);
      ctx.fillRect(hl - 3, hw - 8, 3, 5);
      if (lightsOn) {
        // Subtle warm headlight beam cone
        ctx.fillStyle = vehicle.occupied
          ? "rgba(254, 240, 138, 0.14)"
          : "rgba(254, 240, 138, 0.08)";
        ctx.beginPath();
        ctx.moveTo(hl, -hw + 4);
        ctx.lineTo(hl + 56, -hw - 10);
        ctx.lineTo(hl + 56, hw + 10);
        ctx.lineTo(hl, hw - 4);
        ctx.closePath();
        ctx.fill();
      }

      // Taillights / Active Brake & Reverse Lights (-X rear)
      const tailColor = vehicle.braking
        ? "#ff2e2e"
        : lightsOn
        ? "#b91c1c"
        : "#7f1d1d";
      ctx.fillStyle = tailColor;
      ctx.fillRect(-hl, -hw + 3, 3, 5);
      ctx.fillRect(-hl, hw - 8, 3, 5);
      if (vehicle.reversing) {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(-hl, -hw + 8, 2.5, 3);
        ctx.fillRect(-hl, hw - 11, 2.5, 3);
      }

      ctx.restore();
    }

    return {
      state: vehicle,
      takeDamage,
      updatePhysics,
      draw,
    };
  }

  function drawWheel(ctx, x, y, w, h, ang) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = "#111827";
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }

  function drawSedanBody(ctx, hl, hw, color) {
    // Main chassis
    ctx.fillStyle = color;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, hl * 2, hw * 2, 5);
    ctx.fill();
    ctx.stroke();

    // Hood crease
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hl * 0.35, -hw + 4);
    ctx.lineTo(hl - 4, -hw + 5);
    ctx.moveTo(hl * 0.35, hw - 4);
    ctx.lineTo(hl - 4, hw - 5);
    ctx.stroke();

    // Windshield & Rear glass
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(-hl * 0.52, -hw + 3.2, hl * 0.96, (hw - 3.2) * 2, 3.5);
    ctx.fill();

    // Roof panel
    ctx.fillStyle = color;
    ctx.fillRect(-hl * 0.32, -hw + 4.5, hl * 0.54, (hw - 4.5) * 2);

    // Side mirrors
    ctx.fillStyle = color;
    ctx.fillRect(hl * 0.14, -hw - 2.5, 4, 3);
    ctx.fillRect(hl * 0.14, hw - 0.5, 4, 3);
  }

  function drawSportsBody(ctx, hl, hw, color) {
    // Sleek sculpted body
    ctx.fillStyle = color;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hl + 2, -hw);
    ctx.lineTo(hl - 6, -hw + 1);
    ctx.quadraticCurveTo(hl + 1, 0, hl - 6, hw - 1);
    ctx.lineTo(-hl + 2, hw);
    ctx.quadraticCurveTo(-hl - 1, 0, -hl + 2, -hw);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin racing stripes along hood/roof
    ctx.fillStyle = "rgba(248, 250, 252, 0.72)";
    ctx.fillRect(-hl + 4, -3.4, hl * 2 - 10, 2.2);
    ctx.fillRect(-hl + 4, 1.2, hl * 2 - 10, 2.2);

    // Tear-drop panoramic cockpit
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(-hl * 0.45, -hw + 3.5, hl * 0.82, (hw - 3.5) * 2, 4);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-hl * 0.3, -hw + 5, hl * 0.4, (hw - 5) * 2, 2);
    ctx.fill();

    // Rear aerodynamic spoiler wing
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-hl + 1, -hw + 1, 5, hw * 2 - 2);
  }

  function drawSuvBody(ctx, hl, hw, color) {
    // Heavy squared body
    ctx.fillStyle = color;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, hl * 2, hw * 2, 4);
    ctx.fill();
    ctx.stroke();

    // Hood bulge
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.fillRect(hl * 0.36, -hw + 5, hl * 0.5, (hw - 5) * 2);

    // Glass greenhouse
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(-hl * 0.72, -hw + 3.5, hl * 1.12, (hw - 3.5) * 2, 3);
    ctx.fill();

    // Extended SUV roof + luggage rack rails
    ctx.fillStyle = color;
    ctx.fillRect(-hl * 0.6, -hw + 5, hl * 0.85, (hw - 5) * 2);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hl * 0.56, -hw + 6.5);
    ctx.lineTo(hl * 0.2, -hw + 6.5);
    ctx.moveTo(-hl * 0.56, hw - 6.5);
    ctx.lineTo(hl * 0.2, hw - 6.5);
    ctx.stroke();

    // Tailgate-mounted spare tire
    ctx.fillStyle = "#111827";
    ctx.fillRect(-hl - 3, -6, 4, 12);
  }

  function drawVanBody(ctx, hl, hw, color) {
    // Long commercial van box
    ctx.fillStyle = color;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, hl * 2, hw * 2, 4);
    ctx.fill();
    ctx.stroke();

    // Forward windshield
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(hl * 0.52, -hw + 3.5, hl * 0.24, (hw - 3.5) * 2);

    // Ribbed cargo roof lines & rooftop AC unit
    ctx.strokeStyle = "rgba(15, 23, 42, 0.22)";
    ctx.lineWidth = 1.5;
    for (let x = -hl + 8; x < hl * 0.36; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, -hw + 4);
      ctx.lineTo(x, hw - 4);
      ctx.stroke();
    }
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.2;
    ctx.fillRect(-hl * 0.15, -6, 12, 12);
    ctx.strokeRect(-hl * 0.15, -6, 12, 12);
  }

  function drawCompactBody(ctx, hl, hw, color) {
    // Rounded zippy hatch
    ctx.fillStyle = color;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, hl * 2, hw * 2, 7);
    ctx.fill();
    ctx.stroke();

    // Wide panoramic glass
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(-hl * 0.65, -hw + 3, hl * 1.1, (hw - 3) * 2, 4);
    ctx.fill();

    // Short hatch roof
    ctx.fillStyle = color;
    ctx.fillRect(-hl * 0.44, -hw + 4.5, hl * 0.62, (hw - 4.5) * 2);
  }

  CC.Vehicle = {
    create: createVehicle,
  };
})(typeof window !== "undefined" ? window : globalThis);
