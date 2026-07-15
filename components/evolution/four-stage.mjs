import { TOKENS } from "../shared/tokens.mjs";
import {
  addStrictText,
  componentFactory,
  optionList,
  palette,
} from "./_helpers.mjs";

const DEFAULT_TITLES = ["需求识别", "洞察形成", "策略配置", "持续优化"];
const DEFAULT_DESCRIPTIONS = ["聚焦关键经营问题", "汇聚信息形成判断", "匹配行动与资源", "复盘结果沉淀能力"];
const DEFAULT_ICONS = ["需", "察", "策", "优"];

function addComponentHeading(factory, options, colors, fallback) {
  addStrictText(factory, "title", {
    text: options.title ?? fallback,
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  }, "component title");
}
export function renderFourStageCards(slide, options = {}) {
  const componentId = "evolution-four-stage-cards-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const titles = optionList(options, ["stageTitles", "stages"], DEFAULT_TITLES, "stages", 4);
  const descriptions = optionList(options, ["stageDescriptions"], DEFAULT_DESCRIPTIONS, "stageDescriptions", 4);
  const icons = optionList(options, ["stageIcons"], DEFAULT_ICONS, "stageIcons", 4);
  const cardWidth = 260;
  const gap = 28;
  const start = 78;

  addComponentHeading(f, options, colors, "四阶段演进路径");

  // Directional arrows are authored before every stage node.
  for (let index = 0; index < 3; index += 1) {
    f.addShape(`connector:${index + 1}`, {
      geometry: "rightArrow",
      position: { left: start + cardWidth + index * (cardWidth + gap) - 2, top: 316, width: gap + 18, height: 42 },
      fill: colors.accent,
    });
  }

  titles.forEach((title, index) => {
    const left = start + index * (cardWidth + gap);
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top: 150, width: cardWidth, height: 430 },
      fill: colors.white,
      line: { style: "solid", fill: index === 3 ? colors.accent : colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    addStrictText(f, `node:${index + 1}:number`, {
      text: String(index + 1).padStart(2, "0"),
      position: { left: left + 18, top: 166, width: 58, height: 36 },
      fontSize: TOKENS.fontSizes.body,
      color: index === 3 ? colors.accent : colors.primary,
      bold: true,
      alignment: "left",
    }, `stage ${index + 1} number`);
    addStrictText(f, `node:${index + 1}:stage-title:text`, {
      text: title,
      position: { left: left + 24, top: 216, width: cardWidth - 48, height: 46 },
      fontSize: options.stageTitleFontSize ?? 22,
      color: colors.darkBlue,
      bold: true,
    }, `stage ${index + 1} title`);
    addStrictText(f, `node:${index + 1}:icon`, {
      text: icons[index],
      position: { left: left + 82, top: 286, width: 96, height: 96 },
      geometry: "ellipse",
      fill: index === 3 ? colors.accent : colors.primary,
      fontSize: 28,
      color: colors.white,
      bold: true,
    }, `stage ${index + 1} icon`);
    f.addText(`node:${index + 1}:description`, {
      text: descriptions[index],
      position: { left: left + 28, top: 414, width: cardWidth - 56, height: 92 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.mutedText,
    });
  });
  return f.finish();
}

export function renderProgressArrow(slide, options = {}) {
  const componentId = "evolution-progress-arrow-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const labels = optionList(options, ["stageLabels", "stages"], ["起步", "成长", "成熟", "跃迁"], "stageLabels", 4);

  addComponentHeading(f, options, colors, "能力逐级推进并持续跃迁");
  f.addShape("connector:progress", {
    geometry: "rightArrow",
    position: { left: 86, top: 284, width: 1108, height: 150 },
    fill: colors.primary,
    line: { style: "solid", fill: colors.primary, width: 1 },
  });
  f.addShape("connector:accent", {
    geometry: "rightArrow",
    position: { left: 86, top: 434, width: 1108, height: 20 },
    fill: colors.accent,
  });

  labels.forEach((label, index) => {
    const left = 116 + index * 264;
    addStrictText(f, `node:${index + 1}:number`, {
      text: String(index + 1),
      position: { left, top: 304, width: 70, height: 70 },
      geometry: "ellipse",
      fill: colors.white,
      fontSize: 24,
      color: colors.primary,
      bold: true,
    }, `stage ${index + 1} number`);
    addStrictText(f, `node:${index + 1}:stage-title:text`, {
      text: label,
      position: { left: left + 82, top: 312, width: 150, height: 54 },
      fontSize: options.stageTitleFontSize ?? 20,
      color: colors.white,
      bold: true,
    }, `stage ${index + 1} label`);
  });
  addStrictText(f, "progress-label", {
    text: options.progressLabel ?? "能力逐级演进",
    position: { left: 396, top: 500, width: 488, height: 48 },
    fontSize: 22,
    color: colors.darkBlue,
    bold: true,
  }, "progress label");
  return f.finish();
}
