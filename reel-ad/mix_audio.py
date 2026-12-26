import array
import json
import math
import os
import subprocess
import wave
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
BASE_DIR = os.path.dirname(__file__)
AUDIO_DIR = os.path.join(BASE_DIR, "audio")

SR = 44100

# Exact locked timings preserving 100% natural voiceover speed (+0%)
# Total = 33.00s (990 frames @ 30fps)
PLAN = [
    # Scene 1: 0.00 -> 3.30
    {"scene": 1, "id": "s1_1", "start": 0.90, "sub": "Aapke saath bhi aisa ho to?"},
    # Scene 2: 3.30 -> 6.30
    {"scene": 2, "id": "s2_1", "start": 3.68, "sub": "Mujhe samajh nahi aa raha main kya karun."},
    # Scene 3: 6.30 -> 12.35
    {"scene": 3, "id": "s3_1", "start": 6.55, "sub": "Darro mat."},
    {"scene": 3, "id": "s3_2", "start": 7.24, "sub": "Darro mat. Galti tumhari nahi hai."},
    {"scene": 3, "id": "s3_3", "start": 8.92, "sub": "Paise mat bhejna, aur chat delete mat karna."},
    # Scene 4: 12.35 -> 23.80
    {"scene": 4, "id": "s4_1", "start": 12.58, "sub": "Raksha.website pe complaint karo."},
    {"scene": 4, "id": "s4_2", "start": 15.14, "sub": "Screenshot aur uski ID daalo."},
    {"scene": 4, "id": "s4_3", "start": 17.46, "sub": "Apna naam chhupa sakti ho, bas ek contact dena."},
    {"scene": 4, "id": "s4_4", "start": 20.96, "sub": "Female agent se bhi baat kar sakti ho."},
    # Scene 5: 23.80 -> 27.15
    {"scene": 5, "id": "s5_1", "start": 24.20, "sub": "Bas ek sahi kadam."},
    {"scene": 5, "id": "s5_2", "start": 25.62, "sub": "Tum akeli nahi ho."},
    # Scene 6: 27.15 -> 33.00
    {"scene": 6, "id": "s6_1", "start": 27.38, "sub": "Chup mat raho."},
    {"scene": 6, "id": "s6_2", "start": 28.32, "sub": "Chup mat raho. Raksha.website"},
    {"scene": 6, "id": "s6_3", "start": 29.80, "sub": "Free help · Emergency: 1930"},
]

SCENES = {
    "1": {"start": 0.00, "end": 3.30},
    "2": {"start": 3.30, "end": 6.30},
    "3": {"start": 6.30, "end": 12.35},
    "4": {"start": 12.35, "end": 23.80},
    "5": {"start": 23.80, "end": 27.15},
    "6": {"start": 27.15, "end": 33.00},
}
TOTAL_DUR = 33.00
TOTAL_SAMPLES = int(TOTAL_DUR * SR)


def read_wav_mono(path):
    with wave.open(path, "rb") as w:
        assert w.getframerate() == SR
        assert w.getnchannels() == 1
        frames = w.readframes(w.getnframes())
        arr = array.array("h")
        arr.frombytes(frames)
        return [x / 32768.0 for x in arr]


def add_felt_piano_note(buf_l, buf_r, start_sec, freq, dur, amp, pan=0.0):
    i0 = int(start_sec * SR)
    n = int(dur * SR)
    gl = amp * (0.5 - 0.3 * pan)
    gr = amp * (0.5 + 0.3 * pan)
    att = int(0.018 * SR)
    for k in range(n):
        idx = i0 + k
        if idx < 0 or idx >= TOTAL_SAMPLES:
            continue
        t = k / SR
        env = (k / att) if k < att else math.exp(-t * 2.4 / max(0.5, dur * 0.55))
        # Warm felt piano: fundamental + gentle 2nd harmonic + very faint 3rd
        sig = (
            0.78 * math.sin(2 * math.pi * freq * t)
            + 0.17 * math.sin(2 * math.pi * (freq * 2.0) * t) * math.exp(-t * 4.0)
            + 0.05 * math.sin(2 * math.pi * (freq * 3.0) * t) * math.exp(-t * 6.5)
        ) * env
        buf_l[idx] += sig * gl
        buf_r[idx] += sig * gr


def add_pad_chord(buf_l, buf_r, start_sec, end_sec, freqs, amp):
    i0 = int(start_sec * SR)
    i1 = min(TOTAL_SAMPLES, int(end_sec * SR))
    n = i1 - i0
    if n <= 0:
        return
    fade = min(int(0.65 * SR), n // 3)
    for k in range(n):
        idx = i0 + k
        t = k / SR
        env = 1.0
        if k < fade:
            env = k / fade
        elif k > n - fade:
            env = (n - k) / fade
        val_l = 0.0
        val_r = 0.0
        for j, f in enumerate(freqs):
            det = 0.0025 * (1 if j % 2 == 0 else -1)
            s1 = math.sin(2 * math.pi * f * (1.0 + det) * t)
            s2 = math.sin(2 * math.pi * f * (1.0 - det) * t)
            val_l += (s1 * 0.65 + s2 * 0.35)
            val_r += (s2 * 0.65 + s1 * 0.35)
        norm = amp * env / len(freqs)
        buf_l[idx] += val_l * norm
        buf_r[idx] += val_r * norm


def add_phone_buzz(buf_l, buf_r, start_sec, dur=0.42, amp=0.14):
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


def add_soft_tap(buf_l, buf_r, start_sec, freq=780.0, amp=0.09):
    i0 = int(start_sec * SR)
    n = int(0.09 * SR)
    for k in range(n):
        idx = i0 + k
        if idx >= TOTAL_SAMPLES:
            break
        t = k / SR
        env = math.exp(-t * 48.0) * min(1.0, k / 60.0)
        sig = math.sin(2 * math.pi * freq * t) * env * amp
        buf_l[idx] += sig
        buf_r[idx] += sig


def add_warm_chime(buf_l, buf_r, start_sec, amp=0.12):
    # Subtle soft major third double chime upon submission
    add_felt_piano_note(buf_l, buf_r, start_sec, 523.25, 1.4, amp * 0.7, pan=-0.15)
    add_felt_piano_note(buf_l, buf_r, start_sec + 0.11, 659.25, 1.6, amp * 0.85, pan=0.15)


def main():
    bgm_l = [0.0] * TOTAL_SAMPLES
    bgm_r = [0.0] * TOTAL_SAMPLES

    # Emotional chord progression (Hz):
    # S1-S2 Dark / tense: Am -> Fmaj7 -> Dm9
    # S3 Transition warmth: Dm7 -> Gsus4 -> G
    # S4-S6 Hopeful uplift: C -> G/B -> Am7 -> Fmaj7 -> Cmaj9
    chords = [
        (0.00, 3.30, [220.00, 261.63, 329.63, 392.00], 0.13, [220.00, 329.63, 261.63, 392.00]),
        (3.30, 6.30, [174.61, 220.00, 261.63, 329.63], 0.14, [174.61, 261.63, 329.63, 220.00]),
        (6.30, 9.30, [146.83, 220.00, 261.63, 329.63], 0.15, [146.83, 261.63, 329.63, 293.66]),
        (9.30, 12.35, [196.00, 246.94, 293.66, 392.00], 0.16, [196.00, 293.66, 392.00, 329.63]),
        (12.35, 16.00, [261.63, 329.63, 392.00, 493.88], 0.17, [261.63, 392.00, 493.88, 329.63, 523.25]),
        (16.00, 19.80, [246.94, 293.66, 392.00, 493.88], 0.17, [246.94, 392.00, 440.00, 392.00, 587.33]),
        (19.80, 23.80, [220.00, 261.63, 329.63, 392.00], 0.18, [220.00, 329.63, 392.00, 523.25, 493.88]),
        (23.80, 27.15, [174.61, 261.63, 329.63, 440.00], 0.19, [174.61, 329.63, 440.00, 523.25]),
        (27.15, 33.00, [261.63, 329.63, 392.00, 523.25], 0.20, [261.63, 392.00, 523.25, 659.25, 587.33, 523.25]),
    ]

    for c0, c1, pad_freqs, amp, arp in chords:
        add_pad_chord(bgm_l, bgm_r, c0, c1, pad_freqs, amp)
        step = (c1 - c0) / len(arp)
        for j, f in enumerate(arp):
            pan = -0.35 if j % 2 == 0 else 0.35
            add_felt_piano_note(bgm_l, bgm_r, c0 + j * step, f, min(2.4, step * 2.2), amp * 0.65, pan=pan)

    # Subtle realistic SFX (non-jarring)
    add_phone_buzz(bgm_l, bgm_r, 0.18, dur=0.32, amp=0.11)
    add_phone_buzz(bgm_l, bgm_r, 0.60, dur=0.22, amp=0.07)
    add_soft_tap(bgm_l, bgm_r, 15.10, freq=720.0, amp=0.07)
    add_soft_tap(bgm_l, bgm_r, 17.55, freq=820.0, amp=0.07)
    add_soft_tap(bgm_l, bgm_r, 21.05, freq=900.0, amp=0.07)
    add_warm_chime(bgm_l, bgm_r, 23.95, amp=0.12)

    # Place voiceovers cleanly and build smooth ducking mask
    vo_buf = [0.0] * TOTAL_SAMPLES
    duck = [1.0] * TOTAL_SAMPLES
    timeline_beats = []

    for item in PLAN:
        wav_path = os.path.join(AUDIO_DIR, f"{item['id']}.wav")
        samples = read_wav_mono(wav_path)
        dur = len(samples) / SR
        end_t = round(item["start"] + dur, 3)
        timeline_beats.append({
            "scene": item["scene"],
            "id": item["id"],
            "sub": item["sub"],
            "start": item["start"],
            "end": end_t,
            "duration": round(dur, 3),
        })
        i0 = int(item["start"] * SR)
        for k, s in enumerate(samples):
            idx = i0 + k
            if idx < TOTAL_SAMPLES:
                vo_buf[idx] += s * 0.96

        # Mark ducking region (voice speaking -> music drops to 0.42x)
        d0 = max(0, int((item["start"] - 0.10) * SR))
        d1 = min(TOTAL_SAMPLES, int((end_t + 0.12) * SR))
        for idx in range(d0, d1):
            duck[idx] = 0.42

    # Smooth the duck envelope (~120ms moving average pass twice) and end fade
    win = int(0.08 * SR)
    smooth_duck = [1.0] * TOTAL_SAMPLES
    running = sum(duck[:win])
    for idx in range(TOTAL_SAMPLES):
        if idx + win < TOTAL_SAMPLES:
            running += duck[idx + win]
        if idx >= win:
            running -= duck[idx - win]
        count = min(win, TOTAL_SAMPLES - idx) + min(idx, win)
        smooth_duck[idx] = max(0.38, min(1.0, running / max(1, count)))

    end_fade_samples = int(0.80 * SR)
    out_pcm = array.array("h")
    for idx in range(TOTAL_SAMPLES):
        fade_end = 1.0
        if idx > TOTAL_SAMPLES - end_fade_samples:
            fade_end = (TOTAL_SAMPLES - idx) / end_fade_samples
        d = smooth_duck[idx] * fade_end
        l = max(-0.98, min(0.98, bgm_l[idx] * d * 0.72 + vo_buf[idx]))
        r = max(-0.98, min(0.98, bgm_r[idx] * d * 0.72 + vo_buf[idx]))
        out_pcm.append(int(l * 32767))
        out_pcm.append(int(r * 32767))

    raw_mix = os.path.join(AUDIO_DIR, "master_raw.wav")
    master_wav = os.path.join(AUDIO_DIR, "master_audio.wav")
    with wave.open(raw_mix, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(out_pcm.tobytes())

    # Gentle broadcast loudness + limiter via ffmpeg
    subprocess.run(
        [
            FFMPEG, "-y", "-i", raw_mix,
            "-af", "loudnorm=I=-14:TP=-1.0:LRA=8",
            "-ar", str(SR), "-ac", "2",
            master_wav,
        ],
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
        "beats": timeline_beats,
    }
    with open(os.path.join(AUDIO_DIR, "timeline.json"), "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2, ensure_ascii=False)

    print("AUDIO MIX READY:", master_wav)
    for b in timeline_beats:
        print(f"  [S{b['scene']}] {b['start']:5.2f}s -> {b['end']:5.2f}s | {b['sub']}")
    max_s = max(b["end"] for b in timeline_beats)
    print(f"Final spoken end: {max_s:.2f}s / Total: {TOTAL_DUR:.2f}s ({int(TOTAL_DUR*30)} frames)")


if __name__ == "__main__":
    main()
