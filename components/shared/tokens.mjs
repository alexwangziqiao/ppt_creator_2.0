const colors = Object.freeze({
  primary: "006EFF",
  secondary: "197ED9",
  darkBlue: "0048BF",
  accent: "ED7D31",
  cyan: "00CCE2",
  text: "2E2E38",
  mutedText: "697386",
  white: "FFFFFF",
  background: "F5F8FC",
  lightBlue: "EAF3FF",
  border: "D8E2F0",
});

const fontSizes = Object.freeze({
  deckTitle: 50,
  title: 35,
  subtitle: 24,
  body: 16,
  caption: 14,
  metric: 40,
  minimum: 16,
});

export const TOKENS = Object.freeze({
  slide: Object.freeze({ width: 1280, height: 720 }),
  colors,
  typeface: "微软雅黑",
  fontSizes,
  titleSize: fontSizes.title,
  bodySize: fontSizes.body,
  margins: Object.freeze({
    left: 72,
    right: 72,
    top: 56,
    bottom: 56,
    gutter: 24,
  }),
  radii: Object.freeze({
    small: 6,
    medium: 12,
    large: 20,
    pill: 999,
  }),
  lineWidths: Object.freeze({
    hairline: 1,
    regular: 2,
    strong: 4,
  }),
});
