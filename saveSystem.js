(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});
  var STORAGE_KEY = "city_chaos_campaign_v2";
  var LEGACY_KEY = "city_chaos_campaign_v1";

  function defaultState() {
    return {
      version: 2,
      completedMissions: {},
      unlockedUpTo: 1,
      cash: 500,
      respect: 0,
      weapons: {
        pistol: { unlocked: true, mag: 12, reserve: 72 },
        smg: { unlocked: false, mag: 0, reserve: 0 },
        shotgun: { unlocked: false, mag: 0, reserve: 0 },
        rifle: { unlocked: false, mag: 0, reserve: 0 },
        heavy: { unlocked: false, mag: 0, reserve: 0 }
      },
      equippedWeapon: "pistol",
      upgrades: {
        maxHealthBonus: 0,
        maxArmorBonus: 0,
        vehicleSpeedMult: 1.0,
        vehicleArmorBonus: 0,
        vehicleColor: "#2563eb",
        safehouses: {
          solara_safehouse: true
        }
      },
      sideActivitiesCompleted: {},
      choices: {},
      endingId: null,
      lastTownId: "downtown",
      audioMuted: false
    };
  }

  function mergeLoaded(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== "object") return base;
    if (raw.completedMissions && typeof raw.completedMissions === "object") {
      base.completedMissions = Object.assign({}, raw.completedMissions);
    }
    if (typeof raw.unlockedUpTo === "number" && raw.unlockedUpTo >= 1) {
      base.unlockedUpTo = Math.max(1, Math.min(16, Math.floor(raw.unlockedUpTo)));
    }
    if (typeof raw.cash === "number" && !isNaN(raw.cash)) {
      base.cash = Math.max(0, Math.floor(raw.cash));
    }
    if (typeof raw.respect === "number" && !isNaN(raw.respect)) {
      base.respect = Math.max(0, Math.floor(raw.respect));
    }
    if (raw.weapons && typeof raw.weapons === "object") {
      var keys = Object.keys(base.weapons);
      for (var i = 0; i < keys.length; i++) {
        var wk = keys[i];
        if (raw.weapons[wk] && typeof raw.weapons[wk] === "object") {
          base.weapons[wk].unlocked = Boolean(raw.weapons[wk].unlocked);
          base.weapons[wk].mag = Math.max(0, Math.floor(raw.weapons[wk].mag || 0));
          base.weapons[wk].reserve = Math.max(0, Math.floor(raw.weapons[wk].reserve || 0));
        }
      }
    }
    if (!base.weapons.pistol.unlocked) {
      base.weapons.pistol.unlocked = true;
    }
    if (typeof raw.equippedWeapon === "string" && base.weapons[raw.equippedWeapon] && base.weapons[raw.equippedWeapon].unlocked) {
      base.equippedWeapon = raw.equippedWeapon;
    }
    if (raw.upgrades && typeof raw.upgrades === "object") {
      base.upgrades.maxHealthBonus = Math.max(0, Number(raw.upgrades.maxHealthBonus || 0));
      base.upgrades.maxArmorBonus = Math.max(0, Number(raw.upgrades.maxArmorBonus || 0));
      base.upgrades.vehicleSpeedMult = Math.max(1.0, Math.min(1.45, Number(raw.upgrades.vehicleSpeedMult || 1.0)));
      base.upgrades.vehicleArmorBonus = Math.max(0, Number(raw.upgrades.vehicleArmorBonus || 0));
      if (typeof raw.upgrades.vehicleColor === "string") {
        base.upgrades.vehicleColor = raw.upgrades.vehicleColor;
      }
      if (raw.upgrades.safehouses && typeof raw.upgrades.safehouses === "object") {
        base.upgrades.safehouses = Object.assign({ solara_safehouse: true }, raw.upgrades.safehouses);
      }
    }
    if (raw.sideActivitiesCompleted && typeof raw.sideActivitiesCompleted === "object") {
      base.sideActivitiesCompleted = Object.assign({}, raw.sideActivitiesCompleted);
    }
    if (raw.choices && typeof raw.choices === "object") {
      base.choices = Object.assign({}, raw.choices);
    }
    if (typeof raw.endingId === "string" || raw.endingId === null) {
      base.endingId = raw.endingId;
    }
    if (typeof raw.lastTownId === "string") {
      base.lastTownId = raw.lastTownId;
    }
    base.audioMuted = Boolean(raw.audioMuted);
    return base;
  }

  function createSaveSystem() {
    var state = load();

    function safeGetStorage() {
      try {
        if (typeof global.localStorage !== "undefined") return global.localStorage;
      } catch (e) {}
      return null;
    }

    function load() {
      var ls = safeGetStorage();
      if (!ls) return defaultState();
      try {
        var str = ls.getItem(STORAGE_KEY);
        if (!str) {
          var legacy = ls.getItem(LEGACY_KEY);
          if (legacy) {
            var parsedLegacy = JSON.parse(legacy);
            var migrated = mergeLoaded(parsedLegacy);
            if (typeof parsedLegacy.completedCount === "number" && parsedLegacy.completedCount > 0) {
              migrated.unlockedUpTo = Math.min(16, parsedLegacy.completedCount + 1);
            }
            return migrated;
          }
          return defaultState();
        }
        return mergeLoaded(JSON.parse(str));
      } catch (e) {
        return defaultState();
      }
    }

    function save() {
      var ls = safeGetStorage();
      if (!ls) return false;
      try {
        ls.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
      } catch (e) {
        return false;
      }
    }

    function reset() {
      state = defaultState();
      save();
      return state;
    }

    function getState() {
      return state;
    }

    function isMissionUnlocked(index) {
      return index >= 1 && index <= state.unlockedUpTo;
    }

    function isMissionCompleted(missionId) {
      return Boolean(state.completedMissions[missionId]);
    }

    function markMissionComplete(missionId, missionIndex, cashReward, respectReward) {
      var firstTime = !state.completedMissions[missionId];
      state.completedMissions[missionId] = true;
      if (missionIndex + 1 > state.unlockedUpTo) {
        state.unlockedUpTo = Math.min(16, missionIndex + 1);
      }
      var payout = firstTime ? (cashReward || 0) : Math.floor((cashReward || 0) * 0.35);
      state.cash += payout;
      state.respect += firstTime ? (respectReward || 25) : 5;
      save();
      return payout;
    }

    function addCash(amount) {
      state.cash = Math.max(0, state.cash + Math.floor(amount || 0));
      save();
      return state.cash;
    }

    function spendCash(amount) {
      var cost = Math.floor(amount || 0);
      if (cost <= 0) return true;
      if (state.cash < cost) return false;
      state.cash -= cost;
      save();
      return true;
    }

    function unlockWeapon(weaponId, spec) {
      if (!state.weapons[weaponId]) return false;
      state.weapons[weaponId].unlocked = true;
      if (spec) {
        state.weapons[weaponId].mag = Math.max(state.weapons[weaponId].mag, spec.magSize);
        state.weapons[weaponId].reserve = Math.max(state.weapons[weaponId].reserve, spec.magSize * 3);
      }
      state.equippedWeapon = weaponId;
      save();
      return true;
    }

    function addAmmo(weaponId, count) {
      var w = state.weapons[weaponId];
      if (!w || !w.unlocked) return false;
      w.reserve = Math.min(999, w.reserve + Math.floor(count || 0));
      save();
      return true;
    }

    function setChoice(key, value) {
      state.choices[key] = value;
      save();
    }

    function setEnding(endingId) {
      state.endingId = endingId;
      save();
    }

    function getCompletedCount() {
      return Object.keys(state.completedMissions).length;
    }

    return {
      load: load,
      save: save,
      reset: reset,
      getState: getState,
      isMissionUnlocked: isMissionUnlocked,
      isMissionCompleted: isMissionCompleted,
      markMissionComplete: markMissionComplete,
      addCash: addCash,
      spendCash: spendCash,
      unlockWeapon: unlockWeapon,
      addAmmo: addAmmo,
      setChoice: setChoice,
      setEnding: setEnding,
      getCompletedCount: getCompletedCount
    };
  }

  CC.SaveSystem = { create: createSaveSystem };
})(typeof window !== "undefined" ? window : globalThis);
