import json
import os
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
BASE_DIR = Path(__file__).resolve().parent
AUDIO_PATH = BASE_DIR / "audio_v2" / "master_audio_v2.wav"
TIMELINE_PATH = BASE_DIR / "audio_v2" / "timeline_v2.json"
HTML_PATH = BASE_DIR / "reel.html"
OUT_MP4 = BASE_DIR / "raksha-reel-1080x1920-30fps.mp4"
PREVIEW_DIR = BASE_DIR / "previews"
PREVIEW_DIR.mkdir(exist_ok=True)

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

PREVIEW_FRAMES = {
    48: "preview_s1_night.png",       # 1.60s
    126: "preview_s2_scared.png",     # 4.20s
    306: "preview_s3_friend.png",     # 10.20s
    648: "preview_s4_walkthrough.png",# 21.60s
    756: "preview_s5_relief.png",     # 25.20s
    915: "preview_s6_endcard.png",    # 30.50s
}


def main():
    timeline = json.loads(TIMELINE_PATH.read_text(encoding="utf-8"))
    fps = int(timeline["fps"])
    total_frames = int(timeline["totalFrames"])

    ffmpeg_cmd = [
        FFMPEG,
        "-y",
        "-f", "image2pipe",
        "-vcodec", "png",
        "-r", str(fps),
        "-i", "-",
        "-i", str(AUDIO_PATH),
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-profile:v", "high",
        "-level", "4.2",
        "-preset", "medium",
        "-crf", "17",
        "-c:a", "aac",
        "-b:a", "192k",
        "-ar", "44100",
        "-movflags", "+faststart",
        "-shortest",
        str(OUT_MP4),
    ]

    with sync_playwright() as p:
        launch_args = {"headless": True, "args": ["--disable-gpu-sandbox"]}
        if os.path.exists(CHROME_EXE):
            launch_args["executable_path"] = CHROME_EXE

        browser = p.chromium.launch(**launch_args)
        page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
        page.goto(HTML_PATH.as_uri(), wait_until="networkidle")
        page.evaluate("(tl) => { window.TIMELINE = tl; }", timeline)

        ff_proc = subprocess.Popen(
            ffmpeg_cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        try:
            for idx in range(total_frames):
                t = idx / fps
                page.evaluate("(sec) => window.renderAt(sec)", t)
                png_bytes = page.screenshot(type="png")
                ff_proc.stdin.write(png_bytes)

                if idx in PREVIEW_FRAMES:
                    (PREVIEW_DIR / PREVIEW_FRAMES[idx]).write_bytes(png_bytes)

                if idx % 150 == 0 or idx == total_frames - 1:
                    print(f"Rendered frame {idx + 1}/{total_frames} (t={t:.2f}s)", flush=True)
        finally:
            ff_proc.stdin.close()
            browser.close()

        out, err = ff_proc.communicate()
        if ff_proc.returncode != 0:
            print(err.decode("utf-8", errors="ignore"), file=sys.stderr)
            sys.exit(ff_proc.returncode)

    size_mb = OUT_MP4.stat().st_size / (1024 * 1024)
    print(f"SUCCESS: {OUT_MP4} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
