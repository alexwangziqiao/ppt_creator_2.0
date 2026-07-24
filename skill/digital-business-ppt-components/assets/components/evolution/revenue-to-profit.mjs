import { TOKENS } from "../shared/tokens.mjs";
import {
  addStrictText,
  componentFactory,
  optionList,
  palette,
} from "./_helpers.mjs";

export function renderRevenueToProfit(slide, options = {}) {
  const componentId = "evolution-revenue-to-profit-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const stages = optionList(options, ["stageTitles", "stages"], ["规模增收", "结构调优", "效益提升", "创利转型"], "stages", 4);
  const descriptions = optionList(options, ["stageDescriptions"], [
    "以规模扩张带动收入增长",
    "以结构优化改善收入质量",
    "以精细运营提升经营效益",
    "以创利能力重塑经营模式",
  ], "stageDescriptions", 4);
  const trends = optionList(options, ["trendLabels"], ["收入规模", "收入质量", "经营效益", "创利水平"], "trendLabels", 4);
  const cardWidth = 260;
  const gap = 28;
  const start = 78;

  addStrictText(f, "title", {
    text: options.title ?? "从增收向创利的转型演进",
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  }, "component title");

  // Ascending trend connectors are authored before every stage node.
  for (let index = 0; index < 3; index += 1) {
    f.addShape(`connector:${index + 1}`, {
      geometry: "rightArrow",
      position: { left: start + cardWidth + index * (cardWidth + gap) - 2, top: 340 - index * 44, width: gap + 18, height: 40 },
      fill: colors.accent,
    });
  }

  stages.forEach((stage, index) => {
    const left = start + index * (cardWidth + gap);
    const top = 380 - index * 60;
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top, width: cardWidth, height: 230 },
      fill: index === 3 ? colors.darkBlue : colors.white,
      line: { style: "solid", fill: index === 3 ? colors.darkBlue : colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    addStrictText(f, `node:${index + 1}:stage-title:text`, {
      text: stage,
      position: { left: left + 20, top: top + 18, width: cardWidth - 40, height: 44 },
      fontSize: options.stageTitleFontSize ?? 22,
      color: index === 3 ? colors.white : colors.darkBlue,
      bold: true,
    }, `stage ${index + 1} title`);
    addStrictText(f, `node:${index + 1}:trend`, {
      text: trends[index],
      position: { left: left + 20, top: top + 70, width: cardWidth - 40, height: 36 },
      fontSize: TOKENS.fontSizes.body,
      color: index === 3 ? colors.accent : colors.primary,
      bold: true,
    }, `stage ${index + 1} trend`);
    f.addText(`node:${index + 1}:description`, {
      text: descriptions[index],
      position: { left: left + 24, top: top + 116, width: cardWidth - 48, height: 96 },
      fontSize: TOKENS.fontSizes.body,
      color: index === 3 ? colors.lightBlue : colors.mutedText,
    });
  });
  return f.finish();
}
