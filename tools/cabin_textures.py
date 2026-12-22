"""Transcode the pre-baked Ashlar integration example's KTX2 maps for WebGL."""
from pathlib import Path
import struct
import subprocess
import sys
from PIL import Image

root = Path(sys.argv[1])
library = root / "examples/integration-game/assets/materials/library"
out = Path("public/timber")
out.mkdir(exist_ok=True)
(out / "LICENSE.txt").write_bytes((root / "LICENSE-MIT").read_bytes())


def decode(path):
    data = path.read_bytes()
    fmt, _, width, height, _, _, _, _, compression = struct.unpack_from("<9I", data, 12)
    assert fmt in (37, 43) and compression == 2
    offset, size, _ = struct.unpack_from("<3Q", data, 80)
    raw = subprocess.check_output(["zstd", "-dq"], input=data[offset : offset + size])
    return Image.frombytes("RGBA", (width, height), raw).convert("RGB")


for name in ("beam-oak", "dressed-stone", "wood-floor"):
    for plane in ("base", "normal", "orm"):
        img = decode(library / name / (plane + ".ktx2"))
        img.save(out / f"{name}-{plane}.webp", quality=90 if plane == "base" else 83, method=5)
