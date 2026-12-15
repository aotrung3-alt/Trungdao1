/** Toàn bộ dữ liệu đầu vào của template – đổi qua props / --props mà không cần sửa code. */
export type ShoesDryerProps = {
  /** Tên file trong thư mục public/ */
  scene1Src: string;
  scene2Src: string;
  scene3Src: string;
  /** null = không dùng */
  bgmSrc: string | null;
  clickSrc: string | null;
  popSrc: string | null;

  /** Âm lượng (0–1) */
  sceneVolume: number; // giọng gốc của 3 video
  bgmVolumeIntro: number; // frame 0 → introEnd
  bgmVolume: number; // sau intro (~ -22 dB)

  texts: {
    scene1Caption: string;
    productTitle: string;
    timerBadge: string;
    morningCaption: string;
    priceLine: string;
    ctaLine: string;
  };

  /** Mốc thời gian, tính theo frame (30 fps) của toàn video */
  timing: {
    introEnd: number; // hết hook – bắt đầu hiện chữ cảnh 1 & tăng nhạc nền
    zoomFrom: number;
    zoomTo: number;
    titleFrom: number;
    titleTo: number;
    badgeFrom: number; // khoảnh khắc ngón tay bấm nút hẹn giờ (kèm click)
    morningFrom: number;
    priceFrom: number;
    arrowFrom: number; // mũi tên + pop
  };

  /**
   * Vị trí khối tiêu đề + badge của cảnh 2 theo từng shot (đổi đúng tại điểm cắt shot trong scene2),
   * để không che mặt host. `top` tính từ mép trên của safe zone (đã cách mép trên 180px).
   */
  titleLayouts: { from: number; top: number; align: "center" | "left" }[];

  /** Chuyển cảnh */
  transition1: "cut" | "crossfade"; // cảnh 1 → 2
  transition2: "cut" | "crossfade"; // cảnh 2 → 3
  crossfadeFrames: number;

  /** Zoom cảnh 1 */
  zoomScale: number;
  zoomOrigin: string; // CSS transform-origin, đặt vào vết nước trên khăn

  /** Chỉnh màu cảnh 3 */
  scene3Filter: string;
};
