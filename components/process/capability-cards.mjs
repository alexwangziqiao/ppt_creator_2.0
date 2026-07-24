import { TOKENS } from "../shared/tokens.mjs";
import {
  addStrictText,
  componentFactory,
  optionList,
  palette,
} from "./_helpers.mjs";

export function renderFourCapabilityCards(slide, options = {}) {
  const componentId = "process-four-capability-cards-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const titles = optionList(options, ["cardTitles", "cards"], ["专业化", "标准化", "数字化", "协同化"], "cardTitles", 4);
  const descriptions = optionList(options, ["cardDescriptions"], [
    "提升队伍专业能力",
    "统一作业与服务标准",
    "强化数字工具应用",
    "深化跨条线协同联动",
  ], "cardDescriptions", 4);
  const tags = optionList(options, ["cardTags"], ["能力", "标准", "工具", "协同"], "cardTags", 4);
  const cardWidth = 260;
  const gap = 28;
  const start = 78;

  addStrictText(f, "title", {
    text: options.title ?? "队伍建设四化能力",
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  }, "component title");

  titles.forEach((title, index) => {
    const left = start + index * (cardWidth + gap);
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top: 170, width: cardWidth, height: 380 },
      fill: colors.white,
      line: { style: "solid", fill: index === 0 ? colors.primary : colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    addStrictText(f, `node:${index + 1}:tag`, {
      text: tags[index],
      position: { left: left + 90, top: 200, width: 80, height: 80 },
      geometry: "ellipse",
      fill: index === 0 ? colors.primary : colors.secondary,
      fontSize: 24,
      color: colors.white,
      bold: true,
    }, `card ${index + 1} tag`);
    addStrictText(f, `node:${index + 1}:card-title:text`, {
      text: title,
      position: { left: left + 24, top: 306, width: cardWidth - 48, height: 48 },
      fontSize: options.cardTitleFontSize ?? TOKENS.fontSizes.subtitle,
      color: colors.darkBlue,
      bold: true,
    }, `card ${index + 1} title`);
    f.addText(`node:${index + 1}:description`, {
      text: descriptions[index],
      position: { left: left + 28, top: 380, width: cardWidth - 56, height: 110 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.mutedText,
    });
  });
  return f.finish();
}
