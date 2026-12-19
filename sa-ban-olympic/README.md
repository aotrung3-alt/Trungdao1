# Sa bàn tương tác – Đô thị Thể thao Olympic

Mở `index.html` bằng trình duyệt (cần Internet để tải nền vệ tinh Google).

- Nền Google: vệ tinh + nhãn, vệ tinh, bản đồ đường, địa hình
- Ranh giới Khu A, B, C, D (tự tính diện tích), các trục giao thông, điểm nhấn
- Ảnh tổng mặt bằng Khu C 1/2.000 phủ lên vệ tinh, chỉnh được độ mờ và vị trí
- Tour tự động, đo khoảng cách, chỉnh ranh giới (lưu trong trình duyệt)
- Xuất KML (nhập vào Google My Maps / Google Earth) và GeoJSON

Khu C được số hóa từ bản đồ quy hoạch (dự thảo). Khu A, B, D và các tuyến đường dựng theo sơ đồ định hướng, chỉ mang tính minh họa.

## Mô hình 3D Sân vận động Trống Đồng

- `3d.html`: sa bàn 3D (three.js) đặt SVĐ đúng vị trí thật, nền mặt bằng sử dụng đất 4 khu, ranh giới khu và giao thông.
- `js/trong-dong-stadium.js`: module độc lập `createTrongDongStadium({radius, height, scale})`, trả về `{ group, setRoofOpen, setNightMode, setCutaway, update }`. Toàn bộ texture vẽ bằng CanvasTexture.
- `js/geo.js`: dữ liệu ranh giới và tuyến đường dùng chung cho bản 2D và 3D.
- `js/buildings.js` + `data/bld-hientrang.bin.gz`, `data/bld-quyhoach.bin.gz`: khối nhà 3D. Hiện trạng ~121.000 công trình (footprint Overture Maps/OSM 2026-12, chiều cao ước tính); quy hoạch là khối minh họa sinh theo màu đất trên mặt bằng sử dụng đất 4 khu.
- `js/low-rise-zones.js` – `createLowRiseZones({ parcels })`: nhà liền kề / biệt thự Phân khu B (InstancedMesh, LOD theo cụm). `data/khu-b-parcels.json`: ô đất LK/BT tách từ bản đồ 1/500 Khu B đã nắn theo ảnh vệ tinh.
- `js/infrastructure.js` – `createInfrastructure({ roads, water, green, plaza })`: đường, vỉa hè, dải phân cách, quảng trường quanh SVĐ, cây xanh, đèn đường, mặt nước. `data/khu-b-infra.json`: đường chính, hồ, cây xanh Khu B.
