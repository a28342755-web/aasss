# 폐병원 3층

경찰 몸에 단 카메라로 보는 1인칭 총격 게임이다. 폐쇄된 병원 3층에서 무장한 일곱 명을 모두 제압하면 끝난다. 브라우저에서 바로 돌아가고 빌드 과정이 없다.

## 실행

`bodycam` 폴더에서 정적 서버를 켜고 `http://localhost:8000`을 연다. 파일을 직접 여는 방식(`file://`)으로는 실행되지 않는다.

```bash
python3 -m http.server
```

WebGL 2가 되는 브라우저가 필요하다. 느린 기기에서는 해상도가 저절로 내려가고, 주소 끝에 `?lite`를 붙이면 처음부터 가벼운 화질로 시작한다.

## 조작

| 키 | 동작 |
| --- | --- |
| W A S D | 이동 |
| 마우스 | 조준과 시선 |
| 왼쪽 버튼 | 발사 |
| 오른쪽 버튼 | 정조준 |
| R | 재장전 |
| F | 손전등 |
| Shift | 달리기 |
| C | 앉기 |
| Q, E | 몸 기울이기 |

휴대폰에서는 왼쪽 화면으로 걷고 오른쪽 화면으로 겨눈다.

## 시험

Playwright가 설치된 곳에서 실행한다. 이동, 사격, 재장전, 승리, 패배, 다시 시작을 확인한다.

```bash
node test/smoke.cjs
```

## 구조

- `js/main.js` 규칙과 입력, `player.js` 경찰, `suspects.js` 상대, `physics.js` 쓰러지는 몸, `effects.js` 탄흔과 연기, `sound.js` 소리
- `js/mind.js` 상대가 아는 것과 판단, `space.js` 시야와 길과 총알
- `js/people.js` 옷과 뼈대와 총을 쥔 손, `motion.js` 상황에 맞는 동작을 골라 잇는 부분
- `js/world.js` 건물, `shade.js` 조명 셰이더, `post.js` 몸 카메라의 렌즈와 센서와 영상 압축
- `assets/` 아래 파일은 모두 `tools/`가 만든 결과물이다

## 자료를 다시 만들 때

Python 3.13과 `pip install bpy numpy scipy pillow soundfile torch`가 필요하다. 원본 자료는 저장소에 넣지 않았고 출처는 `CREDITS.txt`에 있다. `tools` 폴더에서 실행한다.

```bash
python materials.py <표면 사진 폴더>
```

```bash
python scans.py <Poly Haven 모델 폴더> <Poly Haven 표면 사진 폴더>
```

```bash
python decals.py <글꼴 폴더>
```

```bash
python weapon.py
```

사람은 아래 네 단계를 순서대로 거친다. 옷을 뼈대에 입히고, 손가락이 총에 닿기만 하게 쥐는 자세를 풀고, 옷 주름의 그늘을 굽고, 동작을 옮긴다. 동작 원본은 `clips.json`에 적힌 문장과 경로로 NVIDIA Kimodo에서 만든 `.npz`다.

```bash
python characters.py <Microsoft-Rocketbox 폴더> <Sketchfab 모델을 uid.glb로 모은 폴더>
```

```bash
python grips.py
```

```bash
python creases.py
```

```bash
python motion.py <동작 npz 폴더>
```

```bash
python sounds.py <game-sound-effects 폴더>/public/sounds
```

상대가 외치는 말은 말투를 글로 적어 Qwen3-TTS로 만든다. 실제 사람의 목소리를 흉내 내지 않는다.

```bash
python voices.py <Qwen3-TTS-12Hz-1.7B-VoiceDesign 폴더> <작업 폴더>
```

```bash
python drape.py
```

```bash
python bake.py <하늘.hdr> <임시 폴더> 0.02 128
```

```bash
python outside.py <Poly Haven 폴더> <글꼴 폴더> <하늘.hdr> <작업 폴더> final
```

건물 배치는 `tools/level.py`에 있다. 병실 커튼은 `drape.py`가 천 시뮬레이션으로 늘어뜨린 모양이다. 배치를 바꾸면 `bake.py`로 빛을 다시 구워야 하며 CPU로 40분쯤 걸린다. `0.06 8`을 주면 시험용으로 1분 안에 끝난다. 창밖 동네는 `outside.py`에 있고 한 시간쯤 걸린다. 도중에 멈췄으면 끝에 `resume`을 붙여 이어 간다. 두 명령은 `daylight.py`의 해와 하늘을 같이 쓴다.
