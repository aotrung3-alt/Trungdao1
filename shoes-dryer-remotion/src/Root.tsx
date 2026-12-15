import React from "react";
import { Composition } from "remotion";
import { ShoesDryerVideo } from "./ShoesDryerVideo";
import type { ShoesDryerProps } from "./types";

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const DURATION = 900; // 30 giây

export const defaultProps: ShoesDryerProps = {
  scene1Src: "scene1.mp4",
  scene2Src: "scene2.mp4",
  scene3Src: "scene3.mp4",
  bgmSrc: "bgm.mp3",
  clickSrc: "click.mp3",
  popSrc: "pop.mp3",

  sceneVolume: 1,
  bgmVolumeIntro: 0.05,
  bgmVolume: 0.12,

  texts: {
    scene1Caption: "Tối nay · Giày ướt cả trong gót",
    productTitle: "Xiaomi Sothing DSHJ-S-1904",
    timerBadge: "Hẹn giờ 3H / 6H / 9H",
    morningCaption: "Sáng hôm sau · Gót giày đã khô",
    priceLine: "250.000–350.000đ",
    ctaLine: "Bấm giỏ hàng",
  },

  timing: {
    introEnd: 90,
    // Vết nước trên khăn chỉ lộ rõ từ ~8.0s của scene1 → zoom 7.6s–9.6s
    // (brief gốc: 210–270)
    zoomFrom: 228,
    zoomTo: 288,
    // Tiêu đề giữ tới hết cảnh 2 để badge luôn nằm "ngay dưới tiêu đề"
    titleFrom: 330,
    titleTo: 600,
    // Ngón cái chạm nút hẹn giờ ở ~4.35s của scene2 (cảnh cận bộ hẹn giờ) = frame 430
    // (brief gốc: 510)
    badgeFrom: 430,
    morningFrom: 600,
    priceFrom: 750,
    arrowFrom: 840,
  },

  // scene2 có 3 shot: rộng (mặt host giữa-trên) | cận bộ hẹn giờ (từ 4.125s = frame 424)
  // | rộng (mặt host trên-phải, từ 6.083s = frame 483)
  titleLayouts: [
    { from: 330, top: 290, align: "center" }, // dưới cằm host, trên ngực áo (y≈470)
    { from: 424, top: 0, align: "center" }, // đúng góc trên-giữa, phía trên bộ hẹn giờ
    { from: 483, top: 0, align: "left" }, // căn trái, tránh mặt host bên phải
  ],

  transition1: "cut",
  transition2: "crossfade",
  crossfadeFrames: 6,

  zoomScale: 1.06,
  zoomOrigin: "44% 58%",

  scene3Filter: "brightness(1.08) contrast(1.03)",
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ShoesDryerVideo"
      component={ShoesDryerVideo}
      durationInFrames={DURATION}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
      defaultProps={defaultProps}
    />
  );
};
