import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

/** Be Vietnam Pro (đủ dấu tiếng Việt) – nạp từ public/fonts, không phụ thuộc mạng khi render. */
export const FONT_FAMILY = "Be Vietnam Pro";

const fontsLoaded = Promise.all([
  loadFont({ family: FONT_FAMILY, url: staticFile("fonts/BeVietnamPro-Bold.ttf"), weight: "700" }),
  loadFont({ family: FONT_FAMILY, url: staticFile("fonts/BeVietnamPro-ExtraBold.ttf"), weight: "800" }),
]);

export default fontsLoaded;
