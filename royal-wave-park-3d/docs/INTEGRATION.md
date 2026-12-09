# RoyalWavePark3D – Hướng dẫn tích hợp

Module 3D độc lập cho ngoại khu **Royal Wave Park (VinWonders Wave Park / Wonder Wave Park)** – Vinhomes Ocean Park 2,
dùng trong sa bàn ảo Masteri Grand Coast (Trung Đào Property). Module **không** chứa chung cư Masteri Grand Coast;
việc định vị và ghép vào sa bàn tổng thể do bên tích hợp thực hiện.

- Engine: three.js r170 (peer dependency, `three@^0.170`)
- Đơn vị: **mét** · Trục **Y hướng lên**
- Hệ toạ độ park-local: gốc tại tâm đế công viên trên bản đồ chính thức; **+X = sang phải bản đồ**, **+Z = xuống bản đồ**.
  Hướng Bắc **chưa có dữ liệu** → không giả định; phải đặt bằng `setGeoReference()` hoặc `calibrateFromControlPoints()`.

---

## 1. Cấu trúc thư mục

| Đường dẫn | Nội dung |
|---|---|
| `dist/RoyalWavePark3D_preview.html` | **HTML xem thử độc lập** – 1 file, mở trực tiếp (file://), không cần mạng/server |
| `dist/royal-wave-park-3d.esm.js` | Bundle ESM của module (three là external) |
| `src/` | Mã nguồn JavaScript (ES module) |
| `src/RoyalWavePark3D.js` | Lớp chính + API |
| `src/geo.js` | Định vị GIS (WGS84 ↔ local), hiệu chỉnh điểm khống chế |
| `src/CameraRig.js` | Camera flycam + camera ngang tầm mắt |
| `src/environment.js` | Bầu trời, mặt trời/trăng, preset ngày/hoàng hôn/đêm, env-map phản xạ |
| `src/builders/*` | Bộ dựng: trường khoảng cách, địa hình, nước, núi/thác/cột, cầu, cây, công trình |
| `data/catalog.json` | **Catalog**: đường bao, toạ độ, metadata từng tiện ích, báo cáo tỷ lệ, geoReference |
| `data/catalog.park-priority.json` | Phương án thay thế: ranh giới = 18 ha (Laguna chỉ còn 4,91 ha) – để so sánh |
| `data/catalog.schema.json` | JSON Schema của catalog |
| `preview/calibration.js` | Bảng hiệu chỉnh theo ảnh vệ tinh (ảnh nền, kéo đỉnh đường bao, dời công trình, điểm khống chế, xuất/nhập JSON) |
| `models/RoyalWavePark3D_far.glb` | GLB lớp xa (đường bao hồ, bể, núi, thác, cầu, công trình nổi bật, cây) |
| `models/RoyalWavePark3D_detail.glb` | GLB lớp chi tiết (kiosk, chòi, sân chơi, kayak, ô dù, ghế, chòi cứu hộ) |
| `textures/` | Texture PBR dùng chung (thủ tục, tileable): đá albedo/normal/roughness, mái lá, cát, nước, gạch, gỗ, tấm mosaic cầu |
| `tools/` | Pipeline: dò bản đồ → catalog, sinh texture, đóng gói, xuất GLB |
| `reference/` | Tài liệu tham chiếu gốc (bản đồ chính thức, ảnh flycam, ảnh thực tế) |
| `docs/FEATURES.md` | Bảng tiện ích + trạng thái dữ liệu (sinh tự động) |
| `docs/screenshots/` | Ảnh chụp bản xem thử |
| `tests/geo.test.mjs` | Kiểm thử GIS / ma trận đặt |
| `tests/smoke.mjs` | Kiểm thử khói toàn module trong Chromium headless |

## 2. Độ tin cậy dữ liệu – ĐỌC TRƯỚC KHI DÙNG

Mỗi tiện ích trong `catalog.features[]` có `status[]`, mỗi kích thước có dạng `{ value, status }`:

| Trạng thái | Ý nghĩa |
|---|---|
| `spec` | Theo thông số kiểm soát được cung cấp (18 ha, Laguna 9,3 ha, 6 bể 5,4 ha, núi 30 m, thác 15 m, Sandy Park ~1 ha) |
| `map-derived` | Vị trí/hình dạng dò từ **bản đồ chính thức** (tranh minh hoạ phối cảnh, đã nắn bằng homography 4 góc) |
| `photo-ref` | Kiểu dáng, màu sắc theo ảnh flycam/ảnh thực tế |
| `simulated` | **MÔ PHỎNG** – không có số liệu; phải hiệu chỉnh khi có bản vẽ/ảnh vệ tinh |
| `unconfirmed` | Có trong tài liệu nhưng vị trí hoặc tên gán chưa xác nhận |

### 2.1 Mâu thuẫn thông số cần chủ đầu tư xác nhận

Bản đồ chính thức cho tỷ lệ diện tích Laguna/đế ≈ 27 %, trong khi thông số là 9,3/18 ≈ 52 %. Tỷ lệ diện tích **không đổi**
dưới mọi phép co giãn, nên không thể đồng thời khớp cả 18 ha và 9,3 ha với hình dạng theo bản đồ.

Lựa chọn hiện tại (ưu tiên đường bao hồ – yêu cầu khi nhìn từ căn hộ):
- Tỷ lệ chung lấy theo **Laguna = 9,3 ha** → đế công viên theo bản đồ ra **≈ 34 ha** (≠ 18 ha).
- 6 bể sóng phóng 1,25 lần so với bản đồ để **tổng = 5,4 ha** (bản đồ vẽ bể nhỏ hơn thực tế).
- Sandy Park co giãn về **1,0 ha**; **vị trí chưa xác nhận** (bản đồ không ghi tên) → đặt ở thuỳ trái đảo.
- Tỷ lệ dài/rộng của đế sau nắn phối cảnh = 2,9 (**giả định**, `tools/build-layout.mjs → MAP_ASPECT`).

Phương án thay thế **ưu tiên ranh giới 18 ha** có sẵn: `data/catalog.park-priority.json` (Laguna 4,91 ha, bể giữ kích thước bản đồ 1,9 ha để không chồng lên núi). Trong bản xem thử chọn ở hộp "Ưu tiên…" trên thanh công cụ, hoặc `?catalog=park-priority`. Sinh lại: `node tools/build-layout.mjs --strategy=park`. Khi có ảnh vệ tinh/CAD, thay toàn bộ đường bao (mục 6).

### 2.2 Những gì KHÔNG tự suy diễn
- Toạ độ GIS, hướng Bắc, cao độ: `geoReference.status = "NOT_SET"`; mọi hàm GIS ném lỗi cho tới khi được đặt.
- Tên 3 cầu: tài liệu có **Waverly, Coastal, Atlantis** nhưng không chỉ rõ cầu nào → ID theo vị trí
  (`BR_NORTHWEST`, `BR_SOUTH`, `BR_EAST`), `nameAssignment: UNCONFIRMED`. Gán: `park.setFeatureMeta('BR_EAST', { name: 'Cầu Atlantis' })`.
- Kiểu dáng cầu gán theo ảnh: `BR_SOUTH` = vòm ống mosaic (ảnh cầu vòm); `BR_NORTHWEST` = cột màu + vòng (ảnh hoàng hôn);
  `BR_EAST` = vòng + quảng trường xoắn ốc (ảnh flycam). Việc ghép ảnh ↔ cầu là suy luận từ hình dạng, cần xác nhận.
- Bãi đỗ xe: bản đồ chỉ có ký hiệu **P** → mặt bằng 40 × 18 m mô phỏng, không dựng xe.
- Chòi cứu hộ, ô dù, ghế nằm, đường đi bộ: bản đồ không thể hiện vị trí từng cái → phân bố mô phỏng theo mật độ.

## 3. Tích hợp nhanh

### 3.1 ES module + import map
```html
<script type="importmap">
{ "imports": { "three": "https://unpkg.com/three@0.170.0/build/three.module.js",
               "three/addons/": "https://unpkg.com/three@0.170.0/examples/jsm/" } }
</script>
<script type="module">
import * as THREE from 'three';
import { RoyalWavePark3D } from './royal-wave-park-3d/dist/royal-wave-park-3d.esm.js';

const catalog = await (await fetch('./royal-wave-park-3d/data/catalog.json')).json();
const park = new RoyalWavePark3D({
  catalog,
  textureBaseUrl: './royal-wave-park-3d/textures/',
  viewMode: 'auto',          // 'apartment' | 'visit' | 'auto'
  detailLoadDistance: 450,   // m – auto: tải lớp chi tiết khi camera cách ranh giới < 450 m
});
await park.init();
sandbox.scene.add(park.root);

// Định vị (khi đã có dữ liệu – xem mục 5)
// park.setGeoReference({ originLat, originLon, originAltM, rotationDeg });
// park.root.matrixAutoUpdate = false;
// park.root.matrix.copy(park.getPlacementMatrix({ sceneOriginLon, sceneOriginLat, sceneOriginAltM }));

renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  park.update(dt, camera, renderer, scene);   // renderer/scene chỉ cần nếu bật phản xạ phẳng
  renderer.render(scene, camera);
});
</script>
```
Dùng bundler (Vite/webpack): `import { RoyalWavePark3D } from 'royal-wave-park-3d/src/RoyalWavePark3D.js'`, cài `three@^0.170`.

### 3.2 Chỉ dùng GLB (engine khác)
Nạp `models/RoyalWavePark3D_far.glb` (và `_detail.glb` khi tham quan). GLB dùng `EXT_mesh_gpu_instancing` cho cây/ô dù/tảng đá.
Nước trong GLB là vật liệu PBR tĩnh (shader sóng/thác chỉ có khi dùng module JS). Node gốc của mỗi tiện ích có `extras.featureId` → tra metadata trong `catalog.features`.

## 4. API chính

| Thành phần | Mô tả |
|---|---|
| `new RoyalWavePark3D(opts)` | `catalog` (bắt buộc), `textureBaseUrl`, `textureUrls`, `quality: 'high'|'low'`, `viewMode`, `detailLoadDistance`, `showSurround`, `detailGlbUrl` |
| `await park.init()` | Dựng lớp xa. Sự kiện `ready` |
| `park.root` | `THREE.Group` gốc (con: `LOD_far`, `LOD_detail_lazy`) |
| `park.update(dt, camera, renderer?, scene?)` | Hoạt hoạ sóng/thác/trò chơi, LOD cây, tải lười chi tiết, phản xạ |
| `park.setViewMode(m)` | `apartment` (chỉ lớp xa) · `visit` (tải chi tiết) · `auto` |
| `park.loadDetail()` / `unloadDetail()` | Tải / giải phóng lớp chi tiết. Sự kiện `detail-loading`, `detail-loaded` |
| `park.setTimeOfDay('day'|'sunset'|'night')` | Vật liệu phát sáng, nước, cầu, cột (ánh sáng do sa bàn) |
| `park.enablePlanarReflection(on, {resolution, strength})` | Phản xạ phẳng thời gian thực mặt Laguna |
| `park.getFeature(id)` / `listFeatures(filter)` | Metadata tiện ích |
| `park.getObject(id)` | Object3D của tiện ích |
| `park.pick(raycaster)` | Raycast → `{ feature, point, object }` |
| `park.getHeightAt(x, z)` / `getHeightAtWorld(v)` | Cao độ mặt đất/sàn cầu/núi (camera đi bộ, đặt nhãn) |
| `park.getFeatureCenter(id)` | Tâm tiện ích (park-local) |
| `park.setGeoReference(cfg)` | Đặt gốc WGS84, cao độ, góc xoay so với Bắc |
| `park.calibrateFromControlPoints(pairs, {allowScale})` | Khớp từ ≥ 2 điểm khống chế; trả `rmsM`, `residualsM` |
| `park.localToLonLat(x,z,y)` / `lonLatToLocal(lon,lat,alt)` | Chuyển đổi toạ độ |
| `park.getPlacementMatrix({sceneOriginLon, sceneOriginLat, sceneOriginAltM})` | Ma trận đặt module vào hệ sa bàn ENU (X Đông, Y lên, Z Nam) |
| `park.toGeoJSON()` | Xuất GeoJSON WGS84 (đường bao, bể, điểm tiện ích, trục cầu) |
| `park.setFeatureTransform(id, {dx,dz,dy,rotY,scale})` | Hiệu chỉnh vị trí từng công trình |
| `park.setFeatureMeta(id, patch)` | Sửa metadata (vd. gán tên cầu) |
| `await park.setLayoutPolygon(key, polygon)` | Thay đường bao: `parkBoundary`, `lagoonOuter`, `island`, `mountain`, `sandyPark`, `pool:P01`…`pool:P06` |
| `park.exportCalibration()` / `importCalibration(obj)` | Lưu / nạp toàn bộ hiệu chỉnh |
| `await park.exportGLB({lod:'far'|'detail'|'all'})` | Xuất GLB (ArrayBuffer) |
| `CameraRig` | `new CameraRig({camera, domElement, park})`, `setMode('flycam'|'eye')`, `flyTo(pos, target)`, `update(dt)` |
| `createEnvironment({renderer, scene})` | Môi trường mẫu: `apply('day'|'sunset'|'night', park)`, `update(focus)` |

## 5. Định vị GIS

```js
// Cách 1 – đã biết gốc & góc xoay
park.setGeoReference({ originLat, originLon, originAltM, rotationDeg }); // rotationDeg: CW từ Bắc thật tới trục -Z local

// Cách 2 – điểm khống chế đo trên ảnh vệ tinh (khuyến nghị ≥ 3–4 điểm phân bố đều)
const r = park.calibrateFromControlPoints([
  { local: [x1, z1], lonLat: [lon1, lat1] },   // vd. đầu cầu BR_EAST phía bờ
  { local: [x2, z2], lonLat: [lon2, lat2] },   // vd. mép hồ góc tây
  { local: [x3, z3], lonLat: [lon3, lat3] },
], { allowScale: false });                        // true nếu kích thước tổng thể cũng cần hiệu chỉnh
console.log(r.rmsM, r.residualsM);

// Đặt vào sa bàn (hệ ENU của sa bàn: X = Đông, Y = lên, Z = Nam)
park.root.matrixAutoUpdate = false;
park.root.matrix.copy(park.getPlacementMatrix({ sceneOriginLon, sceneOriginLat, sceneOriginAltM }));
```
Phép chiếu: mặt phẳng tiếp tuyến ENU tại gốc (ellipsoid WGS84), sai số < 1 cm trong bán kính 2 km.
Nếu sa bàn dùng VN-2000/UTM, chuyển WGS84 → hệ đó ở phía sa bàn (proj4) rồi dùng `lonLatToLocal`.

## 6. Hiệu chỉnh theo ảnh vệ tinh

### 6.1 Bằng giao diện (bản xem thử → nút **Hiệu chỉnh**)

| Mục | Thao tác |
|---|---|
| 1 · Ảnh nền vệ tinh | Chọn ảnh (chụp hướng Bắc). Nếu đã có geoReference: nhập toạ độ góc trên-trái / dưới-phải → **Đặt**. Nếu chưa: chỉnh tay tâm X/Z, xoay, m/px hoặc bật "Kéo ảnh trên mặt đất". Có độ mờ, hiện trên cùng. |
| 2 · Sửa đường bao | Chọn hồ / đảo / bể 01–06 / núi / ranh giới / Sandy Park → **Sửa** → kéo chấm vàng (Alt+click xoá đỉnh, "Chia đôi cạnh" để thêm đỉnh) → **Áp dụng** (dựng lại nước, địa hình, núi, cây ~0,5 s). Hiển thị diện tích (ha) khi sửa. |
| 3 · Dời công trình | Click công trình (hoặc danh mục) → nhập dX/dZ/dY/xoay/tỷ lệ hoặc bật "Kéo trên mặt đất"; "Về gốc" để huỷ. |
| 4 · Điểm khống chế GIS | "Chọn điểm trên mô hình" → click → dán `lat, lon` → **Thêm** (≥ 2 điểm, nên 3–4) → **Tính GIS**: hiện gốc, góc xoay, tỷ lệ, RMS và sai số từng điểm. |
| 5 · Lưu | Xuất / nhập JSON hiệu chỉnh (dùng `park.importCalibration()` ở sa bàn), xuất GeoJSON. |

"Nhìn thẳng từ trên" đưa camera về góc đối chiếu ảnh vệ tinh.

### 6.2 Bằng API

1. **Định vị tổng thể** bằng điểm khống chế (mục 5). Kiểm tra `rmsM`.
2. **Đường bao hồ, đảo, bể** (quan trọng nhất khi nhìn từ căn hộ): số hoá polygon trên ảnh vệ tinh (QGIS) theo WGS84, đổi sang local:
   ```js
   const poly = coordsWGS84.map(([lon, lat]) => { const p = park.lonLatToLocal(lon, lat); return [p.x, p.z]; });
   await park.setLayoutPolygon('lagoonOuter', poly);     // tự dựng lại nước, địa hình, cây, núi
   ```
3. **Từng công trình**: `park.setFeatureTransform('SLIDE_TORNADO', { dx: 4.5, dz: -2, rotY: 0.2 })`.
4. **Lưu**: `JSON.stringify(park.exportCalibration())` → lưu file; lần sau `await park.importCalibration(obj)`.
5. Hoặc chỉnh tận gốc: sửa `tools/map-trace.mjs` (pixel trên bản đồ) / `tools/features.mjs` (metadata) → `npm run layout`.

## 7. LOD, hiệu năng, tải lười

| Lớp | Nội dung | Khi nào |
|---|---|---|
| `LOD_far` | Địa hình + đường bao hồ, 6 bể sóng, núi 30 m (THREE.LOD 1 m / 3 m), thác 15 m, cột Hoàng Gia, 3 cầu (LOD: đủ khung / chỉ sàn+cột), nhà mái lá, nhà hàng, cổng, cầu trượt, coaster, balloon tower, zipline, magic bike, cây | Luôn có – đủ cho góc nhìn từ căn hộ |
| `LOD_detail_lazy` | Kiosk, WC, y tế, quầy vé, chòi nghỉ, sân chơi nước, cụm 09, bến kayak, lều trò chơi có thưởng, ô dù, ghế nằm, chòi cứu hộ | Tải khi `visit`, hoặc `auto` và camera < `detailLoadDistance`; dựng theo lô trong `requestIdleCallback` |

- Cây: ~1.230 cây (4 biến thể dừa + 1 cọ quạt), mỗi cây phân lại vào InstancedMesh HI/LO theo khoảng cách (170 m) → 10 draw call.
- Tảng đá, ô dù, ghế, chòi cứu hộ, cột cầu, vòng cầu, kayak… đều là InstancedMesh.
- Texture dùng chung qua `TextureLibrary` (1 lần tải/ảnh, biến thể repeat dùng chung Source).
- Lớp xa ≈ 0,5 M tam giác, ~100–220 draw call tuỳ góc nhìn. `quality: 'low'` giảm lưới nước/địa hình/trường khoảng cách.

## 8. Đồ hoạ

- **Laguna**: shader mở rộng `MeshStandardMaterial` – màu xanh ngọc theo độ sâu (trường khoảng cách tới bờ), bọt vỗ bờ, 2 lớp normal map cuộn, phản xạ env-map PMREM + (tuỳ chọn) phản xạ phẳng thời gian thực.
- **Bể tạo sóng**: lưới dịch chuyển đỉnh trên GPU; mặt sóng thẳng lan từ máy tạo sóng (`waveOrigin`) về bãi thoải; sóng dâng (shoaling), vỡ bọt trắng, dải màu xanh đậm → xanh lơ → xanh lá nhạt → cát (theo ảnh flycam).
- **Thác**: màn nước cuộn liên tục (shader), bọt + hơi nước chân thác bằng hạt hoạt hoạ hoàn toàn trên GPU.
- **Núi**: heightfield nhiễu ridged + Perlin, chuẩn hoá đỉnh đúng 30 m **so với nền tại chân núi** (mặt bằng cột Hoàng Gia ở cao độ này; cột cao thêm ~12 m – mô phỏng, chưa rõ thông số 30 m có gồm cột hay không), vách thác 15 m, khoét bể; texture PBR đá (albedo, normal, roughness) + màu đỉnh theo độ cao/khe nứt; tảng đá instanced.
- **Cây dừa**: thân cong có đốt, tán 10–13 tàu lá có lá chét, trái dừa; 4 biến thể + cọ quạt.
- **Mái lá**: texture lá lợp nhiều lớp + normal map (mái vòm lathe, mái hông).
- **Cầu**: sàn + dải ốp màu sóng, lan can kính + tay vịn, trụ; vòng nghiêng có nan màu, cột đỏ/xanh/vàng, thanh giằng xanh; vòm ống tấm mosaic kính màu; quảng trường xoắn ốc.
- **Ngày / hoàng hôn / đêm**: bầu trời vật lý (Sky), env-map tái tạo mỗi preset; đêm: kính & vòm sáng ấm, bể sóng phát sáng, khung cầu phát sáng, sao.

## 9. Pipeline tái tạo

```bash
npm install                 # three, esbuild
npm run layout              # tools/map-trace.mjs → data/catalog.json (+ báo cáo tỷ lệ)
npm run textures            # python3 + numpy + Pillow → textures/
npm run build               # dist/RoyalWavePark3D_preview.html + dist/royal-wave-park-3d.esm.js
npm run serve &             # http-server :8080
npm run glb                 # models/*.glb (Chromium headless qua Playwright)
node tools/gen-feature-doc.mjs   # docs/FEATURES.md
node tests/geo.test.mjs
node tests/smoke.mjs        # cần server :8080 – dựng module, GIS, hiệu chỉnh, lớp chi tiết, GLB, camera, 2 phương án tỷ lệ
```
Xem thử khi phát triển: `npm run serve` → `http://localhost:8080/preview/index.html` (`?mode=visit|apartment|auto`, `?q=low`, `?view=pools`).

## 10. Dữ liệu cần bổ sung để nâng độ chính xác

1. Ảnh vệ tinh/orthophoto có toạ độ hoặc ≥ 3 điểm khống chế WGS84/VN-2000 → hướng Bắc, vị trí, kích thước thật.
2. Ranh giới 18 ha (CAD/PDF) và phạm vi tính (có gồm bãi xe, nhà hàng ngoài đế không).
3. Polygon hồ Laguna & 6 bể sóng (bản vẽ kỹ thuật) – thay cho đường dò bản đồ minh hoạ.
4. Bảng tên ↔ vị trí 3 cầu Waverly / Coastal / Atlantis; bề rộng sàn, tĩnh không.
5. Vị trí Sandy Park.
6. Cao độ mặt nước, cao độ nền (m) so với mốc của sa bàn.
7. Kích thước nhà hàng, cụm cột Hoàng Gia, tháp cầu trượt Tornado/Stormy Bay, coaster, balloon tower, zipline.

## 11. Hạn chế đã biết

- Hình khối công trình/trò chơi là mô phỏng kiến trúc ở mức sa bàn (không phải model kỹ thuật của nhà cung cấp).
- Bản đồ chính thức là tranh minh hoạ; hình dạng đường bao chỉ đúng tương đối cho tới khi hiệu chỉnh vệ tinh.
- GLB không chứa shader nước/thác động (giới hạn định dạng glTF).
- Tên thương hiệu chỉ xuất hiện trong metadata; module không dựng logo/biển hiệu.
