(function (global) {
  "use strict";

  var CC = (global.CityChaos = global.CityChaos || {});

  CC.CAMPAIGN_TOWNS = [
    { id: "downtown", name: "Solara Bay", subtitle: "Downtown & Airport", order: 1 },
    { id: "residential", name: "Oakridge & Sunset Hills", subtitle: "Residential Suburbs", order: 2 },
    { id: "commercial", name: "Aurelia Plaza & Sunset Beach", subtitle: "Commercial District", order: 3 },
    { id: "industrial", name: "Ironworks & Solara Rail Yard", subtitle: "Industrial Sector", order: 4 },
    { id: "harbour", name: "Port Solara", subtitle: "Deep-Water Harbour", order: 5 },
    { id: "countryside", name: "Pinecrest & Redwood Valley", subtitle: "Northern Countryside", order: 6 }
  ];

  CC.MISSIONS = [
    // === TOWN 1: SOLARA BAY ===
    {
      index: 1,
      id: "m01",
      townId: "downtown",
      townName: "Solara Bay",
      title: "AIRPORT ESCAPE",
      description: "Detained at Solara Bay Airport, Nico must grab a pistol, break past custody guards with Steve Vercetti, and reach Steve's loft.",
      reward: 450,
      respect: 35,
      startPos: { x: 7900, y: 8695, radius: 60 },
      introCutscene: {
        titleCard: "MISSION 1: AIRPORT ESCAPE",
        subtitleCard: "Town 1 — Solara Bay Airport",
        steps: [
          {
            camX: 7900, camY: 8695, zoom: 1.35, duration: 4.5,
            speaker: "NARRATOR", color: "#94a3b8",
            text: "Nico Patrov lands at Solara Bay Airport hoping for a fresh start—only to be flagged by customs security.",
            actors: [
              { role: "nico", x: 7880, y: 8695, angle: 0 },
              { role: "officer", x: 7940, y: 8685, angle: Math.PI },
              { role: "officer", x: 7940, y: 8710, angle: Math.PI }
            ]
          },
          {
            camX: 7870, camY: 8700, zoom: 1.5, duration: 4.8,
            speaker: "STEVE VERCETTI", color: "#3b82f6",
            text: "Keep your head down, kid. I'm Steve Vercetti. Take this Solara 9 pistol and clear the gate guards—we move together!",
            actors: [
              { role: "nico", x: 7880, y: 8695, angle: 0.4 },
              { role: "steve", x: 7855, y: 8720, angle: -0.2 },
              { role: "officer", x: 7940, y: 8685, angle: Math.PI }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "clear_gate",
          type: "clear_enemies",
          label: "Defeat airport custody guards (aim with mouse / fire pad)",
          target: { x: 7960, y: 8690 },
          faction: "guard",
          count: 3,
          allies: 1,
          wantedOnEnd: 1
        },
        {
          id: "reach_safehouse",
          type: "goto",
          label: "Escape the airport and reach Steve's Downtown Loft",
          target: { x: 6820, y: 6560, radius: 55 },
          clearWantedOnReach: true
        }
      ],
      outroCutscene: {
        titleCard: "WELCOME TO THE CREW",
        subtitleCard: "Downtown Safehouse",
        steps: [
          {
            camX: 6820, camY: 6560, zoom: 1.45, duration: 4.5,
            speaker: "STEVE VERCETTI", color: "#3b82f6",
            text: "Not bad, Nico. This loft is yours. Restock ammo at weapon shops anytime—work starts soon.",
            actors: [
              { role: "steve", x: 6800, y: 6560, angle: 0 },
              { role: "nico", x: 6840, y: 6560, angle: Math.PI }
            ]
          }
        ]
      }
    },
    {
      index: 2,
      id: "m02",
      townId: "downtown",
      townName: "Solara Bay",
      title: "FIRST BLOOD",
      description: "The Bay Vipers hit Steve's courier near Riverwalk Gardens. Confront the gang and take back the drop.",
      reward: 650,
      respect: 40,
      unlockWeaponReward: "smg",
      startPos: { x: 6820, y: 6560, radius: 60 },
      introCutscene: {
        titleCard: "MISSION 2: FIRST BLOOD",
        subtitleCard: "Downtown Solara Bay",
        steps: [
          {
            camX: 6820, camY: 6560, zoom: 1.4, duration: 4.5,
            speaker: "STEVE VERCETTI", color: "#3b82f6",
            text: "The Bay Vipers hit our courier at Riverwalk Gardens. Go there, drop every Viper in your way, and bring back that crate.",
            actors: [
              { role: "steve", x: 6805, y: 6560, angle: 0 },
              { role: "nico", x: 6840, y: 6560, angle: Math.PI }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "go_vipers",
          type: "goto",
          label: "Head to Riverwalk Gardens turf",
          target: { x: 9420, y: 5165, radius: 75 }
        },
        {
          id: "fight_vipers",
          type: "clear_enemies",
          label: "Eliminate the Bay Vipers ambush squad",
          target: { x: 9525, y: 5165 },
          faction: "vipers",
          count: 4,
          hp: 75
        },
        {
          id: "grab_stash",
          type: "goto",
          label: "Recover Steve's stolen cash & SMG stash",
          target: { x: 9560, y: 5130, radius: 42 }
        }
      ],
      outroCutscene: null
    },
    {
      index: 3,
      id: "m03",
      townId: "downtown",
      townName: "Solara Bay",
      title: "THE BANK JOB",
      description: "Infiltrate Solara Reserve Bank, disable the alarm panel, clear vault guards, crack the safe, and escape police.",
      reward: 1500,
      respect: 70,
      startPos: { x: 7575, y: 4620, radius: 60 },
      introCutscene: {
        titleCard: "MISSION 3: THE BANK JOB",
        subtitleCard: "Solara Reserve Bank",
        steps: [
          {
            camX: 7575, camY: 4620, zoom: 1.35, duration: 4.8,
            speaker: "STEVE VERCETTI", color: "#3b82f6",
            text: "Time for serious money, Nico. Step inside Solara Reserve Bank, override the panel, crack the vault, and run when the sirens start.",
            actors: [
              { role: "steve", x: 7555, y: 4645, angle: 0 },
              { role: "nico", x: 7595, y: 4645, angle: Math.PI }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "enter_bank1",
          type: "enter_interior",
          label: "Enter Solara Reserve Bank on foot",
          locationId: "bank_solara",
          target: { x: 7575, y: 4620, radius: 54 }
        },
        {
          id: "alarm_panel_1",
          type: "interact_prop",
          label: "Override the Security Panel (press E / Interact)",
          interiorId: "int_bank_solara",
          propId: "security_panel",
          target: { x: 8377, y: 6134 }
        },
        {
          id: "guards_1",
          type: "clear_enemies",
          label: "Neutralize the Bank Security Guards",
          interiorId: "int_bank_solara",
          target: { x: 8192, y: 6040 },
          faction: "guard",
          count: 3
        },
        {
          id: "crack_vault_1",
          type: "interact_prop",
          label: "Breach the Bank Vault",
          interiorId: "int_bank_solara",
          propId: "vault_door",
          target: { x: 8192, y: 5989 },
          triggerAlarmWanted: 2
        },
        {
          id: "exit_bank1",
          type: "exit_interior",
          label: "Escape out the front bank doors",
          target: { x: 8192, y: 6330 }
        },
        {
          id: "escape_1",
          type: "escape_wanted",
          label: "Lose the police pursuit or reach Steve's loft",
          target: { x: 6820, y: 6560, radius: 65 }
        }
      ],
      outroCutscene: {
        titleCard: "HEIST COMPLETE",
        subtitleCard: "Oakridge & Sunset Hills Unlocked",
        steps: [
          {
            camX: 6820, camY: 6560, zoom: 1.4, duration: 4.2,
            speaker: "NICO PATROV", color: "#22d3ee",
            text: "First real score in America. Now Oakridge is opening up across the river.",
            actors: [{ role: "nico", x: 6820, y: 6560, angle: 0 }]
          }
        ]
      }
    },

    // === TOWN 2: OAKRIDGE & SUNSET HILLS ===
    {
      index: 4,
      id: "m04",
      townId: "residential",
      townName: "Oakridge & Sunset Hills",
      title: "RIVAL TERRITORY",
      description: "The Hillside Syndicate controls the Oakridge compound. Fight into their turf and dismantle their operation.",
      reward: 950,
      respect: 55,
      unlockWeaponReward: "shotgun",
      startPos: { x: 3550, y: 5200, radius: 65 },
      introCutscene: {
        titleCard: "MISSION 4: RIVAL TERRITORY",
        subtitleCard: "Town 2 — Oakridge & Sunset Hills",
        steps: [
          {
            camX: 3550, camY: 5200, zoom: 1.35, duration: 4.5,
            speaker: "STEVE VERCETTI", color: "#3b82f6",
            text: "Hillside Syndicate owns this suburb. Clear their cul-de-sac stronghold and claim their shotgun stash.",
            actors: [
              { role: "steve", x: 3530, y: 5200, angle: 0 },
              { role: "nico", x: 3570, y: 5200, angle: Math.PI }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "reach_hills_turf",
          type: "goto",
          label: "Move in on Hillside Syndicate compound",
          target: { x: 4580, y: 5690, radius: 85 }
        },
        {
          id: "clear_hills",
          type: "clear_enemies",
          label: "Defeat the Hillside Syndicate defenders",
          target: { x: 4640, y: 5690 },
          faction: "hills",
          count: 5
        },
        {
          id: "seize_ledger",
          type: "goto",
          label: "Seize the Syndicate territory ledger",
          target: { x: 4660, y: 5720, radius: 42 }
        }
      ],
      outroCutscene: null
    },
    {
      index: 5,
      id: "m05",
      townId: "residential",
      townName: "Oakridge & Sunset Hills",
      title: "THE AMBUSH",
      description: "A truce sit-down at Oakridge Medical Plaza turns into a deadly crossfire ambush. Survive the waves and break free.",
      reward: 1150,
      respect: 65,
      startPos: { x: 4640, y: 4080, radius: 65 },
      introCutscene: {
        titleCard: "MISSION 5: THE AMBUSH",
        subtitleCard: "Oakridge Medical Plaza",
        steps: [
          {
            camX: 4640, camY: 4080, zoom: 1.45, duration: 4.5,
            speaker: "HILLSIDE CAPO", color: "#eab308",
            text: "Vercetti's new lapdog walked right into our trap! Open fire!",
            actors: [
              { role: "nico", x: 4640, y: 4080, angle: 0 },
              { role: "rival", x: 4720, y: 4065, angle: Math.PI }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "wave_1",
          type: "clear_enemies",
          label: "Fight off the first Hillside hit squad",
          target: { x: 4640, y: 4080 },
          faction: "hills",
          count: 4,
          hp: 85
        },
        {
          id: "wave_2",
          type: "clear_enemies",
          label: "Defeat the heavy enforcer reinforcements",
          target: { x: 4590, y: 4130 },
          faction: "hills",
          weapon: "shotgun",
          count: 4,
          hp: 105
        },
        {
          id: "breakout_oak",
          type: "goto",
          label: "Escape to the Oakridge Park safepoint",
          target: { x: 3200, y: 5200, radius: 70 }
        }
      ],
      outroCutscene: null
    },

    // === TOWN 3: AURELIA PLAZA & SUNSET BEACH ===
    {
      index: 6,
      id: "m06",
      townId: "commercial",
      townName: "Aurelia Plaza & Sunset Beach",
      title: "UNDERGROUND DEAL",
      description: "Meet black-market broker Yuri inside Club Neon and defend the exchange when Neon Kings crash the lounge.",
      reward: 1300,
      respect: 70,
      unlockWeaponReward: "rifle",
      startPos: { x: 2930, y: 8555, radius: 65 },
      introCutscene: {
        titleCard: "MISSION 6: UNDERGROUND DEAL",
        subtitleCard: "Town 3 — Club Neon, Aurelia Plaza",
        steps: [
          {
            camX: 2930, camY: 8555, zoom: 1.38, duration: 4.5,
            speaker: "NICO PATROV", color: "#22d3ee",
            text: "Yuri deals military-grade Aurelia Carbines out of Club Neon's back lounge. Time to introduce myself.",
            actors: [
              { role: "nico", x: 2930, y: 8580, angle: -Math.PI * 0.5 },
              { role: "yuri", x: 2930, y: 8535, angle: Math.PI * 0.5 }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "enter_club",
          type: "enter_interior",
          label: "Enter Club Neon on foot",
          locationId: "club_neon",
          target: { x: 2930, y: 8555, radius: 54 }
        },
        {
          id: "meet_yuri_vip",
          type: "interact_prop",
          label: "Negotiate with Yuri at the VIP Booth (E / Interact)",
          interiorId: "int_club_neon",
          propId: "vip_table",
          target: { x: 8192, y: 6016 }
        },
        {
          id: "neon_crashers",
          type: "clear_enemies",
          label: "Eliminate the Neon Kings ambushers inside",
          interiorId: "int_club_neon",
          target: { x: 8192, y: 6180 },
          faction: "neon",
          count: 4
        },
        {
          id: "leave_club",
          type: "exit_interior",
          label: "Exit Club Neon to the street",
          target: { x: 8192, y: 6320 }
        }
      ],
      outroCutscene: null
    },
    {
      index: 7,
      id: "m07",
      townId: "commercial",
      townName: "Aurelia Plaza & Sunset Beach",
      title: "THE WAREHOUSE",
      description: "Breach Sector 4 Warehouse on Yuri's tip, fight through cartel gunmen inside, and seize their shipping manifest.",
      reward: 1500,
      respect: 75,
      startPos: { x: 5150, y: 8750, radius: 70 },
      introCutscene: {
        titleCard: "MISSION 7: THE WAREHOUSE",
        subtitleCard: "Freight Corridor",
        steps: [
          {
            camX: 5150, camY: 8750, zoom: 1.35, duration: 4.5,
            speaker: "YURI", color: "#a855f7",
            text: "My stolen rifles are locked inside Sector 4 Warehouse. Fight your way past the crates and pull their ledger.",
            actors: [
              { role: "yuri", x: 5130, y: 8750, angle: 0 },
              { role: "nico", x: 5170, y: 8750, angle: Math.PI }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "go_wh",
          type: "goto",
          label: "Travel to Sector 4 Warehouse",
          target: { x: 11900, y: 5230, radius: 75 }
        },
        {
          id: "enter_wh",
          type: "enter_interior",
          label: "Enter Sector 4 Warehouse on foot",
          locationId: "wh_ironworks",
          target: { x: 11900, y: 5200, radius: 54 }
        },
        {
          id: "clear_wh",
          type: "clear_enemies",
          label: "Clear smugglers between the cargo crates",
          interiorId: "int_warehouse_iron",
          target: { x: 8192, y: 6144 },
          faction: "foundry",
          count: 5
        },
        {
          id: "grab_manifest",
          type: "interact_prop",
          label: "Take the Smuggling Manifest",
          interiorId: "int_warehouse_iron",
          propId: "wh_ledger",
          target: { x: 8412, y: 5984 }
        },
        {
          id: "exit_wh",
          type: "exit_interior",
          label: "Exit Sector 4 Warehouse",
          target: { x: 8192, y: 6340 }
        }
      ],
      outroCutscene: null
    },
    {
      index: 8,
      id: "m08",
      townId: "commercial",
      townName: "Aurelia Plaza & Sunset Beach",
      title: "WANTED",
      description: "Police taskforce units lock down Aurelia Plaza. Survive a 3-star pursuit across town and shake your heat.",
      reward: 1700,
      respect: 80,
      startPos: { x: 3550, y: 8750, radius: 70 },
      introCutscene: {
        titleCard: "MISSION 8: WANTED",
        subtitleCard: "Aurelia Plaza Lockdown",
        steps: [
          {
            camX: 3550, camY: 8750, zoom: 1.32, duration: 4.5,
            speaker: "SOLARA PD DISPATCH", color: "#38bdf8",
            text: "All units converge on Aurelia Plaza! Suspect armed and dangerous—authorize pursuit cruisers!",
            actors: [
              { role: "nico", x: 3550, y: 8750, angle: 0 },
              { role: "officer", x: 3630, y: 8720, angle: Math.PI },
              { role: "officer", x: 3630, y: 8780, angle: Math.PI }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "break_cordon",
          type: "goto",
          label: "Break past the East Commercial police cordon",
          target: { x: 5150, y: 8750, radius: 75 },
          setWantedMin: 3
        },
        {
          id: "lose_heat",
          type: "escape_wanted",
          label: "Lose your 3-Star Wanted Level (or use Sunset Customs Garage)",
          target: { x: 1450, y: 8920, radius: 60 },
          releaseFloorOnStep: true
        }
      ],
      outroCutscene: null
    },

    // === TOWN 4: IRONWORKS & SOLARA RAIL YARD ===
    {
      index: 9,
      id: "m09",
      townId: "industrial",
      townName: "Ironworks & Solara Rail Yard",
      title: "THE GREAT HEIST",
      description: "Lead Steve's boldest score: storm Ironworks Union Vault, bypass twin security nodes, breach the vault, and outrun 4-star heat.",
      reward: 3200,
      respect: 120,
      unlockWeaponReward: "heavy",
      startPos: { x: 12350, y: 4420, radius: 65 },
      introCutscene: {
        titleCard: "MISSION 9: THE GREAT HEIST",
        subtitleCard: "Town 4 — Ironworks Union Vault",
        steps: [
          {
            camX: 12350, camY: 4420, zoom: 1.32, duration: 4.8,
            speaker: "STEVE VERCETTI", color: "#3b82f6",
            text: "Inside lies payroll gold for half the eastern seaboard. Hit both security nodes, drop every guard, and blow the vault!",
            actors: [
              { role: "steve", x: 12330, y: 4445, angle: 0 },
              { role: "nico", x: 12370, y: 4445, angle: Math.PI }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "enter_great_bank",
          type: "enter_interior",
          label: "Enter Ironworks Union Vault",
          locationId: "bank_ironworks",
          target: { x: 12350, y: 4420, radius: 54 }
        },
        {
          id: "node_left",
          type: "interact_prop",
          label: "Disable Left Security Node",
          interiorId: "int_bank_aurelia",
          propId: "security_panel_l",
          target: { x: 7962, y: 6114 }
        },
        {
          id: "node_right",
          type: "interact_prop",
          label: "Hack Keycard Reader",
          interiorId: "int_bank_aurelia",
          propId: "security_panel_r",
          target: { x: 8412, y: 6114 }
        },
        {
          id: "clear_vault_guards",
          type: "clear_enemies",
          label: "Defeat heavy vault security squad",
          interiorId: "int_bank_aurelia",
          target: { x: 8192, y: 6040 },
          faction: "guard",
          weapon: "shotgun",
          count: 5,
          hp: 100
        },
        {
          id: "open_great_vault",
          type: "interact_prop",
          label: "Breach the Main Payroll Vault",
          interiorId: "int_bank_aurelia",
          propId: "vault_door_great",
          target: { x: 8192, y: 5978 },
          triggerAlarmWanted: 4
        },
        {
          id: "exit_great_bank",
          type: "exit_interior",
          label: "Fight out of the bank lobby",
          target: { x: 8192, y: 6340 }
        },
        {
          id: "escape_great_heat",
          type: "escape_wanted",
          label: "Escape 4-star police chase & reach Rail Yard Chop Shop",
          target: { x: 11380, y: 6380, radius: 65 }
        }
      ],
      outroCutscene: {
        titleCard: "SOLARA'S BIGGEST SCORE",
        subtitleCard: "Unlocks Titan Heavy Launcher",
        steps: [
          {
            camX: 11380, camY: 6380, zoom: 1.4, duration: 4.5,
            speaker: "NICO PATROV", color: "#22d3ee",
            text: "Three million in bearer bonds. Funny how Steve stayed clean outside while I took the bullets...",
            actors: [{ role: "nico", x: 11380, y: 6380, angle: 0 }]
          }
        ]
      }
    },
    {
      index: 10,
      id: "m10",
      townId: "industrial",
      townName: "Ironworks & Solara Rail Yard",
      title: "THE INFORMANT",
      description: "Track down rail-yard informant Sergei, fight off assassins silencing him, and decide his fate.",
      reward: 1900,
      respect: 90,
      startPos: { x: 13650, y: 5200, radius: 70 },
      introCutscene: {
        titleCard: "MISSION 10: THE INFORMANT",
        subtitleCard: "Solara Rail Yard",
        steps: [
          {
            camX: 13650, camY: 5200, zoom: 1.38, duration: 4.5,
            speaker: "NICO PATROV", color: "#22d3ee",
            text: "Somebody tipped off the feds before my customs arrest—and before the heist. Sergei at the East Tank Farm knows who.",
            actors: [{ role: "nico", x: 13650, y: 5200, angle: Math.PI * 0.5 }]
          }
        ]
      },
      objectives: [
        {
          id: "reach_tankfarm",
          type: "goto",
          label: "Reach the East Tank Farm rail siding",
          target: { x: 13650, y: 6250, radius: 75 }
        },
        {
          id: "save_sergei",
          type: "clear_enemies",
          label: "Eliminate the hitmen closing in on Sergei",
          target: { x: 13650, y: 6250 },
          faction: "foundry",
          count: 4
        },
        {
          id: "question_sergei",
          type: "choice",
          label: "Decide Informant Sergei's fate",
          promptTitle: "SERGEI'S CONFESSION",
          promptText: "Sergei admits Steve Vercetti himself traded immigration tips to federal agents whenever newcomers got too ambitious.",
          options: [
            { id: "spare_sergei", label: "Spare Sergei for Federal Files (+50 Respect)", choiceKey: "informant", choiceVal: "spared", bonusRespect: 50, bonusCash: 0 },
            { id: "silence_sergei", label: "Take His Hush Money (+$750 Cash)", choiceKey: "informant", choiceVal: "silenced", bonusRespect: 0, bonusCash: 750 }
          ]
        }
      ],
      outroCutscene: null
    },

    // === TOWN 5: PORT SOLARA ===
    {
      index: 11,
      id: "m11",
      townId: "harbour",
      townName: "Port Solara",
      title: "GANG WARFARE",
      description: "Full-scale dockside warfare against the Port Cartel across Pier 1 and Pier 2.",
      reward: 2400,
      respect: 110,
      startPos: { x: 12400, y: 8620, radius: 70 },
      introCutscene: {
        titleCard: "MISSION 11: GANG WARFARE",
        subtitleCard: "Town 5 — Port Solara",
        steps: [
          {
            camX: 12400, camY: 8620, zoom: 1.32, duration: 4.5,
            speaker: "VERCETTI LIEUTENANT", color: "#3b82f6",
            text: "Port Cartel blocked our harbour shipments! Roll down Pier 1 with our enforcers and finish their boss on Pier 2!",
            actors: [
              { role: "nico", x: 12400, y: 8620, angle: Math.PI * 0.5 },
              { role: "alexei", x: 12360, y: 8640, angle: Math.PI * 0.5 }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "storm_pier1",
          type: "goto",
          label: "Advance into Pier 1 Cartel staging yard",
          target: { x: 11670, y: 10650, radius: 85 }
        },
        {
          id: "battle_pier1",
          type: "clear_enemies",
          label: "Fight through the Port Cartel line with Vercetti crew",
          target: { x: 11670, y: 10650 },
          faction: "docks",
          count: 6,
          allies: 2
        },
        {
          id: "kill_boss_pier2",
          type: "clear_enemies",
          label: "Cross to Pier 2 and eliminate the Cartel Commander",
          target: { x: 13150, y: 10850 },
          faction: "boss",
          count: 2,
          hp: 240
        }
      ],
      outroCutscene: null
    },
    {
      index: 12,
      id: "m12",
      townId: "harbour",
      townName: "Port Solara",
      title: "THE BETRAYAL",
      description: "Intercept a secret customs handover at Port Solara and uncover the truth behind Steve's double-cross.",
      reward: 2600,
      respect: 115,
      startPos: { x: 14920, y: 11330, radius: 75 },
      introCutscene: {
        titleCard: "MISSION 12: THE BETRAYAL",
        subtitleCard: "Breakwater Point, Port Solara",
        steps: [
          {
            camX: 14920, camY: 11330, zoom: 1.4, duration: 4.5,
            speaker: "NICO PATROV", color: "#22d3ee",
            text: "Steve sent me alone to die at Breakwater while his own men meet corrupt customs brass by the dock gate.",
            actors: [{ role: "nico", x: 14920, y: 11330, angle: -Math.PI * 0.7 }]
          }
        ]
      },
      objectives: [
        {
          id: "go_customs",
          type: "goto",
          label: "Ambush the Customs Gate handover",
          target: { x: 12560, y: 8800, radius: 80 }
        },
        {
          id: "clear_betrayers",
          type: "clear_enemies",
          label: "Defeat Steve's corrupt guards & cartel handlers",
          target: { x: 12560, y: 8800 },
          faction: "docks",
          count: 5,
          hp: 120
        },
        {
          id: "take_dossier",
          type: "goto",
          label: "Recover the encrypted betrayal dossier",
          target: { x: 12590, y: 8820, radius: 42 }
        }
      ],
      outroCutscene: {
        titleCard: "THE TRUTH EXPOSED",
        subtitleCard: "No Loyalty Left",
        steps: [
          {
            camX: 12560, camY: 8800, zoom: 1.45, duration: 4.5,
            speaker: "NICO PATROV", color: "#ef4444",
            text: "My signed immigration warrant... with Steve Vercetti's seal on the bottom. He staged the airport bust from day one.",
            actors: [{ role: "nico", x: 12560, y: 8800, angle: 0 }]
          }
        ]
      }
    },
    {
      index: 13,
      id: "m13",
      townId: "harbour",
      townName: "Port Solara",
      title: "NO WAY BACK",
      description: "Confront Steve Vercetti at the Port Suspension Bridge, survive his hit squad, and flee north to Pinecrest.",
      reward: 2900,
      respect: 130,
      startPos: { x: 10050, y: 8260, radius: 70 },
      introCutscene: {
        titleCard: "MISSION 13: NO WAY BACK",
        subtitleCard: "Harbour Suspension Bridge",
        steps: [
          {
            camX: 10050, camY: 8260, zoom: 1.38, duration: 5.0,
            speaker: "STEVE VERCETTI", color: "#ef4444",
            text: "You read the files, didn't you Nico? In Solara, you stay loyal—or you vanish!",
            actors: [
              { role: "steve", x: 10095, y: 8260, angle: Math.PI },
              { role: "nico", x: 10010, y: 8260, angle: 0 }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "bridge_standoff",
          type: "choice",
          label: "Respond to Steve's Ultimatum",
          promptTitle: "CONFRONTATION ON THE BRIDGE",
          promptText: "Steve's enforcers raise their weapons. How do you answer his betrayal?",
          options: [
            { id: "vow_war", label: "\"Your empire dies tonight, Steve!\" (+60 Respect)", choiceKey: "stance", choiceVal: "vengeance", bonusRespect: 60, bonusCash: 0 },
            { id: "demand_cut", label: "\"Keep the empire—just stay out of Pinecrest.\" (+$500)", choiceKey: "stance", choiceVal: "pragmatic", bonusRespect: 15, bonusCash: 500 }
          ]
        },
        {
          id: "bridge_fight",
          type: "clear_enemies",
          label: "Fight past Steve's bridge execution team",
          target: { x: 10050, y: 8260 },
          faction: "vercetti",
          count: 5,
          wantedOnEnd: 2
        },
        {
          id: "flee_north",
          type: "escape_wanted",
          label: "Shake heat and escape north into Pinecrest Village",
          target: { x: 9550, y: 2450, radius: 75 }
        }
      ],
      outroCutscene: null
    },

    // === TOWN 6: PINECREST & REDWOOD VALLEY ===
    {
      index: 14,
      id: "m14",
      townId: "countryside",
      townName: "Pinecrest & Redwood Valley",
      title: "CITY ON FIRE",
      description: "All syndicates clash across Redwood Valley as 4-star martial law erupts. Storm the Redwood compound and push to Observatory Ridge.",
      reward: 3800,
      respect: 150,
      startPos: { x: 9550, y: 2450, radius: 75 },
      introCutscene: {
        titleCard: "MISSION 14: CITY ON FIRE",
        subtitleCard: "Town 6 — Pinecrest & Redwood Valley",
        steps: [
          {
            camX: 9550, camY: 2450, zoom: 1.32, duration: 4.5,
            speaker: "NICO PATROV", color: "#22d3ee",
            text: "Steve rallied the Redwood Outfit while Solara PD locked down every highway. Burn his valley stronghold to ashes.",
            actors: [{ role: "nico", x: 9550, y: 2450, angle: 0 }]
          }
        ]
      },
      objectives: [
        {
          id: "assault_redwood",
          type: "goto",
          label: "Storm the Redwood Outfit farmstead",
          target: { x: 12600, y: 1750, radius: 85 }
        },
        {
          id: "clear_redwood_army",
          type: "clear_enemies",
          label: "Defeat Redwood Outfit & Steve's vanguard",
          target: { x: 12600, y: 1750 },
          faction: "redwood",
          count: 6,
          hp: 135,
          wantedOnEnd: 4
        },
        {
          id: "push_observatory",
          type: "escape_wanted",
          label: "Outrun police pursuit to Observatory Ridge",
          target: { x: 5050, y: 1075, radius: 75 }
        }
      ],
      outroCutscene: null
    },
    {
      index: 15,
      id: "m15",
      townId: "countryside",
      townName: "Pinecrest & Redwood Valley",
      title: "THE FINAL CHOICE",
      description: "Corner Steve Vercetti above Solara Bay, defeat his personal guard, and decide Nico Patrov's ending.",
      reward: 5000,
      respect: 250,
      startPos: { x: 5050, y: 1075, radius: 75 },
      introCutscene: {
        titleCard: "FINALE: THE FINAL CHOICE",
        subtitleCard: "Observatory Ridge, Overlooking Solara Bay",
        steps: [
          {
            camX: 5050, camY: 1075, zoom: 1.4, duration: 5.2,
            speaker: "STEVE VERCETTI", color: "#ef4444",
            text: "All six towns, Nico... Look down at Solara Bay. Finish my guard if you can, then decide what kind of man you are.",
            actors: [
              { role: "steve", x: 5085, y: 1070, angle: Math.PI },
              { role: "nico", x: 5015, y: 1080, angle: 0 }
            ]
          }
        ]
      },
      objectives: [
        {
          id: "final_battle",
          type: "clear_enemies",
          label: "Defeat Steve Vercetti's elite ridge guard",
          target: { x: 5050, y: 1075 },
          faction: "boss",
          count: 4,
          hp: 200
        },
        {
          id: "final_ending_choice",
          type: "choice",
          label: "Determine Nico Patrov's Destiny",
          promptTitle: "THE FINAL CHOICE",
          promptText: "Steve Vercetti kneels wounded by the Observatory railing. Solara Bay waits below. What is Nico's final verdict?",
          options: [
            { id: "end_kingpin", label: "Claim Solara's Crown — Take Over the Underworld (+$6,000)", choiceKey: "ending", choiceVal: "kingpin", endingId: "kingpin", bonusCash: 6000, bonusRespect: 200 },
            { id: "end_newlife", label: "Walk Away Free — Burn the Ledger & Begin a New Life (+$4,000)", choiceKey: "ending", choiceVal: "newlife", endingId: "newlife", bonusCash: 4000, bonusRespect: 150 },
            { id: "end_truce", label: "Forge a Syndicate Council — Split All Six Districts (+$5,000)", choiceKey: "ending", choiceVal: "truce", endingId: "truce", bonusCash: 5000, bonusRespect: 180 }
          ]
        }
      ],
      endings: {
        kingpin: {
          titleCard: "ENDING I: KING OF SOLARA BAY",
          subtitleCard: "City Chaos Campaign Complete",
          steps: [
            {
              camX: 5050, camY: 1075, zoom: 1.25, duration: 6.0,
              speaker: "NICO PATROV", color: "#fbbf24",
              text: "He arrived in handcuffs at Solara Airport. Tonight, every dock, bank, and avenue across all six towns answers to Nico Patrov.",
              actors: [{ role: "nico", x: 5050, y: 1075, angle: Math.PI * 0.5 }]
            }
          ]
        },
        newlife: {
          titleCard: "ENDING II: A NEW LIFE",
          subtitleCard: "City Chaos Campaign Complete",
          steps: [
            {
              camX: 5050, camY: 1075, zoom: 1.25, duration: 6.0,
              speaker: "NICO PATROV", color: "#4ade80",
              text: "The ledgers burn at Observatory Ridge. Nico walks away from the blood, leaving Vercetti's empire behind for the life he came for.",
              actors: [{ role: "nico", x: 5050, y: 1075, angle: 0 }]
            }
          ]
        },
        truce: {
          titleCard: "ENDING III: SIX-TOWN PACT",
          subtitleCard: "City Chaos Campaign Complete",
          steps: [
            {
              camX: 5050, camY: 1075, zoom: 1.25, duration: 6.0,
              speaker: "STEVE VERCETTI & NICO PATROV", color: "#60a5fa",
              text: "From Solara Bay to Pinecrest, six districts divide under an uneasy peace. Neither wins alone—and chaos bows to order.",
              actors: [
                { role: "nico", x: 5030, y: 1075, angle: 0 },
                { role: "steve", x: 5070, y: 1075, angle: Math.PI }
              ]
            }
          ]
        }
      }
    }
  ];
})(typeof window !== "undefined" ? window : globalThis);
