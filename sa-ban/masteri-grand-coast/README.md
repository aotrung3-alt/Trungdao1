# Masteri Grand Coast: bộ mô-đun 3D mặt ngoài (bản thử trên sa bàn)

Sáu mô-đun GLB lắp ghép được (4 mô-đun gốc + tầng đế cong và đỉnh tòa cong cho góc kính), dựng theo 4 phối cảnh tham chiếu. Đây là bản đầu để thử trên sa bàn web của Trung Đào Property.

> **Mã tòa:** chưa gắn mã L hoặc Z. Ảnh tham chiếu không có mặt bằng hay chú thích nào xác nhận mã tòa, nên trường `tower_code` trong mọi file để `null`.
> Mẫu không chứa logo hay nhãn hiệu (MASTERI, NEWWAY REALTY, Masterise Homes). Ảnh tham chiếu cũng không được lưu vào repo.

## File bàn giao

| Mô-đun | File | Kích thước | Tam giác | Draw call | Dung lượng |
|---|---|---|---|---|---|
| M1 Mặt đứng thẳng (3 tầng × 3 nhịp) | `glb/mgc_m1_mat_dung_thang.glb` | 21,6 × 10,8 m | 5 776 | 13 | 412 KB |
| M2 Góc kính cong 90° (3 tầng) | `glb/mgc_m2_goc_kinh_cong.glb` | R 4,5 m × 10,8 m | 2 164 | 8 | 164 KB |
| M3 Tầng đế (tầng 1) + mái sảnh + nội thất | `glb/mgc_m3_tang_de.glb` | 21,6 × 5,0 m, mái nhô 3,5 m | 1 428 | 11 | 112 KB |
| M4 Đỉnh tòa | `glb/mgc_m4_dinh_toa.glb` | 21,6 m; đỉnh 9,0 m / 5,4 m | 1 664 | 6 | 122 KB |
| M3C Tầng đế cong 90° + nội thất | `glb/mgc_m3c_tang_de_cong.glb` | R 4,5 m (kính R 3,9 m) × 5,0 m | 1 916 | 8 | 144 KB |
| M4C Đỉnh tòa cong 90° | `glb/mgc_m4c_dinh_toa_cong.glb` | R 4,5 m; đỉnh khung +5,4 m | 1 680 | 6 | 128 KB |

Nguyên khối thử nghiệm (M3+M3C+M3, 4 lớp M1+M2+M1, M4+M4C+M4) có khoảng 64 400 tam giác.

* Số tam giác và draw call lấy từ Khronos glTF‑Validator (`node tools/validate.mjs`). Cả 6 file: **0 lỗi, 0 cảnh báo**.
* `glb/manifest.json` chứa toàn bộ tham số, điểm nối, kích thước và số liệu trên, ở dạng máy đọc được.

## Quy ước chung

* Đơn vị **mét**, trục **+Y hướng lên**. Mặt đứng nhìn về **+Z**, phía trong nhà là **−Z** (khớp quy ước glTF).
* **Gốc (0,0,0) của mỗi mô-đun** nằm ở mép dưới bên trái của mặt đứng, trên mặt phẳng chuẩn, tức mặt ngoài tường (z = 0). Đứng trước mặt đứng nhìn vào thì gốc ở bên trái.
* Mép dưới mỗi tầng có gờ ngang cao 0,30 m. Mỗi mô-đun chỉ mang gờ ở đáy của nó; gờ trên cùng do mô-đun đặt phía trên cung cấp.
* Chiều cao tầng lấy theo sa bàn: **3,6 m** cho tầng điển hình, **5,0 m** cho tầng 1.
* Lam champagne + LED trên trục nhịp: mỗi mô-đun **chỉ sở hữu lam ở mép trái (x = 0)**. Lam ở mép phải nằm trong nút tùy chọn `*_CAP_RIGHT`. Khi có mô-đun khác nối vào bên phải thì ẩn nút này để không bị trùng lam.

## Điểm nối

Mỗi điểm nối là một nút rỗng trong GLB (đặt tên `JOIN_*`, có `extras`). Sa bàn đọc trực tiếp bằng `getObjectByName`.

| Mô-đun | Nút | Vị trí (m) | Quay Y | Nối với |
|---|---|---|---|---|
| M1 | `JOIN_BOTTOM` | (0, 0, 0) | 0° | `M3.JOIN_TOP` hoặc `M1.JOIN_TOP` |
| M1 | `JOIN_TOP` | (0, 10,8, 0) | 0° | `M1.JOIN_BOTTOM` hoặc `M4.JOIN_BOTTOM` |
| M1 | `JOIN_RIGHT` | (21,6, 0, 0) | 0° | `M1.JOIN_BOTTOM` (cùng hướng) hoặc `M2.JOIN_START` |
| M2 | `JOIN_START` | (0, 0, 0) | 0° | `M1.JOIN_RIGHT` (ẩn `M1_CAP_RIGHT`) |
| M2 | `JOIN_END` | (4,5, 0, −4,5) | **+90°** | `M1.JOIN_BOTTOM`: M1 tiếp theo chạy theo −Z, mặt đứng nhìn về +X |
| M2 | `JOIN_TOP` / `JOIN_BOTTOM` | (0, 10,8, 0) / (0, 0, 0) | 0° | M2 chồng lên M2 |
| M2 | `ARC_CENTER` | (0, 0, −4,5) | — | tâm cung, bán kính 4,5 m |
| M3 | `JOIN_TOP` | (0, 5,0, 0) | 0° | `M1.JOIN_BOTTOM` |
| M3 | `JOIN_RIGHT` | (21,6, 0, 0) | 0° | `M3.JOIN_BOTTOM` (ẩn `M3_CAP_RIGHT`) |
| M4 | `JOIN_BOTTOM` | (0, 0, 0) | 0° | `M1.JOIN_TOP` |
| M4 | `JOIN_RIGHT` | (21,6, 0, 0) | 0° | `M4C.JOIN_START` |
| M3C | `JOIN_START` | (0, 0, 0) | 0° | `M3.JOIN_RIGHT` (ẩn `M3_CAP_RIGHT`) |
| M3C | `JOIN_END` | (4,5, 0, −4,5) | **+90°** | `M3.JOIN_BOTTOM` |
| M3C | `JOIN_TOP` | (0, 5,0, 0) | 0° | `M2.JOIN_BOTTOM` |
| M4C | `JOIN_START` | (0, 0, 0) | 0° | `M4.JOIN_RIGHT` |
| M4C | `JOIN_BOTTOM` | (0, 0, 0) | 0° | `M2.JOIN_TOP` |
| M4C | `JOIN_END` | (4,5, 0, −4,5) | **+90°** | `M4.JOIN_BOTTOM` |

Ví dụ lắp một mặt (các ảnh `lap_*.jpg` dựng đúng theo cách này):

```
y = 0     M3 (tầng 1)
y = 5,0   M1 × n (mỗi khối 3 tầng = 10,8 m)
y = 5,0 + 10,8·n   M4
Góc cong (mọi lớp): [thẳng] tại (0,y,0) → [cong] tại (21,6, y, 0) → [thẳng] tại (26,1, y, −4,5), xoay +90°
  lớp tầng đế:   M3 → M3C → M3   (ẩn M3_CAP_RIGHT của khối đầu)
  lớp điển hình: M1 → M2  → M1   (ẩn M1_CAP_RIGHT của khối đầu)
  lớp đỉnh:      M4 → M4C → M4
```

## Vật liệu (cùng tên và thông số ở mọi file)

| Tên vật liệu | Dùng cho | Thông số PBR |
|---|---|---|
| `MGC_Glass_Clear` | kính cửa sổ, cửa lô gia, kính cong | **kính trong, không low-e, không phản quang**: #30383A (lòng phòng tối nhìn qua kính), metal 0, rough 0,02, đục; chỉ phản xạ Fresnel (~4% khi nhìn thẳng, tăng ở góc nghiêng) |
| `MGC_Glass_WindowLit_A` / `_B` / `_C` | khoảng 1/2 số ô kính căn hộ (chia đều 3 nhóm) và kính sân thượng | giống `MGC_Glass_Clear`; emissive #FFB877, đêm 0,5 / ngày 0 |
| `MGC_Glass_Storefront` | kính shop và cửa sảnh tầng đế (thẳng và cong) | kính trong #DDE6E2, metal 0, trong suốt (blend), opacity 0,2 |
| `MGC_Interior_Warm` | sàn, tường hậu, vách, trần nội thất tầng đế | #D8C9B2; tự phát sáng nhẹ, đêm 0,45 / ngày 0,08 |
| `MGC_Interior_Light` | dải đèn trần shop, đèn ốp trần lô gia | emissive #FFE2B8, đêm 2,2 / ngày 0,35 |
| `MGC_Alu_Graphite` | khung, đố, tay vịn, máng đế lan can, thân mái sảnh | #33363A, metal 0,6, rough 0,4 |
| `MGC_Wall_WarmGrey_Dark` | mảng tường tối, tường lô gia, mái | #57514B, rough 0,82 |
| `MGC_Wall_WarmGrey_Light` | gờ ngang, sàn và trần lô gia, trần hiên | #C8C0B3, rough 0,72 |
| `MGC_Trim_Champagne_Matte` | lam đứng, khung đỉnh, lam mái, diềm mái sảnh | #BBA383, metal 0,7, rough 0,48 |
| `MGC_Railing_Glass` | kính lan can | kính trong #CFDCD8, metal 0, trong suốt (blend), opacity 0,15, hai mặt |
| `MGC_LED_Strip` | **toàn bộ dải đèn viền** | nền #F3EAD9; emissive #FFDCAE; `KHR_materials_emissive_strength` = 3,0 |

* Các chi tiết lặp được gộp theo vật liệu: mỗi mô-đun chỉ có 1 lưới cho mỗi vật liệu, dùng chung một đối tượng vật liệu. Bản này **không dùng texture** để file nhẹ. UV đã trải theo mét (1 đơn vị UV = 1 m), nên sau này có thể gắn texture lặp dùng chung mà không phải trải lại UV.
* Toàn bộ kính là **kính trong, không low-e**. Vật liệu `MGC_Glass_BlueGrey` của bản trước đã đổi tên thành `MGC_Glass_Clear`; nếu sa bàn có tham chiếu theo tên cũ thì cần sửa lại.
* Phản xạ ở góc nghiêng lấy từ `scene.environment` của sa bàn, nên cần có envMap (PMREM bầu trời).

### Chế độ ngày / đêm

Mọi vật liệu phát sáng đều có `extras.emissive_day` và `extras.emissive_night`, gồm LED, ô kính sáng đèn, đèn và lòng nội thất. Sa bàn chỉ cần một vòng lặp. File GLB lưu sẵn giá trị đêm.

LED nằm trong **rãnh khoét** và đèn ốp trần cũng được khoét rãnh dưới bản sàn, nên không có mặt nào nằm ngay sau dải đèn và không bị nhấp nháy khi nhìn xa.

Để các khối xếp chồng không lặp cùng một mẫu cửa sáng, mỗi khối nên nhân bản 3 vật liệu `MGC_Glass_WindowLit_A/B/C` và tắt ngẫu nhiên 0–1 nhóm. Trình xem `viewer/index.html` làm đúng như vậy.

```js
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function prepareInstance(root) {             // gọi cho mỗi bản clone của mô-đun
  const off = rnd() < 0.75 ? 'ABC'[Math.floor(rnd() * 3)] : null, cache = {};
  root.traverse(o => {
    const g = o.isMesh && o.material.userData.window_light_group;
    if (!g) return;
    cache[g] ??= o.material.clone();
    cache[g].userData = { ...o.material.userData, instance_on: g !== off };
    o.material = cache[g];
  });
}
function setNight(tower, on) {
  tower.traverse(o => {
    const u = o.isMesh && o.material.userData;
    if (u && 'emissive_night' in u) o.material.emissiveIntensity = on && u.instance_on !== false ? u.emissive_night : u.emissive_day;
  });
}
// Đêm: bật UnrealBloomPass (strength ~0.45, threshold ~0.9). Ngày: nên có AO màn hình (GTAOPass/N8AO) để khe lô gia và ô cửa có chiều sâu.
```

### Nút tuỳ chọn

| Nút | Nội dung | Khi nào ẩn |
|---|---|---|
| `M1_CAP_RIGHT`, `M3_CAP_RIGHT` | lam (và cột) ở mép phải | khi có mô-đun khác nối vào bên phải |
| `M3_INTERIOR` | nội thất shop/sảnh sâu 6 m sau kính tầng đế | khi khối lõi sa bàn chiếm chỗ đó (lõi phải lùi sau z = −6,2 m ở tầng 1) |
| `M3C_INTERIOR` | trần nội thất có 2 vòng đèn sau kính cong | ẩn cùng `M3_INTERIOR` |

## Mức chi tiết

* **Gần (đứng ở lô gia):**
  * cửa trượt 4 cánh, mỗi cánh có khung riêng, chạy trên 2 ray lệch nhau, cánh kề chồng 4 cm;
  * lan can gồm 3 tấm kính có khe, tay vịn nhôm và máng đế;
  * đèn ốp trần lô gia;
  * cửa sổ lùi 8 cm vào ô tường (thấy má tường), có bậu nhôm nhô ra và đố chữ thập;
  * trần và sàn lô gia sáng, tường hai bên tối.

  Xem `m1_can_logia_*.jpg`.
* **Tầng đế:** kính shop trong suốt, phía sau có nội thất (sàn, tường hậu, vách chia theo nhịp, trần có 3 dải đèn mỗi nhịp). Ban đêm shop sáng như phối cảnh (`lap_toa_goc_chan_dem.jpg`).
* **Xa:** gờ ngang sáng màu tạo nhịp tầng; lam champagne 0,24 m tạo nhịp căn; góc cong được chia hình khối thành 24 phân đoạn; khung đỉnh champagne 0,6 m giữ dáng mái lệch cao độ (xem `lap_goc_cong_xa.jpg`).
* Dải LED đặt rộng **0,12 m**, lớn hơn kích thước thực (khoảng 5–7 cm). Thử nghiệm cho thấy dải 7 cm bị đứt nét ở khoảng cách khoảng 100 m vì mảnh hơn 1 pixel.

## Kích thước: số liệu cho trước và số ước lượng

Số liệu do sa bàn cho trước: tầng điển hình 3,6 m, tầng 1 5,0 m. **Mọi kích thước khác đều ước lượng từ phối cảnh** (không có mặt bằng hay mặt đứng kỹ thuật) và cần đối chiếu khi có hồ sơ:

| Hạng mục | Giá trị ước lượng |
|---|---|
| Nhịp căn (giữa 2 lam) | 7,2 m |
| Cửa sổ phòng ngủ | x 0,6–2,4 m trong nhịp; bệ 0,8 m, đầu cửa 3,15 m (tính từ đáy tầng) |
| Lô gia | x 2,9–6,6 m trong nhịp; sâu 1,5 m; lan can cao 1,1 m; cửa cao 2,6 m |
| Gờ ngang | cao 0,30 m, nhô 0,08 m |
| Lam champagne | rộng 0,24 m, nhô 0,35 m |
| Góc kính cong | R = 4,5 m (mặt kính), cung 90°, 6 tấm/tầng; dải kính tối dưới bệ 0,6 m |
| Tầng đế | cột 0,8 × 0,8 m tại trục nhịp; kính lùi 0,6 m; đố ngang ở 3,2 m; dầm đầu 4,2–5,0 m |
| Mái sảnh | đặt ở nhịp giữa, x 7,6–14,0 m; cao 4,0–4,35 m; nhô 3,5 m; 2 thanh treo xiên |
| Đỉnh tòa | đoạn cao gồm 2 nhịp trái, đỉnh khung +9,0 m; đoạn thấp gồm 1 nhịp phải, đỉnh +5,4 m; khung 0,6 × 0,6 m; lam 0,10 × 0,35 m, bước 0,4 m; tầng kính sân thượng 3,3 m; dải mái sâu 4,0 m |
| Vị trí sảnh và chia đoạn mái theo nhịp | ước lượng theo bố cục ảnh, chưa xác định từ mặt bằng |

Mọi tham số nằm trong `P` ở đầu `tools/build-modules.mjs`, mỗi tham số có cờ `src: 'given' | 'est' | 'model'`. Có hồ sơ thì sửa số và chạy lại là ra GLB mới.

## Giới hạn của bản thử

* Các mô-đun là **vỏ mặt đứng**: phía sau để hở và cần khối tòa của sa bàn che. Riêng M4 đã đóng mái và tường sau để nhìn từ trên xuống không bị thủng.
* M3C, M2 và M4C dùng chung tâm cung, bán kính 4,5 m và điểm nối, nên góc cong chạy liền từ chân lên đỉnh (`lap_toa_goc_*.jpg`).
* M3C: kính cong lùi 0,6 m sau mặt cột như M3, chia 6 tấm, có đố ngang ở 3,2 m; dầm đầu, trần hiên và diềm champagne chạy theo cung. Chỉ có một cột ở đầu cung; cột ở cuối cung là cột trái của khối M3 kế tiếp. Không đặt cột giữa cung (ước lượng, ảnh không cho thấy rõ).
* M4C: dầm khung champagne cong nối liền dầm đoạn thấp B của M4 (cao độ +5,4 m) và chạm trụ trái của đoạn cao A ở khối M4 kế tiếp, tạo bậc mái lệch ngay sau góc. Lam đứng xếp theo cung (17 lam, bước ~0,4 m), có 2 dải LED trong rãnh trên dầm. Cao độ +5,4 m là **ước lượng** (tham số `CROWN_C`). Nếu hồ sơ cho thấy góc cong lên cao như đoạn A thì đổi thành 9,0 và chạy lại.
* M1 có chu kỳ 3 tầng vì dải LED ngang xếp so le. Với số tầng không chia hết cho 3, đổi `NF` rồi sinh thêm biến thể.
* Chưa có LOD riêng. Chưa dùng texture (vân tấm ốp, vân đá) và chưa có cây, cảnh quan; ảnh kiểm tra chỉ có nền cỏ và sân lát đơn giản.
* Ô cửa sáng đèn là kính tự phát sáng, chưa có rèm hay đồ đạc phía sau. Nhìn rất gần vào ban đêm sẽ thấy phẳng.

## Kiểm tra kỹ thuật (`node tools/audit.mjs`)

Bộ kiểm tra đọc lại chính các file GLB đã xuất, không dùng dữ liệu nội bộ của bộ sinh:

1. Tìm tam giác suy biến.
2. Tìm các cặp mặt trùng hoặc gần trùng (cách nhau < 4 mm) cùng hướng và chồng lên nhau, nguyên nhân gây nhấp nháy (z‑fighting). Với mỗi cặp khác vật liệu, bắn 48 tia từ vùng chồng để xem mặt đó có thực sự lộ ra ngoài không. Cặp cùng vật liệu không gây nhấp nháy nên chỉ được đếm.
3. Kiểm tra vật liệu cùng tên có cùng thông số ở mọi file.
4. Lắp nguyên khối có góc cong, đặt thêm khối lõi giả lập và mặt đất, rồi kiểm tra mặt trùng tại các mối nối.
5. Kiểm tra cao độ mặt sàn ở mặt thẳng và mặt cong trùng khít nhau.

Kết quả hiện tại: **không phát hiện lỗi**. Các lỗi đã tìm thấy và đã sửa trong lần kiểm tra này:

* kính cánh cửa trượt lô gia trùng mặt với đố nhôm: lộ đúng ở góc nhìn gần;
* mặt lưng và hai đầu khối đỉnh có tường trùng với gờ và trụ champagne, khoảng 13 m²;
* đáy trụ khung đỉnh trùng đáy gờ mái;
* mặt lưng lam đứng và cột tầng đế bị để trống, lộ ra ở đầu tòa;
* đố kính sân thượng thò 1,5 cm ra ngoài trụ khung ở đầu tòa.

## Dựng lại, kiểm tra, xem thử

```bash
cd sa-ban/masteri-grand-coast
npm install
node tools/build-modules.mjs   # sinh glb/*.glb + glb/manifest.json
node tools/validate.mjs        # Khronos glTF-Validator
node tools/audit.mjs           # kiểm tra mặt trùng / mối nối / cao độ
node tools/render.mjs 2        # chụp renders/*.jpg (cần Playwright + Chromium)
# Xem tay: chạy một static server ở thư mục này rồi mở /viewer/index.html (có nút đổi mô-đun và ngày/đêm)
```

## Ảnh kiểm tra (`renders/`)

| Ảnh | Nội dung |
|---|---|
| `m1_chinh_dien`, `m1_goc_cheo`, `m1_goc_cheo_dem` | M1 chính diện, góc chéo ngày và đêm |
| `m1_can_logia_trong`, `m1_can_logia_ngoai` | cận lô gia, nhìn từ trong (mắt 1,6 m) và từ ngoài |
| `m2_chinh_dien`, `m2_goc_cheo` | M2 nhìn theo phân giác 45° và góc chéo |
| `m3_chinh_dien`, `m3_goc_cheo` | M3 |
| `m4_chinh_dien`, `m4_goc_cheo` | M4 |
| `lap_dung_ngay`, `lap_dung_dem` | lắp thử M3 + 4×M1 + M4 |
| `lap_goc_cong`, `lap_goc_cong_xa` | lắp thử M1 → M2 → M1 (3 lớp), nhìn gần và nhìn xa |
| `m3c_chinh_dien`, `m3c_goc_cheo` | M3C |
| `m4c_goc_cheo`, `m4c_goc_cheo_dem` | M4C ngày và đêm |
| `lap_toa_goc_ngay`, `lap_toa_goc_dem` | lắp nguyên khối có góc cong từ chân lên đỉnh |
| `lap_toa_goc_chan`, `lap_toa_goc_chan_dem`, `lap_toa_goc_dinh` | cận chân tòa (M3 → M3C → M3) ngày và đêm, đỉnh tòa (M4 → M4C → M4) |

Ảnh được dựng trong `viewer/index.html` với bầu trời nắng chiều, AO màn hình (GTAO), bóng đổ mềm và bloom ban đêm. Trên sa bàn, kết quả sẽ phụ thuộc vào ánh sáng và envMap của sa bàn.
