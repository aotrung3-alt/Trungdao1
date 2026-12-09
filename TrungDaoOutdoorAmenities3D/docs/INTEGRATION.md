# Hướng dẫn tích hợp — ChatGPT đặt tiện ích lên mặt bằng

Mục tiêu: ChatGPT (hoặc người dựng) đọc mặt bằng tổng thể của **bất kỳ dự án nào**, chọn module trong `catalog.json`, rồi sinh ra một **layout JSON**. Trang 3D chỉ cần gọi `site.load(layout)`. Thư viện không chứa toạ độ của dự án nào.

## 1. Quy trình đề xuất

1. **Chuẩn hoá mặt bằng**: chọn một điểm gốc trên bản vẽ (ví dụ góc Tây-Nam khu đất), trục `x` sang phải (Đông), `y` lên trên (Bắc), đơn vị mét. Nếu chỉ có ảnh JPG/PNG, lấy tỉ lệ từ một kích thước đã biết (ví dụ hồ bơi 50 m hay sân bóng rổ 28 m) để đổi pixel sang mét.
2. **Liệt kê tiện ích** trên mặt bằng (theo chú thích số trên bản vẽ) và ghép mỗi tiện ích với một `id` trong `catalog.json`. Xem bảng ánh xạ ở §4.
3. **Đo cho mỗi tiện ích**: tâm `(x, y)`, dài `length`, rộng `width`, góc `rotation`. Mặt trước của module (lối vào, hướng khán giả, hướng nhìn) quay về **plan −y khi rotation = 0**.
4. **Sinh layout JSON** theo schema ở §2, gửi cho trang 3D.
5. **Kiểm tra**: gọi `site.overlaps()` (cặp chồng lấn), `site.footprints()` (đối chiếu với bản vẽ) và `site.toJSON()` (lưu lại).

## 2. Schema layout JSON

```json
{
  "library": "TrungDaoOutdoorAmenities3D",
  "version": "1.0.0",
  "origin": [150, 100],
  "elevation": 0,
  "items": [
    { "uid": "pool-main", "id": "pool.olympic50", "x": 150, "y": 90, "rotation": 0,
      "length": 58, "width": 35,
      "params": { "lanes": 8 },
      "materials": { "deck": "paver.travertine" } },
    { "uid": "court-1", "id": "sport.pickleball", "x": 275, "y": 30, "rotation": 90, "params": { "courts": 2 } },
    { "uid": "sign", "id": "arrival.signage", "x": 100, "y": 8, "params": { "text": "TÊN DỰ ÁN" } }
  ]
}
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `origin` | không | Điểm mặt bằng được đặt ở gốc thế giới 3D (nên là tâm khu đất để giữ độ chính xác float) |
| `elevation` | không | Cao độ nền chung (m) |
| `items[].id` | **có** | ID module trong catalog |
| `items[].x, y` | **có** | Tâm footprint trên mặt bằng (m). Khi `"anchor": "corner"`, đây là góc trái-trước |
| `items[].z` | không | Cao độ riêng (m), ví dụ module đặt trên podium |
| `items[].rotation` | không | Độ, ngược chiều kim đồng hồ (mặc định 0) |
| `items[].length/width/height` | không | Kích thước thật (m), bị kẹp trong `min`/`max` của module (có cảnh báo trong `meta.warnings`) |
| `items[].params` | không | Tham số riêng: số làn, số sân, chữ trên biển, loài cây… (xem `catalog.json → modules[].params`) |
| `items[].materials` | không | Đổi vật liệu theo slot, giá trị là key trong `catalog.json → materials` |
| `items[].uid` | không | ID ổn định để cập nhật sau này |
| `items[].seed` | không | Hạt ngẫu nhiên (bố trí cây, đá…) |

## 3. Prompt mẫu cho ChatGPT

> Bạn có `catalog.json` của thư viện TrungDaoOutdoorAmenities3D. Từ mặt bằng đính kèm (tỉ lệ: hồ bơi 50 m = 410 px; gốc toạ độ = góc dưới-trái khu đất; x sang phải, y lên trên, đơn vị mét), hãy liệt kê mọi tiện ích ngoài trời, ghép với `id` phù hợp nhất trong catalog và trả về **chỉ** một JSON đúng schema `{origin, elevation, items:[{uid,id,x,y,rotation,length,width,params}]}`. Quy ước: `(x, y)` là tâm footprint, `rotation` tính bằng độ ngược chiều kim đồng hồ, mặt trước module (lối vào, hướng nhìn) quay về −y khi rotation = 0. Kích thước phải nằm trong `min`/`max` của catalog. Không để các footprint chồng lên nhau.

## 4. Ánh xạ gợi ý: chú thích thường gặp → module

| Chú thích trên mặt bằng | id |
|---|---|
| Hồ bơi Olympic / hồ bơi 50 m | `pool.olympic50` |
| Hồ bơi vô cực / tràn bờ | `pool.infinity` |
| Hồ bơi trẻ em | `pool.kids` |
| Đảo jacuzzi | `pool.jacuzzi-island` |
| Bãi tắm nắng trong nước / sun shelf | `pool.sunshelf` |
| Hồ sen | `water.lotus-pond` |
| Hồ thuỷ sinh / hồ cá Koi | `water.koi-pond` |
| Đài phun nước nghệ thuật / bubbler | `water.fountain-art` |
| Suối cảnh quan | `water.stream` |
| Công viên nước chủ đề Đại Dương / Hệ Mặt Trời | `waterpark.ocean` / `waterpark.solar` |
| Sân pickleball | `sport.pickleball` |
| Sân bóng rổ (nửa sân) | `sport.basketball-half` |
| Sân bóng đá mini | `sport.futsal-mini` |
| Bóng bàn | `sport.table-tennis` |
| Sân yoga | `sport.yoga` |
| Gym ngoài trời | `sport.fitness` |
| Skatepark | `sport.skatepark` |
| Sân chơi khám phá | `play.explore` |
| Chuỗi vận động liên hoàn | `play.circuit` |
| Khu trò chơi trí tuệ | `play.brain` |
| Chòi nghỉ gia đình / gazebo | `pavilion.family` |
| Nhà nghỉ chân / pavilion | `pavilion.rest` |
| Chòi ngắm cảnh | `pavilion.viewing` |
| Lounge có mái che | `lounge.covered` |
| Lounge riêng tư / cabana | `lounge.private` |
| Góc đọc sách | `work.reading` |
| Co-working ngoài trời / có mái che | `work.cowork-outdoor` / `work.cowork-covered` |
| Sân BBQ / vườn BBQ | `event.bbq-plaza` / `event.bbq-garden` |
| Quảng trường đa năng | `event.plaza` |
| Sân khấu ngoài trời | `event.stage` |
| Vườn bốn mùa, thảo mộc, thiền, gắn kết, thư giãn | `garden.four-seasons`, `garden.herb`, `garden.zen`, `garden.bonding`, `garden.relax` |
| Công viên thú cưng / góc thú cưng | `pet.park` / `pet.corner` |
| Thảm cỏ | `landscape.lawn` |
| Đường dạo bộ (tuyến cong: `params.path`) | `landscape.walkway` |
| Đường chạy xe đạp | `landscape.bike-path` |
| Bãi đỗ xe đạp | `landscape.bike-parking` |
| Cafe ngoài trời | `arrival.cafe` |
| Sảnh đón trả khách / drop-off | `arrival.dropoff` |
| Biển hiệu / bảng tên dự án | `arrival.signage` (`params.text`) |
| Cổng vào | `arrival.gate` |
| Chốt bảo vệ / kiểm soát | `arrival.guardhouse` |
| Mái che dốc hầm | `arrival.ramp-canopy` |
| Cây đơn lẻ, cụm cây, hàng rào cây, bồn hoa | `plant.tree`, `plant.grove`, `plant.hedge`, `plant.flowerbed` |

## 5. Cao độ, khoét nền, va chạm

* Hồ bơi, hồ nước và dốc hầm khai báo **vùng khoét** (`site.excavations()`). `engine.createGround()` tự đục lỗ nền cỏ ở các vùng này. Nếu bạn dùng mặt nền riêng (mesh địa hình của dự án), hãy khoét theo các đa giác đó.
* Module trên podium hoặc mái: dùng `z` (m). Mực nước và caustics tự theo cao độ.
* Collider (`site.colliders()`) là box, circle hoặc poly đơn giản, dùng cho đi bộ và tránh xuyên vật thể. `kind`: `solid` (tường, cột, thân cây), `low` (bàn, ghế, thiết bị thấp), `water`, `floor` (sàn nâng, đi lên được), `ramp`.

## 6. Chất lượng và thiết bị di động

| | high | medium | low (mobile) |
|---|---|---|---|
| Nước | phản chiếu + khúc xạ thật (RT ½) | phản chiếu bầu trời | phản chiếu bầu trời |
| Bóng đổ | 4096, PCF mềm | 2048 | 1024 |
| Đèn thật ban đêm | 8 | 6 | 3 |
| Cây | lá dày, LOD xa 70 m | — | lá giảm, LOD sớm |
| Pixel ratio | ≤ 2 | ≤ 1,5 | ≤ 1,25 |

Các tối ưu có sẵn: InstancedMesh cho cây, đá, phao làn, sách; gộp hình học tĩnh theo vật liệu (một module thường còn 10–50 draw call); LOD xa giữ mảng lớn của mô hình thật; chia ô 40 m để culling cây; texture nướng một lần và dùng chung; module nạp lười theo nhóm file; collider đơn giản hoá.

Cách đo trên máy thật: mở `index.html?site=1&q=low` trên điện thoại rồi xem FPS. Lưu ý: ảnh chụp kiểm thử trong repo được render bằng SwiftShader (CPU, không GPU), nên **không** phản ánh độ mượt thực tế.

## 7. Tích hợp vào trang 3D có sẵn (ví dụ tour nội thất)

Thư viện dùng chung `three.js r128`, `interior-lib.js` và `trungdao-luxury3d.js` với tour nội thất, nên chỉ cần nạp thêm các file outdoor rồi gọi `TDOA.init({renderer, scene, camera})` với renderer và scene sẵn có. Nếu dự án đã có hệ thống ánh sáng riêng, có thể bỏ qua và chỉ dùng `TDOA.create(id)` để lấy mesh. Khi đó nước sẽ dùng preset không cần render target.

## 8. Trình xem (showroom)

`index.html` gồm thư viện tìm kiếm theo nhóm, chỉnh L/W/H, góc xoay, tham số và vật liệu trực tiếp; đoạn mã API tương ứng; bật tắt flycam hoặc đi bộ, giờ trong ngày, ngày/đêm, hiển thị collider; nút “Sa bàn mẫu” (bố cục giả định trong `examples/layout-example.json`).

Tham số URL: `?m=<id>`, `&q=high|medium|low`, `&t=<giờ>`, `&p=<json tham số>`, `&site=1`, `&view=walk`.

## 9. File GLB (dùng ngoài trình xem, ví dụ Blender, Unreal, hoặc trang three.js khác)

* `models/<id>.glb`: 67 module ở kích thước mặc định, đã nén lượng tử hoá (KHR_mesh_quantization; GLTFLoader của three r128 đọc trực tiếp). Tổng khoảng 49 MB.
* `textures/`: texture dùng chung (khoảng 12 MB). GLB tham chiếu bằng `../textures/<hash>.jpg|png`, nên **giữ nguyên cấu trúc thư mục** khi sao chép.
* `models/index.json`: danh sách id, file, dung lượng, số mesh và số vật liệu.
* Mỗi GLB có node gốc với `extras.tdoa` (id, size, origin, front, footprint, colliders, params), sau khi tải nằm ở `userData.tdoa`.
* Nhóm `fixtures` chứa các node rỗng `light`, là vị trí đèn ban đêm (màu và cường độ trong `extras.fixture`).
* Giới hạn: nước trong GLB là vật liệu trong suốt tĩnh (không có sóng, phản chiếu hay vòi phun động). Muốn có nước động, đổi kích thước hoặc tham số, thì dùng runtime `TDOA.create()` / `site.load()`.
* Xem nhanh: `glb-viewer.html?f=models/pool.kids.glb`.
* Xuất lại: `node tools/export-glb.js` (cần `python3 -m http.server 8765` đang chạy), sau đó `node tools/optimize-glb.mjs …`.
