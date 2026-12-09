// Metadata cho từng tiện ích. status:
//   spec        = theo thông số kiểm soát do chủ đầu tư/khách hàng cung cấp
//   map-derived = vị trí/hình dạng dò từ bản đồ chính thức (cần hiệu chỉnh vệ tinh)
//   photo-ref   = kiểu dáng theo ảnh thực tế
//   simulated   = kích thước MÔ PHỎNG, chưa có số liệu – BẮT BUỘC hiệu chỉnh
//   unconfirmed = có trong tài liệu nhưng vị trí/tên gán chưa xác nhận
const sim = (v) => ({ value: v, status: 'simulated' });
const spec = (v) => ({ value: v, status: 'spec' });

export function FEATURES(pt, pools, bridges) {
  const F = [];
  const add = (o) => F.push({ lodGroup: 'far', apartmentViewPriority: 'normal', sources: ['MAP'], ...o });

  add({ id: 'LAGOON', name: 'Hồ Laguna', category: 'water', type: 'lagoon', areaM2: spec(93000), status: ['map-derived', 'spec-area'], apartmentViewPriority: 'critical', sources: ['MAP', 'FLY_BRIDGE', 'FLY_POOLS'], description: 'Hồ nước mặn xanh ngọc bao quanh đảo trung tâm; màu đổi theo độ sâu (độ sâu MÔ PHỎNG 0–3 m).', depthM: sim(3.0) });
  add({ id: 'ISLAND', name: 'Đảo trung tâm', category: 'land', type: 'island', status: ['map-derived'], apartmentViewPriority: 'critical', description: 'Đảo chứa 6 bể tạo sóng, núi Royal Mountain, khu trò chơi.' });
  const poolNames = { P01: 'Bể tạo sóng 01', P02: 'Bể tạo sóng 02', P03: 'Bể tạo sóng 03', P04: 'Bể tạo sóng 04', P05: 'Bể tạo sóng 05', P06: 'Bể tạo sóng 06' };
  for (const [k, p] of Object.entries(pools)) add({ id: `WAVE_POOL_${k.slice(1)}`, name: poolNames[k], mapMarker: k.slice(1), category: 'water', type: 'wavePool', poolKey: k, areaM2: { value: p.areaM2, status: 'simulated (tổng 6 bể = spec 5.4 ha)' }, waveOrigin: p.waveOrigin, status: ['map-derived', 'simulated-size'], apartmentViewPriority: 'high', sources: ['MAP', 'FLY_POOLS'], depthM: sim(2.2), waveHeightM: sim(k === 'P01' ? 1.2 : 0.8) });
  add({ id: 'ROYAL_MOUNTAIN', name: 'Núi nhân tạo Royal Mountain', category: 'landmark', type: 'mountain', position: pt.mountainPeak, heightM: spec(30), status: ['map-derived', 'spec-height'], apartmentViewPriority: 'critical', sources: ['MAP', 'FLY_POOLS', 'PHOTO_TUNNEL'], description: 'Dãy núi đá nhân tạo dạng nhánh len giữa các bể sóng; đỉnh 30 m.' });
  add({ id: 'ROYAL_COLUMNS', name: 'Hệ cột Hoàng Gia', category: 'landmark', type: 'columns', position: pt.mountainPeak, status: ['photo-ref', 'simulated'], apartmentViewPriority: 'high', sources: ['MAP', 'PHOTO_TUNNEL'], columnHeightM: sim(9), columnCount: sim(8), description: 'Cụm cột kiểu cổ điển màu vàng cát trên đỉnh núi (theo ảnh). Số cột & kích thước MÔ PHỎNG.' });
  add({ id: 'WATERFALL', name: 'Thác nước Royal', category: 'landmark', type: 'waterfall', position: pt.waterfallBase, heightM: spec(15), widthM: sim(18), status: ['map-derived', 'spec-height'], apartmentViewPriority: 'high', sources: ['MAP', 'PHOTO_TUNNEL'], description: 'Thác cao 15 m đổ từ núi xuống Bể tạo sóng 01.' });

  const brCandidates = ['Waverly', 'Coastal', 'Atlantis'];
  const brStyle = { BR_NORTHWEST: { style: 'hoop', ref: 'PHOTO_HOOP' }, BR_SOUTH: { style: 'tunnel', ref: 'PHOTO_TUNNEL' }, BR_EAST: { style: 'hoop-plaza', ref: 'FLY_BRIDGE' } };
  for (const [k, b] of Object.entries(bridges)) add({ id: k, name: `Cầu ${k.replace('BR_', '').toLowerCase()} (tên chưa gán)`, category: 'bridge', type: 'bridge', style: brStyle[k].style, path: b.path, candidateNames: brCandidates, nameAssignment: 'UNCONFIRMED – tài liệu có 3 tên Waverly/Coastal/Atlantis nhưng không chỉ rõ cầu nào; gán bằng park.setFeatureMeta(id,{name})', deckWidthM: sim(k === 'BR_SOUTH' ? 8 : 6), clearanceM: sim(2.5), status: ['map-derived', 'photo-ref', 'unconfirmed-name', 'simulated-size'], apartmentViewPriority: 'critical', sources: ['MAP', brStyle[k].ref], mapNote: b.mapNote });

  add({ id: 'SLIDE_TORNADO', name: 'Vịnh cầu trượt Tornado', mapMarker: '07', category: 'attraction-water', type: 'slideTornado', position: pt.P07, towerHeightM: sim(16), status: ['map-derived', 'simulated'], apartmentViewPriority: 'high' });
  add({ id: 'SLIDE_STORMY_BAY', name: 'Vịnh cầu trượt Stormy Bay', mapMarker: '08', category: 'attraction-water', type: 'slideStormy', position: pt.P08, towerHeightM: sim(14), status: ['map-derived', 'simulated'], apartmentViewPriority: 'high' });
  add({ id: 'SPLASH_PLAY_09', name: 'Cụm trò chơi tương tác nước', mapMarker: '09', category: 'attraction-water', type: 'splashPlay', position: pt.P09, status: ['map-derived', 'simulated'], lodGroup: 'near' });
  add({ id: 'WATER_PLAYGROUND_10', name: 'Sân chơi nước', mapMarker: '10', category: 'attraction-water', type: 'waterPlayground', position: pt.P10, status: ['map-derived', 'simulated'], lodGroup: 'near' });
  add({ id: 'KAYAK_01', name: 'Bến Kayak 01', mapMarker: '11', category: 'attraction-water', type: 'kayakDock', position: pt.P11, status: ['map-derived', 'simulated'], lodGroup: 'near' });
  add({ id: 'KAYAK_02', name: 'Bến Kayak 02', mapMarker: '12', category: 'attraction-water', type: 'kayakDock', position: pt.P12, status: ['map-derived', 'simulated'], lodGroup: 'near' });
  add({ id: 'INDOOR_GAMES_13', name: 'Tổ hợp trò chơi trong nhà', mapMarker: '13', category: 'attraction-land', type: 'thatchDome', position: pt.domeMain, radiusM: sim(17), heightM: sim(14), status: ['map-derived', 'simulated'], apartmentViewPriority: 'high' });
  add({ id: 'REWARD_GAMES_14', name: 'Tổ hợp trò chơi có thưởng', mapMarker: '14', category: 'attraction-land', type: 'tentPavilion', position: pt.P14, status: ['map-derived', 'simulated'], lodGroup: 'near' });
  add({ id: 'MAGIC_BIKE_15', name: 'Magic Bike', mapMarker: '15', category: 'attraction-land', type: 'magicBike', position: pt.P15, railHeightM: sim(6), status: ['map-derived', 'simulated'] });
  add({ id: 'ZIPLINE_SWING_16', name: 'Cụm Zipline và Xích đu', mapMarker: '16', category: 'attraction-land', type: 'zipline', position: pt.P16, towerHeightM: sim(12), status: ['map-derived', 'simulated'] });
  add({ id: 'FAMILY_COASTER_17', name: 'Family Coaster', mapMarker: '17', category: 'attraction-land', type: 'coaster', position: pt.coasterCenter, maxHeightM: sim(10), status: ['map-derived', 'simulated'] });
  add({ id: 'BALLOON_TOWER_18', name: 'Balloon Tower', mapMarker: '18', category: 'attraction-land', type: 'balloonTower', position: pt.P18, heightM: sim(14), status: ['map-derived', 'simulated'] });
  add({ id: 'SANDY_PARK', name: 'Công viên cát Sandy Park', category: 'attraction-land', type: 'sandyPark', areaM2: spec(10000), status: ['spec-area', 'unconfirmed-position'], description: 'Diện tích theo thông số ~1 ha; vị trí trên bản đồ KHÔNG ghi tên → đặt tại thùy trái đảo (bãi cát khu trò chơi), cần xác nhận.' });

  add({ id: 'RESTAURANT_PACIFIC_BBQ', name: 'Nhà hàng Pacific BBQ Buffet', category: 'building', type: 'tentRestaurant', position: pt.restaurantBBQ, heightM: sim(16), status: ['map-derived', 'simulated'], apartmentViewPriority: 'high', description: 'Cụm mái lều nhọn màu trắng/kính góc trái trên bản đồ.' });
  add({ id: 'SERVICE_HUB', name: 'Khu dịch vụ trung tâm (y tế, WC, thay đồ, gửi đồ) – mái lá', category: 'building', type: 'thatchHall', position: pt.mainBuilding, footprintM: sim([46, 30]), heightM: sim(12), status: ['map-derived', 'photo-ref', 'simulated'], apartmentViewPriority: 'high', sources: ['MAP', 'PHOTO_TUNNEL', 'PHOTO_HOOP'] });
  add({ id: 'DOME_NE', name: 'Nhà mái lá vòm (đông bắc đảo)', category: 'building', type: 'thatchDome', position: pt.domeNE, radiusM: sim(9), heightM: sim(9), status: ['map-derived', 'simulated'] });
  add({ id: 'DOME_E', name: 'Nhà mái lá vòm (đông đảo)', category: 'building', type: 'thatchDome', position: pt.domeE, radiusM: sim(10), heightM: sim(10), status: ['map-derived', 'simulated'] });

  const svc = [
    ['MEDICAL', 'Y tế', 'medical', pt.medical], ['WC_1', 'Nhà vệ sinh 1', 'wc', pt.wc1], ['WC_2', 'Nhà vệ sinh 2', 'wc', pt.wc2], ['WC_3', 'Nhà vệ sinh 3 (cổng trên)', 'wc', pt.wc3],
    ['CHANGING', 'Khu tắm tráng / thay đồ', 'changing', pt.changing], ['LOCKER', 'Khu gửi đồ', 'locker', pt.locker],
    ['KIOSK_FOOD_1', 'Kiosk ăn nhanh 1', 'kiosk', pt.foodKiosk1], ['KIOSK_FOOD_2', 'Kiosk ăn nhanh 2', 'kiosk', pt.foodKiosk2],
    ['TICKET_TOP', 'Quầy vé cổng trên', 'ticket', pt.ticketTop], ['TICKET_BOTTOM_W', 'Quầy vé cổng dưới (tây)', 'ticket', pt.ticketBL], ['TICKET_BOTTOM_E', 'Quầy vé cổng dưới (đông)', 'ticket', pt.ticketBR], ['TICKET_EAST', 'Quầy vé cổng đông', 'ticket', pt.ticketEast],
  ];
  for (const [id, name, t, p] of svc) add({ id, name, category: 'service', type: t === 'kiosk' ? 'kiosk' : 'serviceKiosk', serviceType: t, position: p, status: ['map-derived', 'simulated-size'], lodGroup: 'near' });
  [pt.rest1, pt.rest2, pt.rest3, pt.rest4, pt.rest5].forEach((p, i) => add({ id: `REST_HUT_${i + 1}`, name: `Chòi nghỉ ${i + 1}`, category: 'service', type: 'restHut', position: p, status: ['map-derived', 'simulated-size'], lodGroup: 'near' }));
  [pt.photo1, pt.photo2, pt.photo3, pt.photo4].forEach((p, i) => add({ id: `PHOTO_SPOT_${i + 1}`, name: `Điểm chụp hình ${i + 1}`, category: 'poi', type: 'poi', position: p, status: ['map-derived'], lodGroup: 'none' }));
  add({ id: 'GATE_TOP', name: 'Cổng vào phía trên bản đồ', category: 'entrance', type: 'gate', position: pt.gateTop, status: ['map-derived', 'simulated'], apartmentViewPriority: 'high' });
  add({ id: 'GATE_BOTTOM', name: 'Cổng vào phía dưới bản đồ', category: 'entrance', type: 'gate', position: pt.gateBottom, status: ['map-derived', 'simulated'] });
  add({ id: 'GATE_EAST', name: 'Cổng vào phía phải bản đồ', category: 'entrance', type: 'gate', position: pt.gateEast, status: ['map-derived', 'simulated'] });
  [['PARKING_TOP', pt.parkingTop], ['PARKING_EAST', pt.parkingEast], ['PARKING_BOTTOM_W', pt.parkingBottomW], ['PARKING_BOTTOM_E', pt.parkingBottomE]].forEach(([id, p]) => add({ id, name: 'Bãi đỗ xe ' + id.replace('PARKING_', '').toLowerCase(), category: 'parking', type: 'parking', position: p, footprintM: sim([40, 18]), status: ['map-derived (chỉ có ký hiệu P)', 'simulated-size'] }));
  [['PLAZA_TOP', pt.plazaTop, 16], ['PLAZA_EAST', pt.plazaEast, 9], ['PLAZA_SOUTHEAST', pt.plazaSouthEast, 8]].forEach(([id, p, r]) => add({ id, name: 'Quảng trường ' + id.replace('PLAZA_', '').toLowerCase(), category: 'plaza', type: 'plaza', position: p, radiusM: sim(r), status: ['map-derived', 'simulated-size'] }));

  // Hạng mục phân bố (instanced)
  add({ id: 'PALMS', name: 'Hàng dừa & cây cọ', category: 'landscape', type: 'distributed', status: ['simulated (mật độ & vị trí theo bản đồ, không đếm từng cây)'], lodGroup: 'far+near' });
  add({ id: 'UMBRELLAS', name: 'Ô che nắng', category: 'furniture', type: 'distributed', status: ['simulated'], lodGroup: 'near' });
  add({ id: 'LOUNGERS', name: 'Ghế nằm', category: 'furniture', type: 'distributed', status: ['simulated'], lodGroup: 'near' });
  add({ id: 'LIFEGUARD_TOWERS', name: 'Chòi cứu hộ', category: 'service', type: 'distributed', status: ['simulated (vị trí không có trên bản đồ)'], lodGroup: 'near' });
  add({ id: 'WALKWAYS', name: 'Đường đi bộ', category: 'land', type: 'distributed', status: ['simulated (theo dải đường trên bản đồ)'] });
  add({ id: 'WHITE_BEACH', name: 'Bãi cát trắng', category: 'land', type: 'distributed', status: ['map-derived'] });
  return F;
}
