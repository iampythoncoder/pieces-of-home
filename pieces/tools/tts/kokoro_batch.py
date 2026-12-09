"""Kokoro worker for tools/make-voices.js (run it through that script, not directly).

Usage: python kokoro_batch.py MODEL.onnx VOICES.bin JOBS.json
JOBS.json is a list of {key, text, voice, speed, lang, out}. Writes one 16-bit mono WAV per job
and prints one JSON line per finished job: {"key", "sr", "seconds"}.
Kokoro-82M is Apache 2.0 (https://huggingface.co/hexgrad/Kokoro-82M).
"""
import json
import sys
import wave

import numpy as np
from kokoro_onnx import Kokoro


def main():
    model_path, voices_path, jobs_path = sys.argv[1:4]
    with open(jobs_path, encoding="utf-8") as f:
        jobs = json.load(f)
    tts = Kokoro(model_path, voices_path)
    for job in jobs:
        samples, sr = tts.create(job["text"], voice=job["voice"], speed=float(job["speed"]), lang=job["lang"])
        pcm = (np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2")
        with wave.open(job["out"], "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(pcm.tobytes())
        print(json.dumps({"key": job["key"], "sr": sr, "seconds": round(len(samples) / sr, 2)}), flush=True)


if __name__ == "__main__":
    main()
