#!/usr/bin/env python3
"""Measure the real size of Quran word-layer SVG/index data and five Quran.com timing sets.

Run from the repository root:
  python scripts/measure-word-assets.py
Optional quick sample:
  python scripts/measure-word-assets.py --pages 1,2,75 --surahs 1,2,18

This script only downloads data into a temporary directory and prints a report.
It does not modify app source files or include mushaf page images.
"""
import argparse
import concurrent.futures
import gzip
import json
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ELEMENTS = "https://cdn.quran.ws/svg/elements/v1.1.1"
API = "https://api.quran.com/api/v4/chapter_recitations"
# Five readers currently enabled for word timing in 37-aya-word-color-mode.js.
READERS = {
    "shatri": 4,
    "minshawi": 9,
    "afasy": 7,
    "husary": 6,
    "shuraim": 10,
}
DEFAULT_PAGES = list(range(1, 605))
DEFAULT_SURAHS = list(range(1, 115))


def get_bytes(url, retries=3):
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "AyaWordAssetsSizeAudit/1.0", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=45) as response:
                return response.read()
        except Exception as exc:
            last = exc
            time.sleep(1.0 * (attempt + 1))
    raise RuntimeError(f"GET failed: {url}: {last}")


def fmt(n):
    return f"{n / (1024 * 1024):.2f} MiB"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pages", help="Comma-separated page numbers; default: all 604")
    parser.add_argument("--surahs", help="Comma-separated surah numbers; default: all 114")
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    pages = [int(x) for x in args.pages.split(",")] if args.pages else DEFAULT_PAGES
    surahs = [int(x) for x in args.surahs.split(",")] if args.surahs else DEFAULT_SURAHS

    with tempfile.TemporaryDirectory(prefix="aya-word-assets-") as tmp:
        root = Path(tmp)
        page_results = {}
        def fetch_page(page):
            p = f"{page:03d}"
            svg = get_bytes(f"{ELEMENTS}/pages/{p}.svg")
            index = get_bytes(f"{ELEMENTS}/index/by-page/{p}.json")
            (root / f"{p}.svg").write_bytes(svg)
            (root / f"{p}.json").write_bytes(index)
            return page, len(svg), len(index), len(gzip.compress(svg, mtime=0)), len(gzip.compress(index, mtime=0))

        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            for result in pool.map(fetch_page, pages):
                page_results[result[0]] = result[1:]

        svg_raw = sum(v[0] for v in page_results.values())
        index_raw = sum(v[1] for v in page_results.values())
        svg_gz = sum(v[2] for v in page_results.values())
        index_gz = sum(v[3] for v in page_results.values())
        print(f"WORD LAYER: {len(pages)} pages")
        print(f"  SVG raw:       {fmt(svg_raw)}")
        print(f"  SVG gzip:      {fmt(svg_gz)}")
        print(f"  index raw:     {fmt(index_raw)}")
        print(f"  index gzip:    {fmt(index_gz)}")
        print(f"  combined raw:  {fmt(svg_raw + index_raw)}")
        print(f"  combined gzip: {fmt(svg_gz + index_gz)}")

        def fetch_timing(item):
            reader, reciter_id, surah = item
            url = f"{API}/{reciter_id}/{surah}?segments=true"
            data = get_bytes(url)
            obj = json.loads(data)
            audio = obj.get("audio_file") or {}
            timestamps = audio.get("timestamps") or []
            valid_segments = 0
            verses_with_segments = 0
            for verse in timestamps:
                segments = verse.get("segments") or []
                count = sum(
                    1 for seg in segments
                    if isinstance(seg, list) and len(seg) >= 3
                    and isinstance(seg[1], (int, float))
                    and isinstance(seg[2], (int, float))
                    and seg[2] > seg[1]
                )
                if count:
                    verses_with_segments += 1
                    valid_segments += count
            return reader, surah, len(data), len(gzip.compress(data, mtime=0)), bool(audio.get("audio_url")), valid_segments, verses_with_segments

        jobs = [(name, rid, s) for name, rid in READERS.items() for s in surahs]
        timing_results = []
        errors = []
        print(f"\nTIMINGS: checking {len(jobs)} reader/surah responses...")
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            futures = {pool.submit(fetch_timing, job): job for job in jobs}
            for future in concurrent.futures.as_completed(futures):
                job = futures[future]
                try:
                    timing_results.append(future.result())
                except Exception as exc:
                    errors.append((job[0], job[2], str(exc)))

        print("\nTIMING RESULTS")
        for reader in READERS:
            rows = [r for r in timing_results if r[0] == reader]
            raw = sum(r[2] for r in rows)
            zipped = sum(r[3] for r in rows)
            available = sum(1 for r in rows if r[4] and r[5] > 0)
            segments = sum(r[5] for r in rows)
            verses = sum(r[6] for r in rows)
            print(f"  {reader}: {available}/{len(surahs)} surahs with valid segments; "
                  f"{segments:,} word segments; raw {fmt(raw)}; gzip {fmt(zipped)}")
        all_raw = sum(r[2] for r in timing_results)
        all_gz = sum(r[3] for r in timing_results)
        print(f"  ALL FIVE: raw {fmt(all_raw)}; gzip {fmt(all_gz)}")
        if errors:
            print(f"\nFAILED REQUESTS: {len(errors)}")
            for reader, surah, error in errors[:30]:
                print(f"  {reader} surah {surah}: {error}")
        print("\nNote: timing responses include API metadata/audio URL as well as segments; "
              "they do not download audio files or mushaf page images.")


if __name__ == "__main__":
    main()
