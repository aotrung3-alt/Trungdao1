# TrungDaoOutdoorAmenities3D

Thư viện 3D tiện ích ngoài trời cao cấp, dựng theo tham số (three.js r128, chạy offline). Thư viện gồm 67 module trong 12 nhóm: hồ bơi, mặt nước, công viên nước, thể thao, sân chơi, chòi và lounge, đọc sách và co-working, sự kiện và BBQ, vườn, thú cưng, cảnh quan, cổng và sảnh đón. Không gắn với dự án cụ thể nào: các module được đặt theo toạ độ mét thật thông qua layout JSON.

* **Xem showroom**: chạy `python3 -m http.server` trong thư mục này rồi mở `index.html`. Sa bàn mẫu: `index.html?site=1`, ban đêm: `&t=20`, đi bộ: `&view=walk`, cấu hình thấp cho mobile: `&q=low`.
* **API**: `docs/API.md`. **Quy trình ChatGPT và layout JSON**: `docs/INTEGRATION.md`. **Danh mục máy đọc được**: `catalog.json`.
* **File chính**: `outdoor-amenities.js` (lõi, đặt module, LOD, camera), `vegetation.js` (35 loài cây, instanced), `water-engine.js` (nước phản chiếu, khúc xạ, gợn sóng, vòi phun), `outdoor-materials.js` (PBR), `outdoor-lighting.js` (ngày/đêm), `modules/*.js` (các nhóm tiện ích).
* **GLB**: `models/*.glb` cùng `textures/`, xem nhanh qua `glb-viewer.html?f=models/<id>.glb`.
* **Phụ thuộc**: `lib/three.js` (r128), `lib/interior-lib.js` và `lib/trungdao-luxury3d.js` (dùng chung với thư viện nội thất), `lib/BufferGeometryUtils.js`, `lib/GLTFExporter.js`, `lib/GLTFLoader.js`.
