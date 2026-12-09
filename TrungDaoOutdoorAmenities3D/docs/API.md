# TrungDaoOutdoorAmenities3D — Tài liệu API (v1.0.0)

Thư viện tiện ích ngoài trời 3D tham số hoá (three.js r128). Mỗi tiện ích là một **module độc lập** có ID, kích thước, gốc toạ độ, hướng mặt trước, footprint, bounding box, collider và vật liệu. Có thể đặt theo **toạ độ mét thật** trên bất kỳ mặt bằng nào. Không có toạ độ dự án nào bị gán cứng trong thư viện.

## 1. Nạp thư viện

```html
<script src="lib/three.js"></script>
<script src="lib/BufferGeometryUtils.js"></script>
<script src="lib/interior-lib.js"></script>          <!-- thư viện vật liệu/nội thất kế thừa -->
<script src="lib/trungdao-luxury3d.js"></script>     <!-- rèm voan (lounge riêng tư) – tuỳ chọn -->
<script src="outdoor-materials.js"></script>
<script src="vegetation.js"></script>
<script src="water-engine.js"></script>
<script src="outdoor-lighting.js"></script>
<script src="outdoor-amenities.js"></script>          <!-- modules/*.js tự nạp lười khi cần -->
```

## 2. Khởi tạo

```js
const engine = TDOA.init({ renderer, scene, camera, quality: 'auto', time: 16 });
// quality: 'high' | 'medium' | 'low' | 'auto' (auto → 'low' trên điện thoại)
engine.createGround({ size: 1200, material: 'grass.lawn', y: -0.02 });  // nền cỏ, tự khoét lỗ dưới hồ bơi/hồ nước
const site = engine.createSite({ origin: [0, 0], elevation: 0 });
function loop(dt) { engine.update(dt); renderer.render(scene, camera); }
```

`engine.setTime(h)` đặt giờ trong ngày (0–24). Từ khoảng 18h trở đi đèn tự bật. `engine.lighting.nightFactor()` trả về 0..1.

## 3. Quy ước toạ độ (quan trọng)

| Khái niệm | Quy ước |
|---|---|
| Đơn vị | mét |
| Mặt bằng (plan) | `x` → phải/Đông, `y` → lên/Bắc (giống trục bản vẽ CAD) |
| Thế giới three.js | Y hướng lên; `world = (x − originX, elevation + z, −(y − originY))` |
| Gốc module | **tâm footprint**, ở cao độ mặt đất của module |
| Trục module | dài `L` theo +X cục bộ, rộng `W` theo +Z cục bộ, cao `H` theo +Y |
| Mặt trước | +Z cục bộ. Ở `rotation: 0`, mặt trước nhìn về **plan −y** (xuống dưới bản vẽ) |
| Xoay | độ, **ngược chiều kim đồng hồ** trên mặt bằng |
| Neo | `anchor: 'center'` (mặc định) hoặc `'corner'`: `(x, y)` là góc ở local `(−L/2, +W/2)` (góc trái-trước) |

Cách đặt một sân dài 28 m chạy theo hướng Bắc–Nam: dùng `rotation: 90`.

## 4. Đặt tiện ích

```js
await site.place('pool.olympic50', {
  x: 120, y: 45, z: 0, rotation: 0,          // toạ độ mặt bằng (m), độ
  length: 58, width: 35, height: 2.4,        // tuỳ chọn – mặc định theo catalog, bị kẹp trong min/max
  params: { lanes: 8 },                       // tham số riêng của module (xem catalog.json)
  materials: { deck: 'paver.travertine' },    // thay vật liệu theo "slot"
  uid: 'pool-main', seed: 3, anchor: 'center'
});
site.commit();     // đồng bộ cây (instancing), đèn, bóng đổ, khoét nền — gọi sau một loạt thay đổi
```

| Hàm | Mô tả |
|---|---|
| `site.place(id, opts)` → `Promise<item>` | nạp module (lazy) rồi đặt. `item = { uid, id, object, meta, center }` |
| `site.placeSync(id, opts)` | như trên khi module đã nạp |
| `site.load(layout)` | đặt cả danh sách `{ origin?, elevation?, items:[…] }` |
| `site.update(uid, patch)` | sửa kích thước, tham số hoặc vật liệu (dựng lại module) |
| `site.move(uid, {x, y, z, rotation})` | dời hoặc xoay, không dựng lại |
| `site.remove(uid)` / `site.clear()` | xoá |
| `site.toJSON()` | xuất layout hiện tại (để lưu hoặc gửi lại cho ChatGPT) |
| `site.list()` | `[{uid, id, x, y, rotation, size}]` |
| `site.footprints()` | đa giác footprint toạ độ mặt bằng của mỗi item |
| `site.overlaps(tol)` | danh sách cặp `uid` bị chồng lấn (SAT) |
| `site.colliders({includeWater})` | collider đơn giản hoá (box, circle, poly; `kind`: solid, low, water, floor, ramp) |
| `site.excavations()` | đa giác khoét nền (hồ bơi, hồ nước, dốc hầm) |
| `site.focus(uid)` | `{flycam:{position,target}, eye:{position,target}}` để đưa camera tới |
| `site.bounds()` | `Box3` thế giới của toàn bộ site |
| `site.toWorld(x, y, z)` / `site.toPlan(v3)` | đổi hệ toạ độ |

`item.meta` gồm: `id, name, category, size{L,W,H}, params, materials, origin, front, footprint, bbox{min,max}, colliders, excavations, warnings, drawStats, plants, fixtures`.

## 5. Tạo module rời (không cần site)

```js
await TDOA.ensure('sport.pickleball');
const { object, meta } = TDOA.create('sport.pickleball', { length: 20, width: 11, params: { courts: 2 } });
scene.add(object);   // object = Group { lod(detail | far-proxy), plants, fixtures, collision }
```

## 6. Camera flycam và đi bộ

```js
const rig = TDOA.createCameraRig(camera, renderer.domElement, { colliders: () => TDOA.worldColliders([site]) });
rig.fly(centerV3, distance, yaw, pitch);  // flycam quỹ đạo: kéo chuột xoay, cuộn hoặc pinch để zoom, chuột phải hoặc 2 ngón để pan
rig.walk(positionV3, yaw, groundY);       // đi bộ tầm mắt 1,65 m: WASD/phím mũi tên, joystick trên mobile (rig.setJoystick(x, y))
rig.lookFrom(posV3, targetV3);
// mỗi frame: rig.update(dt). Va chạm khi đi bộ dùng collider kind 'solid' và 'water'; 'low' (ghế, bàn) chặn, 'floor' và 'ramp' cho phép bước lên
```

## 7. Vật liệu (`OutdoorMaterials`)

`OM.get('họ.biến-thể')` hoặc `'#hex'`. PBR được nướng thủ tục (albedo, normal, roughness, AO), dùng chung và cache. Danh sách đầy đủ có trong `catalog.json → materials`. Các họ vật liệu:

`paver` · `brick` · `stone` · `concrete` · `deck` · `timber` · `rubber` (có `rubber.#hex`) · `court` · `turf` · `grass` · `ground` · `mosaic` · `metal` (champagne, bronze, brushedSteel, chrome, blackAlu, graphite, corten) · `powder` · `plastic` · `glass` · `fabric` · `rattan` · `render` · `roof` · `lacquer` · `leather` · `ceramic`

Ngoài ra: `OM.emissive(color, intensity)` (đèn), `OM.plain(hex)`, `OM.list()`.

## 8. Cây xanh (`Vegetation`)

Có 35 loài/biến thể với hình học thật (thân thót, cành phân nhánh, cụm lá dạng thẻ alpha có gió, bóng đổ theo lá). Gồm: muồng, đa, bằng lăng, sứ, anh đào, phượng, phong, cây trụi lá mùa đông, ô liu, thông, bách, sao đen; cau vua, dừa, cọ quạt; tre; cây bụi (hoàng dương, hoa giấy, trang, vạn niên thanh); cỏ lau, hoa, thảo mộc, dương xỉ; sen, súng, cói.

Trong module dùng `ctx.plant('tree.raintree', x, z, {scale, variant})`. Engine gom toàn bộ cây thành InstancedMesh theo ô 40 m (culling), có LOD xa/gần. Các API khác: `Vegetation.createPlant(species)` (mesh rời) và `Vegetation.hedge(L, W, H)`.

## 9. Nước (`WaterEngine`)

Preset: `pool, infinity, kids, jacuzzi, pond, lotus, koi, fountain, stream`. Ở chất lượng **high**: phản chiếu phẳng và khúc xạ (render target nửa độ phân giải), sóng 3 lớp, Fresnel, hấp thụ theo độ sâu, bọt mép, phản xạ mặt trời. Vật liệu dưới nước được vá caustics và hấp thụ. Ở **medium/low**: phản chiếu bầu trời phân tích, không render target. Ngoài ra có tia phun GPU, bong bóng jacuzzi và màn nước tràn.

## 10. Ánh sáng (`OutdoorLighting`)

Bầu trời có mây và sao, mặt trời theo giờ, Hemisphere light, sương mù. Môi trường PMREM lấy từ bầu trời. Ban đêm dùng một pool PointLight cố định (8/6/3 theo chất lượng), gán cho các đèn gần camera nhất. Mọi đèn khác vẫn sáng qua vật liệu phát sáng và vệt sáng (decal) trên nền.

## 11. Tự định nghĩa module mới

```js
TDOA.define('garden.my-garden', {
  name: 'Vườn của tôi', en: 'My garden', category: 'Vườn cảnh quan', desc: '…',
  size: { L: 12, W: 8, H: 3 }, min: { L: 6, W: 4 }, max: { L: 30, W: 20 },
  params: { trees: { type: 'int', default: 3, min: 0, max: 10 } },
  materials: { floor: 'paver.granite' },
  build(c) {   // c = { L, W, H, p, m, group, helpers, S, plant, hedge, collider, fixture, water, excavate, underwater, jets, F, rnd, seed }
    const H = c.helpers;
    H.slab(c.group, c.S.rect(c.L, c.W), 0, 0.1, c.m.floor);
    for (let i = 0; i < c.p.trees; i++) c.plant('tree.olive', -c.L / 2 + 2 + i * 3, 0);
    c.collider({ type: 'box', x: 0, z: 0, w: c.L, d: c.W, h: 0.1, kind: 'floor' });
    return { footprint: c.S.rect(c.L, c.W) };
  },
});
```

Hình học tĩnh được tự gộp theo vật liệu (mergeStatic). LOD xa được tạo tự động từ các mảng lớn của mô hình thật. Collider phải đơn giản: box, circle hoặc poly.

## 12. GLB

`models/<id>.glb` là bản xuất mỗi module ở kích thước mặc định (glTF 2.0). Texture dùng chung nằm ở `textures/` và được tham chiếu bằng URI tương đối. `extras.tdoa` của node gốc chứa size, footprint, colliders. Nước được xuất dưới dạng PBR trong suốt, vì shader nước động chỉ có trong runtime. Muốn xuất lại: chạy `node tools/export-glb.js [id…]`.
