import asyncio
import json
import os
import re
import subprocess
import edge_tts
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
OUT_DIR = os.path.join(os.path.dirname(__file__), "audio")
os.makedirs(OUT_DIR, exist_ok=True)

# Each beat synthesized at natural speed (+0% / -2%) to eliminate 1.2s TTS sentence gaps
# while keeping spoken cadence 100% natural and getting exact beat timestamps for subtitles & UI highlights.
BEATS = [
    # Scene 1: Night
    {"scene": 1, "id": "s1_1", "voice": "hi-IN-SwaraNeural", "rate": "+0%", "pitch": "-2Hz",
     "tts": "आपके साथ भी ऐसा हो तो?", "sub": "Aapke saath bhi aisa ho to?", "gap_after": 0.65},

    # Scene 2: Scared meeting friend
    {"scene": 2, "id": "s2_1", "voice": "hi-IN-SwaraNeural", "rate": "+0%", "pitch": "-1Hz",
     "tts": "मुझे समझ नहीं आ रहा मैं क्या करूँ।", "sub": "Mujhe samajh nahi aa raha main kya karun.", "gap_after": 0.55},

    # Scene 3: Friend reassuring
    {"scene": 3, "id": "s3_1", "voice": "hi-IN-MadhurNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "डरो मत,", "sub": "Darro mat.", "gap_after": 0.25},
    {"scene": 3, "id": "s3_2", "voice": "hi-IN-MadhurNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "ग़लती तुम्हारी नहीं है,", "sub": "Darro mat. Galti tumhari nahi hai.", "gap_after": 0.30},
    {"scene": 3, "id": "s3_3", "voice": "hi-IN-MadhurNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "पैसे मत भेजना, और चैट डिलीट मत करना।", "sub": "Paise mat bhejna, aur chat delete mat karna.", "gap_after": 0.50},

    # Scene 4: Raksha.website walkthrough
    {"scene": 4, "id": "s4_1", "voice": "hi-IN-MadhurNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "Raksha dot website पे कम्प्लेंट करो,", "sub": "Raksha.website pe complaint karo.", "gap_after": 0.28},
    {"scene": 4, "id": "s4_2", "voice": "hi-IN-MadhurNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "स्क्रीनशॉट और उसकी आईडी डालो,", "sub": "Screenshot aur uski ID daalo.", "gap_after": 0.28},
    {"scene": 4, "id": "s4_3", "voice": "hi-IN-MadhurNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "अपना नाम छुपा सकती हो, बस एक कॉन्टैक्ट देना,", "sub": "Apna naam chhupa sakti ho, bas ek contact dena.", "gap_after": 0.30},
    {"scene": 4, "id": "s4_4", "voice": "hi-IN-MadhurNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "फ़ीमेल एजेंट से भी बात कर सकती हो।", "sub": "Female agent se bhi baat kar sakti ho.", "gap_after": 0.55},

    # Scene 5: Submit & Relief
    {"scene": 5, "id": "s5_1", "voice": "hi-IN-SwaraNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "बस एक सही क़दम,", "sub": "Bas ek sahi kadam.", "gap_after": 0.28},
    {"scene": 5, "id": "s5_2", "voice": "hi-IN-SwaraNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "तुम अकेली नहीं हो।", "sub": "Tum akeli nahi ho.", "gap_after": 0.65},

    # Scene 6: End card
    {"scene": 6, "id": "s6_1", "voice": "hi-IN-SwaraNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "चुप मत रहो,", "sub": "Chup mat raho.", "gap_after": 0.22},
    {"scene": 6, "id": "s6_2", "voice": "hi-IN-SwaraNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "Raksha dot website,", "sub": "Chup mat raho. Raksha.website", "gap_after": 0.22},
    {"scene": 6, "id": "s6_3", "voice": "hi-IN-SwaraNeural", "rate": "+0%", "pitch": "+0Hz",
     "tts": "फ़्री हेल्प, इमरजेंसी nineteen thirty.", "sub": "Free help · Emergency: 1930", "gap_after": 0.90},
]

SCENE_PRE_PAD = {
    1: 1.15,  # phone buzzing / dark opening before narrator speaks
    2: 0.45,
    3: 0.25,
    4: 0.25,
    5: 0.55,  # tap submit animation before voice enters
    6: 0.25,
}


def get_duration(path: str) -> float:
    proc = subprocess.run(
        [FFMPEG, "-i", path],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", proc.stderr)
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


async def main():
    timeline_beats = []
    scenes = {}
    t = 0.0

    current_scene = None
    for idx, beat in enumerate(BEATS):
        sc = beat["scene"]
        if sc != current_scene:
            if current_scene is not None:
                scenes[str(current_scene)]["end"] = round(t, 3)
            scenes[str(sc)] = {"start": round(t, 3), "end": round(t, 3)}
            t += SCENE_PRE_PAD.get(sc, 0.3)
            current_scene = sc

        raw_mp3 = os.path.join(OUT_DIR, f"{beat['id']}_raw.mp3")
        wav = os.path.join(OUT_DIR, f"{beat['id']}.wav")
        comm = edge_tts.Communicate(
            beat["tts"],
            voice=beat["voice"],
            rate=beat["rate"],
            pitch=beat["pitch"],
        )
        await comm.save(raw_mp3)

        subprocess.run(
            [
                FFMPEG, "-y", "-i", raw_mp3,
                "-af",
                "silenceremove=start_periods=1:start_silence=0.02:start_threshold=-42dB,"
                "areverse,silenceremove=start_periods=1:start_silence=0.02:start_threshold=-42dB,areverse,"
                "loudnorm=I=-16:TP=-1.5:LRA=8",
                "-ar", "44100", "-ac", "1", wav,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        dur = get_duration(wav)
        start_t = round(t, 3)
        end_t = round(t + dur, 3)
        timeline_beats.append({
            "scene": sc,
            "id": beat["id"],
            "sub": beat["sub"],
            "tts": beat["tts"],
            "wav": wav,
            "start": start_t,
            "end": end_t,
            "duration": round(dur, 3),
        })
        print(f"[S{sc}] {beat['id']} | {start_t:5.2f}s -> {end_t:5.2f}s ({dur:.2f}s) | {beat['sub']}")
        t = end_t + beat["gap_after"]

    scenes[str(current_scene)]["end"] = round(t, 3)
    total_dur = round(t, 3)

    timeline = {
        "totalDuration": total_dur,
        "fps": 30,
        "totalFrames": int(round(total_dur * 30)),
        "width": 1080,
        "height": 1920,
        "scenes": scenes,
        "beats": timeline_beats,
    }
    out_json = os.path.join(OUT_DIR, "timeline.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(timeline, f, indent=2, ensure_ascii=False)

    print("\n=== SCENE TIMINGS ===")
    for sc_k, sc_v in scenes.items():
        print(f"Scene {sc_k}: {sc_v['start']:.2f}s -> {sc_v['end']:.2f}s ({sc_v['end'] - sc_v['start']:.2f}s)")
    print(f"TOTAL DURATION: {total_dur:.2f}s ({timeline['totalFrames']} frames @ 30fps)")


if __name__ == "__main__":
    asyncio.run(main())
