import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

/** Mũi tên SVG vàng/trắng chỉ xuống, nhún lên xuống + nhấp nháy nhẹ. */
export const BouncingArrow: React.FC<{ size?: number }> = ({ size = 120 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 10, stiffness: 200, mass: 0.5 } });
  // chu kỳ 15 frame (0.5s): nhún trục Y
  const phase = (frame % 15) / 15;
  const dy = interpolate(Math.sin(phase * Math.PI * 2), [-1, 1], [-10, 14]);
  const blink = interpolate(Math.sin(phase * Math.PI * 2), [-1, 1], [0.7, 1]);

  return (
    <div
      style={{
        transform: `translateY(${dy}px) scale(${enter})`,
        opacity: blink,
        filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.55))",
        width: size,
        height: size,
      }}
    >
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <path
          d="M38 8 H62 V52 H82 L50 90 L18 52 H38 Z"
          fill="#FFD400"
          stroke="#FFFFFF"
          strokeWidth={5}
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
