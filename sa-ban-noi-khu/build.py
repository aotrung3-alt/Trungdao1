"""Gộp nguồn thành một file HTML chạy độc lập (không cần mạng)."""
from pathlib import Path
r = Path(__file__).parent
js = [(r / p).read_text(encoding="utf-8") for p in ("lib/three.min.js", "lib/OrbitControls.js", "src/interior-landscape.js", "src/wave-park.js", "src/street.js", "src/mega-grand-world.js", "src/vincom.js", "src/san-ho.js", "src/ngoc-trai.js", "src/life.js", "src/app.js")]
h = (r / "src/index.template.html").read_text(encoding="utf-8")
out = r / "masteri_grand_coast_noi_khu.html"
out.write_text(h.replace("/*SCRIPTS*/", "\n".join(f"<script>\n{s}\n</script>" for s in js)), encoding="utf-8")
print(out.name, out.stat().st_size)
