# Orthea implementation — working design notes

Source: user's planning docs v2.61 (I–XIV), v2.62 (XV skill balancing), v2.63 (XVI life EXP, XVII weapons, job unlock tree,
status combos), v2.64 (formulas, frame data, aggro, errata). Rule from v2.64: **on conflict, newer info wins**.

## Architecture
- `game/` = web client + shared code. Classic scripts (no ES modules: Android WebView loads file://).
  Every file starts with `var O = globalThis.O || (globalThis.O = {});` and attaches to `O`.
- `game/js/shared/data/*` generated (tools/) or authored data. `shared/rules/*` pure formulas.
  `shared/sim/*` headless map simulation (tile maps, physics, monsters, skills). `game/js/server/*` WorldServer
  (authoritative state; runs in-browser for offline or in Node for online). `game/js/client/*` render/input/UI.
- Transport: LocalTransport (offline, same process) or WebSocket (online `orthea/server`). Same message protocol.
- Units: meters in sim, PX_PER_M = 16 at native 480x270, nearest-neighbour upscale.
- Android: Gradle `:orthea` module at `orthea/android`, assets srcDir `../game`.

## Errata decisions (v2.64 §errata)
- Death keeps job + passives + discovery history (VI/XVII). Loses level→1, stats→1.0, actives (early recovery at
  Lv 5/10/15, 15/30/50, 15/50/100), inventory incl. equipped, carried Or; proficiency −10% (rounded); skill prof 90%.
- MP/Lv: physical +5, life/social special +7, magic/cleric/academic/art/unique +10, summoner/tactician +12.
- Single active job; multiple unlocks kept as discovery history.
- Names: Elysium (not Eiren), Astraia (not Aesteria), Neptunus (not Thalassone), Tartaros (not Desperia),
  Nymphea sanctuary (not Silpine). Typos fixed (길드, 미믹, 자이언트, 타임, 피혁, 아르카디움 …).
- Sage of Orthea gets [패시브 2] 아페이론의 관측자 (moved from Chaos Waker).
