# Danh mục tiện ích – RoyalWavePark3D v1.0.0

Sinh tự động từ `data/catalog.json` (`node tools/gen-feature-doc.mjs`). Toạ độ: park-local (m), X = phải bản đồ, Z = xuống bản đồ.

Trạng thái: **spec** = thông số kiểm soát · **map-derived** = dò từ bản đồ chính thức · **photo-ref** = kiểu dáng theo ảnh · **simulated** = MÔ PHỎNG, cần hiệu chỉnh · **unconfirmed** = chưa xác nhận

| ID | Tên | Số bản đồ | Loại | Vị trí [x, z] | Kích thước | Trạng thái | LOD |
|---|---|---|---|---|---|---|---|
| `LAGOON` | Hồ Laguna |  | lagoon | — | areaM2=93000 (spec)<br>depthM=3 (simulated) | map-derived, spec-area | far |
| `ISLAND` | Đảo trung tâm |  | island | — |  | map-derived | far |
| `WAVE_POOL_01` | Bể tạo sóng 01 | 01 | wavePool | — | areaM2=30303 (simulated (tổng 6 bể = spec 5.4 ha))<br>depthM=2.2 (simulated)<br>waveHeightM=1.2 (simulated) | map-derived, simulated-size | far |
| `WAVE_POOL_02` | Bể tạo sóng 02 | 02 | wavePool | — | areaM2=6531 (simulated (tổng 6 bể = spec 5.4 ha))<br>depthM=2.2 (simulated)<br>waveHeightM=0.8 (simulated) | map-derived, simulated-size | far |
| `WAVE_POOL_03` | Bể tạo sóng 03 | 03 | wavePool | — | areaM2=5745 (simulated (tổng 6 bể = spec 5.4 ha))<br>depthM=2.2 (simulated)<br>waveHeightM=0.8 (simulated) | map-derived, simulated-size | far |
| `WAVE_POOL_04` | Bể tạo sóng 04 | 04 | wavePool | — | areaM2=4838 (simulated (tổng 6 bể = spec 5.4 ha))<br>depthM=2.2 (simulated)<br>waveHeightM=0.8 (simulated) | map-derived, simulated-size | far |
| `WAVE_POOL_05` | Bể tạo sóng 05 | 05 | wavePool | — | areaM2=2673 (simulated (tổng 6 bể = spec 5.4 ha))<br>depthM=2.2 (simulated)<br>waveHeightM=0.8 (simulated) | map-derived, simulated-size | far |
| `WAVE_POOL_06` | Bể tạo sóng 06 | 06 | wavePool | — | areaM2=3911 (simulated (tổng 6 bể = spec 5.4 ha))<br>depthM=2.2 (simulated)<br>waveHeightM=0.8 (simulated) | map-derived, simulated-size | far |
| `ROYAL_MOUNTAIN` | Núi nhân tạo Royal Mountain |  | mountain | 187.79, -47.9 | heightM=30 (spec) | map-derived, spec-height | far |
| `ROYAL_COLUMNS` | Hệ cột Hoàng Gia |  | columns | 187.79, -47.9 | columnHeightM=9 (simulated) | photo-ref, simulated | far |
| `WATERFALL` | Thác nước Royal |  | waterfall | 73.11, 0.61 | heightM=15 (spec)<br>widthM=18 (simulated) | map-derived, spec-height | far |
| `BR_NORTHWEST` | Cầu northwest (tên chưa gán) |  | bridge | polyline | deckWidthM=6 (simulated)<br>clearanceM=2.5 (simulated) | map-derived, photo-ref, unconfirmed-name, simulated-size | far |
| `BR_SOUTH` | Cầu south (tên chưa gán) |  | bridge | polyline | deckWidthM=8 (simulated)<br>clearanceM=2.5 (simulated) | map-derived, photo-ref, unconfirmed-name, simulated-size | far |
| `BR_EAST` | Cầu east (tên chưa gán) |  | bridge | polyline | deckWidthM=6 (simulated)<br>clearanceM=2.5 (simulated) | map-derived, photo-ref, unconfirmed-name, simulated-size | far |
| `SLIDE_TORNADO` | Vịnh cầu trượt Tornado | 07 | slideTornado | -58.53, -80.21 | towerHeightM=16 (simulated) | map-derived, simulated | far |
| `SLIDE_STORMY_BAY` | Vịnh cầu trượt Stormy Bay | 08 | slideStormy | 19.75, 75.98 | towerHeightM=14 (simulated) | map-derived, simulated | far |
| `SPLASH_PLAY_09` | Cụm trò chơi tương tác nước | 09 | splashPlay | 337.91, 39.27 |  | map-derived, simulated | near |
| `WATER_PLAYGROUND_10` | Sân chơi nước | 10 | waterPlayground | -140.81, 14.1 |  | map-derived, simulated | near |
| `KAYAK_01` | Bến Kayak 01 | 11 | kayakDock | -103.17, 97.92 |  | map-derived, simulated | near |
| `KAYAK_02` | Bến Kayak 02 | 12 | kayakDock | 385.97, -47.9 |  | map-derived, simulated | near |
| `INDOOR_GAMES_13` | Tổ hợp trò chơi trong nhà | 13 | thatchDome | -163.36, 32.7 | heightM=14 (simulated)<br>radiusM=17 (simulated) | map-derived, simulated | far |
| `REWARD_GAMES_14` | Tổ hợp trò chơi có thưởng | 14 | tentPavilion | -327.54, -19.92 |  | map-derived, simulated | near |
| `MAGIC_BIKE_15` | Magic Bike | 15 | magicBike | -301.27, 0.61 | railHeightM=6 (simulated) | map-derived, simulated | far |
| `ZIPLINE_SWING_16` | Cụm Zipline và Xích đu | 16 | zipline | -330.16, 17.44 | towerHeightM=12 (simulated) | map-derived, simulated | far |
| `FAMILY_COASTER_17` | Family Coaster | 17 | coaster | -323.44, 50.35 | maxHeightM=10 (simulated) | map-derived, simulated | far |
| `BALLOON_TOWER_18` | Balloon Tower | 18 | balloonTower | -254.46, 47.1 | heightM=14 (simulated) | map-derived, simulated | far |
| `SANDY_PARK` | Công viên cát Sandy Park |  | sandyPark | — | areaM2=10000 (spec) | spec-area, unconfirmed-position | far |
| `RESTAURANT_PACIFIC_BBQ` | Nhà hàng Pacific BBQ Buffet |  | tentRestaurant | -426.47, -139.97 | heightM=16 (simulated) | map-derived, simulated | far |
| `SERVICE_HUB` | Khu dịch vụ trung tâm (y tế, WC, thay đồ, gửi đồ) – mái lá |  | thatchHall | -186.87, -55 | heightM=12 (simulated)<br>footprintM=46×30 (simulated) | map-derived, photo-ref, simulated | far |
| `DOME_NE` | Nhà mái lá vòm (đông bắc đảo) |  | thatchDome | 345.11, -82.4 | heightM=9 (simulated)<br>radiusM=9 (simulated) | map-derived, simulated | far |
| `DOME_E` | Nhà mái lá vòm (đông đảo) |  | thatchDome | 390.96, 17.44 | heightM=10 (simulated)<br>radiusM=10 (simulated) | map-derived, simulated | far |
| `MEDICAL` | Y tế |  | serviceKiosk | -192.66, -44.36 |  | map-derived, simulated-size | near |
| `WC_1` | Nhà vệ sinh 1 |  | serviceKiosk | -215.36, -56.42 |  | map-derived, simulated-size | near |
| `WC_2` | Nhà vệ sinh 2 |  | serviceKiosk | 110.63, -65.74 |  | map-derived, simulated-size | near |
| `WC_3` | Nhà vệ sinh 3 (cổng trên) |  | serviceKiosk | -225.5, -205.33 |  | map-derived, simulated-size | near |
| `CHANGING` | Khu tắm tráng / thay đồ |  | serviceKiosk | -167.5, -76.57 |  | map-derived, simulated-size | near |
| `LOCKER` | Khu gửi đồ |  | serviceKiosk | -142.01, -76.57 |  | map-derived, simulated-size | near |
| `KIOSK_FOOD_1` | Kiosk ăn nhanh 1 |  | kiosk | -201.1, 30.72 |  | map-derived, simulated-size | near |
| `KIOSK_FOOD_2` | Kiosk ăn nhanh 2 |  | kiosk | -129.49, 27.42 |  | map-derived, simulated-size | near |
| `TICKET_TOP` | Quầy vé cổng trên |  | serviceKiosk | -269.97, -189.25 |  | map-derived, simulated-size | near |
| `TICKET_BOTTOM_W` | Quầy vé cổng dưới (tây) |  | serviceKiosk | -258.15, 145.24 |  | map-derived, simulated-size | near |
| `TICKET_BOTTOM_E` | Quầy vé cổng dưới (đông) |  | serviceKiosk | -203.44, 145.24 |  | map-derived, simulated-size | near |
| `TICKET_EAST` | Quầy vé cổng đông |  | serviceKiosk | 492.78, 25.43 |  | map-derived, simulated-size | near |
| `REST_HUT_1` | Chòi nghỉ 1 |  | restHut | 158.29, -85.32 |  | map-derived, simulated-size | near |
| `REST_HUT_2` | Chòi nghỉ 2 |  | restHut | 303.67, -75.12 |  | map-derived, simulated-size | near |
| `REST_HUT_3` | Chòi nghỉ 3 |  | restHut | 336.53, -25.46 |  | map-derived, simulated-size | near |
| `REST_HUT_4` | Chòi nghỉ 4 |  | restHut | 154.67, 77.25 |  | map-derived, simulated-size | near |
| `REST_HUT_5` | Chòi nghỉ 5 |  | restHut | 307.47, 74.08 |  | map-derived, simulated-size | near |
| `PHOTO_SPOT_1` | Điểm chụp hình 1 |  | poi | -256.81, -146.89 |  | map-derived | none |
| `PHOTO_SPOT_2` | Điểm chụp hình 2 |  | poi | 128.49, -32.43 |  | map-derived | none |
| `PHOTO_SPOT_3` | Điểm chụp hình 3 |  | poi | 453.78, -36.62 |  | map-derived | none |
| `PHOTO_SPOT_4` | Điểm chụp hình 4 |  | poi | -187.63, 116.37 |  | map-derived | none |
| `GATE_TOP` | Cổng vào phía trên bản đồ |  | gate | -224.97, -163.19 |  | map-derived, simulated | far |
| `GATE_BOTTOM` | Cổng vào phía dưới bản đồ |  | gate | -216.79, 161.14 |  | map-derived, simulated | far |
| `GATE_EAST` | Cổng vào phía phải bản đồ |  | gate | 486.18, 27.42 |  | map-derived, simulated | far |
| `PARKING_TOP` | Bãi đỗ xe top |  | parking | -319.06, -178.92 | footprintM=40×18 (simulated) | map-derived (chỉ có ký hiệu P), simulated-size | far |
| `PARKING_EAST` | Bãi đỗ xe east |  | parking | 495.07, -51.44 | footprintM=40×18 (simulated) | map-derived (chỉ có ký hiệu P), simulated-size | far |
| `PARKING_BOTTOM_W` | Bãi đỗ xe bottom_w |  | parking | -309.15, 178.52 | footprintM=40×18 (simulated) | map-derived (chỉ có ký hiệu P), simulated-size | far |
| `PARKING_BOTTOM_E` | Bãi đỗ xe bottom_e |  | parking | -76.8, 178.52 | footprintM=40×18 (simulated) | map-derived (chỉ có ký hiệu P), simulated-size | far |
| `PLAZA_TOP` | Quảng trường top |  | plaza | -302.47, -143.81 | radiusM=16 (simulated) | map-derived, simulated-size | far |
| `PLAZA_EAST` | Quảng trường east |  | plaza | 476.15, -0.74 | radiusM=9 (simulated) | map-derived, simulated-size | far |
| `PLAZA_SOUTHEAST` | Quảng trường southeast |  | plaza | 465.72, 107.19 | radiusM=8 (simulated) | map-derived, simulated-size | far |
| `PALMS` | Hàng dừa & cây cọ |  | distributed | — |  | simulated (mật độ & vị trí theo bản đồ, không đếm từng cây) | far+near |
| `UMBRELLAS` | Ô che nắng |  | distributed | — |  | simulated | near |
| `LOUNGERS` | Ghế nằm |  | distributed | — |  | simulated | near |
| `LIFEGUARD_TOWERS` | Chòi cứu hộ |  | distributed | — |  | simulated (vị trí không có trên bản đồ) | near |
| `WALKWAYS` | Đường đi bộ |  | distributed | — |  | simulated (theo dải đường trên bản đồ) | far |
| `WHITE_BEACH` | Bãi cát trắng |  | distributed | — |  | map-derived | far |

## Kiểm soát tỷ lệ

| Hạng mục | Mô hình (ha) | Thông số (ha) |
|---|---|---|
| parkBoundary | 34.11 | 18 |
| lagoon | 9.3 | 9.3 |
| island | 15.44 | — |
| wavePoolsTotal | 5.4 | 5.4 |
| sandyPark | 1 | 1 |

- Đế công viên theo bản đồ sau khi khớp Laguna 9.3 ha = 34.11 ha (thông số 18 ha). Sai lệch do bản đồ là tranh minh hoạ, cần đối chiếu ranh giới 18 ha trên ảnh vệ tinh/CAD.
- Bể sóng trên bản đồ vẽ nhỏ hơn thực tế: phải phóng 1.23 lần (tuyến tính) để đạt 5.4 ha. Hình dạng giữ theo bản đồ, kích thước = MÔ PHỎNG.
- Kiểm tra cân đối: 18 − 9.3 − 5.4 = 3.3 ha cho toàn bộ đất (vành ngoài, bãi cát đảo, núi, Sandy Park 1 ha, công trình). Mô hình hiện có 24.81 ha đất trong đế → cần xác nhận phạm vi "18 ha" (có/không gồm bãi xe, nhà hàng ngoài đế).
- Hướng Bắc: CHƯA CÓ DỮ LIỆU — trục -Z = hướng "lên" của bản đồ, không phải hướng Bắc.
