# TrungDaoWalkthroughEngine 1.0.0

Thư viện tham quan căn hộ 3D góc nhìn người thật (First-Person Cinematic Walkthrough) cho Three.js r128+.
Không phụ thuộc dịch vụ ngoài, không build step: chỉ là các file `<script>` dùng namespace toàn cục
`window.TrungDaoWalkthroughEngine`. Mọi dữ liệu riêng của căn hộ nằm trong một file JSON cấu hình.

## 1. Cấu trúc

| File | Vai trò |
|---|---|
| `tour-events.js` | Event bus, debounce (`StableValue`), throttle. Phát lại sự kiện dưới dạng DOM `CustomEvent('trungdao-walkthrough')`. |
| `collision-engine.js` | Va chạm capsule (vòng tròn bán kính `radius` trên mặt bằng). AABB đơn giản hoá theo tầng, spatial hash 1 m, layer bật/tắt, vật cản động (cửa đóng), trượt dọc bề mặt. |
| `staircase-controller.js` | Mặt đi lại và cao độ trên cầu thang (flight + chiếu nghỉ), chặn đi vào nơi bề mặt không liền mạch (gầm cầu thang, lỗ cầu thang), đổi tầng có hysteresis. |
| `navigation-engine.js` | Nav-grid 10 cm/tầng, khoảng hở (clearance), A*, string pulling, spline Catmull-Rom centripetal có kiểm tra lại từng mẫu, profile tốc độ (cong, hẹp, cửa, cầu thang, gia/giảm tốc). |
| `cinematic-camera.js` | Rig gimbal: FOV ngang → FOV dọc theo tỷ lệ màn hình, giới hạn riêng màn hình dọc/ngang, shift lens giữ đường thẳng đứng, slerp quaternion có giới hạn tốc độ xoay, khoá roll, nhịp bước chân. |
| `camera-controller.js` | WASD / phím mũi tên, Shift đi nhanh, kéo chuột, Pointer Lock. |
| `mobile-controls.js` | Joystick ảo nổi (nửa trái), vuốt nhìn (nửa phải), đa điểm chạm, vùng chết, không cuộn trang. |
| `view-detection.js` | Nhận diện phòng (hysteresis không gian + debounce thời gian) và đối tượng/khoảng view đang nhìn (góc nhìn + line-of-sight). |
| `auto-tour.js` | Tour điện ảnh **liền mạch**: nối mọi điểm quan sát thành một lộ trình, không dừng giữa các điểm — chậm lại ở tốc độ `pass` gần mỗi điểm, hướng nhìn hoà dần từ hướng đi sang các điểm nhấn (`lookAt` / `sweep`) theo quãng đường, lùi nhẹ khi quay đầu rồi pan về hướng đi. Chỉ dừng ở cuối tour, khi `hold`/`inject` (lời thoại) hoặc tạm dừng. Tinh chỉnh mỗi điểm bằng `viewpoint.flow = {before, after, fade, pass}` (m, m/s). `TrajectoryFollower` dùng lại cho chuyển cảnh. |
| `walkthrough-engine.js` | Điều phối: chế độ đi tự do / tour / chuyển cảnh / sa bàn / toàn căn / từng tầng, preset camera, trạng thái, sự kiện, thống kê FPS, tự giảm độ phân giải (tuỳ chọn). |
| `review-bridge.js` | Cầu nối tuỳ chọn cho module review giọng nói (không chứa nội dung audio). |
| `walkthrough-config.json` | Cấu hình căn Duplex (mặt bằng, phòng, cầu thang, điểm quan sát, tour, preset, view target). |

Thứ tự nạp: `tour-events → collision-engine → staircase-controller → navigation-engine → cinematic-camera →
camera-controller → mobile-controls → view-detection → auto-tour → walkthrough-engine → review-bridge`.

## 2. Khởi tạo

```js
const cfg = await fetch('walkthrough/walkthrough-config.json').then(r => r.json());
const engine = TrungDaoWalkthroughEngine.create({
  THREE, camera, renderer, config: cfg,
  obstacles: [ { floor: 1, x1, y1, x2, y2, pad: 0.18, layer: 'full' }, ... ],   // collision mesh đơn giản hoá
  doors: [ { floor: 1, rect: [x1, y1, x2, y2], leaf: [x1, y1, x2, y2], isOpen: () => door.t > 0.5 } ], // cửa đóng = vật cản; leaf = vệt cánh cửa khi mở (không đi xuyên cánh)
  hooks: {
    onFloorChange: (floorId) => { /* cập nhật UI tầng */ },
    clipRoots: [groupBase, groupFull],     // vật thể bị cắt trần ở chế độ sa bàn
    onUserInput: (src) => {}               // người dùng tự điều khiển (tour đã tạm dừng)
  }
});
function animate() { requestAnimationFrame(animate); engine.update(clock.getDelta()); renderer.render(scene, camera); }
```

Engine sở hữu `camera.position`, `camera.quaternion`, `camera.fov/aspect` và ma trận chiếu. Không gán
`camera.fov` ở nơi khác. Khi resize chỉ cần `renderer.setSize(...)` và `engine.rig.invalidateProjection()`.

Toạ độ: engine làm việc trong toạ độ mặt bằng (mét, x phải, y lên trên bản vẽ) + cao độ z.
`planToWorld` trong config ánh xạ sang thế giới Three.js. Yaw = `camera.rotation.y` (thứ tự YXZ).

## 3. API

| Nhóm | Phương thức |
|---|---|
| Trạng thái | `getState()` · `on(event, fn)` → hàm huỷ · `off(event, fn)` · `stats` `{fps, frameMs, updateMs}` |
| Camera | `setFov(deg)` (90–120) · `setFovPreset('wide'\|'ultra'\|'super')` · `setVerticalLock(bool)` · `setFootsteps(bool)` |
| Đi tự do | `setMoveSpeed(m/s)` · `setMouseSensitivity(x)` · `setTouchSensitivity(x)` · `controller.requestPointerLock()` (gọi trong sự kiện click) |
| Di chuyển | `goTo({x, y, floor, yaw?, lookAt?, pitch?, fov?}, {transition: 'auto'\|'walk'\|'fade'})` · `goTo('viewpointId'\|'presetId')` · `placeAt(x, y, floor, yaw, pitch)` |
| Chế độ quan sát | `setViewMode('eye'\|'plan'\|'overview'\|'floor', {floor, at})` · preset: `setViewMode('balcony'\|'bedroom'\|'stair'\|'void')` |
| Tour | `startTour('all'\|'floor1'\|'floor2', index)` · `pauseTour()` · `resumeTour()` · `stopTour()` · `nextStop()` · `prevStop()` · `gotoStop(id)` · `setTourSpeed(0.4–2)` · `tour.progress()` |
| Lời thoại | `hold(token)` · `release(token)` · `slowDown(0.15–1)` · `resetSpeed()` · `lookAt('viewTargetId' \| {x, y} \| {yaw}, {pitch, dur, hold})` |
| Va chạm | `setLayerEnabled('full', bool)` (đổi chế độ Bàn giao/Full, nav tự build lại) |

`goTo` đi bộ theo đường an toàn khi quãng đường ≤ `transitions.walkMax`. Nếu không có đường an toàn, quãng đường quá dài hoặc khác tầng, engine dùng hiệu ứng cắt đen ngắn: camera không bay xuyên tường hay xuyên sàn.

### getState()

```js
{ mode, floor, floorLabel, room: {id, name, type}, position: {x, y}, world: {x, y, z},
  elevation, eyeHeight, cameraHeight, yaw, pitch, pitchDeg, heading: {x, y},
  azimuthDeg,            // phương vị trên mặt bằng, 0° = trục +Y bản vẽ, theo chiều kim đồng hồ
  compassDeg,            // chỉ có khi config.northBearingDeg được khai báo (hướng Bắc thật)
  hFov, vFov, hFovSetting, moving, speed, onStair, stairDirection: 'up'|'down'|null,
  viewTarget: {id, name, type}, atWaypoint, tour: {state, phase, scope, index, total, viewpoint, holds, speed} }
```

### Sự kiện

Mỗi payload có `type`, `time` và hầu hết có `state` (= `getState()`).

| Sự kiện | Payload thêm |
|---|---|
| `onRoomEnter` / `onRoomExit` | `room`, `previous`, `floor`, `origin` (`user`\|`tour`\|`transit`) |
| `onFloorChange` | `floor`, `previous`, `floorLabel`, `origin` |
| `onViewTargetChange` | `target`, `previous` |
| `onWaypointReached` | `index`, `total`, `viewpoint`, `inline` (dừng ở chiếu nghỉ) |
| `onCameraMove` / `onCameraStop` | `started` (lần đầu), `origin`. Lúc đang di chuyển, sự kiện được throttle 400 ms. |
| `onStairEnter` / `onStairExit` | `stair`, `direction` |
| `onTourStart` / `onTourPause` / `onTourResume` / `onTourComplete` / `onTourStop` | `scope`, `index`, `viewpoint`, `reason` |
| `onModeChange`, `onNarrationCancel`, `onReady` | |

Phòng: giữ phòng hiện tại cho đến khi ra ngoài quá `events.roomHysteresis` mét; phòng mới phải ổn định `roomDebounceMs` (tính theo thời gian của engine). View target: debounce 550 ms.
Có thể nghe sự kiện từ bất kỳ đâu: `window.addEventListener('trungdao-walkthrough', e => e.detail)`.

## 4. Tích hợp review giọng nói

```js
const review = new TrungDaoWalkthroughEngine.ReviewBridge(engine);      // trang Duplex: window.TrungDaoReview
review.on('onWaypointReached', async (e) => {
  const clip = myClips[e.viewpoint.id];                // module của bạn quyết định nội dung
  if (!clip) return;
  await review.play({ src: clip, lookAt: 'glazing' });  // camera đứng chờ đúng thời lượng file audio
});
// review.slowDown(0.5) · review.stop() / review.continue() · review.holdFor(ms) · review.skip()
```

Khi người dùng tự chuyển phòng, clip đang phát tự dừng và phát `onNarrationCancel`. Bridge không biết nội dung lời thoại, nên có thể thay module giọng nói khác mà không đụng tới engine.

## 5. Nhân bản sang căn hộ khác (Studio … Penthouse)

1. Sao chép thư mục `walkthrough/` và nạp các script theo đúng thứ tự.
2. Tạo `walkthrough-config.json` mới:
   - `planToWorld`: gốc toạ độ, lật trục Y, tỷ lệ.
   - `bounds`, `floors`: căn 1 tầng chỉ có một phần tử, `stairs: []`.
   - `rooms`: hình chữ nhật hoặc đa giác cho từng phòng; phần tử đứng trước được ưu tiên.
   - `stairs`: flights, landings, `path` từ dưới lên, `pauses` (tuỳ chọn).
   - `viewpoints` + `tours`: điểm quan sát, các shot `lookAt` / `sweep`, `fov`, `hold`.
   - `presets`, `viewTargets`: chỉ khai báo những tầm nhìn có thật. Hướng Bắc thật đặt ở `northBearingDeg`.
3. Truyền vào `obstacles`: tường, lan can, kính và đồ nội thất dạng AABB. Đặt `layer` để bật/tắt theo chế độ.
4. Truyền `doors` nếu có cửa tự động mở/đóng.
5. Trong vòng render, gọi `engine.update(dt)`. Thêm `ReviewBridge` nếu căn có review giọng nói.

Mọi giá trị di chuyển (tốc độ, gia tốc, chiều cao mắt, FOV, độ nhạy, vùng chết joystick, hysteresis) nằm trong config, không gắn cứng vào thư viện.

## 6. Thay đổi trong căn Duplex (index.html)

- Nạp 11 script `walkthrough/*.js` sau `trungdao-luxury3d.js`.
- `EYE_H` 1,62 → 1,65 m.
- `interiorDoors` lưu thêm `rect` để engine chặn khi cửa đóng.
- Bỏ AUTO_SCRIPT cũ: tuyến tham quan chuyển sang `walkthrough-config.json`.
- Section 13–14 (điều khiển, minimap click, nhảy phòng, tour, vòng render): chuyển sang engine. Vòng render vẫn là một vòng duy nhất.
- Minimap vẽ nón nhìn theo FOV ngang thực tế.
- UI:
  - Thanh tour (trước / phát-tạm dừng / sau / chọn phòng / tốc độ).
  - Nút toàn màn hình.
  - Bảng Tuỳ chỉnh gồm: FOV Wide/Ultra/Super + thanh trượt 90–120°, tốc độ đi, độ nhạy, nhịp bước, giữ thẳng đứng, khoá chuột, 8 chế độ quan sát, phạm vi tour, hiển thị FPS.
  - D-pad ẩn trên màn hình cảm ứng (thay bằng joystick).

Không thay đổi: dựng hình, vật liệu, ánh sáng, nội thất, chế độ Bàn giao/Full, minimap, dữ liệu.
