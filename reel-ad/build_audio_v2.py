import asyncio
import json
import os
import re
import subprocess
import edge_tts
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
BASE_DIR = os.path.dirname(__file__)
AUDIO_DIR = os.path.join(BASE_DIR, "audio_v2")
os.makedirs(AUDIO_DIR, exist_ok=True)

# Continuous 1-take natural phrases using ur-IN-GulNeural (warm expressive Indian female)
# and ur-IN-SalmanNeural (calm soothing Indian male), blended with warm vocal EQ mastering.
TRACKS = [
    {
        "scene": 1,
        "id": "s1",
        "voice": "ur-IN-GulNeural",
        "rate": "-3%",
        "pitch": "-1Hz",
        "tts": "آپ کے ساتھ بھی ایسا ہو تو؟",
        "beats": [
            {"rel_start": 0.0, "sub": "Aapke saath bhi aisa ho to?"}
        ],
    },
    {
        "scene": 2,
        "id": "s2",
        "voice": "ur-IN-GulNeural",
        "rate": "-3%",
        "pitch": "+0Hz",
        "tts": "مجھے سمجھ نہیں آ رہا میں کیا کروں۔",
        "beats": [
            {"rel_start": 0.0, "sub": "Mujhe samajh nahi aa raha main kya karun."}
        ],
    },
    {
        "scene": 3,
        "id": "s3",
        "voice": "ur-IN-SalmanNeural",
        "rate": "-2%",
        "pitch": "-1Hz",
        "tts": "ڈرو مت، غلطی تمہاری نہیں ہے۔ پیسے مت بھیجنا، اور chat delete مت کرنا۔",
        "beats": [
            {"rel_start": 0.0, "sub": "Darro mat. Galti tumhari nahi hai."},
            {"rel_start": 0.45, "sub": "Paise mat bhejna, aur chat delete mat karna."},
        ],
    },
    {
        "scene": 4,
        "id": "s4",
        "voice": "ur-IN-SalmanNeural",
        "rate": "+2%",
        "pitch": "-1Hz",
        "tts": "Raksha dot website پہ complaint کرو، اسکرین شاٹ اور اس کی ID ڈالو، اپنا نام چھپا سکتی ہو بس ایک contact دینا، female agent سے بھی بات کر سکتی ہو۔",
        "beats": [
            {"rel_start": 0.00, "sub": "Raksha.website pe complaint karo."},
            {"rel_start": 0.24, "sub": "Screenshot aur uski ID daalo."},
            {"rel_start": 0.48, "sub": "Apna naam chhupa sakti ho, bas ek contact dena."},
            {"rel_start": 0.78, "sub": "Female agent se bhi baat kar sakti ho."},
        ],
    },
    {
        "scene": 5,
        "id": "s5",
        "voice": "ur-IN-GulNeural",
        "rate": "-3%",
        "pitch": "+0Hz",
        "tts": "بس ایک صحیح قدم، تم اکیلی نہیں ہو۔",
        "beats": [
            {"rel_start": 0.0, "sub": "Bas ek sahi kadam. Tum akeli nahi ho."},
        ],
    },
    {
        "scene": 6,
        "id": "s6",
        "voice": "ur-IN-GulNeural",
        "rate": "+0%",
        "pitch": "+0Hz",
        "tts": "چپ مت رہو، Raksha dot website، Free help، Emergency nineteen thirty.",
        "beats": [
            {"rel_start": 0.00, "sub": "Chup mat raho. Raksha.website"},
            {"rel_start": 0.48, "sub": "Free help · Emergency: 1930"},
        ],
    },
]


def get_duration(path: str) -> float:
    proc = subprocess.run([FFMPEG, "-i", path], capture_output=True, text=True)
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", proc.stderr)
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else 0.0


async def main():
    meta = []
    for tr in TRACKS:
        raw_mp3 = os.path.join(AUDIO_DIR, f"{tr['id']}_raw.mp3")
        wav = os.path.join(AUDIO_DIR, f"{tr['id']}.wav")
        for attempt in range(3):
            try:
                await edge_tts.Communicate(
                    tr["tts"],
                    voice=tr["voice"],
                    rate=tr["rate"],
                    pitch=tr["pitch"],
                ).save(raw_mp3)
                break
            except Exception:
                if attempt == 2:
                    raise
                await asyncio.sleep(1.0)

        # Gentle edge silence trim (never chop mid-sentence!) + warm studio vocal presence chain
        af = (
            "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-48dB,"
            "areverse,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-48dB,areverse,"
            "highpass=f=85,"
            "equalizer=f=220:t=q:w=1.2:g=2.4,"
            "equalizer=f=4800:t=q:w=1.5:g=-2.6,"
            "lowpass=f=9800,"
            "aecho=0.8:0.88:16:0.06,"
            "loudnorm=I=-16:TP=-1.5:LRA=8"
        )
        subprocess.run(
            [FFMPEG, "-y", "-i", raw_mp3, "-af", af, "-ar", "44100", "-ac", "1", wav],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        dur = get_duration(wav)
        meta.append({**tr, "wav": wav, "duration": round(dur, 3)})
        print(f"{tr['id']} ({tr['voice']}): {dur:.2f}s")

    with open(os.path.join(AUDIO_DIR, "vo_tracks.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    asyncio.run(main())
