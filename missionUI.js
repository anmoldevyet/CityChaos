(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  function createMissionUI(saveSystem, onActions) {
    var elHudTitle = document.getElementById("mis-title");
    var elHudProgress = document.getElementById("mis-progress");
    var elHudObj = document.getElementById("mis-obj");
    var elHudMeta = document.getElementById("mis-meta");
    var btnCampaign = document.getElementById("btn-campaign");

    // Action HUD elements
    var elHpFill = document.getElementById("hud-hp-fill");
    var elHpText = document.getElementById("hud-hp-text");
    var elArmFill = document.getElementById("hud-armor-fill");
    var elArmText = document.getElementById("hud-armor-text");
    var elCash = document.getElementById("hud-cash");
    var elStars = document.getElementById("hud-stars");
    var elWeaponBar = document.getElementById("hud-weapon-bar");
    var elAmmo = document.getElementById("hud-ammo");
    var elBanner = document.getElementById("action-banner");
    var btnPause = document.getElementById("btn-pause");
    var btnMute = document.getElementById("btn-mute");

    // Campaign Modal
    var elCampaignModal = document.getElementById("campaign-modal");
    var btnCloseCampaign = document.getElementById("btn-close-campaign");
    var elCampStats = document.getElementById("campaign-stats");
    var elCampList = document.getElementById("campaign-list");
    var btnResetCamp = document.getElementById("btn-reset-campaign");

    // Service / Pause Modal
    var elServiceModal = document.getElementById("service-modal");
    var elServiceTitle = document.getElementById("service-title");
    var elServiceSub = document.getElementById("service-sub");
    var elServiceCash = document.getElementById("service-cash");
    var elServiceBody = document.getElementById("service-body");
    var btnCloseService = document.getElementById("btn-close-service");

    // Cutscene Overlay
    var elCutscene = document.getElementById("cutscene-overlay");
    var elCutsceneFade = document.getElementById("cutscene-fade");
    var elTitleCard = document.getElementById("cutscene-titlecard");
    var elTcTag = document.getElementById("tc-tag");
    var elTcTitle = document.getElementById("tc-title");
    var elTcSub = document.getElementById("tc-sub");
    var elCsSpeaker = document.getElementById("cs-speaker");
    var elCsText = document.getElementById("cs-text");
    var elCsCount = document.getElementById("cs-count");
    var btnCsNext = document.getElementById("btn-cs-next");
    var btnCsSkip = document.getElementById("btn-cs-skip");

    // Choice Modal
    var elChoiceModal = document.getElementById("choice-modal");
    var elChoiceSpeaker = document.getElementById("choice-speaker");
    var elChoicePrompt = document.getElementById("choice-prompt");
    var elChoiceOptions = document.getElementById("choice-options");

    // Result Overlay
    var elResultModal = document.getElementById("result-modal");
    var elResTag = document.getElementById("res-tag");
    var elResTitle = document.getElementById("res-title");
    var elResDesc = document.getElementById("res-desc");
    var elResReward = document.getElementById("res-reward");
    var btnResPrimary = document.getElementById("btn-res-primary");
    var btnResSecondary = document.getElementById("btn-res-secondary");

    var campaignOpen = false;
    var choiceOpen = false;
    var resultOpen = false;
    var serviceOpen = false;

    function isAnyOverlayOpen() {
      return campaignOpen || choiceOpen || resultOpen || serviceOpen;
    }

    function renderCampaignList() {
      if (!elCampList) return;
      var towns = CC.CAMPAIGN_TOWNS || [];
      var missions = CC.MISSIONS || [];
      var st = saveSystem.getState();
      var doneCount = saveSystem.getCompletedCount();

      if (elCampStats) {
        elCampStats.textContent = doneCount + "/" + missions.length + " Missions · $" + st.cash.toLocaleString();
      }

      elCampList.innerHTML = "";
      for (var t = 0; t < towns.length; t++) {
        var town = towns[t];
        var sec = document.createElement("div");
        sec.className = "camp-town";
        sec.innerHTML =
          '<div class="camp-town-head">' +
          '<span class="camp-town-name">TOWN ' + town.order + " · " + town.name.toUpperCase() + "</span>" +
          '<span class="camp-town-sub">' + town.subtitle + "</span>" +
          "</div>";

        for (var mIdx = 0; mIdx < missions.length; mIdx++) {
          var m = missions[mIdx];
          if (m.townId !== town.id) continue;
          var unlocked = saveSystem.isMissionUnlocked(m.index);
          var completed = saveSystem.isMissionCompleted(m.id);

          var row = document.createElement("div");
          row.className = "camp-row " + (unlocked ? "unlocked" : "locked") + (completed ? " completed" : "");
          var badge = completed ? "✓ DONE" : (unlocked ? "▶ READY" : "🔒 LOCKED");

          row.innerHTML =
            '<div class="camp-row-info">' +
            '<div class="camp-row-title">' + m.index + ". " + m.title + ' <span class="camp-badge">' + badge + "</span></div>" +
            '<div class="camp-row-desc">' + m.description + "</div>" +
            "</div>" +
            '<div class="camp-row-actions">' +
            '<span class="camp-reward">+$' + m.reward.toLocaleString() + "</span>" +
            (unlocked
              ? '<button type="button" class="camp-play-btn" data-mid="' + m.id + '">' + (completed ? "REPLAY" : "PLAY") + "</button>"
              : '<span class="camp-lock-lbl">LOCKED</span>') +
            "</div>";
          sec.appendChild(row);
        }
        elCampList.appendChild(sec);
      }

      var btns = elCampList.querySelectorAll(".camp-play-btn");
      for (var b = 0; b < btns.length; b++) {
        (function (btn) {
          btn.addEventListener("click", function () {
            var mid = btn.getAttribute("data-mid");
            toggleCampaign(false);
            if (onActions && onActions.startMission) onActions.startMission(mid);
          });
        })(btns[b]);
      }
    }

    function toggleCampaign(forceState) {
      campaignOpen = typeof forceState === "boolean" ? forceState : !campaignOpen;
      if (campaignOpen) {
        serviceOpen = false;
        if (elServiceModal) elServiceModal.classList.remove("open");
        renderCampaignList();
      }
      if (elCampaignModal) {
        elCampaignModal.classList.toggle("open", campaignOpen);
        elCampaignModal.setAttribute("aria-hidden", campaignOpen ? "false" : "true");
      }
    }

    function closeService() {
      serviceOpen = false;
      if (elServiceModal) {
        elServiceModal.classList.remove("open");
        elServiceModal.setAttribute("aria-hidden", "true");
      }
    }

    function openLocationModal(loc, ctx) {
      if (!elServiceModal || !elServiceBody) return;
      campaignOpen = false;
      if (elCampaignModal) elCampaignModal.classList.remove("open");

      serviceOpen = true;
      var st = saveSystem.getState();
      if (elServiceTitle) elServiceTitle.textContent = loc.name.toUpperCase();
      if (elServiceCash) elServiceCash.textContent = "$" + st.cash.toLocaleString();

      function renderBody() {
        var cur = saveSystem.getState();
        if (elServiceCash) elServiceCash.textContent = "$" + cur.cash.toLocaleString();
        elServiceBody.innerHTML = "";

        if (loc.kind === "weapon_shop") {
          if (elServiceSub) elServiceSub.textContent = "Purchase fictional weapons & ammunition refills";
          var order = CC.Weapons.ORDER;
          for (var i = 0; i < order.length; i++) {
            var wid = order[i];
            var spec = CC.Weapons.getSpec(wid);
            var wSt = cur.weapons[wid];
            var item = document.createElement("div");
            item.className = "service-row";
            var actionHtml = !wSt.unlocked
              ? '<button type="button" class="svc-btn" data-act="buy_gun" data-id="' + wid + '">BUY $' + spec.price + "</button>"
              : '<button type="button" class="svc-btn" data-act="buy_ammo" data-id="' + wid + '">+' + spec.ammoPack + " AMMO ($" + spec.ammoPrice + ")</button>";
            item.innerHTML =
              '<div><div class="svc-name">[' + spec.slot + "] " + spec.name + ' <span class="svc-tag">' + spec.shortName + "</span></div>" +
              '<div class="svc-meta">DMG ' + spec.damage + " · MAG " + spec.magSize + (wSt.unlocked ? (" · AMMO " + wSt.mag + "/" + wSt.reserve) : " · LOCKED") + "</div></div>" +
              actionHtml;
            elServiceBody.appendChild(item);
          }
          elServiceBody.onclick = function (ev) {
            var btn = ev.target.closest(".svc-btn");
            if (!btn) return;
            var act = btn.getAttribute("data-act");
            var wid = btn.getAttribute("data-id");
            var spec = CC.Weapons.getSpec(wid);
            if (act === "buy_gun") {
              if (saveSystem.spendCash(spec.price)) {
                saveSystem.unlockWeapon(wid, spec);
                if (ctx.combat) ctx.combat.selectWeapon(wid);
                if (ctx.audio) ctx.audio.playPickup();
              }
            } else if (act === "buy_ammo") {
              if (saveSystem.spendCash(spec.ammoPrice)) {
                saveSystem.addAmmo(wid, spec.ammoPack);
                if (ctx.audio) ctx.audio.playReload();
              }
            }
            renderBody();
          };
        } else if (loc.kind === "garage") {
          if (elServiceSub) elServiceSub.textContent = "Vehicle Tuning, Respray & Heat Clearing";
          var spdBonusPct = Math.round((cur.upgrades.vehicleSpeedMult - 1) * 100);
          var colors = ["#2563eb", "#dc2626", "#16a34a", "#eab308", "#a855f7", "#111827"];
          var colorSwatches = colors.map(function (c) {
            return '<button type="button" class="swatch-btn" data-color="' + c + '" style="background:' + c + '"></button>';
          }).join("");

          elServiceBody.innerHTML =
            '<div class="service-row"><div><div class="svc-name">Turbo Engine Tune (+8% Speed, currently +' + spdBonusPct + '%)</div><div class="svc-meta">Applies permanent top-speed boost to your vehicles</div></div>' +
            '<button type="button" class="svc-btn" data-act="tune_speed">UPGRADE $450</button></div>' +
            '<div class="service-row"><div><div class="svc-name">Clear Police Heat &amp; Respray (Up to 3 Stars)</div><div class="svc-meta">Hide from Solara PD patrol units immediately</div></div>' +
            '<button type="button" class="svc-btn" data-act="clear_heat">RESPRAY $200</button></div>' +
            '<div class="service-row"><div><div class="svc-name">Custom Paint Respray ($100)</div><div class="svc-meta">Choose color: ' + colorSwatches + "</div></div></div>";

          elServiceBody.onclick = function (ev) {
            var sw = ev.target.closest(".swatch-btn");
            if (sw) {
              var hex = sw.getAttribute("data-color");
              if (saveSystem.spendCash(100)) {
                cur.upgrades.vehicleColor = hex;
                if (ctx.player.state.inVehicle) ctx.player.state.inVehicle.state.color = hex;
                saveSystem.save();
                if (ctx.audio) ctx.audio.playPickup();
              }
              renderBody();
              return;
            }
            var btn = ev.target.closest(".svc-btn");
            if (!btn) return;
            var act = btn.getAttribute("data-act");
            if (act === "tune_speed") {
              if (cur.upgrades.vehicleSpeedMult < 1.4 && saveSystem.spendCash(450)) {
                cur.upgrades.vehicleSpeedMult = Math.min(1.4, Number((cur.upgrades.vehicleSpeedMult + 0.08).toFixed(2)));
                if (ctx.player.state.inVehicle) ctx.player.state.inVehicle.state.speedMult = cur.upgrades.vehicleSpeedMult;
                saveSystem.save();
                if (ctx.audio) ctx.audio.playPickup();
              }
            } else if (act === "clear_heat") {
              if (ctx.police && ctx.police.getWantedLevel() <= 3 && saveSystem.spendCash(200)) {
                ctx.police.clearWanted();
                if (ctx.audio) ctx.audio.playPickup();
              }
            }
            renderBody();
          };
        } else if (loc.kind === "safehouse") {
          var owned = Boolean(cur.upgrades.safehouses[loc.safehouseKey]);
          if (elServiceSub) elServiceSub.textContent = owned ? "Owned Safehouse · Rest, Upgrade & Save Progress" : "Real Estate Purchase";
          if (!owned) {
            elServiceBody.innerHTML =
              '<div class="service-row"><div><div class="svc-name">Buy ' + loc.name + '</div><div class="svc-meta">Unlocks rest/heal point &amp; saves campaign here</div></div>' +
              '<button type="button" class="svc-btn" data-act="buy_house">PURCHASE $' + loc.price + "</button></div>";
            elServiceBody.onclick = function (ev) {
              if (!ev.target.closest(".svc-btn")) return;
              if (saveSystem.spendCash(loc.price)) {
                cur.upgrades.safehouses[loc.safehouseKey] = true;
                saveSystem.save();
                if (ctx.audio) ctx.audio.playPickup();
                renderBody();
              }
            };
          } else {
            elServiceBody.innerHTML =
              '<div class="service-row"><div><div class="svc-name">Rest &amp; Restore Health + Save Game</div><div class="svc-meta">Full HP &amp; clears minor wanted heat</div></div>' +
              '<button type="button" class="svc-btn" data-act="rest">REST (FREE)</button></div>' +
              '<div class="service-row"><div><div class="svc-name">Stamina Conditioning (+25 Max HP, now ' + ctx.player.state.maxHealth + ')</div><div class="svc-meta">Permanent health capacity upgrade</div></div>' +
              '<button type="button" class="svc-btn" data-act="up_hp">TRAIN $400</button></div>' +
              '<div class="service-row"><div><div class="svc-name">Kevlar Vest Refill (+50 Armor)</div><div class="svc-meta">Equips tactical body armor</div></div>' +
              '<button type="button" class="svc-btn" data-act="buy_armor">EQUIP $250</button></div>';
            elServiceBody.onclick = function (ev) {
              var btn = ev.target.closest(".svc-btn");
              if (!btn) return;
              var act = btn.getAttribute("data-act");
              if (act === "rest") {
                ctx.player.restore(ctx.player.state.maxHealth, ctx.player.state.armor);
                if (ctx.police && ctx.police.getWantedLevel() <= 1) ctx.police.clearWanted();
                saveSystem.save();
                if (ctx.audio) ctx.audio.playPickup();
              } else if (act === "up_hp") {
                if (cur.upgrades.maxHealthBonus < 100 && saveSystem.spendCash(400)) {
                  cur.upgrades.maxHealthBonus += 25;
                  ctx.player.state.maxHealth = 100 + cur.upgrades.maxHealthBonus;
                  ctx.player.restore(ctx.player.state.maxHealth, ctx.player.state.armor);
                  saveSystem.save();
                  if (ctx.audio) ctx.audio.playPickup();
                }
              } else if (act === "buy_armor") {
                if (saveSystem.spendCash(250)) {
                  ctx.player.restore(ctx.player.state.health, Math.min(ctx.player.state.maxArmor, ctx.player.state.armor + 50));
                  if (ctx.audio) ctx.audio.playPickup();
                }
              }
              renderBody();
            };
          }
        }
      }

      renderBody();
      elServiceModal.classList.add("open");
      elServiceModal.setAttribute("aria-hidden", "false");
    }

    function openPauseModal(actions) {
      if (!elServiceModal || !elServiceBody) return;
      campaignOpen = false;
      if (elCampaignModal) elCampaignModal.classList.remove("open");

      serviceOpen = true;
      var st = saveSystem.getState();
      if (elServiceTitle) elServiceTitle.textContent = "PAUSED · CITY CHAOS";
      if (elServiceSub) elServiceSub.textContent = "Campaign " + saveSystem.getCompletedCount() + "/15 · Respect " + st.respect;
      if (elServiceCash) elServiceCash.textContent = "$" + st.cash.toLocaleString();

      var fsActive = actions && actions.isFullscreen ? actions.isFullscreen() : false;
      var fsSupported = actions && actions.isFullscreenSupported ? actions.isFullscreenSupported() : true;
      var fsIcon = actions && actions.getFullscreenIcon ? actions.getFullscreenIcon(fsActive) : "";
      var fsLabel = !fsSupported ? "FULLSCREEN N/A" : (fsActive ? "EXIT FULLSCREEN" : "ENTER FULLSCREEN");

      elServiceBody.innerHTML =
        '<div class="pause-grid">' +
        '<button type="button" class="res-btn primary" data-p="resume">RESUME GAME</button>' +
        '<button type="button" id="btn-pause-fullscreen" class="res-btn tool-btn-icon' +
        (fsActive ? " active" : "") + (fsSupported ? "" : " fs-unsupported") +
        '" data-p="fullscreen" aria-pressed="' + (fsActive ? "true" : "false") + '">' +
        fsIcon + '<span class="fs-lbl">' + fsLabel + "</span></button>" +
        '<button type="button" class="res-btn" data-p="campaign">MISSION LIST (1–15)</button>' +
        '<button type="button" class="res-btn" data-p="mute">TOGGLE SOUND: ' + (st.audioMuted ? "OFF" : "ON") + "</button>" +
        '<button type="button" class="res-btn" data-p="abort">ABORT ACTIVE MISSION</button>' +
        "</div>" +
        '<div class="pause-help">Desktop: WASD Move/Drive · Mouse Aim · Left-Click Fire · 1–5 / Q Weapon · R Reload · E Act/Enter · P Pause</div>';

      elServiceBody.onclick = function (ev) {
        var b = ev.target.closest("button");
        if (!b) return;
        var p = b.getAttribute("data-p");
        if (p === "resume") {
          closeService();
        } else if (p === "fullscreen") {
          if (actions && actions.toggleFullscreen) {
            actions.toggleFullscreen();
          }
        } else if (p === "campaign") {
          closeService();
          toggleCampaign(true);
        } else if (p === "mute") {
          if (actions && actions.toggleMute) actions.toggleMute();
          openPauseModal(actions);
        } else if (p === "abort") {
          if (actions && actions.abortMission) actions.abortMission();
          closeService();
        }
      };

      elServiceModal.classList.add("open");
      elServiceModal.setAttribute("aria-hidden", "false");
    }

    function syncPauseFullscreenBtn(fsActive, fsSupported, fsIcon) {
      if (!serviceOpen) return;
      var btn = document.getElementById("btn-pause-fullscreen");
      if (!btn) return;
      var label = !fsSupported ? "FULLSCREEN N/A" : (fsActive ? "EXIT FULLSCREEN" : "ENTER FULLSCREEN");
      btn.innerHTML = (fsIcon || "") + '<span class="fs-lbl">' + label + "</span>";
      btn.classList.toggle("active", Boolean(fsActive));
      btn.setAttribute("aria-pressed", fsActive ? "true" : "false");
    }

    if (btnCampaign) btnCampaign.addEventListener("click", function () { toggleCampaign(); });
    if (btnCloseCampaign) btnCloseCampaign.addEventListener("click", function () { toggleCampaign(false); });
    if (btnCloseService) btnCloseService.addEventListener("click", closeService);
    if (btnPause) btnPause.addEventListener("click", function () { if (onActions && onActions.openPause) onActions.openPause(); });
    if (btnMute) btnMute.addEventListener("click", function () { if (onActions && onActions.toggleMute) onActions.toggleMute(); });

    if (btnResetCamp) {
      btnResetCamp.addEventListener("click", function () {
        saveSystem.reset();
        toggleCampaign(false);
        if (onActions && onActions.onReset) onActions.onReset();
      });
    }

    if (btnCsNext) btnCsNext.addEventListener("click", function () { if (onActions && onActions.cutsceneNext) onActions.cutsceneNext(); });
    if (btnCsSkip) btnCsSkip.addEventListener("click", function () { if (onActions && onActions.cutsceneSkip) onActions.cutsceneSkip(); });

    function updateMissionHud(missionMgr) {
      if (!missionMgr) return;
      var st = saveSystem.getState();
      var active = missionMgr.getActiveMission();
      var obj = missionMgr.getCurrentObjective();

      if (active && obj) {
        var total = active.objectives.length;
        var curStep = missionMgr.getObjectiveIndex() + 1;
        if (elHudTitle) elHudTitle.textContent = "M" + active.index + " · " + active.title;
        if (elHudProgress) elHudProgress.textContent = "STEP " + curStep + "/" + total;
        if (elHudObj) elHudObj.textContent = obj.label;
        var meta = active.townName;
        var tm = missionMgr.getTimerRemaining();
        if (tm > 0) meta += " · TIME " + Math.ceil(tm) + "s";
        if (elHudMeta) elHudMeta.textContent = meta;
      } else {
        if (elHudTitle) elHudTitle.textContent = "CAMPAIGN " + saveSystem.getCompletedCount() + "/15";
        if (elHudProgress) elHudProgress.textContent = "$" + st.cash.toLocaleString();
        var nextUnlocked = null;
        var list = missionMgr.getMissions();
        for (var i = 0; i < list.length; i++) {
          if (saveSystem.isMissionUnlocked(list[i].index) && !saveSystem.isMissionCompleted(list[i].id)) {
            nextUnlocked = list[i];
            break;
          }
        }
        if (elHudObj) {
          elHudObj.textContent = nextUnlocked
            ? ("Next: " + nextUnlocked.title + " (" + nextUnlocked.townName + ")")
            : "Campaign complete! Free-roam Solara Bay or replay missions.";
        }
        if (elHudMeta) elHudMeta.textContent = st.endingId ? ("Ending: " + st.endingId.toUpperCase()) : "Press J or MISSIONS to browse";
      }

      if (elBanner) {
        var bText = missionMgr.getBanner();
        if (bText) {
          elBanner.textContent = bText;
          elBanner.classList.add("show");
        } else {
          elBanner.classList.remove("show");
        }
      }
    }

    function updateActionHud(playerState, combat, police) {
      var st = saveSystem.getState();
      var hp = Math.max(0, Math.round(playerState.health));
      var maxHp = Math.max(1, playerState.maxHealth);
      var arm = Math.max(0, Math.round(playerState.armor));
      var maxArm = Math.max(1, playerState.maxArmor);

      if (elHpFill) elHpFill.style.width = Math.min(100, (hp / maxHp) * 100) + "%";
      if (elHpText) elHpText.textContent = String(hp);
      if (elArmFill) elArmFill.style.width = Math.min(100, (arm / maxArm) * 100) + "%";
      if (elArmText) elArmText.textContent = String(arm);
      if (elCash) elCash.textContent = "$" + st.cash.toLocaleString();

      if (elStars && police) {
        var w = police.getWantedLevel();
        var stars = "";
        for (var s = 1; s <= 5; s++) stars += s <= w ? "★" : "☆";
        elStars.textContent = stars;
        elStars.classList.toggle("active", w > 0);
      }

      if (elWeaponBar && CC.Weapons) {
        var order = CC.Weapons.ORDER;
        var html = "";
        for (var i = 0; i < order.length; i++) {
          var wid = order[i];
          var w = st.weapons[wid];
          var spec = CC.Weapons.getSpec(wid);
          var cls = "wslot" + (st.equippedWeapon === wid ? " active" : "") + (w && w.unlocked ? "" : " locked");
          html += '<button type="button" class="' + cls + '" data-wid="' + wid + '">' + spec.slot + " " + spec.shortName + "</button>";
        }
        if (elWeaponBar.getAttribute("data-sig") !== st.equippedWeapon + ":" + JSON.stringify(order.map(function (k) { return st.weapons[k].unlocked; }))) {
          elWeaponBar.setAttribute("data-sig", st.equippedWeapon + ":" + JSON.stringify(order.map(function (k) { return st.weapons[k].unlocked; })));
          elWeaponBar.innerHTML = html;
          var wBtns = elWeaponBar.querySelectorAll(".wslot");
          for (var b = 0; b < wBtns.length; b++) {
            (function (btn) {
              btn.addEventListener("click", function () {
                if (combat) combat.selectWeapon(btn.getAttribute("data-wid"));
              });
            })(wBtns[b]);
          }
        }
      }

      if (elAmmo && combat) {
        var eq = combat.getEquippedSpec();
        var ws = combat.getWeaponState(eq.id);
        elAmmo.textContent = combat.isReloading()
          ? "RELOADING..."
          : (eq.name + "  " + (ws ? ws.mag : 0) + " / " + (ws ? ws.reserve : 0));
      }

      if (btnMute) {
        btnMute.textContent = st.audioMuted ? "MUTE" : "SFX";
      }
    }

    function showChoice(obj, onPick) {
      choiceOpen = true;
      if (elChoiceSpeaker) elChoiceSpeaker.textContent = obj.promptTitle || "DECISION";
      if (elChoicePrompt) elChoicePrompt.textContent = obj.promptText || obj.label;
      if (elChoiceOptions) {
        elChoiceOptions.innerHTML = "";
        var opts = obj.options || [];
        for (var i = 0; i < opts.length; i++) {
          (function (opt) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "choice-btn";
            btn.textContent = opt.label;
            btn.addEventListener("click", function () {
              choiceOpen = false;
              if (elChoiceModal) elChoiceModal.classList.remove("open");
              if (onPick) onPick(opt);
            });
            elChoiceOptions.appendChild(btn);
          })(opts[i]);
        }
      }
      if (elChoiceModal) elChoiceModal.classList.add("open");
    }

    function showCompletion(mission, payout) {
      resultOpen = true;
      var st = saveSystem.getState();
      if (elResTag) {
        elResTag.textContent = "MISSION COMPLETED";
        elResTag.className = "res-tag ok";
      }
      if (elResTitle) elResTitle.textContent = mission.index + ". " + mission.title;
      if (elResDesc) {
        elResDesc.textContent = mission.unlockWeaponReward
          ? (mission.description + " Unlocked weapon: " + CC.Weapons.getSpec(mission.unlockWeaponReward).name + "!")
          : mission.description;
      }
      if (elResReward) elResReward.textContent = "Reward: +$" + payout.toLocaleString() + " · Bank: $" + st.cash.toLocaleString();
      var hasNext = mission.index < (CC.MISSIONS ? CC.MISSIONS.length : 15);
      if (btnResPrimary) {
        btnResPrimary.textContent = hasNext ? "NEXT MISSION" : "CONTINUE";
        btnResPrimary.onclick = function () {
          hideResult();
          if (hasNext && onActions && onActions.startNext) onActions.startNext(mission.index + 1);
        };
      }
      if (btnResSecondary) {
        btnResSecondary.textContent = "FREE ROAM";
        btnResSecondary.onclick = hideResult;
      }
      if (elResultModal) elResultModal.classList.add("open");
    }

    function showFailure(mission, reason) {
      resultOpen = true;
      if (elResTag) {
        elResTag.textContent = "MISSION FAILED";
        elResTag.className = "res-tag fail";
      }
      if (elResTitle) elResTitle.textContent = mission.index + ". " + mission.title;
      if (elResDesc) elResDesc.textContent = reason || "Nico was incapacitated.";
      if (elResReward) elResReward.textContent = mission.townName;
      if (btnResPrimary) {
        btnResPrimary.textContent = "RETRY MISSION";
        btnResPrimary.onclick = function () {
          hideResult();
          if (onActions && onActions.retryMission) onActions.retryMission();
        };
      }
      if (btnResSecondary) {
        btnResSecondary.textContent = "FREE ROAM";
        btnResSecondary.onclick = function () {
          hideResult();
          if (onActions && onActions.abortMission) onActions.abortMission();
        };
      }
      if (elResultModal) elResultModal.classList.add("open");
    }

    function hideResult() {
      resultOpen = false;
      if (elResultModal) elResultModal.classList.remove("open");
    }

    var cutsceneHooks = {
      onCutsceneStart: function () {
        if (elCutscene) elCutscene.classList.add("active");
      },
      onCutsceneStep: function (info) {
        if (elCsSpeaker) {
          elCsSpeaker.textContent = info.speaker;
          elCsSpeaker.style.color = info.speakerColor;
        }
        if (elCsText) elCsText.textContent = info.text;
        if (elCsCount) elCsCount.textContent = (info.index + 1) + "/" + info.total;
        if (btnCsNext) btnCsNext.textContent = info.index + 1 >= info.total ? "BEGIN ▸" : "NEXT ▸";
        if (elTitleCard && info.titleCard) {
          if (elTcTag) elTcTag.textContent = info.titleCard.tag || "";
          if (elTcTitle) elTcTitle.textContent = info.titleCard.title || "";
          if (elTcSub) elTcSub.textContent = info.titleCard.sub || "";
          elTitleCard.classList.add("show");
        }
      },
      onCutsceneFrame: function (fadeAlpha, showCard) {
        if (elCutsceneFade) elCutsceneFade.style.opacity = String(fadeAlpha);
        if (elTitleCard) elTitleCard.classList.toggle("show", Boolean(showCard));
      },
      onCutsceneEnd: function () {
        if (elCutscene) elCutscene.classList.remove("active");
        if (elTitleCard) elTitleCard.classList.remove("show");
      }
    };

    return {
      refresh: function () {},
      updateMissionHud: updateMissionHud,
      updateActionHud: updateActionHud,
      openLocationModal: openLocationModal,
      openPauseModal: openPauseModal,
      syncPauseFullscreenBtn: syncPauseFullscreenBtn,
      closeService: closeService,
      toggleCampaign: toggleCampaign,
      showChoice: showChoice,
      showCompletion: showCompletion,
      showFailure: showFailure,
      isAnyOverlayOpen: isAnyOverlayOpen,
      cutsceneHooks: cutsceneHooks
    };
  }

  CC.MissionUI = { create: createMissionUI };
})(typeof window !== "undefined" ? window : globalThis);
