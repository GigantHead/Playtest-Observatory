"""Download the two studies' public inputs. Only the small needed ZIP entries are read."""
import hashlib
import io
import json
from pathlib import Path
import time
import urllib.request
import zipfile

DATA = Path(__file__).resolve().parent / "cache"
BASE = "https://raw.githubusercontent.com/"
COLLINS = BASE + "collinskatie/intuitive-game-reasoning/9e52b3acf1a95f81e20d2e4644b01c219557e81e/"
COLTAG = BASE + "TVolden/coltag-data/4c594ca1c6f7b4e9b1f9e0cef8e646ecbaf7daf5/data/"
ZIP_URL = "https://zenodo.org/records/21348139/files/model-data-paper.zip"
ZIP_BYTES = 508191410
SOURCES = {
    **{name + ".csv": COLTAG + name + ".csv" for name in ("events", "clicks", "surveys", "minipxi", "sessions", "interventions")},
    "post.json": COLLINS + "human-data/play-exp/play_human_fun.json",
    "matches.json": COLLINS + "human-data/play-exp/human-v-human/final-play/final_agg.json",
    "pre.json": COLLINS + "analysis/final_processed_res/think/human_processed.json",
    "llm.json": COLLINS + "analysis/final_processed_res/think/llm_funness.json",
    "types.json": COLLINS + "analysis/game_info/game2game_type.json",
    "games.json": COLLINS + "analysis/game_info/game_stimuli.json",
}
FEATURES = ("local", "random", "expert")


def read(url, start=None, stop=None, max_bytes=8_000_000):
    headers = {"User-Agent": "Playtest-Observatory-Research/1.0 (public dataset reader)"}
    if start is not None:
        headers["Range"] = f"bytes={start}-{stop-1}"
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=45) as response:
                if start is not None:
                    assert response.status == 206, "Zenodo must support byte ranges, see the study README for manual download"
                    assert response.headers["Content-Range"] == f"bytes {start}-{stop-1}/{ZIP_BYTES}"
                body = response.read(max_bytes + 1)
                assert len(body) <= max_bytes and (start is None or len(body) == stop - start)
                return body
        except (OSError, TimeoutError):
            if attempt >= 3:
                raise
            time.sleep(2**attempt)


class RemoteZip(io.RawIOBase):
    """Serve Python's ZIP parser from bounded HTTP ranges. No archive is extracted."""
    def __init__(self):
        self.pos = 0
        self.lower = 0
        self.block = b""

    def seekable(self):
        return True

    def seek(self, offset, whence=0):
        self.pos = (0, self.pos, ZIP_BYTES)[whence] + offset
        if self.pos < 0:
            raise OSError("Negative position")
        return self.pos

    def tell(self):
        return self.pos

    def read(self, size=-1):
        if self.pos >= ZIP_BYTES or size == 0:
            return b""
        start = self.pos
        end = min(ZIP_BYTES, self.pos + size) if size >= 0 else ZIP_BYTES
        if not (self.lower <= start and end <= self.lower + len(self.block)):
            self.lower = min(start, ZIP_BYTES - 262144)
            stop = min(ZIP_BYTES, max(self.lower + 262144, end))
            self.block = read(ZIP_URL, self.lower, stop)
        self.pos = end
        return self.block[start-self.lower:end-self.lower]


def check_files():
    manifest = Path(__file__).with_name("checksums.json")
    actual = {name: hashlib.sha256((DATA / name).read_bytes()).hexdigest()
              for name in sorted([*SOURCES, *(f"{key}.csv" for key in FEATURES)])}
    if manifest.exists():
        if json.loads(manifest.read_text()) != actual:
            raise ValueError("Input checksums differ from this study. Stop and verify the release.")
    else:
        print(json.dumps(actual, indent=2))
    return actual


def fetch():
    DATA.mkdir(exist_ok=True)
    for name, url in SOURCES.items():
        target = DATA / name
        if not target.exists():
            body = read(url)
            target.write_bytes(body)
            print("Retrieved", name, len(body), flush=True)
    missing = [key for key in FEATURES if not (DATA / f"{key}.csv").exists()]
    if missing:
        with zipfile.ZipFile(RemoteZip()) as archive:
            for key in missing:
                matches = [f for f in archive.infolist()
                           if Path(f.filename).name == key + "_model_readout_fun_features.csv"
                           and not f.filename.startswith("__MACOSX/")]
                assert len(matches) == 1 and matches[0].file_size < 8_000_000, "Unexpected ZIP contents"
                body = archive.read(matches[0])
                (DATA / f"{key}.csv").write_bytes(body)
                print("Retrieved", key, len(body), flush=True)
    check_files()


if __name__ == "__main__":
    fetch()
