"""Check generated links, names, dimensions and mirrored faces with pypdf."""
import json
from pathlib import Path
import re
import struct
import sys
from urllib.parse import urlsplit

from pypdf import PdfReader

HERE = Path(__file__).resolve().parent
CARDS = json.loads((HERE / "cards.js").read_text(encoding="utf-8").split(" = ", 1)[1].strip().removesuffix(";"))


def simplify(text):
    return "".join(s for s in text.lower() if s.isalnum())


def document(folder, suffix, size):
    file = folder / "pdf" / f"The Gauntlet - {suffix}.pdf"
    data = file.read_bytes()
    assert b"file:///" not in data and b"C:\\Users" not in data
    pdf = PdfReader(file)
    assert len(pdf.pages) == size and not pdf.is_encrypted
    return pdf


def check_guide(folder):
    pdf = document(folder, "Field Guide", 40)
    targets = pdf.named_destinations
    assert len(targets) == 40
    assert set(pdf.get_destination_page_number(t) for t in targets.values()) == set(range(40))
    internal, external, index = 0, 0, set()
    for number, page in enumerate(pdf.pages):
        assert [round(float(x)) for x in (page.mediabox.width, page.mediabox.height)] == [792, 612]
        for entry in page.get("/Annots", []):
            obj = entry.get_object()
            assert obj["/Subtype"] == "/Link"
            if "/Dest" in obj:
                target = obj["/Dest"]
                assert target in targets
                if number == 0:
                    index.add(target)
                internal += 1
            else:
                action = obj["/A"]
                assert action["/S"] == "/URI"
                parts = urlsplit(action["/URI"])
                assert parts.scheme == "https" and parts.hostname
                external += 1
    for i, card in enumerate(CARDS, 1):
        target = f"/player-{i:02d}"
        assert target in index and pdf.get_destination_page_number(targets[target]) == i+1
        text = simplify(pdf.pages[i+1].extract_text())
        assert simplify(card["name"]) in text and simplify(card["title"]) in text
    assert internal >= 100 and external >= 140
    print("Guide destinations", len(targets), "internal links", internal, "external annotations", external)


def check_cards(folder):
    pdf = document(folder, "Individual Cards", 48)
    streams = []
    names = set()
    images = set()
    for i, page in enumerate(pdf.pages):
        c = CARDS[i//2]
        assert abs(float(page.mediabox.width)/float(page.mediabox.height)-21/34) < .001
        streams.append(page.get_contents().get_data())
        content = simplify(page.extract_text())
        assert simplify(c["name"]) in content and simplify(c["title"]) in content, (i, content[:70])
        side = "back" if i % 2 else "front"
        name = f"{c['id']:02d}-{c['slug']}-{side}.png"
        names.add(name)
        with (folder / "cards" / name).open("rb") as img:
            header = img.read(24)
            assert header[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack(">II", header[16:]) == (1260, 2040)
        images.add(streams[-1])
    assert len(images) == 48
    assert {f.name for f in (folder/"cards").glob("*.png")} == names
    for paper in ("A4", "Letter"):
        sheets = document(folder, "Cut Cards - "+paper, 12)
        locations = {}
        for j, page in enumerate(sheets.pages):
            forms = page["/Resources"]["/XObject"]
            assert len(forms) == 4
            commands = page.get_contents().get_data().decode("latin1")
            matches = re.findall(r"q ([0-9.]+) 0 0 ([0-9.]+) ([0-9.]+) ([0-9.]+) cm (/Card[0-9]+) Do Q", commands)
            assert len(matches) == 4
            width, height = float(page.mediabox.width), float(page.mediabox.height)
            for sx, sy, dx, dy, key in matches:
                n = int(key[5:])-1
                assert 0 <= n < len(streams) and n not in locations
                assert n//8 == j//2 and n%2 == j%2
                assert forms[key].get_data() == streams[n]
                box = pdf.pages[n].mediabox
                w, h = float(sx)*float(box.width), float(sy)*float(box.height)
                x, y = float(dx), float(dy)
                assert abs(h-360) < .01 and abs(w-360*21/34) < .01
                assert min(x, y, width-x-w, height-y-h) >= 25
                locations[n] = (x, y, w)
                if n % 2:
                    fx, fy, fw = locations[n-1]
                    assert abs(x+fx+fw-width) < .01 and abs(y-fy) < .01
        assert len(locations) == 48
        print(paper, "all 24 front/back pairs match individual page streams and long-edge positions.")


if __name__ == "__main__":
    path = Path(sys.argv[1] if len(sys.argv)>1 else "gauntlet-print").resolve()
    check_guide(path)
    check_cards(path)
