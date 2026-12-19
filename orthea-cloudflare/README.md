# 오르테아 서버 (Cloudflare Worker `aasss`)

게임 페이지(`index.html`)를 정적 에셋으로 서빙하고, 온라인 서버(WebSocket `/ws`)를 Durable Object 하나로 돌립니다.
서버는 페이지가 오프라인에서 돌리는 `O.World`와 **같은 코드**입니다. 빌드 때 페이지에서 시뮬레이션 블록(PeerJS 앞의 `<script>`들)을 `src/sim.js`로 추출합니다.

## 배포

```sh
unzip orthea-cloudflare-upload.zip -d /tmp/orthea
npm install
node build.mjs /tmp/orthea/index.html     # src/sim.js + public/index.html 생성
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npx wrangler deploy
```

토큰 권한: 계정 → Workers Scripts → 편집. 게임을 다시 빌드했으면 같은 순서로 다시 올리면 됩니다 (`build.mjs`는 페이지 구조가 바뀌면 오류로 멈춥니다).

## 로컬 테스트

```sh
npx wrangler dev        # http://localhost:8787
npm test                # 2명 접속 + 월드 스냅샷 확인
node test/smoke.mjs list <key>   # 서버 재시작 뒤 저장된 캐릭터가 남아 있는지
```

## 동작

- 페이지는 "서버 접속" 칸 기본값을 이 사이트의 `wss://<호스트>/ws`로 채웁니다 (`build.mjs`가 페이지 두 줄을 패치, 저장된 주소가 있으면 그것을 우선).
- 접속자가 있을 때만 월드가 틱합니다. 마지막 접속자가 나가면 저장하고 Durable Object는 휴면합니다.
- 캐릭터는 Durable Object의 SQLite에 행 단위로 저장됩니다 (바뀐 행만 기록, 20초마다 + 접속 종료 시).
- 입력 보호는 페이지의 방 호스트와 같습니다: 초당 120건, 64KB 이하 JSON 문자열, `timewarp`(오프라인 전용) 차단.
- 월드 하나 = Durable Object 하나, 동시 접속 100명까지 (`src/worker.js`의 `MAX_PLAYERS`). 그 이상은 지역별로 객체를 나눠야 합니다.
- 월드가 계속 틱해야 해서 WebSocket Hibernation은 쓰지 않습니다. 접속자가 있는 동안 객체가 깨어 있어 지속시간이 과금됩니다.

## 플랜 한도 (무료)

SQLite 기반 Durable Object는 무료 플랜에서도 쓸 수 있지만 하루 요청 10만 건(수신 WebSocket 메시지 20개 = 1요청), 지속시간 13,000 GB-s, 행 쓰기 10만 건 한도가 있습니다. 동시 접속이 늘면 유료 플랜이 필요합니다.
