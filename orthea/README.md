# 오르테아 (Orthea)

기획서 v2.61 · v2.62 · v2.63 · v2.64를 바탕으로 만든 2D 횡스크롤 MMORPG입니다.
같은 코드가 세 가지 방식으로 돌아갑니다.

- 오프라인: 월드 서버가 브라우저 페이지 안에서 실행되고, 진행은 기기에 저장됩니다.
- 방: 한 명이 게임 안에서 **방 만들기**를 누르고 코드를 알려 주면, 친구들이 **방 참가**로 들어옵니다 (서버·설치 없음). 서버가 있는 사이트(`orthea-cloudflare`)에는 이 메뉴가 없습니다.
- 온라인 서버: Node 서버 하나에 여러 명이 WebSocket으로 접속합니다.
- 안드로이드 APK: WebView 앱이며 오프라인과 온라인 모두 지원합니다.

## 실행

### 브라우저 (오프라인)

```bash
cd orthea/game
```

```bash
python3 -m http.server 8765
```

브라우저에서 `http://localhost:8765` 을 열고 **혼자 하기**를 누릅니다. 진행은 localStorage(`orthea.world.v1`)에 저장됩니다.
설정 탭에서 세이브를 내보내거나 가져올 수 있습니다.

### 서버 없이 같이 하기: 방 만들기

1. 방장: 타이틀에서 **방 만들기** → 캐릭터 선택. 화면에 5글자 방 코드가 나오고, 게임 안에서는 오른쪽 위 방 표시(코드, 인원, **초대**)를 누르면 초대 문구를 보내거나 복사합니다.
2. 친구: 타이틀의 **친구의 방 코드** 칸에 코드를 넣고 **방 참가** (https 주소에 올린 게임이면 초대 링크 `?room=코드` 를 누르기만 하면 됩니다).

- 월드는 방장 기기의 오프라인 월드이고 방장 기기에 저장됩니다. 방장이 게임 화면을 켜 둔 동안만 열려 있습니다 (최대 8명).
- 방 코드는 기기마다 고정이라 다음에도 같은 코드로 다시 들어올 수 있고, 각자 자기 캐릭터만 보이고 지울 수 있습니다.
- 연결은 WebRTC이고, 서로를 찾는 데만 무료 [PeerJS](https://peerjs.com) 클라우드(`0.peerjs.com`)를 씁니다. 직접 연결이 안 되는 망에서는 PeerJS의 무료 TURN 중계를 거칩니다.

### 온라인 서버

```bash
cd orthea/server
```

```bash
npm install
```

```bash
node index.js 8080
```

`http://<서버주소>:8080` 에서 게임 화면이 함께 제공됩니다. 타이틀 화면의 **서버 접속**에 `ws://<서버주소>:8080` 을 입력하세요.
월드는 `orthea/server/data/world.json` 에 원자적으로 저장됩니다.

### 안드로이드

GitHub Actions(`build-apk.yml`)가 브랜치에 푸시할 때마다 `Orthea-Android` 아티팩트(`Orthea.apk`)를 만듭니다.
로컬에서 빌드하려면 다음을 실행합니다.

```bash
./gradlew :orthea:assembleDebug
```

## 조작

| 동작 | 키보드 | 터치 |
|---|---|---|
| 이동 / 사다리 | ←→↑↓ · WASD | 가상 스틱 |
| 점프 | Space | 점프 |
| 공격 | J · Z | 공격 |
| 회피 (무적 250ms) | K · X · Shift | 회피 |
| 가드 (누르는 동안, 200ms 저스트 가드) | L · C | 가드 |
| 스킬 1~5 (6 = 메타트론 필사) | 1~6 · U I O P R T | 1~6 |
| 상호작용 | F · E | 상호 |
| 포션 | Q | 포션 |
| 수호신 권능 / 온리원 기믹 | G / H | 권능 / 온리원 |
| 파티 초대 수락 | Y | 초대 창의 수락 |
| 메뉴 · 가방 · 지도 | Esc · Tab · M | 메뉴 · 가방 · 지도 |

## 테스트

```bash
node orthea/server/selftest.js
```

이 셀프테스트는 v2.64의 공식 예시값(체력·방어·피해·EXP·숙련도·제작·환경)과 데이터 개수(186직업 · 940스킬 · 4영역 25지역)를 검증합니다. CI에서도 실행됩니다.

## 아트 스타일과 생성

화면은 도트를 하나하나 찍은 시네마틱 스타일입니다. 몬스터는 게임 주인이 준 도트 그림을 관절로 움직이고, 나머지는 게임이 직접 그립니다: 142곳이 저마다 다른 배경(깊이별 겹, 재질과 명암, 새벽·낮·노을·밤에 따라 바뀌는 빛, 흔들리는 천·연기·물·불)과 25개 지역의 땅·소품·발판·사다리, 채집물 51종(`game/js/client/scenery.js`, `game/js/client/backdrop.js`),
몬스터 225종과 수호 짐승(그림 235장은 `game/js/client/bestiary.js`. 그림을 관절에서 부위로 나눠 뼈에 걸고(`puppet.js`), 몸 구조 48가지에 맞춘 걸음·달리기·피격·쓰러짐과 다섯 가지 공격 자세(`antics.js`)로 굽혀 픽셀로 다시 찍음), 점토처럼 빚어 체형·옷 재단·머리장식·등에 멘 도구가 저마다 다른 186개 직업과 NPC 137명(`game/js/client/figure.js`, `clay.js`).
타격은 보간 없이 꽂히는 스미어 프레임, 타이밍으로 얻은 순간의 2톤 만화 임팩트 프레임, 보스를 처음 만날 때의 만화 칸 컷인으로 연출합니다.
스킬 이펙트(`game/js/client/skillfx.js`)도 픽셀 단위로 직접 그립니다: 시전 중 발밑 마법진(마법 계열)이나 몸을 감싸는 속성 기운(전투 계열), 동작의 타격 순간에 맞춘 초승달 베기,
속성별 폭발(불꽃 구름, 얼음 결정·바위 기둥, 낙뢰, 빛기둥, 암흑 붕괴, 회오리, 독구름), 투사체, 장판, 치유·보호막·함성·은신 같은 보조 연출.
직업마다 서명이 있습니다: 전투 계열의 갈래(36개)와 기본 직업, 생활·특수 직업 65개가 저마다 강조색과 문양(깃털, 방패, 해골, 톱니, 꽃잎, 음표, 카드 등)을 갖고,
스킬마다 16가지 마무리 연출(십자 섬광, 꽃 피우기, 수정 파편, 나선, 수직 마법진, 화살·칼날·빛창 쏟아짐, 땅을 타는 파동, X베기, 세 줄 발톱, 떠오르는 후광, 유성, 차원문, 부채꼴 광선, 조준 고정, 문양 충격파, 문자 수렴) 중 하나가 첫 타격에 터지며
한 직업의 세 스킬은 서로 다른 연출을 씁니다. 궁극기(세 번째 스킬)는 시전자 머리 위에 계열 문장이 떴다가 터지고, 내 궁극기는 화면 위쪽에 스킬 이름 띠가 지나갑니다.
생활 스킬도 하는 일이 보이게 커졌습니다(새싹이 돋아 피는 밭, 불똥 분수와 톱니, 거품 기둥, 동전 분수, 음표와 음파, 물감 붓질, 뛰어오르는 물고기, 격자 탐사 스캔, 떠오르는 글자).
레이어 구성과 색 단계는 [Sprite Fusion](https://www.spritefusion.com) 픽셀 아트 VFX 레시피(MIT, © 2026 Hugo Duprez)의 구조를 참고해 코드를 새로 썼습니다.
캐릭터·아이템은 61색 공용 팔레트에 맞추고, 몬스터는 그림마다 제 색 25~31가지를 쓰고, 땅·배경은 재질마다 8단계 색을 섞고, 캐릭터·몬스터의 빛 쪽 외곽선은 장면의 빛 색(햇빛·노을·달빛·해저·수정 동굴)으로 물듭니다.

닿는 순간의 이펙트는 [pixelfx](https://github.com/patch-gg/pixelfx) 0.3.1(MIT)로 그립니다: 타격 불꽃과 치명타, 몬스터의 죽음(산산조각·불타 사라짐·얼어 부서짐), 몸에 걸린 상태이상, 회피 잔상, 가드, 땅을 차는 먼지,
포털·모닥불·코인·전리품 빛기둥, 몬스터 공격 예고선, 그리고 스킬이 닿는 순간(불·암흑·피·대지의 폭발과 번개·신성·얼음·허공·마력·독·물의 보강, 근접 스킬의 속성색 베기, 소환의 포털, 은신의 연기, 포효와 고무의 충격파).
스킬 이펙트의 시전 연출(마법진·기운·플래시·직업 문양)은 그대로 `skillfx.js`가 그립니다. pixelfx는 꾸미는 용도뿐이라 규칙을 건드리지 않고, 렌더러·`skillfx.js`의 모든 호출에는 옛 그림이 대신 남아 있어 오류가 나면 스스로 꺼집니다(콘솔에 `pfx off:` 한 번). pixelfx를 빼도 남는 변경은 히트스톱 동안 공격 자세를 맞은 순간에 잠깐 멈추는 한 곳(`game.js`)뿐입니다.
이펙트는 게임 화면과 따로 웹 워커에서 그려 완성된 그림만 받아 씁니다(같은 이펙트는 다시 그리지 않고 재사용). 워커를 못 쓰는 곳에서는 프레임마다 3ms씩만 나눠 그립니다. `pixelfx/fast.js`는 라이브러리의 화가를 같은 그림이 나오는 빠른 것으로 바꾼 것이고, 묶을 때마다 모든 이펙트를 두 방식으로 그려 한 픽셀이라도 다르면 멈춥니다.
접착 코드(`pixelfx/pfx.js`)와 자체 이펙트(`pixelfx/own.js`)를 라이브러리와 함께 한 파일로 묶어 `game/js/lib/pfx.js`에 두고(맨 앞에 라이선스 전문), 게임은 `O.pfx`로 부릅니다. 이 묶음은 PeerJS처럼 ES5가 아니라 ES2017입니다. 다시 만들려면:

```bash
git clone https://github.com/patch-gg/pixelfx /tmp/pixelfx && git -C /tmp/pixelfx checkout 5294518ce7c72e48b6100a744596e0acf57f2826
node orthea/tools/build_pfx.js /tmp/pixelfx   # esbuild는 orthea-cloudflare/node_modules의 것 -> orthea/game/js/lib/pfx.js
```

몬스터 그림을 고치거나 새 그림으로 바꿀 때는 PNG로 꺼내 고친 뒤 다시 넣고(번호를 적으면 그 종만. 부위 지도와 관절 JSON이 함께 나옵니다), 크기·판정·보폭 표를 다시 잽니다
(225종을 그려 `game/js/shared/data/shapes.js`를 씁니다. `--check`는 어긋났는지만 봅니다).

```bash
node orthea/tools/bestiary.js unpack /tmp/monsters 5 212
```
```bash
node orthea/tools/bestiary.js pack /tmp/monsters
```
```bash
node orthea/tools/measure_monsters.js
```

서버 없이 열어 볼 수 있는 단일 파일 미리보기(스크립트·스타일·폰트를 모두 넣은 HTML)는 아래로 만듭니다.

```bash
node orthea/tools/make_preview.js   # -> orthea/build/orthea-preview.html
```

직업별·동작별 스프라이트 시트(투명 PNG + 타이밍 JSON)는 게임과 같은 리그로 내보낼 수 있습니다(Playwright 필요, 결과는 `orthea/build/sheets/`).

```bash
node orthea/tools/export_sheets.js
```

모든 직업·스킬의 동작이 실제로 적용됐는지(빈 프레임, 연속기 길이, 스킬 동작 중복, 작업 동작, 프레임 수치, 게임 안에서 555개 스킬 실제 사용)는 아래로 검사합니다(`--static`은 게임 실행 검사 생략).

```bash
node orthea/tools/verify_motions.js
```

몬스터 그림은 게임 주인이 준 시트 두 장에서 왔습니다. 줄어든 그림에서 원래 픽셀을 되살리고, 크게 나오는 종도 선명하도록 4배 크기로 다시 그렸습니다(확대 신경망 Real-ESRGAN(BSD-3)과 waifu2x(MIT)를 섞고 원래 픽셀의 색과 모양에 맞춤).
그 밖의 그림에는 이미지 AI를 쓰지 않습니다. NPC 대화창에는 맵에 서 있는 그 캐릭터의 얼굴이 그대로 나옵니다.

아이템 아이콘 679개는 [game-icons.net](https://game-icons.net) 실루엣(CC BY 3.0, Lorc, Delapouite 외 기여자)을 8배로 그린 뒤
게임 팔레트의 24px 도트(외곽선·명암·재질·등급별 재질, 몬스터 드롭은 그 몬스터 그림의 색, 희귀 드롭은 보라 테두리와 별빛)로 바꿔
`game/assets/items.js` 한 장(색 인덱스 PNG)에 담았습니다. 다시 만들려면 아래를 실행합니다(`--sheet`는 이름 붙은 확인용 그림).

```bash
npm i --no-save --prefix /tmp/gi @iconify-json/game-icons@1.2.4
node orthea/tools/build_item_icons.js /tmp/gi/node_modules/@iconify-json/game-icons/icons.json --sheet /tmp/items.png
```

스킬 아이콘 940개와 메뉴·버튼 아이콘도 같은 game-icons.net 실루엣(CC BY 3.0)을 같은 방식으로 칠한 것이고, 스킬 색은 그 스킬 이펙트의 색입니다.
창틀·가죽 이름표·양피지·커서·로고는 `tools/ui_art_draw.js`가 직접 그립니다. 전부 `game/assets/ui.js` 한 파일에 담기며 다시 만들려면 아래를 실행합니다.

```bash
node orthea/tools/build_ui_art.js /tmp/gi/node_modules/@iconify-json/game-icons/icons.json --sheet /tmp/ui.png
```

방 연결은 [PeerJS](https://peerjs.com) 1.5.5(MIT, `game/js/lib/`)를 씁니다.

이펙트는 [pixelfx](https://github.com/patch-gg/pixelfx) 0.3.1(MIT, © 2026 Patch, © 2026 Hugo Duprez, 일부 © 2026 rehan-remade)을 씁니다. 라이선스와 NOTICE 전문은 `pixelfx/LICENSE-pixelfx`에 있고 `game/js/lib/pfx.js` 맨 앞에도 붙어 있습니다.

UI와 게임 안 글자는 도트 폰트 [갈무리 Galmuri11·Galmuri14](https://github.com/quiple/galmuri)(SIL OFL 1.1, `game/css/fonts/`)를 씁니다. Galmuri14는 자주 쓰는 한글 2,351자와 기본 문자만 남겨 용량을 줄인 것이고, 빠진 글자는 Galmuri11로 나옵니다.

## 구조

| 경로 | 내용 |
|---|---|
| `game/js/shared/data/` | 기획서에서 추출한 월드·직업·스킬 데이터와 규칙 표 |
| `game/js/shared/rules/` | 공식: 스탯, 스킬 문장 파서, 시간·계절, 평판·환경, 성장, 경제, 지역 시간 기믹 |
| `game/js/shared/sim/` | 맵 생성, 물리, 몬스터, 전투·상태이상 연계, 온리원 기믹, 인스턴스 시뮬레이션 |
| `game/js/server/` | 권위 월드 서버: 상태, 핸들러, 이벤트, 파티와 기여도 분배, 동료, 해금 행동(검거·호위·중재·선거) |
| `game/js/client/` | 픽셀 렌더러, 캐릭터 리그와 그림(`rig.js`·`figure.js`·`clay.js`), 몬스터 그림과 동작(`bestiary.js`·`puppet.js`·`antics.js`), 입력, HUD와 메뉴, 오디오 |
| `game/js/lib/` | 묶음 라이브러리: PeerJS, pixelfx(`pfx.js`, `tools/build_pfx.js`로 만듦) |
| `pixelfx/` | pixelfx를 게임에 잇는 코드(`pfx.js`), 자체 이펙트(`own.js`), 빠른 화가(`fast.js`), 라이선스 |
| `server/` | Node 온라인 서버, 로더, 셀프테스트 |
| `game/assets/` | 만들어 둔 도트 그림: 아이템 아이콘 한 장(`items.js`), 스킬·메뉴 아이콘과 창틀·양피지·로고(`ui.js`) |
| `android/` | Gradle `:orthea` 모듈 (assets = `../game`) |
| `tools/` | PDF 추출·데이터 생성 스크립트, 몬스터 그림 꺼내고 넣기(`bestiary.js`)와 크기 재기(`measure_monsters.js`), 아이템 아이콘 생성기(`build_item_icons.js`, 도트 변환 `item_icons_shade.js`), 스킬 아이콘·UI 그림 생성기(`build_ui_art.js`, 그리기 `ui_art_draw.js`, 스킬별 실루엣 표 `skill_icons.txt`) |

기획서 각 장과 코드의 대응 관계는 [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md), 설계 결정과 메시지 프로토콜은 [docs/DESIGN-NOTES.md](docs/DESIGN-NOTES.md)에 있습니다.
