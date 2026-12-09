/**
 * CITY CHAOS - Phase 3: Configurable Vehicle Types & Handling Specs
 * Five original vehicle classes with distinct dimensions, acceleration,
 * top speed, braking, steering sensitivity, grip, and colorways.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  const VEHICLE_TYPES = {
    sedan: {
      type: "sedan",
      name: "Aurelia Sedan",
      category: "Sedan",
      length: 52,
      width: 25,
      maxSpeed: 640,
      reverseSpeed: 210,
      accel: 540,
      brakeDecel: 940,
      drag: 230,
      steerRate: 2.75,
      grip: 7.5,
      mass: 1.2,
      colors: ["#94a3b8", "#2d6a8e", "#8f3a47", "#3b4c6b", "#cbd5e1"],
    },
    sports: {
      type: "sports",
      name: "Veloce GT",
      category: "Sports Car",
      length: 50,
      width: 24,
      maxSpeed: 880,
      reverseSpeed: 245,
      accel: 800,
      brakeDecel: 1200,
      drag: 200,
      steerRate: 3.3,
      grip: 9.0,
      mass: 1.0,
      colors: ["#dc2626", "#eab308", "#2563eb", "#1f2937", "#ea580c"],
    },
    suv: {
      type: "suv",
      name: "Mesa 4x4",
      category: "SUV",
      length: 58,
      width: 28,
      maxSpeed: 575,
      reverseSpeed: 195,
      accel: 465,
      brakeDecel: 860,
      drag: 260,
      steerRate: 2.3,
      grip: 7.0,
      mass: 1.7,
      colors: ["#4d6b53", "#475569", "#a38d6d", "#27415c", "#7f3d36"],
    },
    van: {
      type: "van",
      name: "Solara Freight Van",
      category: "Delivery Van",
      length: 66,
      width: 29,
      maxSpeed: 495,
      reverseSpeed: 175,
      accel: 345,
      brakeDecel: 760,
      drag: 270,
      steerRate: 1.9,
      grip: 6.2,
      mass: 2.3,
      colors: ["#e2e8f0", "#d97706", "#64748b", "#0e7490", "#4b5563"],
    },
    compact: {
      type: "compact",
      name: "Pico Hatch",
      category: "Compact Car",
      length: 42,
      width: 22,
      maxSpeed: 590,
      reverseSpeed: 210,
      accel: 615,
      brakeDecel: 980,
      drag: 225,
      steerRate: 3.65,
      grip: 8.6,
      mass: 0.85,
      colors: ["#34d399", "#f472b6", "#38bdf8", "#facc15", "#a78bfa"],
    },
  };

  CC.VehicleSpecs = VEHICLE_TYPES;
})(typeof window !== "undefined" ? window : globalThis);
