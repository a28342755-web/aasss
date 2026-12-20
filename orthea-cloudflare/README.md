# 오르테아 서버 (Cloudflare Worker `orthea-world-7c29`)

게임 페이지를 정적 에셋으로 서빙하고, 온라인 서버(WebSocket `/ws`)를 Durable Object 하나로 돌립니다.
서버는 페이지가 오프라인에서 돌리는 `O.World`와 **같은 코드**입니다. 빌드 때 이 저장소의 게임(`orthea/game`)을 한 파일로 묶고, 거기서 시뮬레이션 블록(PeerJS 앞의 `<script>`들)을 `src/sim.js`로 추출합니다.

## 계정 (어느 브라우저에서든 같은 캐릭터)

- 이 사이트의 타이틀 화면에는 아이디·비밀번호 칸과, 입력한 비밀번호를 확인하는 **보기** 버튼이 있고, '방 참가' 칸은 없습니다(방은 방장이 보낸 초대 링크로 들어감) (`build.mjs`가 페이지에 `O.siteServer`를 넣어서 켜짐. GitHub Pages·APK 등 다른 곳의 페이지는 그대로).
- **새 계정 만들기** → 서버에 계정이 생기고, 이 브라우저가 예전에(계정 전) 이 서버에서 만든 캐릭터가 계정으로 옮겨집니다.
- 다른 브라우저·기기에서 같은 아이디·비밀번호로 **로그인**하면 같은 캐릭터가 나옵니다. 로그인은 30일 기억되고(재방문 시 자동 로그인), 캐릭터 선택 화면의 **로그아웃**으로 지웁니다.
- 서버 쪽: Durable Object SQLite에 `acct`(아이디, 솔트, PBKDF2-SHA256 해시, 계정 키)와 `sess`(로그인 토큰의 SHA-256, 만료)를 둡니다. 계정 키는 서버 밖으로 나가지 않고(페이지에 보내는 캐릭터 정보에서 `owner` 제거), `hello`로 `acct:` 키를 쓰는 것은 막습니다.
- 보호: 연결당 비밀번호 시도 5번, 계정당 10번 연속 틀리면 10분 잠금. 아이디는 한글·영문·숫자·`_` 3~16자(영문 대소문자 구분 없음), 비밀번호 4~64자.
- 비밀번호 찾기는 없습니다(이메일을 받지 않음). 잊으면 새 계정을 만들어야 합니다.

## 관리자 (아이템·돈 주기)

- 이 사이트에 로그인해 게임에 들어가면 메뉴에 **관리자** 탭이 있습니다. 관리자 키를 넣으면, 서버의 아무 캐릭터에게나(● 접속 중 표시, 계정 아이디 함께 표시) 아이템 679종 아무거나 또는 **Or(돈)** 을 한 번에 1~10억 개 줄 수 있습니다. 아이템은 이름 일부로 찾습니다.
- 접속 중이 아닌 캐릭터도 받습니다(다음 접속 때 가방과 일지에 보임). 받는 사람에게는 "관리자 선물: …" 알림이 뜹니다.
- 가방은 60칸입니다. 겹치는 아이템은 한 칸, 장비·도구는 하나에 한 칸이라 남는 칸만큼만 들어가고, 못 준 개수는 결과에 나옵니다.
- 서버에 하나뿐인 온리원 아이템은 아무도 갖고 있지 않을 때만 1개 줄 수 있고, 준 캐릭터가 보유자로 등록됩니다(지도의 발견 지점은 사라짐).
- 관리자 키는 Worker 비밀(secret) `ADMIN_KEY`입니다. 저장소에는 없습니다. 바꾸기: `npx wrangler secret put ADMIN_KEY` (덮어씀), 또는 대시보드 Workers & Pages → `orthea-world-7c29` → Settings → Variables and Secrets에서 지우고 같은 이름의 Secret으로 다시 추가 → Deploy ([Cloudflare 문서](https://developers.cloudflare.com/workers/configuration/secrets/)). 키가 없으면 관리자 탭이 "서버에 관리자 키가 아직 없어요"라고 답합니다.
- 보호: 키 확인 전에는 아무것도 할 수 없고, 연결당 키 시도 5번. 키 비교는 SHA-256 뒤 상수 시간 비교입니다. 키 확인은 연결 단위라 새로고침하면 다시 넣어야 합니다.
- 방장이 여는 방(P2P)과 오프라인에는 관리자 기능이 없습니다.

## 배포

```sh
npm install
npm run build          # ../orthea/tools/make_preview.js → src/sim.js + public/index.html
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npx wrangler deploy
```

토큰 권한: 계정 → Workers Scripts → 편집. 기존 Worker에 올릴 때는 먼저 그 Worker의 Durable Object 클래스 이름과 마이그레이션 태그가 `wrangler.jsonc`와 같은지 확인하세요(다르면 저장된 월드를 잃을 수 있음).

## 로컬 테스트

```sh
npx wrangler dev --port 8787   # http://localhost:8787
npm test                       # 2명 접속 + 월드 스냅샷 확인
node test/account.mjs          # 계정: 다른 브라우저에서 같은 캐릭터, 토큰, 오답·중복·잠금·로그아웃, 계정 전 캐릭터 이전
node test/smoke.mjs list <key> # 서버 재시작 뒤 저장된 캐릭터가 남아 있는지
# 관리자: 서버를 시험용 키로 띄운 뒤 (npx wrangler dev --port 8787 --var ADMIN_KEY:<시험용 키>)
ADMIN_KEY=<시험용 키> node test/admin.mjs  # 오답·시도 제한, 접속/미접속 캐릭터에게 Or·겹침·장비, 가방 가득, 잘못된 입력, 온리원
```

## 동작

- 접속자가 있을 때만 월드가 틱합니다. 마지막 접속자가 나가면 저장하고 Durable Object는 휴면합니다.
- 캐릭터는 Durable Object의 SQLite에 행 단위로 저장됩니다 (바뀐 행만 기록, 20초마다 + 접속 종료 시). 계정은 만들 때 바로 기록됩니다.
- 입력 보호는 페이지의 방 호스트와 같습니다: 초당 120건, 64KB 이하 JSON 문자열, `timewarp`(오프라인 전용) 차단.
- 월드 하나 = Durable Object 하나, 동시 접속 100명까지 (`src/worker.js`의 `MAX_PLAYERS`). 그 이상은 지역별로 객체를 나눠야 합니다.
- 월드가 계속 틱해야 해서 WebSocket Hibernation은 쓰지 않습니다. 접속자가 있는 동안 객체가 깨어 있어 지속시간이 과금됩니다.

## 플랜 한도 (무료)

SQLite 기반 Durable Object는 무료 플랜에서도 쓸 수 있지만 하루 요청 10만 건(수신 WebSocket 메시지 20개 = 1요청), 지속시간 13,000 GB-s, 행 쓰기 10만 건 한도가 있습니다. 동시 접속이 늘면 유료 플랜이 필요합니다. 비밀번호 해시는 무료 플랜 CPU 한도에 맞춰 PBKDF2 1만 회로 가볍게 두었습니다(`PBKDF2_ITER`, 유료 플랜이면 10만까지 올리기).
