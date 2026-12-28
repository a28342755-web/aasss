# Orthea implementation — working design notes

Source: user's planning docs v2.61 (I–XIV), v2.62 (XV skill balancing), v2.63 (XVI life EXP, XVII weapons, job unlock tree,
status combos), v2.64 (formulas, frame data, aggro, errata). Rule from v2.64: **on conflict, newer info wins**.

## Architecture
- `game/` = web client + shared code. Classic scripts (no ES modules: Android WebView loads file://).
  Every file starts with `var O = globalThis.O || (globalThis.O = {});` and attaches to `O`.
- `game/js/shared/data/*` generated (tools/) or authored data. `shared/rules/*` pure formulas.
  `shared/sim/*` headless map simulation (tile maps, physics, monsters, skills). `game/js/server/*` WorldServer
  (authoritative state; runs in-browser for offline or in Node for online). `game/js/client/*` render/input/UI.
- Transport: LocalTransport (offline, same process), WebSocket (online `orthea/server`) or Room (a player's page hosts its
  world: `Local.host()` opens a PeerJS peer `orthea-<code>`, friends join with `Room` over a WebRTC data channel, signalling
  via the free PeerJS cloud). Same message protocol, JSON text both ways; the host applies the server's guards (64 KB,
  120 msg/s, no timewarp) and caps a room at 8 players. Hosting flips the world to online semantics (snapshots, no timewarp).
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

## Server protocol (client {op} -> server; server {t} -> client)
- Ownership: hello{key} carries a random key per server/room (`orthea.keys` in localStorage). Remote sessions see, join and
  delete only characters whose `owner` is their key; the page's own (local) session owns the unowned characters of its home
  world; on a server an unowned character from before keys goes to whoever joins it first. Client ids are own-property checked.
- ops: hello{key}, create{name,look}, join{id}, pos{s,x,y,vx,vy,f,g,gd} (s: the place it was said in, so that a late one from the place just left is ignored), act{a:{type:attack|skill|dodge|guardOn|guardOff,id,startX}},
  fall{dist}, hazard, fellOut, portal{idx}, respawn, teleport{to}, alloc{stat,n}, equip{idx,main}, unequip{slot}, use{idx},
  discard{idx,n}, hotbar{slots}, interact{kind:npc|station|node|corpse,id}, dlg{npc,opt,sub2}, buy{npc,item,n}, shopStation,
  sell{npc,idx,n}, steal{npc}, craft{recipe}, repair{slot|idx}, modify, bank{do,amount}, house{do,idx}, rest, chooseJob{job,inherit},
  unlockChoice{job,now}, reclass{job}, party{do:hire|dismiss|invite{id|name}|accept{id}|decline{id}|leave|kick{id}|who}, chat{text,ch}, guardian, auction{do,...},
  activity{kind:perform|dance|play|gamble,bet}, timewarp{hours}, mailbox{do}, journalRead, ooPower (only-one gimmick),
  arrest{target} / mediate{target} (online player actions), boardReq, election{do:run|vote|festival},
  mail{do:send,to,idx,n,or,text | do:take,idx} (postman remote delivery).
- events: chars, welcome{char,offline,registry}, char{char}, map{sub,x,y,snap,clock}, evt{list}, nodes{list}, msg{text,kind},
  exp, rep, loot, dlg{npc,name,title,lines,opts}, ui{kind:request|special|shop|repair|house|inn|bank|altar|craft|auction|gamble|stage|rep},
  offer{offer}, unlock{job}, dead{protect,by,lostOO}, cast, craftres, tp, power{p:sky|updraft}, reveal, journal, chat,
  invite{id,from,lv,job,look,fa,n,left}, party{cap,list} (list null: no party any more), who{list} (players online);
  instance evt kinds add primer{win}, rhythm{ids,period,dur}, fx{k:mark|hwatu|power,txt}; ui kind board.
- Snapshot avatars carry `ws` (worst faction stage) so online clients can offer 포박/중재 on Stage -3/-2 players, `oo` (the only-one worn), `gd` (a guard on
  the people's side: the species it is drawn as) and `mi` (disguised as a chest: sent without a name and with `ws` 0). `me` carries `ms` (share of extra
  speed from a skill, 0.18 = +18 %) and `mi`. A skill that cannot be done here and now (`O.guards.refuse`) costs nothing and is answered by cast{id,cd:0}.
- Online the client starts its own swing or cast at the key press (`begin` in client/game.js); the server's `swing`/`cast` events then only correct
  the length. For that `char.sheet` carries mpCostMul and castMul, and the world takes a basic attack up to 0.1 s early, off the next one.
- Node loader: orthea/server/load.js (FILES order). Browser loads the same files in index.html.
