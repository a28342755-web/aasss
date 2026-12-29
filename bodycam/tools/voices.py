"""What the armed men call out to each other -> assets/voices.json, 16 kHz mono.  python voices.py <Qwen3-TTS-12Hz-1.7B-VoiceDesign> <folder for the takes>
The voices are described in words, nobody's own voice is copied. Takes that exist are kept: delete one to have it spoken again. About 15 min on four cores (pip: qwen-tts)."""
import os, sys, numpy as np, soundfile as sf, torch
from scipy.signal import butter, resample_poly, sosfilt
import pack

VOICES = dict(A='30대 후반 한국인 남성. 굵고 낮은 저음에 거친 목소리.', B='20대 중반 한국인 남성. 평범하고 조금 낮은 목소리.', C='40대 후반 한국인 남성. 아주 낮고 걸걸한 목소리, 담배를 많이 피운 듯하다.')
REAL = '연기나 아나운서 같지 않고 실제 상황에서 우연히 녹음된 것처럼 자연스럽다.'; LOUD = '옆방에 있는 동료에게 큰 소리로 짧게 외친다. 음높이는 낮게 유지하고, 급하고 긴장해서 숨이 차다. ' + REAL
LINES = dict(see=(LOUD, ['저기 있다!', '경찰이다! 저쪽이야!', '야! 저기, 저기!']), body=(LOUD, ['야! 야, 왜 그래!', '한 명 당했어!']), lost=(LOUD, ['어디 갔어?', '안 보여! 놓쳤어!']), flank=(LOUD, ['옆으로 돌아간다!', '막아 줘, 돌아간다!']),
             reload=(LOUD, ['나 장전한다!', '잠깐, 탄창!']), rush=(LOUD, ['지금이야! 가!', '쟤 장전한다, 지금!']), hurt=('총에 맞아 아파하며 이를 악물고 동료에게 외친다. 숨이 거칠다. ' + REAL, ['나 맞았어!', '아, 맞았다!']),
             listen=('어둠 속을 향해 낮고 조심스러운 목소리로 천천히, 반쯤 속삭이듯 말한다. ' + REAL, ['누구야?', '뭐야... 누구 있어?', '거기 누구야?']))

def speak(model, out, seed=2):
    jobs = [(f'{out}/{k}{v}{i}.wav', text, f'{how} {tone}') for v, how in VOICES.items() for k, (tone, texts) in LINES.items() for i, text in enumerate(texts)]; jobs = [j for j in jobs if not os.path.exists(j[0])]
    if not jobs: return
    from qwen_tts import Qwen3TTSModel
    m = Qwen3TTSModel.from_pretrained(model, device_map='cpu', dtype=torch.bfloat16); torch.manual_seed(seed)
    for a in range(0, len(jobs), 6):
        for (f, *_), x in zip(jobs[a:a + 6], (r := m.generate_voice_design(text=[j[1] for j in jobs[a:a + 6]], instruct=[j[2] for j in jobs[a:a + 6]], language=['Korean'] * len(jobs[a:a + 6]), max_new_tokens=60))[0]): sf.write(f, x, r[1]); print(f, flush=True)

def cut(x, sr):
    """Without the silence around it, quick breaths kept, as loud as the others."""
    x = sosfilt(butter(2, 90, 'high', fs=sr, output='sos'), x); h = sr // 50; r = np.sqrt((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1)); on = np.flatnonzero(r > r.max() * .06); y = resample_poly(x[max(0, on[0] - 1) * h:(on[-1] + 3) * h], 2, 3); y = y / np.sqrt(np.sort(y ** 2)[len(y) // 2:].mean()) * .2
    y = np.tanh(y * 1.3) / 1.3; n = 480; y[:n // 4] *= np.linspace(0, 1, n // 4); y[-n:] *= np.linspace(1, 0, n) ** 2; return np.round(np.clip(y, -1, 1) * 32767).astype('i2')

if __name__ == '__main__':
    speak(*sys.argv[1:3]); bank = {}
    for v in VOICES:
        for k in LINES:
            for i in range(len(LINES[k][1])): bank[f'{k}{v}{i}'] = cut(*sf.read(f'{sys.argv[2]}/{k}{v}{i}.wav'))
    assert all(4000 < len(b) < 70000 for b in bank.values()), {k: len(b) for k, b in bank.items()}
    pack.write(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'voices.json'), dict(rate=16000), bank)
