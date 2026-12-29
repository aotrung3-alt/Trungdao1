# Nội khu Masteri Grand Coast 3D

Cảnh quan 4 công viên nội khu, 7 tòa nhà chỉ là khối mờ. Mở `masteri_grand_coast_noi_khu.html` là chạy, không cần mạng.

- `src/interior-landscape.js`: toàn bộ cảnh quan (group `interiorLandscapeGroup`), không phụ thuộc trang.
- `src/app.js`, `src/index.template.html`: trang xem, ánh sáng, nút bấm, khối tòa nhà mờ.
- `python3 build.py`: gộp lại thành một file HTML.

Gắn vào sa bàn khác (three.js r128):

```js
const L = createInteriorLandscape(THREE, { quality: 'high' }); // 'low' cho điện thoại
siteGroup.add(L.group);
L.setNight(false);      // gọi khi đổi ngày/đêm
L.update(clock.elapsedTime); // gọi trong animate()
```

Tọa độ đo từ ảnh chụp mặt bằng tổng thể (rộng khoảng 1080 px), tỉ lệ suy từ bể Olympic 50 m (0,545 m/px), gốc ở giữa khu, +Z về phía hồ. Khi gắn vào sa bàn thật cần chỉnh vị trí, xoay, tỉ lệ của group theo chân đế 7 tòa.
Cây, bụi, ghế, đèn được rải theo mặt bằng chứ không đúng từng vị trí; chiều cao tòa nhà mờ chỉ minh họa.
