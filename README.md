# NEBULA CARTOGRAPHER

[![Make.fun competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Make.fun rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/fikrichn/nebula-cartographer/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Make.fun reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/fikrichn/nebula-cartographer/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

**NEBULA CARTOGRAPHER — 12 worlds · 40 anomalies · 8 ship systems · 60 log entries · 6 missions**

A complete 2D space exploration game that runs offline in a desktop browser from static files. You pilot a survey skiff from Halcyon Base into the Veil Nebula: chart worlds, log anomalies, and bring the cargo home. No shooting, no asteroid-shooter cliché — this is a cartography and archaeology expedition. The nebula is mapped, not conquered.

## The one identity mechanic: exploration = fuel gamble

Every thrust, scan and jump burns fuel. Each jump away from base is a bet — return with a full hold, or risk one more jump on a near-empty tank. The fuel gauge and the jump cost to your nav target are always on screen.

- **Thrust:** 0.9 fuel/second · **Scan:** 2 fuel · **Jump:** 6 + distance ÷ 55 fuel (shown before you jump)
- Refuel free by docking at Halcyon Base, or crack fuel from ice worlds (Glaciem, Frostbite Shelf, Kestrel's Rest)
- Fuel hits 0 → **stranded**: a rescue drone tows you home and takes half your minerals as its fee
- Low-fuel warning under 20; the gamble is visible in every screenshot

## Depth, with numbers

| Thing | Count | Notes |
|---|---|---|
| Chartable worlds | 12 | Ice moon, lava world, dead station, ancient ruins, ocean world, ash plains, crystal reef, derelict gate, ice shelf, dust world, vault world, comet nursery — each with its own yields and log text |
| Anomalies | 40 | Deterministic from seed 20261204, 5 kinds (signal / derelict / energy / organic / temporal), unique names |
| Ship systems (upgrades) | 8 | Extended Tanks, Fuel Scoop, Efficient Drive, Deep Scanner, Cargo Racks, Reinforced Hull, Survey Array, Nav Computer — bought at base with minerals/data, all effects real |
| Discovery log entries | 60 | 12 world entries + 40 anomaly entries + 8 expedition-event entries |
| Missions | 6 | First Light, Ice Harvest, Relic Hunter, Cartographer, Homeward Bound, Full Chart — tracked live, rewards banked |
| Resource types | 4 | Fuel, minerals, artifacts, data |
| Asteroid hazards | 21 | Drifting rocks; collision damages hull (hull 0 = wrecked, expedition ends) |

Score = minerals ×2 + artifacts ×10 + data ×5 + worlds ×25 + anomalies ×5 + log entries ×3 + missions ×50.

## How to play

Open `game/index.html` in desktop Chrome. Zero network requests — everything loads from under `game/`.

- **WASD / arrows** — thrust (the skiff has inertia; planets pull gently)
- **Click** a world/anomaly — set nav target (HUD shows distance + jump cost)
- **J** — jump to nav target · **E** — survey when in scan range (green ring)
- Dock at Halcyon Base — refuel + open the upgrade bay · **M** — star chart · **U** — upgrades (docked) · **P** — pause
- Surveying holds the ship on station; leaving scan range interrupts the survey
- End the expedition at base for the final score and rank

## Files

| Path | What it is |
|---|---|
| `game/index.html` | Entry page, HUD + overlays |
| `game/css/theme.css` | Deep-space theme, no external assets |
| `game/js/data.js` | All content data: 12 worlds, 40 seeded anomalies, 8 upgrades, 6 missions, 8 event logs, asteroids |
| `game/js/state.js` | Expedition state, discovery log, scoring |
| `game/js/physics.js` | Flight physics, fuel, jumping, docking, collisions |
| `game/js/survey.js` | Surveys, missions, upgrades, rescue, ending |
| `game/js/render.js` | Canvas rendering: starfield, worlds, skiff, markers |
| `game/js/audio.js` | WebAudio blips (no audio files) |
| `game/js/input.js` | Keyboard + mouse input |
| `game/js/autopilot.js` | Scripted demo flights for the screenshots |
| `game/js/selftest.js` | Built-in self-test (`?selftest=1`, 9 checks) |
| `game/js/main.js` | Bootstrap, game loop, HUD, overlays |
| `main.ts` | Hands the entry in: copies `game/` + `screenshots/` to `/output`, writes `dossier.json` |
| `screenshots/` | 4 real renders of this code |

## Verification

- **Self-test in headless Chromium: 9/9 PASS** — run with `game/index.html?selftest=1`: data counts (12/40/8/6/60), unique anomaly names, thrust burns fuel, jump costs fuel and moves the ship, survey grants resources + log entry, upgrade purchase applies its effect, stranded rescue halves minerals and refuels to 40, mission completes and rewards, end expedition produces a score > 0.
- **Scripted autopilot flights** (`?shot=main|chart|upgrade|end`) drive the real game through the real input path; all 4 screenshots are real renders of this code at 1280×800, each under 256 KiB.
- **Zero network:** no external URLs anywhere in `game/`.
- **Determinism:** anomalies, asteroids and the starfield are seeded; the demo flights are scripted, so screenshots are reproducible.
- **Hand-in check:** `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/dossier.json`; two runs produce byte-identical output.
