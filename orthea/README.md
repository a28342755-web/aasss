# 오르테아 (Orthea)

기획서 v2.61 · v2.62 · v2.63 · v2.64를 바탕으로 만든 2D 횡스크롤 MMORPG입니다.
같은 코드가 세 가지 방식으로 돌아갑니다.

- 오프라인: 월드 서버가 브라우저 페이지 안에서 실행되고, 진행은 기기에 저장됩니다.
- 온라인: Node 서버 하나에 여러 명이 WebSocket으로 접속합니다.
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

`http://<서버주소>:8080` 에서 게임 화면이 함께 제공됩니다. 타이틀 화면의 **온라인 접속**에 `ws://<서버주소>:8080` 을 입력하세요.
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

## 아트 생성

영역 원경 파노라마, 타이틀 키 아트, 몬스터 스프라이트, NPC 대화 초상화는 무료 이미지 생성 API인 [Pollinations.ai](https://pollinations.ai)(API 키 없이 사용)로 만들었습니다.
생성된 그림은 모두 도트로 변환합니다(제한 팔레트, 외톨이 픽셀 정리, 원경·초상화는 저해상도로 만들어 2배 블록 표시).
몬스터 배경 제거에는 [rembg](https://github.com/danielgatis/rembg)(MIT)가 배포하는 `silueta` 모델을 onnxruntime으로 돌립니다.
UI와 게임 안 글자는 도트 폰트 [갈무리 Galmuri11](https://github.com/quiple/galmuri)(SIL OFL 1.1, `game/css/fonts/`)을 씁니다.
다시 만들려면 아래를 실행합니다. 이미 있는 파일은 건너뛰고, 내려받은 원본은 `~/.cache/orthea-gen`에 캐시합니다.

```bash
python3 orthea/tools/gen_art.py bg
```

```bash
python3 orthea/tools/gen_art.py mon
```

`title`(타이틀 키 아트), `npc`(NPC 초상화)도 같은 방식입니다. 배경 제거 모델을 쓰려면 `pip install onnxruntime numpy pillow` 후
`https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx`를 캐시 폴더에 받아 두세요. 모델이 없으면 흰 배경 키잉만 합니다.
이미지가 없는 항목은 게임이 절차적 아트로 그립니다.

## 구조

| 경로 | 내용 |
|---|---|
| `game/js/shared/data/` | 기획서에서 추출한 월드·직업·스킬 데이터와 규칙 표 |
| `game/js/shared/rules/` | 공식: 스탯, 스킬 문장 파서, 시간·계절, 평판·환경, 성장, 경제, 지역 시간 기믹 |
| `game/js/shared/sim/` | 맵 생성, 물리, 몬스터, 전투·상태이상 연계, 온리원 기믹, 인스턴스 시뮬레이션 |
| `game/js/server/` | 권위 월드 서버: 상태, 핸들러, 이벤트, 동료, 해금 행동(검거·호위·중재·선거) |
| `game/js/client/` | 픽셀 렌더러, 입력, HUD와 메뉴, 오디오 |
| `server/` | Node 온라인 서버, 로더, 셀프테스트 |
| `game/assets/` | 생성 아트: 원경·몬스터·초상화 이미지 팩(`pack/*.js`)과 목록(`index.js`), 타이틀 키 아트(`ui/title.png`) |
| `android/` | Gradle `:orthea` 모듈 (assets = `../game`) |
| `tools/` | PDF 추출·데이터 생성 스크립트, 아트 생성기(`gen_art.py`, 묘사 표 `mon_prompts.json`·`npc_prompts.json`) |

기획서 각 장과 코드의 대응 관계는 [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md), 설계 결정과 메시지 프로토콜은 [docs/DESIGN-NOTES.md](docs/DESIGN-NOTES.md)에 있습니다.
