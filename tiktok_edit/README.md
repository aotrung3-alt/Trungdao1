# Edit input_30s.mp4 -> output_tiktok_final.mp4 (TikTok/Shopee 1080x1920, 30fps, -14 LUFS)

```bash
pip install numpy scipy pillow      # + ffmpeg >= 5 trong PATH
python3 edit_tiktok.py                              # bản chính
python3 edit_tiktok.py --title-y 340                # tiêu đề đúng y=340 như brief (đè lên trán/mắt nhân vật)
python3 edit_tiktok.py --subs brief                 # phụ đề theo khối thời gian gốc của brief
python3 edit_tiktok.py --bgm bgm.mp3                # có nhạc nền (tự dùng ./bgm.mp3 nếu có)
```

- Safe zone: chữ chỉ nằm trong x ≤ 918, 290 ≤ y ≤ 1440 – script tự kiểm tra (assert) trước khi render.
- Phụ đề mặc định (`--subs sync`) chia theo câu, khớp mốc thoại thật đo bằng nhận dạng giọng nói.
- `check/`: frame mẫu 2s / 17s / 27s, bản `_safezone` tô đỏ vùng cấm.
