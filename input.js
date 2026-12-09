/**
 * CITY CHAOS - Phase 2, 3 & 5: Walking, Driving & Mobile Action Input Controller
 * Supports:
 *   - Desktop: WASD/Arrows + Shift Sprint + Mouse Aim/Fire + 1-5/Q/R/E/P
 *   - Mobile Walking & Combat: Left Virtual Joystick + Right SHOOT, AIM (Pad + Lock),
 *     RELOAD, WEAPON Switch, Contextual INTERACT, and Contextual ENTER VEHICLE
 *   - Mobile Driving: Left Steer + Right Gas/Brake + Contextual EXIT
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function createInputController(elements) {
    const {
      canvasEl,
      joyEl,
      knobEl,
      enterBtn,
      interactBtn,
      driveControlsEl,
      steerLeftBtn,
      steerRightBtn,
      gasBtn,
      brakeBtn,
      exitBtn,
      combatControlsEl,
      firePadEl,
      fireKnobEl,
      shootBtn,
      aimBtn,
      reloadBtn,
      weaponCycleBtn,
    } = elements;

    const keys = new Set();
    let interactQueued = false;
    let reloadQueued = false;
    let weaponCycleQueued = false;
    let weaponSlotQueued = null;
    let pauseQueued = false;
    let mode = "walk";
    let aimLock = false;
    let lastDiscreteTimes = Object.create(null);

    const mouse = {
      x: 0,
      y: 0,
      hasMoved: false,
      down: false,
      justPressed: false,
    };

    const firePad = {
      activePointerId: null,
      active: false,
      aimAngle: null,
      cx: 0,
      cy: 0,
      maxRadius: 30,
    };

    const joy = {
      activePointerId: null,
      x: 0,
      y: 0,
      cx: 0,
      cy: 0,
      maxRadius: 42,
      deadzone: 0.14,
    };

    const touchHold = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      shoot: false,
      shootJustPressed: false,
    };

    function allowDiscreteTap(tag, cooldownMs) {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const prev = lastDiscreteTimes[tag] || 0;
      if (now - prev < (cooldownMs || 150)) return false;
      lastDiscreteTimes[tag] = now;
      return true;
    }

    const isCoarsePointer =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(pointer: coarse)").matches;
    if (joyEl && (isCoarsePointer || (typeof window !== "undefined" && "ontouchstart" in window))) {
      joyEl.classList.add("touch-active");
    }

    // =========================================================================
    // DESKTOP KEYBOARD (WASD + Arrows + Combat & Interaction Shortcuts)
    // =========================================================================
    const movementCodes = new Set([
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "ShiftLeft",
      "ShiftRight",
    ]);

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", (e) => {
        if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
        if (movementCodes.has(e.code)) {
          e.preventDefault();
          keys.add(e.code);
        } else if (e.code === "KeyE" && !e.repeat) {
          e.preventDefault();
          interactQueued = true;
        } else if (e.code === "KeyR" && !e.repeat) {
          e.preventDefault();
          reloadQueued = true;
        } else if (e.code === "KeyQ" && !e.repeat) {
          e.preventDefault();
          weaponCycleQueued = true;
        } else if (e.code === "KeyP" && !e.repeat) {
          e.preventDefault();
          pauseQueued = true;
        } else if (!e.repeat && e.code >= "Digit1" && e.code <= "Digit5") {
          weaponSlotQueued = Number(e.code.slice(5));
        }
      });

      window.addEventListener("keyup", (e) => {
        keys.delete(e.code);
      });
    }

    // =========================================================================
    // DESKTOP MOUSE AIM & FIRE
    // =========================================================================
    if (canvasEl) {
      canvasEl.addEventListener("pointermove", (e) => {
        if (e.pointerType === "mouse") {
          mouse.x = e.clientX;
          mouse.y = e.clientY;
          mouse.hasMoved = true;
        }
      });
      canvasEl.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button === 0) {
          mouse.x = e.clientX;
          mouse.y = e.clientY;
          mouse.hasMoved = true;
          mouse.down = true;
          mouse.justPressed = true;
        }
      });
      window.addEventListener("pointerup", (e) => {
        if (e.pointerType === "mouse" && e.button === 0) {
          mouse.down = false;
        }
      });
    }

    // =========================================================================
    // MOBILE AIM PAD (360-degree manual aim steering)
    // =========================================================================
    if (firePadEl) {
      function resetFirePad() {
        firePad.activePointerId = null;
        firePad.active = false;
        firePadEl.classList.remove("active");
        if (fireKnobEl) fireKnobEl.style.transform = "translate(0px, 0px)";
      }
      function updateFirePad(cx, cy) {
        const dx = cx - firePad.cx;
        const dy = cy - firePad.cy;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          firePad.aimAngle = Math.atan2(dy, dx);
        }
        const n = Math.min(1, d / firePad.maxRadius);
        const dirX = d > 1 ? dx / d : 0;
        const dirY = d > 1 ? dy / d : 0;
        if (fireKnobEl) {
          fireKnobEl.style.transform = `translate(${(dirX * n * firePad.maxRadius).toFixed(1)}px, ${(dirY * n * firePad.maxRadius).toFixed(1)}px)`;
        }
      }
      firePadEl.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (firePad.activePointerId !== null) return;
        const rect = firePadEl.getBoundingClientRect();
        firePad.cx = rect.left + rect.width * 0.5;
        firePad.cy = rect.top + rect.height * 0.5;
        firePad.maxRadius = Math.max(18, rect.width * 0.34);
        firePad.activePointerId = e.pointerId;
        firePad.active = true;
        firePadEl.classList.add("active");
        try {
          firePadEl.setPointerCapture(e.pointerId);
        } catch (_) {}
        updateFirePad(e.clientX, e.clientY);
      });
      firePadEl.addEventListener("pointermove", (e) => {
        if (e.pointerId !== firePad.activePointerId) return;
        e.preventDefault();
        updateFirePad(e.clientX, e.clientY);
      });
      const endFire = (e) => {
        if (e.pointerId !== firePad.activePointerId) return;
        e.preventDefault();
        resetFirePad();
      };
      firePadEl.addEventListener("pointerup", endFire);
      firePadEl.addEventListener("pointercancel", endFire);
      firePadEl.addEventListener("lostpointercapture", endFire);
    }

    // =========================================================================
    // MULTI-TOUCH HOLD BUTTONS (Shoot, Steer L/R, Gas, Brake)
    // =========================================================================
    function bindHoldButton(btn, keyName) {
      if (!btn) return null;
      const activeIds = new Set();

      function syncState() {
        const pressed = activeIds.size > 0;
        touchHold[keyName] = pressed;
        btn.classList.toggle("pressed", pressed);
      }

      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const wasPressed = activeIds.size > 0;
        activeIds.add(e.pointerId);
        if (!wasPressed && keyName === "shoot") {
          touchHold.shootJustPressed = true;
        }
        try {
          btn.setPointerCapture(e.pointerId);
        } catch (_) {}
        syncState();
      });

      function endHold(e) {
        if (!activeIds.has(e.pointerId)) return;
        e.preventDefault();
        activeIds.delete(e.pointerId);
        syncState();
      }

      btn.addEventListener("pointerup", endHold);
      btn.addEventListener("pointercancel", endHold);
      btn.addEventListener("lostpointercapture", endHold);

      return () => {
        activeIds.clear();
        syncState();
      };
    }

    const resetHoldFns = [
      bindHoldButton(shootBtn, "shoot"),
      bindHoldButton(steerLeftBtn, "left"),
      bindHoldButton(steerRightBtn, "right"),
      bindHoldButton(gasBtn, "gas"),
      bindHoldButton(brakeBtn, "brake"),
    ].filter(Boolean);

    // =========================================================================
    // DISCRETE ACTION BUTTONS (Interact, Enter Car, Exit Car, Reload, Weapon, Aim Lock)
    // =========================================================================
    function bindTapButton(btn, tag, onTap) {
      if (!btn) return;
      const activeIds = new Set();
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        activeIds.add(e.pointerId);
        btn.classList.add("pressed");
        try {
          btn.setPointerCapture(e.pointerId);
        } catch (_) {}
        if (allowDiscreteTap(tag, 155)) {
          onTap();
        }
      });
      const release = (e) => {
        activeIds.delete(e.pointerId);
        if (activeIds.size === 0) btn.classList.remove("pressed");
      };
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
      btn.addEventListener("lostpointercapture", release);
    }

    bindTapButton(enterBtn, "interact", () => { interactQueued = true; });
    bindTapButton(interactBtn, "interact", () => { interactQueued = true; });
    bindTapButton(exitBtn, "interact", () => { interactQueued = true; });
    bindTapButton(reloadBtn, "reload", () => { reloadQueued = true; });
    bindTapButton(weaponCycleBtn, "weapon", () => { weaponCycleQueued = true; });
    bindTapButton(aimBtn, "aim", () => {
      aimLock = !aimLock;
      if (aimBtn) aimBtn.classList.toggle("armed", aimLock);
    });

    // =========================================================================
    // VIRTUAL JOYSTICK (Walking - unchanged behavior)
    // =========================================================================
    function updateJoystickGeometry() {
      const rect = joyEl.getBoundingClientRect();
      joy.cx = rect.left + rect.width * 0.5;
      joy.cy = rect.top + rect.height * 0.5;
      joy.maxRadius = Math.max(24, rect.width * 0.36);
    }

    function applyKnobTransform(nx, ny) {
      const px = nx * joy.maxRadius;
      const py = ny * joy.maxRadius;
      knobEl.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    }

    function resetJoystick() {
      if (!joyEl || !knobEl) return;
      joy.activePointerId = null;
      joy.x = 0;
      joy.y = 0;
      joyEl.classList.remove("active");
      knobEl.style.transform = "translate(0px, 0px)";
    }

    function updateJoystickFromPointer(clientX, clientY) {
      const dx = clientX - joy.cx;
      const dy = clientY - joy.cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-4) {
        joy.x = 0;
        joy.y = 0;
        applyKnobTransform(0, 0);
        return;
      }

      const normDist = Math.min(1, dist / joy.maxRadius);
      const dirX = dx / dist;
      const dirY = dy / dist;
      applyKnobTransform(dirX * normDist, dirY * normDist);

      if (normDist < joy.deadzone) {
        joy.x = 0;
        joy.y = 0;
      } else {
        const scaled = (normDist - joy.deadzone) / (1 - joy.deadzone);
        joy.x = dirX * scaled;
        joy.y = dirY * scaled;
      }
    }

    if (joyEl) {
      joyEl.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (joy.activePointerId !== null) return;
        joyEl.classList.add("touch-active", "active");
        joy.activePointerId = e.pointerId;
        try {
          joyEl.setPointerCapture(e.pointerId);
        } catch (_) {}
        updateJoystickGeometry();
        updateJoystickFromPointer(e.clientX, e.clientY);
      });

      joyEl.addEventListener("pointermove", (e) => {
        if (e.pointerId !== joy.activePointerId) return;
        e.preventDefault();
        updateJoystickFromPointer(e.clientX, e.clientY);
      });

      const handleJoyEnd = (e) => {
        if (e.pointerId !== joy.activePointerId) return;
        e.preventDefault();
        resetJoystick();
      };

      joyEl.addEventListener("pointerup", handleJoyEnd);
      joyEl.addEventListener("pointercancel", handleJoyEnd);
      joyEl.addEventListener("lostpointercapture", handleJoyEnd);
    }

    function resetAllInputs() {
      keys.clear();
      mouse.down = false;
      mouse.justPressed = false;
      touchHold.shoot = false;
      touchHold.shootJustPressed = false;
      firePad.activePointerId = null;
      firePad.active = false;
      if (firePadEl) firePadEl.classList.remove("active");
      if (fireKnobEl) fireKnobEl.style.transform = "translate(0px, 0px)";
      resetJoystick();
      for (const fn of resetHoldFns) fn();
    }

    if (typeof window !== "undefined") {
      window.addEventListener("blur", resetAllInputs);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) resetAllInputs();
      });
    }

    // =========================================================================
    // MODE SWITCHING & CONTEXTUAL BUTTON STATE
    // =========================================================================
    function setMode(nextMode, opts) {
      const cfg = typeof opts === "boolean" ? { canEnterVehicle: opts } : (opts || {});
      if (nextMode !== mode) {
        mode = nextMode;
        if (mode !== "walk") {
          resetJoystick();
          touchHold.shoot = false;
          touchHold.shootJustPressed = false;
        }
        if (mode !== "drive") {
          for (const fn of resetHoldFns) fn();
        }
      }
      if (joyEl) joyEl.classList.toggle("hidden", mode !== "walk");
      if (driveControlsEl) {
        driveControlsEl.classList.toggle("active", mode === "drive");
      }
      if (combatControlsEl) {
        combatControlsEl.classList.toggle("active", mode === "walk");
      }
      if (enterBtn) {
        enterBtn.classList.toggle("visible", mode === "walk" && Boolean(cfg.canEnterVehicle));
      }
      if (interactBtn) {
        const showInteract = mode === "walk" && Boolean(cfg.canInteract);
        interactBtn.classList.toggle("visible", showInteract);
        if (showInteract && cfg.interactLabel) {
          interactBtn.textContent = cfg.interactLabel;
        }
      }
      if (weaponCycleBtn && cfg.weaponLabel) {
        weaponCycleBtn.textContent = cfg.weaponLabel;
      }
      if (reloadBtn) {
        reloadBtn.classList.toggle("reloading", Boolean(cfg.reloading));
      }
      if (aimBtn) {
        aimBtn.classList.toggle("armed", aimLock);
      }
    }

    function getMoveVector() {
      let kx = 0;
      let ky = 0;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) kx -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) kx += 1;
      if (keys.has("KeyW") || keys.has("ArrowUp")) ky -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) ky += 1;

      if (kx !== 0 && ky !== 0) {
        const inv = 1 / Math.SQRT2;
        kx *= inv;
        ky *= inv;
      }

      let x = kx + joy.x;
      let y = ky + joy.y;
      const rawMag = Math.hypot(x, y);
      const sprint =
        (rawMag > 0.15 && (keys.has("ShiftLeft") || keys.has("ShiftRight"))) ||
        Math.hypot(joy.x, joy.y) > 0.85;
      if (rawMag > 1) {
        x /= rawMag;
        y /= rawMag;
      }
      const dir8 = rawMag > 0.1 ? (Math.round((((Math.atan2(y, x) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8) : null;
      return { x, y, sprint, dir8 };
    }

    function getDriveVector() {
      let throttle = 0;
      let steer = 0;
      if (keys.has("KeyW") || keys.has("ArrowUp") || touchHold.gas) throttle += 1;
      if (keys.has("KeyS") || keys.has("ArrowDown") || touchHold.brake) throttle -= 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft") || touchHold.left) steer -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight") || touchHold.right) steer += 1;
      return { throttle, steer };
    }

    function consumeInteract() {
      if (!interactQueued) return false;
      interactQueued = false;
      return true;
    }

    function consumeReload() {
      if (!reloadQueued) return false;
      reloadQueued = false;
      return true;
    }

    function consumeWeaponCycle() {
      if (!weaponCycleQueued) return false;
      weaponCycleQueued = false;
      return true;
    }

    function consumeWeaponSlot() {
      const s = weaponSlotQueued;
      weaponSlotQueued = null;
      return s;
    }

    function consumePause() {
      if (!pauseQueued) return false;
      pauseQueued = false;
      return true;
    }

    function setAimLock(nextVal) {
      aimLock = Boolean(nextVal);
      if (aimBtn) aimBtn.classList.toggle("armed", aimLock);
    }

    function getCombatState(playerWorldX, playerWorldY, cameraState, viewW, viewH) {
      let aimAngle = null;
      if (firePad.active && firePad.aimAngle !== null) {
        aimAngle = firePad.aimAngle;
      } else if (mouse.hasMoved && cameraState) {
        const px = (playerWorldX - cameraState.x) * cameraState.zoom + viewW * 0.5;
        const py = (playerWorldY - cameraState.y) * cameraState.zoom + viewH * 0.5;
        aimAngle = Math.atan2(mouse.y - py, mouse.x - px);
      }
      const held = mouse.down || touchHold.shoot;
      const justPressed = mouse.justPressed || touchHold.shootJustPressed;
      mouse.justPressed = false;
      touchHold.shootJustPressed = false;
      const aimDir8 = aimAngle !== null ? (Math.round((((aimAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8) : null;
      return { aimAngle, aimDir8, aimLock, held, justPressed };
    }

    return {
      getMoveVector,
      getDriveVector,
      getCombatState,
      setAimLock,
      isAimLock: () => aimLock,
      consumeInteract,
      consumeReload,
      consumeWeaponCycle,
      consumeWeaponSlot,
      consumePause,
      setMode,
      isJoystickActive: () => joy.activePointerId !== null,
      resetJoystick,
    };
  }

  CC.Input = {
    create: createInputController,
  };
})(typeof window !== "undefined" ? window : globalThis);
