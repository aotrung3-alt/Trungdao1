# Nội khu Masteri Grand Coast và công viên sóng 3D

Cảnh quan 4 công viên nội khu và công viên sóng Royal Wave Park phía trước, 7 tòa nhà chỉ là khối mờ. Mở `masteri_grand_coast_noi_khu.html` là chạy, không cần mạng.

- `src/interior-landscape.js`: toàn bộ cảnh quan (group `interiorLandscapeGroup`), không phụ thuộc trang.
- `src/wave-park.js`: công viên sóng (group `waveParkGroup`), dùng chung bộ dựng hình `L.kit` của tệp trên.
- `src/street.js`: mạng đường, vỉa hè, nhà liền kề quanh khu (group `duongPho`), dò theo ảnh vệ tinh; số tầng và mặt tiền chỉ minh họa.
- `src/mega-grand-world.js`: The Venice, Cầu Đông Tây, K-Town, K-Street, Cầu Sóng (group `megaGrandWorldGroup`).
- `src/san-ho.js`: phân khu San Hô (`sanHoZoneGroup`), Little Hong Kong (`littleHongKongGroup`).
- `src/vincom.js`: Vincom Mega Mall, sân trước, vườn nhà hát và dãy phố phía sau (dò theo ảnh vệ tinh, ảnh phố).
- `src/ngoc-trai.js`: đảo biệt thự Ngọc Trai 387 căn, gồm 312 song lập và 75 đơn lập (`ngocTraiIslandGroup`); shophouse Mega Complex 51 căn, bãi đỗ xe, khuôn viên trường (`megaComplexL4Group`). Đảo dò theo mặt bằng phân lô, Mega Complex dò theo ảnh vệ tinh và ảnh phố (màu nhà, góc vát, đường phía Bắc dãy Tây, ngõ vườn phía Nam); khối trường học là minh hoạ.
- `src/life.js`: xe chạy và người đi lại (group `xeVaNguoi`).
- `src/app.js`, `src/index.template.html`: trang xem, ánh sáng, nút bấm, khối tòa nhà mờ.
- `python3 build.py`: gộp lại thành một file HTML.

Gắn vào sa bàn khác (three.js r128):

```js
const L = createInteriorLandscape(THREE, { quality: 'high' }); // 'low' cho điện thoại
siteGroup.add(L.group);
const W = createWavePark(THREE, L.kit); siteGroup.add(W.group); // W.setNight, W.update tương tự
L.setNight(false);      // gọi khi đổi ngày/đêm
L.update(clock.elapsedTime); // gọi trong animate()
```

Tọa độ đo từ ảnh chụp mặt bằng tổng thể (rộng khoảng 1080 px), tỉ lệ suy từ bể Olympic 50 m (0,545 m/px), gốc ở giữa khu, +Z về phía hồ. Khi gắn vào sa bàn thật cần chỉnh vị trí, xoay, tỉ lệ của group theo chân đế 7 tòa.
Cây, bụi, ghế, đèn được rải theo mặt bằng chứ không đúng từng vị trí; chiều cao tòa nhà mờ chỉ minh họa.

Vị trí hai khu khớp theo ảnh vệ tinh Google Maps (thước 100 m): lô Masteri được phóng 1,088 lần so với tỉ lệ suy từ bể 50 m (`MS`, `MZ` trong `src/app.js`), góc phố bo tròn. Bờ hồ và bờ đảo dò theo vệ tinh; bể sóng, núi, cầu, công trình dò theo bản đồ chính thức. Chưa đối chiếu tọa độ khảo sát.
