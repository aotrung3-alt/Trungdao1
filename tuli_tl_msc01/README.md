# TULI TL-MSC01 — Dựng video 20s (TikTok / Reels / Shorts)

Script `build_tuli_video.py` ghép 2 clip dọc thành `tuli_tl_msc01_final.mp4`:
1080x1920 · 30fps · H.264 Rec.709 · AAC 48kHz 256k · -14 LUFS / true peak ≤ -1 dBTP.

| Mốc | Hình | Chữ | Âm thanh |
|---|---|---|---|
| 0.0–4.0s | Clip 1 | Hook (trên giữa) | gõ phím + Backspace |
| 4.0s | Clip 1 | Tên sản phẩm (trên giữa, 4–10s) | whoosh (bắt đầu 3.85s để "đón" cú lia) |
| 6.0–10.0s | Clip 1 | – | gió êm |
| **10.0s** | **Hard cut → Clip 2** | – | giọng host (lọc + khử ồn + nén nhẹ) |
| 13.0–15.5s | Clip 2 | 3 tính năng (trên giữa) | |
| 15.5–20.0s | Clip 2 | **CTA góc trái dưới** (fade + trượt lên) | pop/ding |
| 10–20s | | | nhạc nền (nếu có) ducking về -23 dB |

## 1. Cài đặt (1 lần)

**Windows**
```powershell
winget install Gyan.FFmpeg        # hoặc tải bản "full" tại gyan.dev, thêm bin\ vào PATH
pip install pillow
```
**macOS**
```bash
brew install ffmpeg
pip3 install pillow
```
Kiểm tra: `ffmpeg -version` (cần ≥ 5.1).

Font **Be Vietnam Pro** (giấy phép OFL) đã có sẵn trong `fonts/`, nên không cần cài font vào máy.

## 2. Cấu trúc thư mục
```
tuli_tl_msc01/
├─ build_tuli_video.py
├─ fonts/BeVietnamPro-*.ttf
├─ input/clip1.mp4        ← Nỗi đau & giới thiệu máy (0–10s)
├─ input/clip2.mp4        ← Host chốt đơn & CTA (10–20s)
├─ sfx/typing_backspace.wav, whoosh.wav, wind_soft.wav, pop_ding.wav
└─ music/nhac_nen.mp3     ← tuỳ chọn
```
Bạn cũng có thể không cần chép file mà truyền đường dẫn trực tiếp: `--clip1 "D:\Video\canh 1.mp4"`.

## 3. Chạy
```bash
# Render với SFX thật đặt trong sfx/
python build_tuli_video.py

# Chưa có SFX? Tạo bản placeholder tổng hợp (chỉ để dựng thử) rồi render
python build_tuli_video.py --make-sfx

# Chỉ định file + nhạc nền
python build_tuli_video.py --clip1 input/clip1.mp4 --clip2 input/clip2.mp4 --bgm music/nhac_nen.mp3

# Chỉ kiểm tra toạ độ chữ (mất 1 giây, chưa render)
python build_tuli_video.py --layout-only
```
Mỗi lần render, script in ra kết quả kiểm tra: độ phân giải, fps, tag màu bt709, thời lượng 20.000s, LUFS và true peak.

## 4. Chỉnh sửa (tất cả nằm ở đầu file, mục "CẤU HÌNH")
- **`TEXTS`**: nội dung, mốc thời gian, `font_size`, `anchor`, `x`, `y`, `max_width`, dòng tô màu nhấn (`accent_lines`). Xuống dòng bằng `\n`.
  Câu CTA hiện là nội dung mẫu, hãy **thay theo bảng kịch bản** của bạn.
- **`FONT_CANDIDATES`**: muốn dùng Montserrat/Inter thì thả file `.ttf` vào `fonts/` và đưa lên đầu danh sách.
- **`SFX`**: đường dẫn file, `start`, `dur`, `gain_db`. File nào thiếu sẽ tự bỏ qua.
- **Nhạc nền**: `BGM_FILE`, `BGM_GAIN_DB` (0–10s), `BGM_DUCK_DB` (10–20s, mặc định -23 dB),
  `DUCK_MODE = "envelope"` (hạ đều từ 9.8 đến 10.2s) hoặc `"sidechain"` (tự nén theo giọng host).
- **Giọng host**: `VOICE_HIGHPASS_HZ`, `VOICE_DENOISE` (afftdn), `VOICE_COMPRESSOR`.

### Vì sao không lỗi font tiếng Việt?
- Chữ được vẽ bằng **Pillow** thành PNG trong suốt rồi overlay, không dùng `drawtext` của FFmpeg. Nhờ vậy script không phụ thuộc fontconfig hay libfreetype (bản FFmpeg Homebrew/Windows có thể thiếu chúng) và không gặp lỗi escape dấu `:` `'` `\` trong đường dẫn Windows.
- Text được chuẩn hoá **Unicode NFC**. Unikey/Windows đôi khi gõ ra dấu tổ hợp rời, khiến dấu hiển thị lệch.
- FFmpeg được gọi bằng `subprocess` dạng list, không qua shell, nên đường dẫn có dấu hoặc khoảng trắng vẫn chạy được. Console Windows được ép UTF-8 khi in log.

## 5. Kiểm tra khung CTA cuối (15.5–20s)

Sau khi render, script tự xuất thư mục `check/`:

| File | Nội dung |
|---|---|
| `check/contact_sheet_cta.png` | 4 khung **15.6s · 17.0s · 18.5s · 19.9s** |
| `check/contact_sheet_all.png` | 1s · 3s · 5s · 8s · 14s (hook, tên SP, tính năng) |
| `check/clean_*.png` | ảnh gốc 1080x1920, không vẽ khung, để soi bằng mắt |

Ý nghĩa màu: **đỏ** là mặt host / thân máy sưởi (cấm chữ), **vàng** là vùng UI TikTok/Reels (caption, cột nút), **xanh lá** là hộp chữ.
Đạt yêu cầu khi hộp xanh nằm **gọn bên trái khung đỏ của máy sưởi**, không chạm khung đỏ của mặt và nằm trên vùng vàng phía dưới.

Chỉ cần kiểm tra lại mà không render: `python build_tuli_video.py --check`

Muốn xem bằng mắt thì dùng một trong các cách sau:
```bash
ffplay -ss 15.5 tuli_tl_msc01_final.mp4                       # phát từ 15.5s
ffmpeg -ss 18 -i tuli_tl_msc01_final.mp4 -frames:v 1 cta_18s.png
```

Script còn **tự chặn render** nếu hộp chữ giao với vùng cấm (`FORBIDDEN_ZONES`, đo cho 2 clip hiện tại).
Nếu bạn đổi clip, hãy xem `contact_sheet_*.png` rồi chỉnh lại toạ độ vùng cấm. Thêm `--force` nếu vẫn muốn render.

Toạ độ hiện tại (khung 1080x1920):
- Máy sưởi clip 2: x ≥ 560, y 940–1560
- Mặt host: x 330–880, y 300–720
- Hộp CTA: x 36–552, y 1315–1500, tức bên trái máy, phía trên vùng caption TikTok (y > 1560)

## 6. Ghi chú kỹ thuật
- Clip nguồn là 720x1280 / 24fps. Script upscale lanczos lên 1080x1920 và chuyển sang 30fps bằng cách nhân khung (không nội suy, tránh méo hình AI). Ma trận màu được chuyển từ BT.601 (tag gốc) sang **BT.709**, gắn đủ tag primaries/trc/matrix là bt709, dải TV.
- Hard cut tại đúng khung 300 (10.000s), tổng 600 khung.
- Loudness: pass 1 mix ra PCM, pass 2 đo EBU R128, pass 3 bù gain tuyến tính, áp limiter oversampling 4x và encode AAC. Script đo lại sau khi encode và tự tinh chỉnh tối đa 4 lần để đạt -14 ±0.35 LUFS và true peak ≤ -1 dBTP.
- SFX placeholder (`--make-sfx`) chỉ là âm tổng hợp để canh nhịp. Hãy thay bằng SFX thật (giữ tên file hoặc sửa `SFX`).
