# Shoes Dryer – Remotion template (TikTok/Reels 30s, 1080×1920, 30fps)

```
shoes-dryer-remotion/
├── package.json            # scripts: studio / render / assets / loudnorm
├── remotion.config.ts      # h264, crf 16, yuv420p
├── tsconfig.json
├── scripts/make_sfx.py     # tự tổng hợp bgm.mp3 / click.mp3 / pop.mp3 (không bản quyền)
├── public/
│   ├── scene1.mp4  scene2.mp4  scene3.mp4   # 3 clip thô, mỗi clip 10s (không commit)
│   ├── bgm.mp3  click.mp3  pop.mp3          # tùy chọn
│   └── fonts/BeVietnamPro-Bold.ttf, BeVietnamPro-ExtraBold.ttf
├── src/
│   ├── index.ts            # registerRoot
│   ├── Root.tsx            # <Composition> + defaultProps (text, timing, âm lượng…)
│   ├── ShoesDryerVideo.tsx # component chính: video, chuyển cảnh, chữ, âm thanh
│   ├── types.ts            # kiểu props của template
│   ├── fonts.ts            # nạp Be Vietnam Pro từ public/fonts
│   ├── useFitFontSize.ts   # tự co chữ cho vừa 1 dòng (fitText)
│   └── components/TextPill.tsx, BouncingArrow.tsx
└── out/final-30s.mp4
```

## Chạy

```bash
npm install
npm run assets          # (tùy chọn) tạo bgm/click/pop vào public/
npm run studio          # xem & chỉnh props trực quan
npm run render          # -> out/final-30s.mp4
# hoặc:
npx remotion render ShoesDryerVideo out/final-30s.mp4 --codec=h264 --audio-codec=aac
# Máy không tải được Chrome Headless Shell thì thêm:
#   --browser-executable=/đường/dẫn/chrome-headless-shell
npm run loudnorm        # (tùy chọn) bản chuẩn hóa -14 LUFS cho TikTok -> out/final-30s-14lufs.mp4
```

## Dùng lại làm template

Đổi file/text/mốc thời gian qua props, không cần sửa code:

```bash
npx remotion render ShoesDryerVideo out/video-moi.mp4 --props='{"texts":{"scene1Caption":"…","productTitle":"…","timerBadge":"…","morningCaption":"…","priceLine":"…","ctaLine":"…"}}'
```

(`--props` ghi đè theo khóa cấp 1 – khi đổi `texts`/`timing` hãy truyền đủ các trường con.)
Đặt `"bgmSrc": null` / `"clickSrc": null` / `"popSrc": null` nếu không dùng file âm thanh đó.

## Mốc đã chỉnh theo video thực tế (so với brief)

| Hạng mục | Brief | Template | Lý do |
|---|---|---|---|
| Zoom vết nước | 210–270 | 228–288 | Vết nước trên khăn chỉ lộ ra từ ~8.0s của scene1 |
| Badge hẹn giờ + click | 510 | 430 | Ngón cái chạm nút ở ~4.35s của scene2 (cảnh cận bộ hẹn giờ); lúc 17s không có thao tác bấm |
| Tiêu đề sản phẩm | 330–500 | 330–600 | Để badge luôn nằm "ngay dưới tiêu đề" |
| Vị trí tiêu đề | trên-giữa | theo shot (`titleLayouts`) | Shot rộng đầu cảnh 2 mặt host ở giữa-trên → tiêu đề đặt dưới cằm; cận bộ hẹn giờ → trên-giữa; shot rộng cuối → căn trái tránh mặt host |
| Crossfade 2→3 | 594–606 | 594–600 (6 frame) | scene2 chỉ dài 10s; scene3 bắt đầu sớm 6 frame, 6 frame cuối giữ khung cuối (đoạn im lặng) |
