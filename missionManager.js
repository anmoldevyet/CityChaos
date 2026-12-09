(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  function createMissionManager(deps) {
    var player = deps.player;
    var vehicles = deps.vehicles;
    var collision = deps.collision;
    var saveSystem = deps.saveSystem;
    var cutscene = deps.cutscene;
    var combat = deps.combat;
    var police = deps.police;
    var locations = deps.locations;
    var audio = deps.audio;
    var ui = deps.ui;

    var activeMission = null;
    var objectiveIndex = 0;
    var phase = "free_roam"; // free_roam | intro | active | awaiting_choice | outro | completed | failed
    var timerRemaining = 0;
    var failReason = "";
    var spawnedActors = [];
    var spawnedVehicles = [];
    var objectiveInitialized = false;
    var bannerMsg = "";
    var bannerTimer = 0;
    var wantedFloorActive = 0;

    function getMissions() {
      return CC.MISSIONS || [];
    }

    function getMissionById(id) {
      var list = getMissions();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return list[i];
      }
      return null;
    }

    function getCurrentObjective() {
      if (!activeMission) return null;
      return activeMission.objectives[objectiveIndex] || null;
    }

    function clearMissionEntities() {
      spawnedActors = [];
      for (var i = 0; i < spawnedVehicles.length; i++) {
        vehicles.removeVehicle(spawnedVehicles[i]);
      }
      spawnedVehicles = [];
      if (combat) combat.clearMissionEnemies();
      wantedFloorActive = 0;
      if (police) police.setMinimumWanted(0);
    }

    function showBanner(text, duration) {
      bannerMsg = text;
      bannerTimer = duration || 3.5;
    }

    function beginObjective(obj) {
      objectiveInitialized = true;
      timerRemaining = obj.timeLimit || 0;
      if (obj.setWantedMin && police) {
        wantedFloorActive = obj.setWantedMin;
        police.setMinimumWanted(obj.setWantedMin);
      }
      if (obj.releaseFloorOnStep && police) {
        wantedFloorActive = 0;
        police.setMinimumWanted(0);
      }
      if (!obj || !combat) return;

      if (obj.type === "clear_enemies") {
        combat.clearMissionEnemies("m_" + obj.id);
        var baseX = obj.target.x;
        var baseY = obj.target.y;
        var count = obj.count || 3;
        for (var i = 0; i < count; i++) {
          var ang = (i / count) * Math.PI * 2;
          var dist = obj.interiorId ? (45 + (i % 2) * 35) : (55 + (i % 3) * 32);
          var sx = baseX + Math.cos(ang) * dist;
          var sy = baseY + Math.sin(ang) * dist;
          if (!obj.interiorId && collision && !collision.isCircleClear(sx, sy, 13)) {
            sx = baseX;
            sy = baseY;
          }
          combat.spawnEnemy({
            faction: obj.faction || "vipers",
            x: sx,
            y: sy,
            hp: obj.hp,
            weapon: obj.weapon,
            interiorId: obj.interiorId || null,
            missionTag: "m_" + obj.id,
            aggro: true
          });
        }
        var allyCount = obj.allies || 0;
        for (var a = 0; a < allyCount; a++) {
          combat.spawnEnemy({
            faction: "vercetti",
            name: a === 0 ? "Steve Vercetti" : "Vercetti Enforcer",
            x: player.state.x + (a + 1) * 28,
            y: player.state.y + 18,
            isAlly: true,
            interiorId: obj.interiorId || null,
            missionTag: "m_" + obj.id
          });
        }
      }
    }

    function startMission(missionOrId) {
      var mission = typeof missionOrId === "string" ? getMissionById(missionOrId) : missionOrId;
      if (!mission) return false;
      if (!saveSystem.isMissionUnlocked(mission.index)) return false;
      if (activeMission && phase !== "completed" && phase !== "failed") return false;
      activeMission = null;

      if (locations && locations.getActiveInterior()) {
        locations.exitInterior(combat);
      }

      clearMissionEntities();
      activeMission = mission;
      objectiveIndex = 0;
      objectiveInitialized = false;
      failReason = "";

      if (player.state.inVehicle) vehicles.exitVehicle(player.state);
      player.restore(player.state.maxHealth, player.state.maxArmor);
      player.state.x = mission.startPos.x;
      player.state.y = mission.startPos.y;
      player.state.vx = 0;
      player.state.vy = 0;
      if (police) police.clearWanted();

      // Guarantee pistol has starting ammo for combat missions
      var st = saveSystem.getState();
      if (st.weapons.pistol.mag + st.weapons.pistol.reserve < 24) {
        st.weapons.pistol.reserve = 48;
      }

      if (mission.introCutscene && cutscene) {
        phase = "intro";
        cutscene.play(mission.introCutscene, function () {
          phase = "active";
          objectiveInitialized = false;
        });
      } else {
        phase = "active";
      }
      showBanner("MISSION START: " + mission.title, 3.2);
      if (ui && ui.refresh) ui.refresh();
      return true;
    }

    function advanceObjective() {
      var finishedObj = getCurrentObjective();
      if (finishedObj && finishedObj.wantedOnEnd && police) {
        police.addWanted(finishedObj.wantedOnEnd, true);
      }
      objectiveIndex++;
      objectiveInitialized = false;
      if (objectiveIndex >= activeMission.objectives.length) {
        completeMission();
      } else {
        var nextObj = getCurrentObjective();
        showBanner("OBJECTIVE UPDATED: " + nextObj.label, 3.0);
        if (ui && ui.refresh) ui.refresh();
      }
    }

    function completeMission() {
      if (!activeMission) return;
      var m = activeMission;
      clearMissionEntities();
      if (police) police.clearWanted();

      var bonusCash = 0;
      var bonusRespect = 0;
      var chosenEndingId = saveSystem.getState().endingId;
      if (m._lastChoiceOption) {
        bonusCash = m._lastChoiceOption.bonusCash || 0;
        bonusRespect = m._lastChoiceOption.bonusRespect || 0;
        if (m._lastChoiceOption.endingId) {
          chosenEndingId = m._lastChoiceOption.endingId;
          saveSystem.setEnding(chosenEndingId);
        }
        delete m._lastChoiceOption;
      }

      if (m.unlockWeaponReward) {
        var wSpec = CC.Weapons.getSpec(m.unlockWeaponReward);
        saveSystem.unlockWeapon(m.unlockWeaponReward, wSpec);
      }

      var payout = saveSystem.markMissionComplete(
        m.id,
        m.index,
        (m.reward || 0) + bonusCash,
        (m.respect || 35) + bonusRespect
      );

      var outro = m.outroCutscene;
      if (!outro && m.endings && chosenEndingId && m.endings[chosenEndingId]) {
        outro = m.endings[chosenEndingId];
      }

      if (outro && cutscene) {
        phase = "outro";
        cutscene.play(outro, function () {
          activeMission = null;
          phase = "free_roam";
          if (ui && ui.showCompletion) ui.showCompletion(m, payout);
        });
      } else {
        activeMission = null;
        phase = "free_roam";
        if (ui && ui.showCompletion) ui.showCompletion(m, payout);
      }
      if (audio) audio.playPickup();
    }

    function failMission(reason) {
      if (!activeMission) return;
      failReason = reason || "Mission failed.";
      clearMissionEntities();
      if (police) police.clearWanted();
      if (locations && locations.getActiveInterior()) {
        locations.exitInterior(combat);
      }
      phase = "failed";
      if (ui && ui.showFailure) ui.showFailure(activeMission, failReason);
    }

    function retryMission() {
      var m = activeMission;
      activeMission = null;
      phase = "free_roam";
      if (m) startMission(m);
    }

    function abortMission() {
      clearMissionEntities();
      activeMission = null;
      phase = "free_roam";
      if (ui && ui.refresh) ui.refresh();
    }

    function handleChoice(option) {
      if (!activeMission || phase !== "awaiting_choice") return;
      if (option.choiceKey) {
        saveSystem.setChoice(option.choiceKey, option.choiceVal);
      }
      activeMission._lastChoiceOption = option;
      phase = "active";
      advanceObjective();
    }

    function onPropInteracted(interiorId, propId) {
      var obj = getCurrentObjective();
      if (!obj || phase !== "active") return false;
      if (obj.type === "interact_prop" && obj.interiorId === interiorId && obj.propId === propId) {
        if (obj.triggerAlarmWanted && police) {
          police.addWanted(obj.triggerAlarmWanted, true);
          if (audio) audio.playAlarm();
          showBanner("ALARM TRIGGERED! ESCAPE THE BANK!", 3.5);
        }
        advanceObjective();
        return true;
      }
      return false;
    }

    function update(dt) {
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);

      if (player.state.downed) {
        if (activeMission && phase === "active") {
          failMission("Nico was incapacitated in action.");
          player.restore(player.state.maxHealth, 25);
          return;
        }
        // Free-roam hospital/safehouse respawn
        if (locations && locations.getActiveInterior()) {
          locations.exitInterior(combat);
        }
        if (player.state.inVehicle) vehicles.exitVehicle(player.state);
        if (police) police.clearWanted();
        player.restore(player.state.maxHealth, 0);
        player.state.x = 6820;
        player.state.y = 6560;
        saveSystem.spendCash(Math.min(saveSystem.getState().cash, 100));
        showBanner("WASTED — Treated at Solara Clinic (-$100)", 4.0);
        return;
      }

      if (!activeMission || phase !== "active") return;
      var obj = getCurrentObjective();
      if (!obj) return;

      if (!objectiveInitialized) {
        beginObjective(obj);
        if (obj.type === "choice") {
          phase = "awaiting_choice";
          if (ui && ui.showChoice) ui.showChoice(obj, handleChoice);
          return;
        }
      }

      if (timerRemaining > 0) {
        timerRemaining -= dt;
        if (timerRemaining <= 0) {
          failMission("Time ran out.");
          return;
        }
      }

      var activeInt = locations ? locations.getActiveInterior() : null;
      var px = player.state.x;
      var py = player.state.y;

      if (obj.type === "goto") {
        if (!activeInt) {
          var d = Math.hypot(px - obj.target.x, py - obj.target.y);
          if (d <= (obj.target.radius || 55)) {
            if (obj.clearWantedOnReach && police) police.clearWanted();
            advanceObjective();
          }
        }
      } else if (obj.type === "clear_enemies") {
        if (combat && combat.countAliveMissionEnemies("m_" + obj.id) <= 0) {
          advanceObjective();
        }
      } else if (obj.type === "enter_interior") {
        if (activeInt && activeInt.locId === obj.locationId) {
          advanceObjective();
        }
      } else if (obj.type === "exit_interior") {
        if (!activeInt) {
          advanceObjective();
        }
      } else if (obj.type === "escape_wanted") {
        if (!activeInt) {
          var w = police ? police.getWantedLevel() : 0;
          var dTarget = obj.target ? Math.hypot(px - obj.target.x, py - obj.target.y) : 0;
          if (w === 0 && (!obj.target || dTarget <= (obj.target.radius || 75))) {
            advanceObjective();
          } else if (obj.target && dTarget <= (obj.target.radius || 75) && w > 0 && !obj.releaseFloorOnStep) {
            // Arrived at safehouse/garage while escaping: only clear if wanted <= 2 or waited briefly
            if (w <= 2 && police) {
              police.clearWanted();
              advanceObjective();
            }
          }
        }
      }
    }

    function getMapMarkers() {
      var list = [];
      if (activeMission && phase === "active") {
        var obj = getCurrentObjective();
        if (obj && obj.target) {
          var tgt = obj.target;
          // If inside interior and objective is exterior, don't project interior coords onto world map
          if (!obj.interiorId && obj.type !== "exit_interior") {
            list.push({
              x: tgt.x,
              y: tgt.y,
              color: "#facc15",
              label: activeMission.title
            });
          }
        }
        return list;
      }
      // Show next unlocked story mission trigger marker
      var all = getMissions();
      for (var i = 0; i < all.length; i++) {
        var m = all[i];
        if (saveSystem.isMissionUnlocked(m.index) && !saveSystem.isMissionCompleted(m.id)) {
          list.push({
            x: m.startPos.x,
            y: m.startPos.y,
            color: "#facc15",
            label: "M" + m.index + ": " + m.title
          });
          break;
        }
      }
      // Show Shops, Banks, Garages, Safehouses on Minimap/Full Map
      if (CC.Locations && locations) {
        var locs = locations.LOCATIONS;
        for (var l = 0; l < locs.length; l++) {
          list.push({
            x: locs[l].x,
            y: locs[l].y,
            color: locs[l].color,
            label: locs[l].badge
          });
        }
      }
      return list;
    }

    function getNearbyTrigger() {
      if (activeMission || (locations && locations.getActiveInterior())) return null;
      var all = getMissions();
      var px = player.state.x;
      var py = player.state.y;
      for (var i = 0; i < all.length; i++) {
        var m = all[i];
        if (!saveSystem.isMissionUnlocked(m.index)) continue;
        var d = Math.hypot(px - m.startPos.x, py - m.startPos.y);
        if (d <= (m.startPos.radius || 60)) return m;
      }
      return null;
    }

    function drawWorldOverlays(ctx, timePulse) {
      var activeInt = locations ? locations.getActiveInterior() : null;
      var pulse = 1 + Math.sin(timePulse * 5) * 0.14;

      if (activeMission && phase === "active") {
        var obj = getCurrentObjective();
        if (obj && obj.target) {
          var isIntObj = Boolean(obj.interiorId || obj.type === "exit_interior");
          if ((activeInt && isIntObj) || (!activeInt && !isIntObj)) {
            ctx.save();
            ctx.translate(obj.target.x, obj.target.y);
            ctx.strokeStyle = "#facc15";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = "rgba(250, 204, 21, 0.22)";
            ctx.fill();
            ctx.restore();
          }
        }
        return;
      }

      if (activeInt) return;
      var all = getMissions();
      for (var i = 0; i < all.length; i++) {
        var m = all[i];
        if (!saveSystem.isMissionUnlocked(m.index) || saveSystem.isMissionCompleted(m.id)) continue;
        ctx.save();
        ctx.translate(m.startPos.x, m.startPos.y);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 30 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("M" + m.index, 0, 0.5);
        ctx.restore();
      }
    }

    return {
      getMissions: getMissions,
      getMissionById: getMissionById,
      getActiveMission: function () { return activeMission; },
      getCurrentObjective: getCurrentObjective,
      getObjectiveIndex: function () { return objectiveIndex; },
      getPhase: function () { return phase; },
      getTimerRemaining: function () { return timerRemaining; },
      getBanner: function () { return bannerTimer > 0 ? bannerMsg : ""; },
      showBanner: showBanner,
      startMission: startMission,
      retryMission: retryMission,
      abortMission: abortMission,
      onPropInteracted: onPropInteracted,
      getNearbyTrigger: getNearbyTrigger,
      getMapMarkers: getMapMarkers,
      drawWorldOverlays: drawWorldOverlays,
      update: update
    };
  }

  CC.MissionManager = { create: createMissionManager };
})(typeof window !== "undefined" ? window : globalThis);
