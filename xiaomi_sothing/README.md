# Xiaomi Sothing Zero Shoes Dryer (DSHJ-S-1904) – video bán hàng 30s

Script: `make_xiaomi_sothing_video.py` (Python + FFmpeg + Pillow, không cần MoviePy).

```bash
pip install pillow            # ffmpeg >= 5 phải có trong PATH
python3 make_xiaomi_sothing_video.py
# tùy chọn:
python3 make_xiaomi_sothing_video.py --font /duong/dan/Roboto-Bold.ttf --bgm nhac.mp3
python3 make_xiaomi_sothing_video.py --no-bgm          # không dùng nhạc nền
python3 make_xiaomi_sothing_video.py --dissolve        # cross-dissolve 0.15s cảnh 1->2 (mặc định hard cut)
```

Đường dẫn mặc định (sửa ở khối `THAY ĐƯỜNG DẪN Ở ĐÂY` đầu file): `scene1.mp4`, `scene2.mp4`, `scene3.mp4`, `bgm.mp3`
cạnh script; font `../fonts/BeVietnamPro-Bold.ttf`. Chữ, mốc thời gian, vị trí: sửa danh sách `TEXTS`.

`bgm.mp3` trong thư mục này là nhạc lo-fi tự tổng hợp (không bản quyền) để chạy thử – thay bằng nhạc của bạn.
