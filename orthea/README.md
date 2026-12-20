# 오르테아 (Orthea)

기획서 v2.61 · v2.62 · v2.63 · v2.64를 바탕으로 만든 2D 횡스크롤 MMORPG입니다.
같은 코드가 세 가지 방식으로 돌아갑니다.

- 오프라인: 월드 서버가 브라우저 페이지 안에서 실행되고, 진행은 기기에 저장됩니다.
- 방: 한 명이 게임 안에서 **방 만들기**를 누르고 코드를 알려 주면, 친구들이 **방 참가**로 들어옵니다 (서버·설치 없음).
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

브라우저에서 `http://localhost:8765` 을 열고 **오프라인 플레이**를 누릅니다. 진행은 localStorage(`orthea.world.v1`)에 저장됩니다.
설정 탭에서 세이브를 내보내거나 가져올 수 있습니다.

### 온라인 — 방 만들기 (가장 쉬움)

1. 방장: 타이틀에서 **방 만들기** → 캐릭터 선택. 화면에 5글자 방 코드가 나오고, 게임 안에서는 오른쪽 위 `방 코드 · 인원 · 공유`를 누르면 초대 문구를 보내거나 복사합니다.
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
| 메뉴 · 가방 · 지도 | Esc · Tab · M | 메뉴 · 가방 · 지도 |

## 테스트

```bash
node orthea/server/selftest.js
```

이 셀프테스트는 v2.64의 공식 예시값(체력·방어·피해·EXP·숙련도·제작·환경)과 데이터 개수(185직업 · 925스킬 · 4영역 25지역)를 검증합니다. CI에서도 실행됩니다.

## 아트 스타일과 생성

화면은 어둡고 대비가 강한 시네마틱 도트 스타일이고, 모든 그림을 게임이 직접 그립니다: 실루엣 4겹 패럴랙스 배경(픽셀 단위로 빛과 그늘, 골짜기, 만년설을 칠한 산맥, 대기 원근, 림라이트, 발광점),
185개 직업별 장비를 입는 캐릭터 리그, 점토 덩어리를 쌓아 빛과 그늘을 계산하는 몬스터 224종(몸 구조별 골격과 관절 다리, 깃털·막 날개, 재질 질감, 빛나는 이음새, 몸 구조별 고유 공격, `game/js/client/creature.js`).
타격은 보간 없이 꽂히는 스미어 프레임, 타이밍으로 얻은 순간의 2톤 만화 임팩트 프레임, 보스를 처음 만날 때의 만화 칸 컷인으로 연출합니다.
스킬 이펙트(`game/js/client/skillfx.js`)도 픽셀 단위로 직접 그립니다: 시전 중 발밑 마법진(마법 계열)이나 몸을 감싸는 속성 기운(전투 계열), 동작의 타격 순간에 맞춘 초승달 베기,
속성별 폭발(불꽃 구름, 얼음 결정·바위 기둥, 낙뢰, 빛기둥, 암흑 붕괴, 회오리, 독구름), 투사체, 장판, 치유·보호막·함성·은신 같은 보조 연출.
레이어 구성과 색 단계는 [Sprite Fusion](https://www.spritefusion.com) 픽셀 아트 VFX 레시피(MIT, © 2026 Hugo Duprez)의 구조를 참고해 코드를 새로 썼습니다.
스프라이트·타일은 61색 공용 팔레트에 맞추고, 캐릭터·몬스터의 빛 쪽 외곽선은 장면의 빛 색(햇빛·노을·달빛·해저·수정 동굴)으로 물듭니다.

서버 없이 열어 볼 수 있는 단일 파일 미리보기(스크립트·스타일·폰트·초상화를 모두 넣은 HTML)는 아래로 만듭니다.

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

NPC 대화 초상화만 무료 이미지 생성 API [Pollinations.ai](https://pollinations.ai)(API 키 없이 사용)로 만든 뒤 48px 도트로 변환했습니다.
다시 만들려면 아래를 실행합니다. 이미 있는 파일은 건너뛰고, 내려받은 원본은 `~/.cache/orthea-gen`에 캐시합니다.

```bash
python3 orthea/tools/gen_art.py npc
```

방 연결은 [PeerJS](https://peerjs.com) 1.5.5(MIT, `game/js/lib/`)를 씁니다.

UI와 게임 안 글자는 도트 폰트 [갈무리 Galmuri11](https://github.com/quiple/galmuri)(SIL OFL 1.1, `game/css/fonts/`)을 씁니다.

## 구조

| 경로 | 내용 |
|---|---|
| `game/js/shared/data/` | 기획서에서 추출한 월드·직업·스킬 데이터와 규칙 표 |
| `game/js/shared/rules/` | 공식: 스탯, 스킬 문장 파서, 시간·계절, 평판·환경, 성장, 경제, 지역 시간 기믹 |
| `game/js/shared/sim/` | 맵 생성, 물리, 몬스터, 전투·상태이상 연계, 온리원 기믹, 인스턴스 시뮬레이션 |
| `game/js/server/` | 권위 월드 서버: 상태, 핸들러, 이벤트, 동료, 해금 행동(검거·호위·중재·선거) |
| `game/js/client/` | 픽셀 렌더러, 캐릭터 리그·크리처 리그, 입력, HUD와 메뉴, 오디오 |
| `server/` | Node 온라인 서버, 로더, 셀프테스트 |
| `game/assets/` | 생성 아트: NPC 초상화 이미지 팩(`pack/*.js`)과 목록(`index.js`) |
| `android/` | Gradle `:orthea` 모듈 (assets = `../game`) |
| `tools/` | PDF 추출·데이터 생성 스크립트, 초상화 생성기(`gen_art.py`, 묘사 표 `npc_prompts.json`) |

기획서 각 장과 코드의 대응 관계는 [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md), 설계 결정과 메시지 프로토콜은 [docs/DESIGN-NOTES.md](docs/DESIGN-NOTES.md)에 있습니다.
