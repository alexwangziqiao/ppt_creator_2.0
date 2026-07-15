import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

export function renderMultilayerFoundation(slide, options = {}) {
  const componentId = "relation-multilayer-foundation-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const layers = [
    ...list(options.layerLabels ?? options.items ?? options.labels, ["业务场景", "数据产品", "分析能力"]).slice(0, 3),
    options.foundationLabel ?? "数据与技术底座",
  ];
  const widths = [760, 860, 960, 1080];
  const lefts = widths.map((width) => (TOKENS.slide.width - width) / 2);

  // Directional spine is authored before the layer nodes.
  f.addShape("connector:spine", {
    geometry: "downArrow",
    position: { left: 610, top: 118, width: 60, height: 420 },
    fill: colors.lightBlue,
    line: { style: "solid", fill: colors.border, width: 1 },
  });
  layers.slice(0, 4).forEach((label, index) => {
    const top = 126 + index * 112;
    f.addText(`node:${index + 1}`, {
      text: label,
      position: { left: lefts[index], top, width: widths[index], height: 78 },
      geometry: "roundRect",
      fill: index === 3 ? colors.darkBlue : index === 0 ? colors.primary : colors.white,
      line: { style: "solid", fill: index === 3 ? colors.darkBlue : colors.primary, width: 2 },
      fontSize: index === 3 ? TOKENS.fontSizes.subtitle : 22,
      color: index === 0 || index === 3 ? colors.white : colors.darkBlue,
      bold: true,
      shadow: index === 3 ? undefined : "shadow-sm",
    });
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}
export function renderCapabilityFlywheel(slide, options = {}) {
  const componentId = "relation-capability-flywheel-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const items = list(options.nodeLabels ?? options.items ?? options.labels, ["洞察需求", "建设能力", "支撑经营", "复盘优化"]);
  const nodePositions = [
    { left: 530, top: 92, width: 220, height: 80 },
    { left: 870, top: 306, width: 220, height: 80 },
    { left: 530, top: 520, width: 220, height: 80 },
    { left: 190, top: 306, width: 220, height: 80 },
  ];
  const arrows = [
    { left: 738, top: 170, width: 230, height: 52, rotation: 32 },
    { left: 858, top: 420, width: 230, height: 52, rotation: 145 },
    { left: 312, top: 478, width: 230, height: 52, rotation: 212 },
    { left: 192, top: 218, width: 230, height: 52, rotation: 325 },
  ];

  // Flywheel arrows precede every node.
  arrows.forEach((position, index) => f.addShape(`connector:${index + 1}`, {
    geometry: "rightArrow",
    position,
    fill: index % 2 ? colors.secondary : colors.primary,
    line: { style: "solid", fill: "none", width: 0 },
  }));
  f.addText("center", {
    text: options.centerLabel ?? "能力飞轮",
    position: { left: 490, top: 260, width: 300, height: 170 },
    geometry: "ellipse",
    fill: colors.darkBlue,
    fontSize: 30,
    color: colors.white,
    bold: true,
  });
  items.slice(0, 4).forEach((label, index) => f.addText(`node:${index + 1}`, {
    text: label,
    position: nodePositions[index],
    geometry: "roundRect",
    fill: colors.white,
    line: { style: "solid", fill: index % 2 ? colors.secondary : colors.primary, width: 2 },
    fontSize: 20,
    color: colors.darkBlue,
    bold: true,
    shadow: "shadow-sm",
  }));
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}

export function renderThreeLayerArchitecture(slide, options = {}) {
  const componentId = "relation-three-layer-architecture-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const nestedLayers = list(options.items, [
    { title: "业务应用层", items: ["客户经营", "风险管理", "运营决策"] },
    { title: "能力服务层", items: ["标签服务", "模型服务", "策略服务"] },
    { title: "数据基础层", items: ["数据资产", "指标体系", "技术平台"] },
  ]);
  const layerLabels = list(options.layerLabels, nestedLayers.map((layer) => layer.title));
  const rawItemLabels = list(options.itemLabels, nestedLayers.map((layer) => layer.items));
  const itemLabels = Array.isArray(rawItemLabels[0])
    ? rawItemLabels
    : [rawItemLabels.slice(0, 3), rawItemLabels.slice(3, 6), rawItemLabels.slice(6, 9)];
  const layers = nestedLayers.map((layer, index) => ({
    title: layerLabels[index] ?? layer.title,
    items: Array.isArray(itemLabels[index]) ? itemLabels[index] : layer.items,
  }));

  f.addShape("connector:1", {
    geometry: "downArrow",
    position: { left: 598, top: 230, width: 84, height: 58 },
    fill: colors.accent,
  });
  f.addShape("connector:2", {
    geometry: "downArrow",
    position: { left: 598, top: 438, width: 84, height: 58 },
    fill: colors.accent,
  });
  layers.slice(0, 3).forEach((layer, row) => {
    const top = 90 + row * 208;
    f.addText(`node:${row + 1}:label`, {
      text: layer.title ?? `第${row + 1}层`,
      position: { left: 88, top, width: 210, height: 142 },
      geometry: "roundRect",
      fill: row === 2 ? colors.darkBlue : colors.primary,
      fontSize: TOKENS.fontSizes.subtitle,
      color: colors.white,
      bold: true,
    });
    const values = list(layer.items, ["能力一", "能力二", "能力三"]);
    values.slice(0, 3).forEach((label, column) => f.addText(`node:${row + 1}:${column + 1}`, {
      text: label,
      position: { left: 330 + column * 282, top: top + 18, width: 240, height: 106 },
      geometry: "roundRect",
      fill: row === 2 ? colors.lightBlue : colors.white,
      line: { style: "solid", fill: row === 2 ? colors.darkBlue : colors.border, width: 1.5 },
      fontSize: 20,
      color: colors.darkBlue,
      bold: true,
      shadow: "shadow-sm",
    }));
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}
