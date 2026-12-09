(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  function createGame() {
    var canvas = document.getElementById("game-canvas");
    var miniCanvas = document.getElementById("minimap-canvas");
    var fullCanvas = document.getElementById("worldmap-canvas");
    var ctx = canvas.getContext("2d");

    // 1. World, Renderer & Collision
    var world = CC.World.create();
    var renderer = CC.Renderer.create(world, { maxCacheChunks: 64 });
    var collision = CC.Collision.create(world);

    // 2. Vehicles, Player, Camera & Living City AI
    var vehicles = CC.VehicleManager.create(world, collision);
    var player = CC.Player.create(world, collision);
    var camera = CC.Camera.create(world, player.state.x, player.state.y);
    var roadGraph = CC.RoadGraph.build(world, collision);
    var traffic = CC.TrafficManager.create(world, collision, roadGraph, vehicles);
    var pedestrians = CC.PedestrianManager.create(world, collision, roadGraph);

    // 3. Input Controller (Desktop + Mobile Driving & Combat)
    var input = CC.Input.create({
      canvasEl: canvas,
      joyEl: document.getElementById("joy"),
      knobEl: document.getElementById("knob"),
      enterBtn: document.getElementById("btn-enter"),
      interactBtn: document.getElementById("btn-interact"),
      driveControlsEl: document.getElementById("drive-controls"),
      steerLeftBtn: document.getElementById("btn-steer-l"),
      steerRightBtn: document.getElementById("btn-steer-r"),
      gasBtn: document.getElementById("btn-gas"),
      brakeBtn: document.getElementById("btn-brake"),
      exitBtn: document.getElementById("btn-exit"),
      combatControlsEl: document.getElementById("combat-controls"),
      firePadEl: document.getElementById("fire-pad"),
      fireKnobEl: document.getElementById("fire-knob"),
      shootBtn: document.getElementById("btn-shoot"),
      aimBtn: document.getElementById("btn-aim"),
      reloadBtn: document.getElementById("btn-reload"),
      weaponCycleBtn: document.getElementById("btn-weapon")
    });

    var minimap = CC.Minimap.create(world, renderer, miniCanvas, fullCanvas);
    var hud = CC.HUD.create(world, camera, minimap);

    // 4. Phase 5 Action, Combat, Police, Economy, Locations & Campaign
    var audio = CC.Audio.create();
    var saveSystem = CC.SaveSystem.create();
    var locations = CC.Locations.create({ player: player, saveSystem: saveSystem });
    var combat = CC.CombatSystem.create({
      world: world,
      collision: collision,
      player: player,
      vehicles: vehicles,
      pedestrians: pedestrians,
      saveSystem: saveSystem,
      audio: audio
    });
    var police = CC.PoliceSystem.create({
      world: world,
      collision: collision,
      player: player,
      vehicles: vehicles,
      combat: combat
    });
    combat.setPoliceSystem(police);
    combat.setLocations(locations);
    police.setLocations(locations);

    // Apply persisted player stats & audio state
    var savedSt = saveSystem.getState();
    player.state.maxHealth = 100 + (savedSt.upgrades.maxHealthBonus || 0);
    player.state.maxArmor = 100 + (savedSt.upgrades.maxArmorBonus || 0);
    player.restore(player.state.maxHealth, 25);
    player.state.equippedWeapon = savedSt.equippedWeapon || "pistol";
    audio.setMuted(Boolean(savedSt.audioMuted));

    var missions = null;
    var cutscene = null;
    var fullscreen = null;

    function buildPauseActions() {
      return {
        toggleMute: function () {
          var nm = !audio.isMuted();
          audio.setMuted(nm);
          saveSystem.getState().audioMuted = nm;
          saveSystem.save();
        },
        abortMission: function () { if (missions) missions.abortMission(); },
        toggleFullscreen: function () { if (fullscreen) return fullscreen.toggle(); },
        isFullscreen: function () { return fullscreen ? fullscreen.isFullscreen() : false; },
        isFullscreenSupported: function () { return fullscreen ? fullscreen.isSupported() : false; },
        getFullscreenIcon: function (active) { return fullscreen ? fullscreen.getIconSvg(active) : ""; }
      };
    }

    var missionUI = CC.MissionUI.create(saveSystem, {
      startMission: function (id) { if (missions) missions.startMission(id); },
      retryMission: function () { if (missions) missions.retryMission(); },
      startNext: function (idx) {
        if (!missions) return;
        var list = missions.getMissions();
        for (var i = 0; i < list.length; i++) {
          if (list[i].index === idx) { missions.startMission(list[i]); break; }
        }
      },
      abortMission: function () { if (missions) missions.abortMission(); },
      cutsceneNext: function () { if (cutscene) cutscene.nextStep(); },
      cutsceneSkip: function () { if (cutscene) cutscene.skip(); },
      toggleMute: function () {
        var nextMuted = !audio.isMuted();
        audio.setMuted(nextMuted);
        saveSystem.getState().audioMuted = nextMuted;
        saveSystem.save();
      },
      openPause: function () {
        missionUI.openPauseModal(buildPauseActions());
      },
      onReset: function () {
        if (missions) {
          missions.abortMission();
          player.state.maxHealth = 100;
          player.restore(100, 25);
          missions.startMission("m01");
        }
      }
    });

    cutscene = CC.Cutscene.create(camera, missionUI.cutsceneHooks);
    missions = CC.MissionManager.create({
      player: player,
      vehicles: vehicles,
      collision: collision,
      saveSystem: saveSystem,
      cutscene: cutscene,
      combat: combat,
      police: police,
      locations: locations,
      audio: audio,
      ui: missionUI
    });

    // Prewarm traffic & pedestrians around Solara Bay
    traffic.prewarm(player.state.x, player.state.y);
    pedestrians.prewarm(player.state.x, player.state.y, vehicles.list);

    var view = { width: 1280, height: 720, dpr: 1 };
    function resize() {
      var rect = canvas.getBoundingClientRect();
      var vp = window.visualViewport;
      var rawW = rect.width || (vp ? vp.width : window.innerWidth) || 1280;
      var rawH = rect.height || (vp ? vp.height : window.innerHeight) || 720;
      view.dpr = Math.min(window.devicePixelRatio || 1, 2);
      view.width = Math.max(1, Math.floor(rawW));
      view.height = Math.max(1, Math.floor(rawH));
      canvas.width = Math.floor(view.width * view.dpr);
      canvas.height = Math.floor(view.height * view.dpr);
      camera.setResponsiveDefaultZoom(view.width, view.height);
      if (!cutscene || !cutscene.isPlaying()) {
        var t = player.state.inVehicle ? player.state.inVehicle.state : player.state;
        camera.snapTo(t.x, t.y, view.width, view.height);
      }
    }

    if (CC.Fullscreen) {
      fullscreen = CC.Fullscreen.create({
        targetEl: document.documentElement,
        buttons: [
          document.getElementById("btn-fullscreen"),
          document.getElementById("btn-camp-fullscreen")
        ],
        onChange: function (active, supported) {
          resize();
          // onChange can fire inside create(), before `fullscreen` is assigned
          if (fullscreen && missionUI) {
            missionUI.syncPauseFullscreenBtn(active, supported, fullscreen.getIconSvg(active));
          }
        },
        onUnavailable: function () {
          missions.showBanner("FULLSCREEN NOT SUPPORTED IN THIS BROWSER", 3.0);
        }
      });
    }

    canvas.addEventListener("wheel", function (e) {
      e.preventDefault();
      var factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      camera.setZoom(camera.state.baseZoom * factor);
    }, { passive: false });

    canvas.addEventListener("pointerdown", function () { audio.unlock(); });
    window.addEventListener("keydown", function () { audio.unlock(); });
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", resize);
    }
    resize();

    // Start Mission 1 on a fresh save
    if (saveSystem.getCompletedCount() === 0 && !saveSystem.getState().choices._introSeen) {
      saveSystem.setChoice("_introSeen", true);
      missions.startMission("m01");
    }

    var lastTime = performance.now();
    var elapsed = 0;
    var wasFireHeld = false;

    function handleInteractAction(nearbyVehicle, nearbyTrigger, nearbyLoc, nearbyProp) {
      var activeInt = locations.getActiveInterior();
      if (activeInt) {
        if (nearbyProp) {
          if (nearbyProp.type === "exit") {
            locations.exitInterior(combat);
            return;
          }
          if (!nearbyProp.used) {
            nearbyProp.used = true;
            if (audio) audio.playPickup();
            var usedMissionProp = missions.onPropInteracted(activeInt.id, nearbyProp.id);
            if (!usedMissionProp && (nearbyProp.type === "stash" || nearbyProp.type === "intel")) {
              saveSystem.addCash(350);
              missions.showBanner("RECOVERED STASH: +$350", 3.0);
            } else if (!usedMissionProp && nearbyProp.type === "vault") {
              saveSystem.addCash(650);
              police.addWanted(2, true);
              if (audio) audio.playAlarm();
              missions.showBanner("VAULT LOOTED: +$650 (POLICE ALERTED)", 3.2);
            }
          }
        }
        return;
      }

      if (player.state.inVehicle) {
        vehicles.exitVehicle(player);
        return;
      }

      var curObj = missions.getCurrentObjective();
      if (curObj && curObj.type === "enter_interior" && nearbyLoc && curObj.locationId === nearbyLoc.id) {
        locations.enterInterior(nearbyLoc, combat);
        return;
      }

      if (nearbyTrigger && !missions.getActiveMission()) {
        missions.startMission(nearbyTrigger);
        return;
      }

      if (nearbyLoc) {
        if (nearbyLoc.interiorId) {
          locations.enterInterior(nearbyLoc, combat);
        } else {
          missionUI.openLocationModal(nearbyLoc, {
            combat: combat,
            police: police,
            player: player,
            audio: audio
          });
        }
        return;
      }

      if (nearbyVehicle) {
        vehicles.enterVehicle(player, nearbyVehicle);
        var pSt = saveSystem.getState();
        nearbyVehicle.state.speedMult = pSt.upgrades.vehicleSpeedMult || 1.0;
      }
    }

    function frame(now) {
      var rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      var dt = Math.min(0.05, Math.max(0.001, rawDt));
      elapsed += dt;

      if (input.consumePause()) {
        if (missionUI.isAnyOverlayOpen()) {
          missionUI.closeService();
          missionUI.toggleCampaign(false);
        } else if (!cutscene.isPlaying()) {
          missionUI.openPauseModal(buildPauseActions());
        }
      }

      var nearbyVehicle = null;
      var inCutscene = cutscene.isPlaying();
      var overlayBlocking = hud.isMapOpen() || missionUI.isAnyOverlayOpen();
      var activeInt = locations.getActiveInterior();

      if (inCutscene) {
        input.setMode("none", false);
        cutscene.update(dt, view.width, view.height);
        if (!activeInt) {
          pedestrians.update(dt, camera.state, player.state, vehicles.list);
          traffic.update(dt, camera.state, player.state, pedestrians.queryForwardCorridor);
        }
      } else if (!overlayBlocking) {
        var nearbyTrigger = missions.getNearbyTrigger();
        var nearbyLoc = locations.findNearbyLocation();
        var nearbyProp = locations.findNearbyInteriorProp();
        if (!player.state.inVehicle && !activeInt) {
          nearbyVehicle = vehicles.findNearestEnterable(player.state.x, player.state.y);
        }

        // Handle weapon switching & reload
        var slotPick = input.consumeWeaponSlot();
        if (slotPick) combat.selectWeapon(slotPick);
        if (input.consumeWeaponCycle()) combat.cycleWeapon();
        if (input.consumeReload()) combat.startReload();

        if (input.consumeInteract()) {
          handleInteractAction(nearbyVehicle, nearbyTrigger, nearbyLoc, nearbyProp);
        }

        var driving = Boolean(player.state.inVehicle);
        var hasInteractTarget = Boolean(
          (nearbyTrigger && !missions.getActiveMission()) || nearbyLoc || nearbyProp
        );
        var interactLbl = "INTERACT";
        if (nearbyProp) {
          interactLbl = nearbyProp.type === "exit" ? "EXIT" : "USE";
        } else if (nearbyLoc) {
          interactLbl = nearbyLoc.interiorId ? "ENTER" : "OPEN";
        } else if (nearbyTrigger && !missions.getActiveMission()) {
          interactLbl = "START";
        }
        var eqSpec = combat.getEquippedSpec();
        input.setMode(driving ? "drive" : "walk", {
          canEnterVehicle: Boolean(nearbyVehicle) && !activeInt,
          canInteract: hasInteractTarget,
          interactLabel: interactLbl,
          weaponLabel: eqSpec ? eqSpec.shortName : "GUN",
          reloading: combat.isReloading()
        });

        if (driving) {
          wasFireHeld = false;
          var driveVec = input.getDriveVector();
          vehicles.updateAll(dt, player.state.inVehicle, driveVec);
          player.update(dt, { x: 0, y: 0 }, vehicles.list, null);
        } else {
          if (!activeInt) vehicles.updateAll(dt, null, null);
          var moveVec = input.getMoveVector();
          var cs = input.getCombatState(player.state.x, player.state.y, camera.state, view.width, view.height);

          // Mobile Aim Assist Lock when AIM lock button is armed and no manual stick override
          var manualAimAngle = cs.aimAngle;
          if (manualAimAngle === null && cs.aimLock) {
            var activeIntId = activeInt ? activeInt.id : null;
            var bestDist = (eqSpec ? eqSpec.range : 420) + 90;
            var bestTarget = null;
            var ens = combat.getEnemies();
            for (var ei = 0; ei < ens.length; ei++) {
              var en = ens[ei];
              if (!en.alive || en.isAlly || (en.interiorId || null) !== activeIntId) continue;
              var ed = Math.hypot(en.x - player.state.x, en.y - player.state.y);
              if (ed < bestDist) { bestDist = ed; bestTarget = en; }
            }
            var cops = police.getOfficers ? police.getOfficers() : [];
            for (var ci = 0; ci < cops.length; ci++) {
              var cp = cops[ci];
              if ((cp.interiorId || null) !== activeIntId) continue;
              var cd = Math.hypot(cp.x - player.state.x, cp.y - player.state.y);
              if (cd < bestDist) { bestDist = cd; bestTarget = cp; }
            }
            if (bestTarget) {
              manualAimAngle = Math.atan2(bestTarget.y - player.state.y, bestTarget.x - player.state.x);
            }
          }

          var fireJust = cs.justPressed || (cs.held && !wasFireHeld);
          wasFireHeld = cs.held;

          var customMover = activeInt ? locations.moveCircleInterior : null;
          player.update(dt, moveVec, vehicles.list, manualAimAngle, customMover);

          if ((cs.held || fireJust) && typeof player.state.aimAngle === "number") {
            var aim = typeof manualAimAngle === "number" ? manualAimAngle : player.state.angle;
            combat.tryFire(aim, cs.held, fireJust);
          }
        }

        if (!activeInt) {
          pedestrians.update(dt, camera.state, player.state, vehicles.list);
          traffic.update(dt, camera.state, player.state, pedestrians.queryForwardCorridor);
        }

        locations.update(dt);
        combat.update(dt);
        police.update(dt);
        missions.update(dt);
        camera.update(dt, player.state, view.width, view.height);
      } else {
        input.setMode("none", false);
      }

      // Guard against delayed viewport resize events after fullscreen / orientation changes
      var liveRect = canvas.getBoundingClientRect();
      if (liveRect.width > 0 && liveRect.height > 0) {
        var lw = Math.floor(liveRect.width);
        var lh = Math.floor(liveRect.height);
        if (Math.abs(lw - view.width) > 1 || Math.abs(lh - view.height) > 1) {
          resize();
        }
      }

      // Render world or interior (with subtle combat explosion/recoil shake)
      ctx.save();
      ctx.scale(view.dpr, view.dpr);
      var shake = combat.getScreenShake ? combat.getScreenShake() : 0;
      if (shake > 0.15) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      }
      if (activeInt) {
        locations.drawInterior(ctx, view.width, view.height, camera.state);
        ctx.save();
        ctx.translate(view.width * 0.5, view.height * 0.5);
        ctx.scale(camera.state.zoom, camera.state.zoom);
        ctx.translate(-camera.state.x, -camera.state.y);
        var b = activeInt.bounds;
        missions.drawWorldOverlays(ctx, elapsed);
        combat.draw(ctx, b.x - 50, b.y - 50, b.x + b.w + 50, b.y + b.h + 50);
        police.draw(ctx, b.x - 50, b.y - 50, b.x + b.w + 50, b.y + b.h + 50);
        player.draw(ctx, camera.state.zoom);
        ctx.restore();
      } else {
        renderer.render(
          ctx,
          view.width,
          view.height,
          camera.state,
          { showBoundaries: false, showLabels: false, showLandmarks: false, showChunks: false },
          function (worldCtx, vb) {
            locations.drawWorldMarkers(worldCtx, vb.minX, vb.minY, vb.maxX, vb.maxY, elapsed);
            pedestrians.drawVisible(worldCtx, vb);
            vehicles.drawVisible(worldCtx, vb, nearbyVehicle);
            if (traffic.lights) traffic.lights.draw(worldCtx, vb.minX, vb.minY, vb.maxX, vb.maxY);
            missions.drawWorldOverlays(worldCtx, elapsed);
            combat.draw(worldCtx, vb.minX, vb.minY, vb.maxX, vb.maxY);
            police.draw(worldCtx, vb.minX, vb.minY, vb.maxX, vb.maxY);
            if (inCutscene) {
              cutscene.draw(worldCtx, vb);
            } else {
              player.draw(worldCtx, vb.zoom);
            }
          }
        );
      }
      ctx.restore();

      // Update HUD & Minimap
      var promptOverride = null;
      if (!activeInt && !player.state.inVehicle) {
        var trig = missions.getNearbyTrigger();
        var loc = locations.findNearbyLocation();
        if (trig && !missions.getActiveMission()) promptOverride = { label: "E · Start " + trig.title };
        else if (loc) promptOverride = { label: "E · Enter " + loc.name };
      } else if (activeInt) {
        var pr = locations.findNearbyInteriorProp();
        if (pr) promptOverride = { label: "E · " + pr.label };
      }

      hud.update(dt, player.state, elapsed, promptOverride || nearbyVehicle, missions.getMapMarkers());
      missionUI.updateMissionHud(missions);
      missionUI.updateActionHud(player.state, combat, police);
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);

    return {
      world: world,
      renderer: renderer,
      collision: collision,
      vehicles: vehicles,
      player: player,
      camera: camera,
      input: input,
      minimap: minimap,
      hud: hud,
      roadGraph: roadGraph,
      traffic: traffic,
      pedestrians: pedestrians,
      audio: audio,
      saveSystem: saveSystem,
      locations: locations,
      combat: combat,
      police: police,
      cutscene: cutscene,
      fullscreen: fullscreen,
      missions: missions,
      missionUI: missionUI
    };
  }

  CC.Game = { create: createGame };
})(typeof window !== "undefined" ? window : globalThis);