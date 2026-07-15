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
    position: { left: 190, top: 44, width: 900, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  }, "component title");
}

export function renderFourStageLoop(slide, options = {}) {
  const componentId = "process-four-stage-loop-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const labels = optionList(options, ["stageLabels", "stages"], ["感知", "分析", "决策", "执行"], "stageLabels", 4);
  const details = optionList(options, ["nodeDetails"], ["捕捉经营信号", "形成机会判断", "匹配行动策略", "完成精准触达"], "nodeDetails", 4);
  const nodePositions = [
    { left: 510, top: 116, width: 260, height: 118 },
    { left: 856, top: 300, width: 260, height: 118 },
    { left: 510, top: 484, width: 260, height: 118 },
    { left: 164, top: 300, width: 260, height: 118 },
  ];
  const arrows = [
    { left: 748, top: 206, width: 210, height: 46, rotation: 28 },
    { left: 744, top: 468, width: 210, height: 46, rotation: 152 },
    { left: 322, top: 468, width: 210, height: 46, rotation: 208 },
    { left: 322, top: 206, width: 210, height: 46, rotation: 332 },
  ];

  addHeading(f, options, colors, "全域运营形成持续优化闭环");
  f.addShape("connector:ring", {
    geometry: "ellipse",
    position: { left: 356, top: 174, width: 568, height: 372 },
    fill: "none",
    line: { style: "solid", fill: colors.lightBlue, width: 18 },
  });
  arrows.forEach((position, index) => f.addShape(`connector:${index + 1}`, {
    geometry: "rightArrow",
    position,
    fill: index === 3 ? colors.accent : colors.primary,
  }));

  addStrictText(f, "center", {
    text: options.centerLabel ?? "运营中枢",
    position: { left: 500, top: 282, width: 280, height: 156 },
    geometry: "ellipse",
    fill: colors.darkBlue,
    fontSize: 28,
    color: colors.white,
    bold: true,
  }, "operating loop center label");
  labels.forEach((label, index) => {
    const position = nodePositions[index];
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position,
      fill: colors.white,
      line: { style: "solid", fill: index === 3 ? colors.accent : colors.primary, width: 2 },
      shadow: "shadow-sm",
    });
    addStrictText(f, `node:${index + 1}:node-title:text`, {
      text: label,
      position: { left: position.left + 18, top: position.top + 14, width: position.width - 36, height: 38 },
      fontSize: options.stageTitleFontSize ?? 21,
      color: index === 3 ? colors.accent : colors.darkBlue,
      bold: true,
    }, `loop stage ${index + 1}`);
    f.addText(`node:${index + 1}:detail`, {
      text: details[index],
      position: { left: position.left + 18, top: position.top + 56, width: position.width - 36, height: 44 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.mutedText,
    });
  });
  return f.finish();
}

export function renderResultStrip(slide, options = {}) {
  const componentId = "process-result-strip-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const labels = optionList(options, ["resultLabels"], ["覆盖客群", "响应效率", "业务转化"], "resultLabels", 3);
  const values = optionList(options, ["resultValues"], ["85%", "72%", "36%"], "resultValues", 3);

  addHeading(f, options, colors, "经营成果一屏呈现");
  f.addShape("strip-background", {
    geometry: "roundRect",
    position: { left: 98, top: 206, width: 1084, height: 310 },
    fill: colors.primary,
    line: { style: "solid", fill: colors.primary, width: 1 },
    shadow: "shadow-md",
  });
  labels.forEach((label, index) => {
    const left = 132 + index * 352;
    f.addShape(`result:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top: 254, width: 312, height: 214 },
      fill: colors.white,
      line: { style: "solid", fill: index === 2 ? colors.accent : colors.primary, width: 2 },
    });
    addStrictText(f, `result:${index + 1}:label`, {
      text: label,
      position: { left: left + 28, top: 282, width: 256, height: 42 },
      fontSize: 20,
      color: colors.mutedText,
      bold: true,
    }, `result ${index + 1} label`);
    addStrictText(f, `result:${index + 1}:value`, {
      text: values[index],
      position: { left: left + 28, top: 338, width: 256, height: 82 },
      fontSize: TOKENS.fontSizes.metric,
      color: index === 2 ? colors.accent : colors.primary,
      bold: true,
    }, `result ${index + 1} value`);
  });
  return f.finish();
}
