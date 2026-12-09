/**
 * CITY CHAOS - Phase 1: Open-World Map Configuration
 * Defines world dimensions, chunk sizing, road standards, and original city palette.
 */
(function (global) {
  "use strict";

  const CC = (global.CityChaos = global.CityChaos || {});

  const WORLD = {
    name: "Solara Bay",
    width: 16384,
    height: 12288,
    chunkSize: 512,
    get cols() {
      return Math.ceil(this.width / this.chunkSize); // 32
    },
    get rows() {
      return Math.ceil(this.height / this.chunkSize); // 24
    },
    overviewWidth: 2048,
    overviewHeight: 1536,
    seed: 20260712,
  };

  const ROAD_TIERS = {
    highway: {
      id: "highway",
      label: "Highway",
      width: 176,
      shoulder: 18,
      median: 18,
      lanes: 4,
      asphalt: "#2c313b",
      shoulderColor: "#4b525f",
      lineColor: "#f3c14b",
      laneDashColor: "#e5e9f0",
      curbColor: "#7c8594",
    },
    ramp: {
      id: "ramp",
      label: "Highway Ramp",
      width: 78,
      shoulder: 10,
      median: 0,
      lanes: 2,
      asphalt: "#313742",
      shoulderColor: "#4f5664",
      lineColor: "#f3c14b",
      laneDashColor: "#dde3ec",
      curbColor: "#7c8594",
    },
    avenue: {
      id: "avenue",
      label: "Main Avenue",
      width: 126,
      shoulder: 0,
      median: 12,
      lanes: 4,
      asphalt: "#363b45",
      shoulderColor: "#505663",
      lineColor: "#f4c542",
      laneDashColor: "#e8ecf2",
      curbColor: "#a9a69d",
    },
    secondary: {
      id: "secondary",
      label: "Secondary Road",
      width: 92,
      shoulder: 0,
      median: 0,
      lanes: 2,
      asphalt: "#3c414b",
      shoulderColor: "#545a66",
      lineColor: "#f2c144",
      laneDashColor: "#dfe4ec",
      curbColor: "#a7a49a",
    },
    residential: {
      id: "residential",
      label: "Residential Street",
      width: 68,
      shoulder: 0,
      median: 0,
      lanes: 2,
      asphalt: "#454a54",
      shoulderColor: "#5e636e",
      lineColor: "#cfd5df",
      laneDashColor: "#cfd5df",
      curbColor: "#b4b0a4",
    },
    rural: {
      id: "rural",
      label: "Countryside Road",
      width: 64,
      shoulder: 10,
      median: 0,
      lanes: 2,
      asphalt: "#4c4f54",
      shoulderColor: "#8a7c63",
      lineColor: "#e9b949",
      laneDashColor: "#dfe3ea",
      curbColor: "#7d725d",
    },
    service: {
      id: "service",
      label: "Port / Airport Service Road",
      width: 66,
      shoulder: 6,
      median: 0,
      lanes: 2,
      asphalt: "#414750",
      shoulderColor: "#636a75",
      lineColor: "#e2b842",
      laneDashColor: "#d5dbe3",
      curbColor: "#9398a0",
    },
  };

  const PALETTE = {
    waterDeep: "#184e77",
    waterMid: "#1e6091",
    waterShallow: "#2a7ba8",
    waterRiver: "#226b98",
    foam: "rgba(218, 242, 255, 0.45)",
    sand: "#dfd0a6",
    sandWet: "#cbb889",
    sidewalkUrban: "#b2aea3",
    sidewalkCommercial: "#c2b9a7",
    sidewalkResidential: "#c6c1b3",
    sidewalkIndustrial: "#8f9296",
    parkingLot: "#373c44",
    parkingLine: "rgba(236, 240, 245, 0.72)",
    parkGrass: "#5a9147",
    parkLawn: "#68a353",
    parkPath: "#cabfa8",
    treeDark: "#2d5c2b",
    treeMid: "#3c7a37",
    treeLight: "#549648",
    treePalm: "#4c8e40",
    railBallast: "#5d564f",
    railTie: "#3f342c",
    railSteel: "#aeb7c2",
    bridgeDeck: "#4a505a",
    bridgeRail: "#d7dce3",
    tunnelCover: "rgba(56, 78, 52, 0.85)",
  };

  CC.Config = {
    WORLD,
    ROAD_TIERS,
    PALETTE,
  };
})(typeof window !== "undefined" ? window : globalThis);
