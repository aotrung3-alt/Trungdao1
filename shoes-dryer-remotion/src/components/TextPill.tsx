import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_FAMILY } from "../fonts";
import { useFitFontSize } from "../useFitFontSize";

type Props = {
  children: React.ReactNode;
  /** frame (cục bộ trong Sequence) bắt đầu hiện */
  enterAt?: number;
  /** tổng độ dài hiển thị (frame cục bộ) để fade-out 5 frame cuối; bỏ trống = không fade-out */
  exitAt?: number;
  fontSize?: number;
  fontWeight?: 700 | 800;
  color?: string;
  background?: string;
  bounce?: boolean;
  style?: React.CSSProperties;
  /** Nếu có: tự giảm cỡ chữ để `fitText` nằm trên 1 dòng trong `fitWidth` px (tính cả padding). */
  fitText?: string;
  fitWidth?: number;
};

/** Khung chữ bo góc 12px, nền rgba(0,0,0,0.55), viền bóng đen mềm, xuất hiện bằng spring nảy nhẹ. */
export const TextPill: React.FC<Props> = ({
  children,
  enterAt = 0,
  exitAt,
  fontSize = 56,
  fontWeight = 800,
  color = "#FFFFFF",
  background = "rgba(0,0,0,0.55)",
  bounce = true,
  style,
  fitText,
  fitWidth = 880,
}) => {
  const fitted = useFitFontSize(fitText ?? "", fontSize, fitWidth - fontSize * 1.1, fontWeight);
  if (fitText) fontSize = fitted;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({
    frame: frame - enterAt,
    fps,
    config: bounce ? { damping: 11, stiffness: 170, mass: 0.6 } : { damping: 200 },
  });
  const scale = interpolate(s, [0, 1], [0.82, 1]);
  const y = interpolate(s, [0, 1], [24, 0]);
  const opacityIn = interpolate(frame - enterAt, [0, 4], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacityOut =
    exitAt === undefined
      ? 1
      : interpolate(frame, [exitAt - 5, exitAt], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

  return (
    <div
      style={{
        display: "inline-block",
        padding: `${Math.round(fontSize * 0.28)}px ${Math.round(fontSize * 0.5)}px`,
        borderRadius: 12,
        background,
        color,
        fontFamily: FONT_FAMILY,
        fontWeight,
        fontSize,
        lineHeight: 1.25,
        letterSpacing: 0.2,
        textAlign: "center",
        textShadow: "0 2px 6px rgba(0,0,0,0.65), 0 0 2px rgba(0,0,0,0.8)",
        boxShadow: "0 6px 18px rgba(0,0,0,0.25)",
        transform: `translateY(${y}px) scale(${scale})`,
        opacity: opacityIn * opacityOut,
        whiteSpace: fitText ? "nowrap" : "pre-wrap",
        ...style,
      }}
    >
      {children}
    </div>
  );
};
