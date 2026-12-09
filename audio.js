/**
 * CITY CHAOS - Phase 5: Procedural Web Audio Sound Effects
 * Generates lightweight combat, weapon, reload, explosion, alarm, siren,
 * and UI sound effects using Web Audio API with zero external assets.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  function createAudioSystem() {
    let ctx = null;
    let muted = false;
    let noiseBuffer = null;

    function ensureContext() {
      if (muted) return null;
      if (!ctx && typeof window !== "undefined") {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          try {
            ctx = new AC();
          } catch (_) {
            return null;
          }
        }
      }
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      if (ctx && !noiseBuffer) {
        const len = Math.floor(ctx.sampleRate * 0.4);
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      return ctx;
    }

    function playTone(freqStart, freqEnd, dur, type, vol) {
      const ac = ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
      gain.gain.setValueAtTime(vol || 0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + dur);
    }

    function playNoise(dur, filterFreq, vol) {
      const ac = ensureContext();
      if (!ac || !noiseBuffer) return;
      const now = ac.currentTime;
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(filterFreq || 1600, now);
      const gain = ac.createGain();
      gain.gain.setValueAtTime(vol || 0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      src.start(now);
      src.stop(now + dur);
    }

    function playShot(category) {
      if (category === "pistol") {
        playNoise(0.09, 2400, 0.14);
        playTone(320, 90, 0.08, "triangle", 0.12);
      } else if (category === "smg") {
        playNoise(0.06, 3000, 0.1);
        playTone(420, 140, 0.05, "sawtooth", 0.08);
      } else if (category === "shotgun") {
        playNoise(0.22, 1400, 0.24);
        playTone(150, 45, 0.18, "sawtooth", 0.16);
      } else if (category === "rifle") {
        playNoise(0.11, 2800, 0.16);
        playTone(260, 75, 0.1, "sawtooth", 0.13);
      } else if (category === "heavy") {
        playNoise(0.28, 900, 0.25);
        playTone(120, 35, 0.26, "square", 0.18);
      }
    }

    function playReload() {
      playTone(540, 760, 0.06, "triangle", 0.07);
    }

    function playHit() {
      playTone(180, 70, 0.07, "sine", 0.1);
    }

    function playExplosion() {
      playNoise(0.38, 650, 0.28);
      playTone(95, 28, 0.35, "sawtooth", 0.2);
    }

    function playAlarm() {
      playTone(880, 620, 0.18, "square", 0.09);
    }

    function playPickup() {
      playTone(520, 880, 0.12, "triangle", 0.09);
    }

    return {
      unlock: ensureContext,
      setMuted: (m) => {
        muted = Boolean(m);
      },
      isMuted: () => muted,
      playShot,
      playReload,
      playHit,
      playExplosion,
      playAlarm,
      playPickup,
    };
  }

  CC.Audio = {
    create: createAudioSystem,
  };
})(typeof window !== "undefined" ? window : globalThis);
