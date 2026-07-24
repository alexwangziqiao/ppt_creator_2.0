import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

export function renderThreeOrientationCards(slide, options = {}) {
  const componentId = "relation-three-orientation-cards-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const titles = list(options.cardTitles ?? options.items ?? options.labels, ["规模导向", "效益导向", "质量导向"]).slice(0, 3);
  const descriptions = list(options.cardDescriptions, [
    "以规模增长为核心目标",
    "以效益提升为核心目标",
    "以质量改善为核心目标",
  ]).slice(0, 3);
  const badges = list(options.badgeValues, ["示例A", "示例B", "示例C"]).slice(0, 3);
  const cardWidth = 340;
  const gap = 40;
  const start = (TOKENS.slide.width - cardWidth * 3 - gap * 2) / 2;

  f.addText("title", {
    text: options.title ?? "三类经营导向对比",
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  });
  titles.forEach((title, index) => {
    const left = start + index * (cardWidth + gap);
    const primary = index === 1;
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top: 150, width: cardWidth, height: 400 },
      fill: primary ? colors.darkBlue : colors.white,
      line: { style: "solid", fill: primary ? colors.darkBlue : colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    f.addText(`node:${index + 1}:badge`, {
      text: badges[index] ?? `示例${index + 1}`,
      position: { left: left + 110, top: 178, width: 120, height: 40 },
      geometry: "roundRect",
      fill: primary ? colors.accent : colors.lightBlue,
      fontSize: TOKENS.fontSizes.body,
      color: primary ? colors.white : colors.primary,
      bold: true,
    });
    f.addText(`node:${index + 1}:card-title`, {
      text: title,
      position: { left: left + 30, top: 246, width: cardWidth - 60, height: 52 },
      fontSize: TOKENS.fontSizes.subtitle,
      color: primary ? colors.white : colors.darkBlue,
      bold: true,
    });
    f.addText(`node:${index + 1}:description`, {
      text: descriptions[index] ?? "",
      position: { left: left + 34, top: 326, width: cardWidth - 68, height: 160 },
      fontSize: TOKENS.fontSizes.body,
      color: primary ? colors.lightBlue : colors.mutedText,
    });
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}
