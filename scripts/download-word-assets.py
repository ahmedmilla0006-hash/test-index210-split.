#!/usr/bin/env python3
"""Download Quran word-layer SVG/index files and word timings for the five enabled readers.
No mushaf page images or audio files are downloaded.
"""
import concurrent.futures
import json
import os
import pathlib
import time
import urllib.request

ROOT = pathlib.Path("assets/word-data")
ELEMENTS = "https://cdn.quran.ws/svg/elements/v1.1.1"
QURAN_API = "https://api.quran.com/api/v4/chapter_recitations"
READERS = {"shatri": 4, "minshawi": 9, "afasy": 7, "husary": 6, "shuraim": 10}
WORKERS = int(os.environ.get("DOWNLOAD_WORKERS", "6"))


def get(url):
    error = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": "AyaWordLayerBundler/1.0",
                "Accept": "application/json,image/svg+xml,*/*",
            })
            with urllib.request.urlopen(req, timeout=60) as response:
                return response.read()
        except Exception as exc:
            error = exc
            time.sleep(attempt + 1)
    raise RuntimeError(f"Download failed: {url}: {error}")


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def page_job(page):
    key = f"{page:03d}"
    svg = get(f"{ELEMENTS}/pages/{key}.svg")
    index = get(f"{ELEMENTS}/index/by-page/{key}.json")
    # Validate both resources before saving.
    if b"<svg" not in svg[:2000]:
        raise RuntimeError(f"Page {page}: response is not SVG")
    obj = json.loads(index)
    if not isinstance(obj, dict) or not isinstance(obj.get("words"), list):
        raise RuntimeError(f"Page {page}: unexpected word index structure")
    save(ROOT / "pages" / f"{key}.svg", svg)
    save(ROOT / "pages" / f"{key}.json", index)
    return len(svg), len(index), len(obj["words"])


def timing_job(item):
    reader, reciter_id, surah = item
    raw = get(f"{QURAN_API}/{reciter_id}/{surah}?segments=true")
    obj = json.loads(raw)
    audio = obj.get("audio_file") or {}
    timestamps = audio.get("timestamps") or []
    valid = sum(
        1 for verse in timestamps for seg in (verse.get("segments") or [])
        if isinstance(seg, list) and len(seg) >= 3
        and isinstance(seg[1], (int, float)) and isinstance(seg[2], (int, float))
        and seg[2] > seg[1]
    )
    # Preserve Quran.com's audio URL and exact timing payload; never download audio.
    compact = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    save(ROOT / "timings" / reader / f"{surah}.json", compact)
    return reader, surah, len(compact), valid, bool(audio.get("audio_url"))


def main():
    print("Downloading 604 word-layer SVGs and 604 word indexes...")
    page_total = [0, 0, 0]
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for result in pool.map(page_job, range(1, 605)):
            for i, value in enumerate(result):
                page_total[i] += value
    print(f"Word layer complete: SVG {page_total[0]:,} bytes; indexes {page_total[1]:,} bytes; "
          f"{page_total[2]:,} indexed words.")

    jobs = [(reader, rid, surah) for reader, rid in READERS.items() for surah in range(1, 115)]
    print(f"Downloading {len(jobs)} Quran.com timing responses for five readers...")
    totals = {reader: [0, 0, 0, 0] for reader in READERS}
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        futures = [pool.submit(timing_job, job) for job in jobs]
        for future in concurrent.futures.as_completed(futures):
            reader, surah, size, valid, has_audio = future.result()
            totals[reader][0] += size
            totals[reader][1] += valid
            totals[reader][2] += 1 if valid else 0
            totals[reader][3] += 1 if has_audio else 0
    for reader, (size, segments, valid_surahs, audio_surahs) in totals.items():
        print(f"{reader}: {valid_surahs}/114 surahs with word segments; "
              f"{segments:,} segments; {size:,} JSON bytes; audio URL in {audio_surahs}/114.")
    print("Finished. Only word SVG/index and Quran.com timing JSON were downloaded; "
          "mushaf page images and audio files were not included.")


if __name__ == "__main__":
    main()
