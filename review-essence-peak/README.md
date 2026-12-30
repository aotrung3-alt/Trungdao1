# Video review Essence Peak – Peak 1 (2PN) vs Peak 2 (1PN)
Thành phẩm: `out/review-essence-peak.mp4` (1080x1920, 30fps, H.264 + AAC).

**Render lại bằng 1 lệnh:** `./build.sh` (cần Node + `playwright` có Chromium, `ffmpeg`).
**Làm lại cả giọng:** `pip install -r requirements.txt && ./build.sh voice` (thêm `ENGINE=edge` để dùng `vi-VN-NamMinhNeural` +10%; ffmpeg cần bộ lọc `rubberband`).
**Xem trước trên trình duyệt:** `python3 -m http.server` rồi mở `http://localhost:8000` – có nút phát, tua, hiện vùng an toàn và ghi `.webm`.

| File | Vai trò |
|---|---|
| `src/script.json` | Lời thoại, phụ đề, chữ trên hình – sửa nội dung ở đây (`d` = phụ đề, `s` = cách đọc) |
| `src/site.js` | Khu đất, hai toà và mặt sàn tầng dựng theo tổng mặt bằng |
| `src/plans.js` | Hai căn hộ 2.5D dựng theo mặt bằng CH-06 và CH-02 |
| `src/clips.js`, `assets/f` | Cảnh quay sa bàn 3D và căn mẫu thật (đã tách khung): bảng giá, view ban công, toàn cảnh, thang riêng, quỹ căn |
| `src/direction.json` | Chỉ đạo diễn xuất từng câu: cảm xúc, từ nhấn, chỗ ngắt, tốc độ |
| `src/timeline.js`, `src/env.js` | Tự sinh: mốc từng từ, khẩu hình MC |
| `src/events.js` | Mốc hoạt cảnh + SFX, bám theo từng cụm lời thoại |
| `src/scenes.js`, `src/mc.js`, `src/lib.js` | 11 cảnh, nhân vật MC, bộ vẽ isometric |
| `scripts/1..4` | TTS → căn thời gian → trộn âm → render |

Số trong bảng/biểu đồ nằm trực tiếp ở `src/scenes.js`; đổi số thì sửa cả hai nơi.
Giọng: VoxCPM2 (Apache-2.0) diễn cảm, nhân bản từ mẫu giọng tổng hợp "Mạnh Dũng" của VieNeu-TTS (`assets/voice_ref.wav`). Nhạc và SFX tự tổng hợp bằng code. Font Be Vietnam Pro (OFL).
