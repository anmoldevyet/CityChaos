/**
 * CITY CHAOS - Phase 5: Reusable Cinematic Cutscene System
 * Orchestrates letterbox framing, smooth camera choreography, staged actors & vehicles,
 * dialogue subtitles, mission title cards, scene fades, skip support, and clean gameplay handoff.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function createCutsceneSystem(camera, uiHooks) {
    let activeScene = null;
    let stepIndex = 0;
    let stepElapsed = 0;
    let titleCardTimer = 0;
    let fadeAlpha = 0;
    let fadeTarget = 0;
    let stagedActors = [];
    let stagedVehicles = [];
    let onFinishCallback = null;

    function setupStep(idx) {
      if (!activeScene || idx >= activeScene.steps.length) {
        finish();
        return;
      }
      stepIndex = idx;
      stepElapsed = 0;
      const step = activeScene.steps[idx];
      const camObj = step.cam || (typeof step.camX === "number" ? { x: step.camX, y: step.camY, zoom: step.zoom || 1.25 } : null);

      if (step.fadeIn) {
        fadeAlpha = 1;
        fadeTarget = 0;
      }

      if (camObj && (camObj.snap || idx === 0)) {
        camera.snapTo(camObj.x, camObj.y, 1280, 720);
        if (camObj.zoom) camera.state.zoom = camObj.zoom;
      }

      // Stage actors for this beat (or update existing roles)
      if (step.actors) {
        stagedActors = step.actors.map((a) => ({
          actor: CC.Characters.createActor(a.role, a.x, a.y, a.angle || 0, {
            name: a.name,
            showLabel: a.showLabel !== false,
          }),
          walkTo: a.walkTo || null,
          face: a.face || null,
        }));
      }

      // Stage vehicles for this beat
      if (step.vehicles) {
        stagedVehicles = step.vehicles.map((vCfg) => {
          const spec = CC.VehicleSpecs[vCfg.type || "sports"] || CC.VehicleSpecs.sedan;
          const veh = CC.Vehicle.create(
            `cs_veh_${Math.random().toString(36).slice(2, 7)}`,
            spec,
            vCfg.x,
            vCfg.y,
            vCfg.angle || 0,
            vCfg.color || spec.colors[0]
          );
          veh.state.isTraffic = true;
          return {
            vehicle: veh,
            driveTo: vCfg.driveTo || null,
          };
        });
      }

      if (uiHooks && uiHooks.onCutsceneStep) {
        const rawTc = idx === 0 ? activeScene.titleCard : step.titleCard;
        const normalizedTc = typeof rawTc === "string"
          ? { tag: activeScene.subtitleCard || "STORY CAMPAIGN", title: rawTc, sub: "" }
          : (rawTc || null);
        uiHooks.onCutsceneStep({
          index: stepIndex,
          total: activeScene.steps.length,
          speaker: step.speaker || "",
          speakerColor: step.speakerColor || step.color || "#f8fafc",
          text: step.text || "",
          titleCard: normalizedTc,
        });
      }
    }

    function play(sceneDef, onComplete) {
      if (!sceneDef || !sceneDef.steps || sceneDef.steps.length === 0) {
        if (onComplete) onComplete();
        return;
      }
      activeScene = sceneDef;
      onFinishCallback = onComplete || null;
      titleCardTimer = sceneDef.titleCard ? 3.2 : 0;
      fadeAlpha = sceneDef.fadeFromBlack ? 1 : 0;
      fadeTarget = 0;
      stagedActors = [];
      stagedVehicles = [];

      if (uiHooks && uiHooks.onCutsceneStart) {
        uiHooks.onCutsceneStart(sceneDef);
      }
      setupStep(0);
    }

    function nextStep() {
      if (!activeScene) return;
      setupStep(stepIndex + 1);
    }

    function skip() {
      if (!activeScene) return;
      finish();
    }

    function finish() {
      const cb = onFinishCallback;
      activeScene = null;
      stagedActors = [];
      stagedVehicles = [];
      onFinishCallback = null;
      fadeAlpha = 0;
      if (uiHooks && uiHooks.onCutsceneEnd) {
        uiHooks.onCutsceneEnd();
      }
      if (cb) cb();
    }

    function update(dt, viewW, viewH) {
      if (!activeScene) return false;
      stepElapsed += dt;
      if (titleCardTimer > 0) titleCardTimer = Math.max(0, titleCardTimer - dt);

      if (fadeAlpha !== fadeTarget) {
        const diff = fadeTarget - fadeAlpha;
        const step = dt * 2.2;
        if (Math.abs(diff) <= step) fadeAlpha = fadeTarget;
        else fadeAlpha += Math.sign(diff) * step;
      }

      const step = activeScene.steps[stepIndex];
      const camObj = step ? (step.cam || (typeof step.camX === "number" ? { x: step.camX, y: step.camY, zoom: step.zoom || 1.2 } : null)) : null;
      if (camObj) {
        camera.updateCutscene(dt, camObj.x, camObj.y, camObj.zoom || 1.0, viewW, viewH);
      }

      // Animate staged actors
      for (let i = 0; i < stagedActors.length; i++) {
        const item = stagedActors[i];
        if (item.walkTo) {
          item.actor.moveToward(item.walkTo.x, item.walkTo.y, item.walkTo.speed || 68, dt);
        } else if (item.face) {
          item.actor.faceToward(item.face.x, item.face.y, dt);
        }
      }

      // Animate staged vehicles smoothly
      for (let i = 0; i < stagedVehicles.length; i++) {
        const item = stagedVehicles[i];
        if (item.driveTo) {
          const vs = item.vehicle.state;
          const dx = item.driveTo.x - vs.x;
          const dy = item.driveTo.y - vs.y;
          const d = Math.hypot(dx, dy);
          if (d > 4) {
            const spd = item.driveTo.speed || 220;
            const move = Math.min(d, spd * dt);
            vs.angle = Math.atan2(dy, dx);
            vs.x += (dx / d) * move;
            vs.y += (dy / d) * move;
            vs.speed = spd;
          } else {
            vs.speed = 0;
          }
        }
      }

      if (uiHooks && uiHooks.onCutsceneFrame) {
        uiHooks.onCutsceneFrame(fadeAlpha, titleCardTimer > 0);
      }

      // Optional auto-advance after beat duration
      if (step && step.autoAdvance && stepElapsed >= (step.duration || 4.0)) {
        nextStep();
      }
      return true;
    }

    function draw(ctx, viewBounds) {
      if (!activeScene) return;
      for (let i = 0; i < stagedVehicles.length; i++) {
        stagedVehicles[i].vehicle.draw(ctx, false);
      }
      for (let i = 0; i < stagedActors.length; i++) {
        stagedActors[i].actor.draw(ctx, viewBounds.zoom);
      }
    }

    return {
      isPlaying: () => Boolean(activeScene),
      play,
      nextStep,
      skip,
      update,
      draw,
    };
  }

  CC.Cutscene = {
    create: createCutsceneSystem,
  };
})(typeof window !== "undefined" ? window : globalThis);
