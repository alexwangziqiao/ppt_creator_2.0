import { TOKENS } from "../shared/tokens.mjs";
import {
  addStrictText,
  componentFactory,
  optionList,
  palette,
} from "./_helpers.mjs";

export function renderStrategyPath(slide, options = {}) {
  const componentId = "process-strategy-path-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const stages = optionList(options, ["pathStages", "stages"], ["夯实基础", "重点突破", "全面推进", "深化提升", "持续领先"], "pathStages", 5);
  const descriptions = optionList(options, ["stageDescriptions"], [
    "补齐能力短板",
    "聚焦关键领域",
    "复制成熟经验",
    "优化经营质量",
    "形成长效机制",
  ], "stageDescriptions", 5);
  const milestones = optionList(options, ["milestoneLabels"], ["起步", "突破", "推广", "深化", "领先"], "milestoneLabels", 5);
  const cardWidth = 208;
  const gap = 22;
  const start = (TOKENS.slide.width - cardWidth * 5 - gap * 4) / 2;

  addStrictText(f, "title", {
    text: options.title ?? "发展思路与战略路径",
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  }, "component title");

  // The ascending path connectors precede every stage node.
  f.addShape("connector:path", {
    geometry: "rightArrow",
    position: { left: start - 10, top: 586, width: cardWidth * 5 + gap * 4 + 20, height: 44 },
    fill: colors.primary,
  });
  for (let index = 0; index < 4; index += 1) {
    f.addShape(`connector:step:${index + 1}`, {
      geometry: "upArrow",
      position: { left: start + (index + 1) * (cardWidth + gap) - gap / 2 - 14, top: 480 - (index + 1) * 44, width: 28, height: 60 },
      fill: colors.accent,
    });
  }

  stages.forEach((stage, index) => {
    const left = start + index * (cardWidth + gap);
    const top = 400 - index * 44;
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top, width: cardWidth, height: 168 },
      fill: colors.white,
      line: { style: "solid", fill: index === 4 ? colors.accent : colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    addStrictText(f, `node:${index + 1}:milestone`, {
      text: milestones[index],
      position: { left: left + 16, top: top + 12, width: 80, height: 32 },
      geometry: "roundRect",
      fill: index === 4 ? colors.accent : colors.lightBlue,
      fontSize: TOKENS.fontSizes.body,
      color: index === 4 ? colors.white : colors.primary,
      bold: true,
    }, `stage ${index + 1} milestone`);
    addStrictText(f, `node:${index + 1}:stage-title:text`, {
      text: stage,
      position: { left: left + 14, top: top + 56, width: cardWidth - 28, height: 42 },
      fontSize: options.stageTitleFontSize ?? 21,
      color: colors.darkBlue,
      bold: true,
    }, `stage ${index + 1} title`);
    f.addText(`node:${index + 1}:description`, {
      text: descriptions[index],
      position: { left: left + 18, top: top + 106, width: cardWidth - 36, height: 52 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.mutedText,
    });
  });
  return f.finish();
}
