import { TOKENS } from "../shared/tokens.mjs";
import {
  addStrictText,
  componentFactory,
  optionList,
  palette,
} from "./_helpers.mjs";

function addHeading(factory, options, colors, fallback) {
  addStrictText(factory, "title", {
    text: options.title ?? fallback,
    position: { left: 190, top: 38, width: 900, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  }, "component title");
}

function loopNodes(factory, prefix, values, top, colors, accent = false) {
  const positions = [
    { left: 190, top: top + 22 },
    { left: 470, top: top - 34 },
    { left: 750, top: top - 34 },
    { left: 1030, top: top + 22 },
  ];
  values.forEach((label, index) => {
    const position = positions[index];
    factory.addShape(`node:${prefix}:${index + 1}:circle`, {
      geometry: "ellipse",
      position: { left: position.left - 68, top: position.top - 44, width: 136, height: 88 },
      fill: colors.white,
      line: { style: "solid", fill: accent ? colors.accent : colors.primary, width: 2 },
      shadow: "shadow-sm",
    });
    addStrictText(factory, `${prefix}:${index + 1}:node-title:text`, {
      text: label,
      position: { left: position.left - 56, top: position.top - 22, width: 112, height: 44 },
      fontSize: 19,
      color: accent ? colors.accent : colors.darkBlue,
      bold: true,
    }, `${prefix} node ${index + 1}`);
  });
}

export function renderDualLoop(slide, options = {}) {
  const componentId = "process-dual-loop-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const upper = optionList(options, ["upperNodes", "upper"], ["感知", "分析", "决策", "执行"], "upper", 4);
  const lower = optionList(options, ["lowerNodes", "lower"], ["反馈", "学习", "优化", "复盘"], "lower", 4);
  const labels = optionList(options, ["loopLabels"], ["经营闭环", "能力闭环"], "loopLabels", 2);

  addHeading(f, options, colors, "双轨机制协同保障持续运营");
  // Both editable ellipse loops and their directional arrows precede all nodes.
  f.addShape("connector:upper-loop", {
    geometry: "ellipse",
    position: { left: 142, top: 134, width: 996, height: 204 },
    fill: "none",
    line: { style: "solid", fill: colors.primary, width: 8 },
  });
  f.addShape("connector:lower-loop", {
    geometry: "ellipse",
    position: { left: 142, top: 398, width: 996, height: 204 },
    fill: "none",
    line: { style: "solid", fill: colors.accent, width: 8 },
  });
  f.addShape("connector:upper-arrow", {
    geometry: "rightArrow",
    position: { left: 946, top: 166, width: 124, height: 34 },
    fill: colors.primary,
  });
  f.addShape("connector:lower-arrow", {
    geometry: "rightArrow",
    position: { left: 210, top: 546, width: 124, height: 34, rotation: 180 },
    fill: colors.accent,
  });

  addStrictText(f, "upper-label", {
    text: labels[0],
    position: { left: 548, top: 244, width: 184, height: 42 },
    fontSize: 20,
    color: colors.primary,
    bold: true,
  }, "upper loop label");
  addStrictText(f, "lower-label", {
    text: labels[1],
    position: { left: 548, top: 506, width: 184, height: 42 },
    fontSize: 20,
    color: colors.accent,
    bold: true,
  }, "lower loop label");
  loopNodes(f, "upper", upper, 210, colors, false);
  loopNodes(f, "lower", lower, 474, colors, true);
  return f.finish();
}

export function renderLoopNodeRing(slide, options = {}) {
  const componentId = "process-loop-node-ring-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const labels = optionList(options, ["nodeLabels", "nodes"], ["规划", "执行", "评估", "改进"], "nodeLabels", 4);
  const positions = [
    { left: 530, top: 112, width: 220, height: 92 },
    { left: 882, top: 314, width: 220, height: 92 },
    { left: 530, top: 516, width: 220, height: 92 },
    { left: 178, top: 314, width: 220, height: 92 },
  ];
  const arrows = [
    { left: 748, top: 202, width: 210, height: 44, rotation: 30 },
    { left: 748, top: 474, width: 210, height: 44, rotation: 150 },
    { left: 322, top: 474, width: 210, height: 44, rotation: 210 },
    { left: 322, top: 202, width: 210, height: 44, rotation: 330 },
  ];

  addHeading(f, options, colors, "环形路径推动持续改进");
  f.addShape("connector:ring", {
    geometry: "ellipse",
    position: { left: 336, top: 168, width: 608, height: 384 },
    fill: "none",
    line: { style: "solid", fill: colors.lightBlue, width: 18 },
  });
  arrows.forEach((position, index) => f.addShape(`connector:${index + 1}`, {
    geometry: "rightArrow",
    position,
    fill: index === 3 ? colors.accent : colors.primary,
  }));
  addStrictText(f, "center", {
    text: options.centerLabel ?? "持续运营",
    position: { left: 500, top: 258, width: 280, height: 204 },
    geometry: "ellipse",
    fill: colors.darkBlue,
    fontSize: 30,
    color: colors.white,
    bold: true,
  }, "ring center label");
  labels.forEach((label, index) => {
    const position = positions[index];
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position,
      fill: colors.white,
      line: { style: "solid", fill: index === 3 ? colors.accent : colors.primary, width: 2 },
      shadow: "shadow-sm",
    });
    addStrictText(f, `node:${index + 1}:node-title:text`, {
      text: label,
      position: { left: position.left + 18, top: position.top + 20, width: position.width - 36, height: 52 },
      fontSize: 21,
      color: index === 3 ? colors.accent : colors.darkBlue,
      bold: true,
    }, `ring node ${index + 1}`);
  });
  return f.finish();
}
