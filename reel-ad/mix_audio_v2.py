import array
import json
import math
import os
import subprocess
import wave
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
BASE_DIR = os.path.dirname(__file__)
AUDIO_DIR = os.path.join(BASE_DIR, "audio_v2")
SR = 44100
TOTAL_DUR = 33.00
TOTAL_SAMPLES = int(TOTAL_DUR * SR)

SCENES = {
    "1": {"start": 0.00, "end": 2.85, "vo_start": 0.72},
    "2": {"start": 2.85, "end": 5.45, "vo_start": 3.08},
    "3": {"start": 5.45, "end": 12.40, "vo_start": 5.65},
    "4": {"start": 12.40, "end": 23.55, "vo_start": 12.62},
    "5": {"start": 23.55, "end": 26.95, "vo_start": 23.80},
    "6": {"start": 26.95, "end": 33.00, "vo_start": 27.15},
}

# Exact phrase offsets matched to ffmpeg silencedetect points inside continuous takes
BEATS_DEF = [
    {"scene": 1, "start": 0.72, "end": 2.55, "sub": "Aapke saath bhi aisa ho to?"},
    {"scene": 2, "start": 3.08, "end": 5.30, "sub": "Mujhe samajh nahi aa raha main kya karun."},
    {"scene": 3, "start": 5.65, "end": 8.67, "sub": "Darro mat. Galti tumhari nahi hai."},
    {"scene": 3, "start": 8.67, "end": 12.25, "sub": "Paise mat bhejna, aur chat delete mat karna."},
    {"scene": 4, "start": 12.62, "end": 15.16, "sub": "Raksha.website pe complaint karo."},
    {"scene": 4, "start": 15.16, "end": 17.79, "sub": "Screenshot aur uski ID daalo."},
    {"scene": 4, "start": 17.79, "end": 21.02, "sub": "Apna naam chhupa sakti ho, bas ek contact dena."},
    {"scene": 4, "start": 21.02, "end": 23.40, "sub": "Female agent se bhi baat kar sakti ho."},
    {"scene": 5, "start": 23.80, "end": 25.48, "sub": "Bas ek sahi kadam."},
    {"scene": 5, "start": 25.48, "end": 26.82, "sub": "Tum akeli nahi ho."},
    {"scene": 6, "start": 27.15, "end": 29.95, "sub": "Chup mat raho. Raksha.website"},
    {"scene": 6, "start": 29.95, "end": 32.85, "sub": "Free help · Emergency: 1930"},
]


def read_wav_mono(path):
    with wave.open(path, "rb") as w:
        assert w.getframerate() == SR
        assert w.getnchannels() == 1
        arr = array.array("h")
        arr.frombytes(w.readframes(w.getnframes()))
        return [x / 32768.0 for x in arr]


def add_felt_piano_note(buf_l, buf_r, start_sec, freq, dur, amp, pan=0.0):
    i0 = int(start_sec * SR)
    n = int(dur * SR)
    gl = amp * (0.5 - 0.3 * pan)
    gr = amp * (0.5 + 0.3 * pan)
    att = int(0.020 * SR)
    for k in range(n):
        idx = i0 + k
        if idx < 0 or idx >= TOTAL_SAMPLES:
            continue
        t = k / SR
        env = (k / att) if k < att else math.exp(-t * 2.3 / max(0.5, dur * 0.55))
        sig = (
            0.80 * math.sin(2 * math.pi * freq * t)
            + 0.15 * math.sin(2 * math.pi * (freq * 2.0) * t) * math.exp(-t * 4.2)
            + 0.05 * math.sin(2 * math.pi * (freq * 3.0) * t) * math.exp(-t * 6.8)
        ) * env
        buf_l[idx] += sig * gl
        buf_r[idx] += sig * gr


def add_pad_chord(buf_l, buf_r, start_sec, end_sec, freqs, amp):
    i0 = int(start_sec * SR)
    i1 = min(TOTAL_SAMPLES, int(end_sec * SR))
    n = i1 - i0
    if n <= 0:
        return
    fade = min(int(0.60 * SR), n // 3)
    for k in range(n):
        idx = i0 + k
        t = k / SR
        env = 1.0
        if k < fade:
            env = k / fade
        elif k > n - fade:
            env = (n - k) / fade
        vl, vr = 0.0, 0.0
        for j, f in enumerate(freqs):
            det = 0.0022 * (1 if j % 2 == 0 else -1)
            s1 = math.sin(2 * math.pi * f * (1.0 + det) * t)
            s2 = math.sin(2 * math.pi * f * (1.0 - det) * t)
            vl += (s1 * 0.65 + s2 * 0.35)
            vr += (s2 * 0.65 + s1 * 0.35)
        norm = amp * env / len(freqs)
        buf_l[idx] += vl * norm
        buf_r[idx] += vr * norm


def add_phone_buzz(buf_l, buf_r, start_sec, dur=0.30, amp=0.10):
    i0 = int(start_sec * SR)
    n = int(dur * SR)
    for k in range(n):
        idx = i0 + k
        if idx >= TOTAL_SAMPLES:
            break
        t = k / SR
        env = math.sin(math.pi * k / n) ** 0.5
        sig = (
            0.55 * math.sin(2 * math.pi * 150.0 * t)
            + 0.30 * math.sin(2 * math.pi * 225.0 * t)
            + 0.15 * math.sin(2 * math.pi * 300.0 * t)
        ) * env * amp
        buf_l[idx] += sig
        buf_r[idx] += sig * 0.85


def add_soft_tap(buf_l, buf_r, start_sec, freq=780.0, amp=0.065):
    i0 = int(start_sec * SR)
    n = int(0.08 * SR)
    for k in range(n):
        idx = i0 + k
        if idx >= TOTAL_SAMPLES:
            break
        t = k / SR
        env = math.exp(-t * 48.0) * min(1.0, k / 60.0)
        sig = math.sin(2 * math.pi * freq * t) * env * amp
        buf_l[idx] += sig
        buf_r[idx] += sig


def add_warm_chime(buf_l, buf_r, start_sec, amp=0.11):
    add_felt_piano_note(buf_l, buf_r, start_sec, 523.25, 1.3, amp * 0.7, pan=-0.15)
    add_felt_piano_note(buf_l, buf_r, start_sec + 0.10, 659.25, 1.5, amp * 0.85, pan=0.15)


def main():
    bgm_l = [0.0] * TOTAL_SAMPLES
    bgm_r = [0.0] * TOTAL_SAMPLES

    chords = [
        (0.00, 2.85, [220.00, 261.63, 329.63, 392.00], 0.12, [220.00, 329.63, 261.63, 392.00]),
        (2.85, 5.45, [174.61, 220.00, 261.63, 329.63], 0.13, [174.61, 261.63, 329.63, 220.00]),
        (5.45, 9.00, [146.83, 220.00, 261.63, 329.63], 0.14, [146.83, 261.63, 329.63, 293.66]),
        (9.00, 12.40, [196.00, 246.94, 293.66, 392.00], 0.15, [196.00, 293.66, 392.00, 329.63]),
        (12.40, 16.20, [261.63, 329.63, 392.00, 493.88], 0.16, [261.63, 392.00, 493.88, 329.63, 523.25]),
        (16.20, 20.00, [246.94, 293.66, 392.00, 493.88], 0.16, [246.94, 392.00, 440.00, 392.00, 587.33]),
        (20.00, 23.55, [220.00, 261.63, 329.63, 392.00], 0.17, [220.00, 329.63, 392.00, 523.25]),
        (23.55, 26.95, [174.61, 261.63, 329.63, 440.00], 0.18, [174.61, 329.63, 440.00, 523.25]),
        (26.95, 33.00, [261.63, 329.63, 392.00, 523.25], 0.19, [261.63, 392.00, 523.25, 659.25, 587.33, 523.25]),
    ]
    for c0, c1, pad_freqs, amp, arp in chords:
        add_pad_chord(bgm_l, bgm_r, c0, c1, pad_freqs, amp)
        step = (c1 - c0) / len(arp)
        for j, f in enumerate(arp):
            add_felt_piano_note(bgm_l, bgm_r, c0 + j * step, f, min(2.3, step * 2.1), amp * 0.62, pan=(-0.3 if j % 2 == 0 else 0.3))

    add_phone_buzz(bgm_l, bgm_r, 0.14, dur=0.28, amp=0.10)
    add_phone_buzz(bgm_l, bgm_r, 0.48, dur=0.20, amp=0.06)
    add_soft_tap(bgm_l, bgm_r, 15.16, freq=740.0, amp=0.06)
    add_soft_tap(bgm_l, bgm_r, 18.20, freq=820.0, amp=0.06)
    add_soft_tap(bgm_l, bgm_r, 21.40, freq=900.0, amp=0.06)
    add_warm_chime(bgm_l, bgm_r, 23.62, amp=0.11)

    vo_buf = [0.0] * TOTAL_SAMPLES
    duck = [1.0] * TOTAL_SAMPLES

    for sc_k, info in SCENES.items():
        samples = read_wav_mono(os.path.join(AUDIO_DIR, f"s{sc_k}.wav"))
        start_s = info["vo_start"]
        i0 = int(start_s * SR)
        for k, s in enumerate(samples):
            idx = i0 + k
            if idx < TOTAL_SAMPLES:
                vo_buf[idx] += s * 0.98
        d0 = max(0, int((start_s - 0.12) * SR))
        d1 = min(TOTAL_SAMPLES, int((start_s + len(samples) / SR + 0.15) * SR))
        for idx in range(d0, d1):
            duck[idx] = 0.40

    win = int(0.08 * SR)
    smooth_duck = [1.0] * TOTAL_SAMPLES
    running = sum(duck[:win])
    for idx in range(TOTAL_SAMPLES):
        if idx + win < TOTAL_SAMPLES:
            running += duck[idx + win]
        if idx >= win:
            running -= duck[idx - win]
        cnt = min(win, TOTAL_SAMPLES - idx) + min(idx, win)
        smooth_duck[idx] = max(0.36, min(1.0, running / max(1, cnt)))

    end_fade = int(0.75 * SR)
    out_pcm = array.array("h")
    for idx in range(TOTAL_SAMPLES):
        fe = (TOTAL_SAMPLES - idx) / end_fade if idx > TOTAL_SAMPLES - end_fade else 1.0
        d = smooth_duck[idx] * fe
        l = max(-0.98, min(0.98, bgm_l[idx] * d * 0.70 + vo_buf[idx]))
        r = max(-0.98, min(0.98, bgm_r[idx] * d * 0.70 + vo_buf[idx]))
        out_pcm.append(int(l * 32767))
        out_pcm.append(int(r * 32767))

    raw_mix = os.path.join(AUDIO_DIR, "master_raw_v2.wav")
    master_wav = os.path.join(AUDIO_DIR, "master_audio_v2.wav")
    with wave.open(raw_mix, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(out_pcm.tobytes())

    subprocess.run(
        [FFMPEG, "-y", "-i", raw_mix, "-af", "loudnorm=I=-14:TP=-1.0:LRA=8", "-ar", str(SR), "-ac", "2", master_wav],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    timeline = {
        "totalDuration": TOTAL_DUR,
        "fps": 30,
        "totalFrames": int(TOTAL_DUR * 30),
        "width": 1080,
        "height": 1920,
        "scenes": SCENES,
        "beats": BEATS_DEF,
    }
    with open(os.path.join(AUDIO_DIR, "timeline_v2.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2, ensure_ascii=False)
    print("AUDIO V2 READY:", master_wav)


if __name__ == "__main__":
    main()
