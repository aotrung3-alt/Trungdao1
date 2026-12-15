import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
Config.setOverwriteOutput(true);
Config.setCodec("h264");
Config.setCrf(16);
Config.setPixelFormat("yuv420p");
// Nếu máy không tải được Chrome Headless Shell, trỏ tới Chromium có sẵn:
// Config.setBrowserExecutable("/path/to/chrome-headless-shell");
