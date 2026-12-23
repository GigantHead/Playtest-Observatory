"""Impose four full-size cards per portrait sheet with mirrored backs.

python sheets.py [path to output folder] [letter|a4]
Uses ReportLab and pypdf. Print duplex with long-edge binding.
"""
from io import BytesIO
from pathlib import Path
import sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject, RectangleObject
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4, letter
from reportlab.pdfgen.canvas import Canvas

WIDTH, HEIGHT = 360 * 21 / 34, 360
GAP = 16
SIZE = {"letter": letter, "a4": A4}


def impose(out, paper):
    page_width, page_height = SIZE[paper]
    output = out / "pdf" / ("The Gauntlet - Cut Cards - " + ("Letter" if paper=="letter" else "A4") + ".pdf")
    output.parent.mkdir(exist_ok=True, parents=True)
    faces = PdfReader(out / "pdf" / "The Gauntlet - Individual Cards.pdf")
    if len(faces.pages) != 48:
        raise ValueError("Expected 24 pairs of card faces.")
    marks = BytesIO()
    placements = []
    c = Canvas(marks, pagesize=SIZE[paper], pageCompression=1, invariant=1)
    c.setCreator("Gigant Head")
    c.setAuthor("Gigant Head")
    c.setTitle("The Gauntlet | 24 player cards | "+paper.upper())
    c.setSubject("Print at actual size on both sides. Flip on the long edge. Trim along the crop marks.")
    x0 = (page_width - WIDTH * 2 - GAP) * .5
    y0 = (page_height - HEIGHT * 2 - GAP) * .5
    for sheet in range(6):
        for back in (False, True):
            side = "back" if back else "front"
            key = f"sheet-{sheet+1}-{side}"
            c.bookmarkPage(key)
            c.addOutlineEntry(f"{sheet*4+1:02d} - {sheet*4+4:02d} | {side}", key, 0)
            seen = set()
            slots = []
            for j in range(4):
                col = 1 - j%2 if back else j%2
                row = 1 - j//2
                x = x0 + col*(WIDTH+GAP)
                y = y0 + row*(HEIGHT+GAP)
                face_index = 2*(4*sheet+j) + int(back)
                if (x,y) in seen or min(x, y, page_width-x-WIDTH, page_height-y-HEIGHT) < 26:
                    raise ValueError("Check paper size, placement or crop margins.")
                seen.add((x,y))
                slots.append((face_index, x, y))
                c.setLineWidth(.28)
                c.setStrokeColor(HexColor("#28333C"))
                for dx in (-1,1):
                    for dy in (-1,1):
                        u = x + (WIDTH if dx > 0 else 0)
                        v = y + (HEIGHT if dy > 0 else 0)
                        c.line(u+dx*1.6,v,u+dx*6.8,v)
                        c.line(u,v+dy*1.6,u,v+dy*6.8)
            placements.append(slots)
            c.showPage()
    c.save()
    marks.seek(0)
    printer = PdfWriter(clone_from=PdfReader(marks))
    printer.pdf_header = "%PDF-1.7"
    for page, slots in zip(printer.pages, placements, strict=True):
        resources = page["/Resources"].get_object()
        forms = DictionaryObject()
        resources[NameObject("/XObject")] = forms
        instructions = bytearray(page.get_contents().get_data() + b"\n")
        for index, x, y in slots:
            face = faces.pages[index]
            sx = WIDTH / float(face.mediabox.width)
            sy = HEIGHT / float(face.mediabox.height)
            if abs(sx-sy) > .002:
                raise ValueError("Unexpected print dimensions.")
            # Keep gradients, masks and clips in the individual face's coordinate
            # system. A flat merge anchors some PDF shading patterns to the sheet.
            form = DecodedStreamObject()
            form.set_data(face.get_contents().get_data())
            form[NameObject("/Type")] = NameObject("/XObject")
            form[NameObject("/Subtype")] = NameObject("/Form")
            form[NameObject("/BBox")] = RectangleObject(face.mediabox)
            form[NameObject("/Resources")] = face["/Resources"].clone(printer)
            if "/Group" in face:
                form[NameObject("/Group")] = face["/Group"].clone(printer)
            key = NameObject(f"/Card{index+1}")
            forms[key] = printer._add_object(form.flate_encode())
            instructions.extend(f"q {sx:.8f} 0 0 {sy:.8f} {x:.6f} {y:.6f} cm {key} Do Q\n".encode("ascii"))
        content = DecodedStreamObject()
        content.set_data(bytes(instructions))
        page[NameObject("/Contents")] = printer._add_object(content.flate_encode())
    printer.compress_identical_objects()
    printer.write(output)
    print(output.name, output.stat().st_size)


if __name__ == "__main__":
    impose(Path(sys.argv[1] if len(sys.argv)>1 else "gauntlet-print").resolve(),
           sys.argv[2].lower() if len(sys.argv)>2 else "letter")
