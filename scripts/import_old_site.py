"""One-time import of logos, one-pagers and the wordmark font from the current site.

Run by .github/workflows/import-from-old-site.yml (it needs internet access, which GitHub provides).
Usage: python scripts/import_old_site.py https://startups.musictech.co.il [overwrite: true|false]

Logos are resized to at most 800 x 400 px so the page loads fast. PDFs over 3 MB are
recompressed with Ghostscript (images at 200 dpi) when that makes them clearly smaller.
"""
import io
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"

# New file name in this repo  <-  file name on the current site
LOGOS = {
    "aiode.png": "Aiode.png", "allset.png": "AllSet.png", "arcana.png": "Arcana.png",
    "bettear.png": "Bettear.png", "echo-hear.jpeg": "Echo Hear.jpeg", "firewave.png": "Firewave.png",
    "idarbuka.png": "iDarbuka.png", "insignito.png": "Insignito.png", "iovis.png": "iovis.png",
    "mappo.png": "Mappo.png", "mikagu.png": "Mikagu.png", "multikol.png": "Multikol.png",
    "musical-beings.png": "Musical Beings.png", "mypart.png": "MyPart.png",
    "myvoice-ai.png": "MyVoice Ai.png", "narrahive.png": "Narrahive.png", "neurofi.png": "NeuroFi.png",
    "neurosteer.jpg": "Neurosteer.jpg", "rubato.png": "Rubato.png", "safari-audio.png": "Safari.png",
    "snip.png": "Snip.png", "solcme.png": "SolCme.png", "sonic-edge.png": "Sonic Edge.png",
    "spectants.png": "Spectants.png", "sponja.png": "Sponja.png", "staga.png": "Staga.png",
    "tuneme.png": "TuneMe.png", "william.png": "William.png",
}
PDFS = {
    "allset.pdf": "AllSet.pdf", "bettear.pdf": "Bettear.pdf", "echo-hear.pdf": "Echo Hear.pdf",
    "firewave.pdf": "Firewave.pdf", "idarbuka.pdf": "iDarbuka.pdf", "iovis.pdf": "iovis.pdf",
    "mikagu.pdf": "MikaGu.pdf", "multikol.pdf": "Multikol.pdf", "mypart.pdf": "MyPart.pdf",
    "myvoice-ai.pdf": "MyVoice Ai.pdf", "narrahive.pdf": "Narrahive.pdf", "neurosteer.pdf": "Neurosteer.pdf",
    "snip.pdf": "Snip.pdf", "solcme.pdf": "SolCme.pdf", "sonic-edge.pdf": "SonicEdge.pdf",
    "spectants.pdf": "Spectants.pdf", "sponja.pdf": "Sponja.pdf", "staga.pdf": "Staga.pdf",
    "tuneme.pdf": "TuneMe.pdf", "william.pdf": "WilliAm.pdf",
}
FONTS = {"OktaNeue-UltraLight.otf": "OktaNeue-UltraLight.otf"}


def fetch(url: str) -> bytes:
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "portfolio-import/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception as e:  # retry network hiccups
            if attempt == 2:
                raise
            print(f"  retrying {url} ({e})")
            time.sleep(2 + attempt * 3)
    raise RuntimeError("unreachable")


def shrink_logo(data: bytes, name: str) -> bytes:
    from PIL import Image
    im = Image.open(io.BytesIO(data))
    im.load()
    if im.width <= 800 and im.height <= 400 and len(data) < 150_000:
        return data
    im.thumbnail((800, 400), Image.LANCZOS)
    out = io.BytesIO()
    if name.lower().endswith((".jpg", ".jpeg")):
        im.convert("RGB").save(out, "JPEG", quality=88, optimize=True, progressive=True)
    else:
        if im.mode not in ("RGBA", "RGB", "LA", "L"):
            im = im.convert("RGBA")
        im.save(out, "PNG", optimize=True)
    return out.getvalue() if len(out.getvalue()) < len(data) else data


def shrink_pdf(data: bytes) -> bytes:
    if len(data) < 3_000_000 or not shutil.which("gs"):
        return data
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = Path(tmp, "in.pdf"), Path(tmp, "out.pdf")
        src.write_bytes(data)
        cmd = ["gs", "-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=pdfwrite", "-dCompatibilityLevel=1.6",
               "-dPDFSETTINGS=/ebook", "-dColorImageResolution=200", "-dGrayImageResolution=200",
               "-dMonoImageResolution=300", f"-sOutputFile={dst}", str(src)]
        try:
            subprocess.run(cmd, check=True, timeout=180)
            out = dst.read_bytes()
        except Exception as e:
            print(f"  could not compress ({e}); keeping the original")
            return data
    return out if out.startswith(b"%PDF") and len(out) < len(data) * 0.7 else data


def main() -> int:
    base = (sys.argv[1] if len(sys.argv) > 1 else "https://startups.musictech.co.il").rstrip("/")
    overwrite = (sys.argv[2] if len(sys.argv) > 2 else "false").lower() == "true"
    jobs = [("logos", LOGOS, "logos"), ("pdfs", PDFS, "pdfs"), ("assets/fonts", FONTS, "fonts")]
    failed = []
    for folder, mapping, remote_dir in jobs:
        (SITE / folder).mkdir(parents=True, exist_ok=True)
        for new_name, old_name in mapping.items():
            target = SITE / folder / new_name
            if target.exists() and not overwrite:
                print(f"skip   {folder}/{new_name} (already here)")
                continue
            url = f"{base}/{remote_dir}/{urllib.parse.quote(old_name)}"
            try:
                data = fetch(url)
                if folder == "logos":
                    data = shrink_logo(data, new_name)
                if folder == "pdfs":
                    if not data.startswith(b"%PDF"):
                        raise ValueError("not a PDF")
                    data = shrink_pdf(data)
                target.write_bytes(data)
                print(f"saved  {folder}/{new_name}  ({len(data) // 1024} KB)")
            except Exception as e:
                failed.append(f"{folder}/{new_name} <- {url}: {e}")
    if failed:
        print("\nCould not import:\n  " + "\n  ".join(failed))
        print("Upload these through the admin instead. Everything else was saved.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
