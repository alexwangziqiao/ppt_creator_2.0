import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

function wheelGeometry(center, reverse) {
  const positions = [
    { left: center.left + 110, top: center.top - 130, width: 210, height: 70 },
    { left: center.left + 300, top: center.top + 42, width: 210, height: 70 },
    { left: center.left + 110, top: center.top + 214, width: 210, height: 70 },
    { left: center.left - 80, top: center.top + 42, width: 210, height: 70 },
  ];
  const arrows = [
    { left: center.left + 285, top: center.top - 35, width: 120, height: 36, rotation: reverse ? 145 : 35 },
    { left: center.left + 285, top: center.top + 174, width: 120, height: 36, rotation: reverse ? 215 : 145 },
    { left: center.left + 5, top: center.top + 174, width: 120, height: 36, rotation: reverse ? 325 : 215 },
    { left: center.left + 5, top: center.top - 35, width: 120, height: 36, rotation: reverse ? 35 : 325 },
  ];
  return { positions, arrows };
}

function addWheelConnectors(f, prefix, center, colors, reverse = false) {
  const { arrows } = wheelGeometry(center, reverse);
  arrows.forEach((position, index) => f.addShape(`connector:${prefix}:${index + 1}`, {
    geometry: "rightArrow",
    position,
    fill: reverse ? colors.cyan : colors.primary,
  }));
}

function addWheelNodes(f, prefix, center, items, centerLabel, colors, reverse = false) {
  const { positions } = wheelGeometry(center, reverse);
  items.slice(0, 4).forEach((label, index) => f.addText(`node:${prefix}:${index + 1}`, {
    text: label,
    position: positions[index],
    geometry: "roundRect",
    fill: colors.white,
    line: { style: "solid", fill: reverse ? colors.cyan : colors.primary, width: 2 },
    fontSize: 18,
    color: colors.darkBlue,
    bold: true,
    shadow: "shadow-sm",
  }));
  f.addText(`center:${prefix}`, {
    text: centerLabel,
    position: { left: center.left + 105, top: center.top + 46, width: 220, height: 150 },
    geometry: "ellipse",
    fill: reverse ? colors.cyan : colors.darkBlue,
    fontSize: 26,
    color: colors.white,
    bold: true,
  });
}

export function renderDualFlywheel(slide, options = {}) {
  const componentId = "relation-dual-flywheel-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const leftItems = list(options.leftNodes ?? options.leftItems ?? options.items?.[0], ["发现机会", "制定策略", "精准执行", "衡量成效"]);
  const rightItems = list(options.rightNodes ?? options.rightItems ?? options.items?.[1], ["沉淀数据", "复用资产", "优化产品", "提升能力"]);
  const centerLabels = list(options.centerLabels, ["业务增长", "能力进化"]);

  f.addShape("connector:bridge", {
    geometry: "leftRightArrow",
    position: { left: 565, top: 327, width: 150, height: 58 },
    fill: colors.accent,
  });
  addWheelConnectors(f, "business", { left: 100, top: 220 }, colors, false);
  addWheelConnectors(f, "capability", { left: 700, top: 220 }, colors, true);
  addWheelNodes(f, "business", { left: 100, top: 220 }, leftItems, centerLabels[0] ?? "业务增长", colors, false);
  addWheelNodes(f, "capability", { left: 700, top: 220 }, rightItems, centerLabels[1] ?? "能力进化", colors, true);
  f.addText("title", {
    text: options.title ?? "业务增长与能力进化相互驱动",
    position: { left: 250, top: 34, width: 780, height: 54 },
    fontSize: 30,
    color: colors.darkBlue,
    bold: true,
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}

export function renderValueChain(slide, options = {}) {
  const componentId = "relation-value-chain-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const items = list(options.stageLabels ?? options.items ?? options.labels, ["识别需求", "形成洞察", "配置策略", "触达客户", "评估结果"]);
  const descriptions = list(options.descriptions, ["明确问题", "提炼机会", "形成方案", "协同执行", "复盘优化"]);
  const width = 190;
  const gap = 34;
  const start = 64;

  items.slice(0, 5).forEach((_, index) => {
    if (index === 4) return;
    f.addShape(`connector:${index + 1}`, {
      geometry: "rightArrow",
      position: { left: start + width + index * (width + gap) - 8, top: 318, width: gap + 22, height: 46 },
      fill: colors.accent,
    });
  });
  items.slice(0, 5).forEach((label, index) => {
    const left = start + index * (width + gap);
    f.addText(`node:${index + 1}:step`, {
      text: `0${index + 1}`,
      position: { left: left + 66, top: 184, width: 58, height: 58 },
      geometry: "ellipse",
      fill: index === 4 ? colors.accent : colors.primary,
      fontSize: 18,
      color: colors.white,
      bold: true,
    });
    f.addText(`node:${index + 1}:card`, {
      text: `${label}\n${descriptions[index] ?? ""}`,
      position: { left, top: 270, width, height: 146 },
      geometry: "roundRect",
      fill: colors.white,
      line: { style: "solid", fill: index === 4 ? colors.accent : colors.primary, width: 2 },
      fontSize: 21,
      color: colors.darkBlue,
      bold: true,
      shadow: "shadow-sm",
    });
  });
  f.addText("conclusion", {
    text: options.conclusion ?? "以结果反馈持续驱动价值链优化",
    position: { left: 280, top: 500, width: 720, height: 72 },
    geometry: "roundRect",
    fill: colors.darkBlue,
    fontSize: TOKENS.fontSizes.subtitle,
    color: colors.white,
    bold: true,
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}
