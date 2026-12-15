import { useEffect, useState } from "react";
import { continueRender, delayRender } from "remotion";
import { fitText } from "@remotion/layout-utils";
import fontsLoaded, { FONT_FAMILY } from "./fonts";

/**
 * Cỡ chữ lớn nhất (<= maxSize) để `text` nằm gọn trên 1 dòng trong `width` px.
 * Đợi font Be Vietnam Pro nạp xong rồi mới đo (delayRender) → kết quả ổn định khi render.
 */
export const useFitFontSize = (text: string, maxSize: number, width: number, weight: 700 | 800) => {
  const [handle] = useState(() => delayRender(`fit-text: ${text}`));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    fontsLoaded.then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);
  if (!ready || !text) return maxSize;
  const { fontSize } = fitText({
    text,
    withinWidth: width,
    fontFamily: FONT_FAMILY,
    fontWeight: String(weight),
  });
  return Math.floor(Math.min(maxSize, fontSize));
};
