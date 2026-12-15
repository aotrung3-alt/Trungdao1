import React from "react";
import {
  AbsoluteFill,
  Audio,
  Freeze,
  interpolate,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import "./fonts";
import { TextPill } from "./components/TextPill";
import { BouncingArrow } from "./components/BouncingArrow";
import { useFitFontSize } from "./useFitFontSize";
import type { ShoesDryerProps } from "./types";

const SCENE_LEN = 300; // mỗi clip 10s @30fps
const TOTAL = 900;

/** Safe zone TikTok/Reels: trên ≥180, dưới ≥320, phải ≥140 (trái 60 cho cân). */
const SAFE = { top: 180, bottom: 320, right: 140, left: 60 };

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Khung safe-zone: mọi chữ/đồ họa đặt bên trong. */
const SafeZone: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill
    style={{
      top: SAFE.top,
      bottom: SAFE.bottom,
      left: SAFE.left,
      right: SAFE.right,
      width: "auto",
      height: "auto",
    }}
  >
    {children}
  </AbsoluteFill>
);

/** Video 1 cảnh, phủ kín 1080x1920 (nguồn đã 9:16 nên không bị cắt), không lật gương. */
const SceneVideo: React.FC<{
  src: string;
  volume: number;
  muted?: boolean;
  style?: React.CSSProperties;
}> = ({ src, volume, muted, style }) => (
  <OffthreadVideo
    src={staticFile(src)}
    volume={volume}
    muted={muted}
    style={{ width: "100%", height: "100%", objectFit: "cover", ...style }}
  />
);

/** Lớp fade-in dùng cho crossfade (cảnh vào phủ dần lên cảnh ra). */
const FadeIn: React.FC<{ frames: number; children: React.ReactNode }> = ({ frames, children }) => {
  const f = useCurrentFrame();
  const opacity = frames > 0 ? interpolate(f, [0, frames], [0, 1], clamp) : 1;
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};

/** Zoom nhẹ cảnh 1 để nhấn vào vết nước thấm trên khăn. */
const Scene1: React.FC<ShoesDryerProps> = (p) => {
  const f = useCurrentFrame();
  const scale = interpolate(f, [p.timing.zoomFrom, p.timing.zoomTo], [1, p.zoomScale], clamp);
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})`, transformOrigin: p.zoomOrigin }}>
      <SceneVideo src={p.scene1Src} volume={p.sceneVolume} />
    </AbsoluteFill>
  );
};

/** Tiêu đề sản phẩm + badge, nhảy vị trí đúng tại điểm cắt shot để không che mặt host. */
const TitleBlock: React.FC<ShoesDryerProps> = (p) => {
  const local = useCurrentFrame();
  const t = p.timing;
  const frame = local + t.titleFrom;
  const layout = [...p.titleLayouts].reverse().find((l) => frame >= l.from) ?? p.titleLayouts[0];
  const dur = t.titleTo - t.titleFrom;
  return (
    <SafeZone>
      <AbsoluteFill
        style={{
          justifyContent: "flex-start",
          alignItems: layout.align === "left" ? "flex-start" : "center",
          paddingTop: layout.top,
        }}
      >
        <TextPill fontSize={54} exitAt={dur} fitText={p.texts.productTitle}>
          {p.texts.productTitle}
        </TextPill>
        <Sequence from={t.badgeFrom - t.titleFrom} layout="none" name="Badge hẹn giờ">
          <TextPill
            fontSize={52}
            color="#1A1A1A"
            background="#FFD400"
            style={{ textShadow: "none", marginTop: 18 }}
            exitAt={t.titleTo - t.badgeFrom}
            fitText={p.texts.timerBadge}
          >
            {p.texts.timerBadge}
          </TextPill>
        </Sequence>
      </AbsoluteFill>
    </SafeZone>
  );
};

/** Khối giá: dòng giá vàng nổi bật (1 dòng, tự co chữ) + dòng CTA trắng. */
const PriceBlock: React.FC<{ price: string; cta: string }> = ({ price, cta }) => {
  const priceSize = useFitFontSize(price, 92, 880 - 120, 800);
  return (
    <TextPill
      fontSize={priceSize}
      color="#FFD400"
      background="rgba(0,0,0,0.62)"
      style={{ display: "flex", flexDirection: "column", alignItems: "center", lineHeight: 1.15, whiteSpace: "nowrap" }}
    >
      <span>{price}</span>
      <span style={{ fontSize: 56, color: "#FFFFFF", fontWeight: 700, marginTop: 8 }}>{cta}</span>
    </TextPill>
  );
};

export const ShoesDryerVideo: React.FC<ShoesDryerProps> = (props) => {
  const p = props;
  const t = p.timing;
  const N = p.crossfadeFrames;

  // Crossfade: cảnh vào bắt đầu sớm N frame và phủ dần lên N frame cuối của cảnh ra.
  // Hard cut: cảnh vào bắt đầu đúng mốc 300 / 600.
  const s2Start = p.transition1 === "crossfade" ? SCENE_LEN - N : SCENE_LEN;
  const s3Start = p.transition2 === "crossfade" ? 2 * SCENE_LEN - N : 2 * SCENE_LEN;
  const s3End = s3Start + SCENE_LEN; // nếu < 900 → giữ khung cuối (scene3 lúc này đã im lặng)

  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {/* ================= VIDEO ================= */}
      <Sequence from={0} durationInFrames={SCENE_LEN} name="Cảnh 1 – scene1.mp4">
        <Scene1 {...p} />
      </Sequence>

      <Sequence from={s2Start} durationInFrames={SCENE_LEN} name="Cảnh 2 – scene2.mp4">
        <FadeIn frames={p.transition1 === "crossfade" ? N : 0}>
          <SceneVideo src={p.scene2Src} volume={p.sceneVolume} />
        </FadeIn>
      </Sequence>

      <Sequence from={s3Start} durationInFrames={SCENE_LEN} name="Cảnh 3 – scene3.mp4">
        <FadeIn frames={p.transition2 === "crossfade" ? N : 0}>
          <SceneVideo src={p.scene3Src} volume={p.sceneVolume} style={{ filter: p.scene3Filter }} />
        </FadeIn>
      </Sequence>
      {s3End < TOTAL && (
        <Sequence from={s3End} durationInFrames={TOTAL - s3End} name="Giữ khung cuối">
          <Freeze frame={SCENE_LEN - 1}>
            <SceneVideo src={p.scene3Src} volume={0} muted style={{ filter: p.scene3Filter }} />
          </Freeze>
        </Sequence>
      )}

      {/* ================= CHỮ ================= */}
      {/* Cảnh 1: 0–90 để trống giữ hook; 90–300 caption vùng 1/3 dưới */}
      <Sequence from={t.introEnd} durationInFrames={SCENE_LEN - t.introEnd} name="Caption cảnh 1">
        <SafeZone>
          <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 60 }}>
            <TextPill fontSize={58} exitAt={SCENE_LEN - t.introEnd} fitText={p.texts.scene1Caption}>
              {p.texts.scene1Caption}
            </TextPill>
          </AbsoluteFill>
        </SafeZone>
      </Sequence>

      {/* Cảnh 2: tiêu đề + badge hẹn giờ ngay dưới; vị trí theo shot (props.titleLayouts) */}
      <Sequence from={t.titleFrom} durationInFrames={t.titleTo - t.titleFrom} name="Tiêu đề sản phẩm">
        <TitleBlock {...p} />
      </Sequence>

      {/* Cảnh 3: 600–750 caption sáng hôm sau */}
      <Sequence from={t.morningFrom} durationInFrames={t.priceFrom - t.morningFrom} name="Caption sáng hôm sau">
        <SafeZone>
          <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 60 }}>
            <TextPill fontSize={58} exitAt={t.priceFrom - t.morningFrom} fitText={p.texts.morningCaption}>
              {p.texts.morningCaption}
            </TextPill>
          </AbsoluteFill>
        </SafeZone>
      </Sequence>

      {/* 750–900: giá (dòng chính vàng) + CTA (dòng phụ) – đặt cao hơn để chừa chỗ cho mũi tên */}
      <Sequence from={t.priceFrom} durationInFrames={TOTAL - t.priceFrom} name="Giá + CTA">
        <SafeZone>
          <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 190 }}>
            <PriceBlock price={p.texts.priceLine} cta={p.texts.ctaLine} />
          </AbsoluteFill>
        </SafeZone>
      </Sequence>

      {/* 840–900: mũi tên góc dưới-trái, chỉ xuống vị trí nút giỏ hàng */}
      <Sequence from={t.arrowFrom} durationInFrames={TOTAL - t.arrowFrom} name="Mũi tên giỏ hàng">
        <AbsoluteFill>
          <div style={{ position: "absolute", left: SAFE.left + 10, bottom: SAFE.bottom - 10 }}>
            <BouncingArrow size={124} />
          </div>
        </AbsoluteFill>
      </Sequence>

      {/* ================= ÂM THANH ================= */}
      {p.bgmSrc && (
        <Audio
          src={staticFile(p.bgmSrc)}
          volume={(f) =>
            interpolate(f, [t.introEnd - 6, t.introEnd + 6], [p.bgmVolumeIntro, p.bgmVolume], clamp) *
            interpolate(f, [TOTAL - 20, TOTAL], [1, 0], clamp)
          }
        />
      )}
      {p.clickSrc && (
        <Sequence from={t.badgeFrom} durationInFrames={30} name="SFX click">
          <Audio src={staticFile(p.clickSrc)} volume={0.35} />
        </Sequence>
      )}
      {p.popSrc && (
        <Sequence from={t.arrowFrom} durationInFrames={30} name="SFX pop">
          <Audio src={staticFile(p.popSrc)} volume={0.3} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
};
