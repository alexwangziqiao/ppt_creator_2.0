import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

function renderFormulaTree(slide, options, componentId, fallbackTitle, defaults) {
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const root = options.formulaRoot ?? defaults.root;
  const nodes = list(options.formulaNodes ?? options.items ?? options.labels, defaults.nodes).slice(0, 3);
  const factors = list(options.factorLabels, defaults.factors).slice(0, 3);
  const nodeWidth = 300;
  const gap = 42;
  const start = (TOKENS.slide.width - nodeWidth * 3 - gap * 2) / 2;

  // Directional connectors are authored before every node.
  f.addShape("connector:root", {
    geometry: "downArrow",
    position: { left: 610, top: 196, width: 60, height: 58 },
    fill: colors.accent,
  });
  for (let index = 0; index < 3; index += 1) {
    f.addShape(`connector:factor:${index + 1}`, {
      geometry: "downArrow",
      position: { left: start + index * (nodeWidth + gap) + nodeWidth / 2 - 18, top: 398, width: 36, height: 44 },
      fill: colors.lightBlue,
      line: { style: "solid", fill: colors.border, width: 1 },
    });
  }

  f.addText("title", {
    text: options.title ?? fallbackTitle,
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  });
  f.addText("node:root", {
    text: root,
    position: { left: 340, top: 118, width: 600, height: 72 },
    geometry: "roundRect",
    fill: colors.darkBlue,
    fontSize: TOKENS.fontSizes.subtitle,
    color: colors.white,
    bold: true,
  });
  nodes.forEach((label, index) => {
    f.addText(`node:${index + 1}`, {
      text: label,
      position: { left: start + index * (nodeWidth + gap), top: 268, width: nodeWidth, height: 120 },
      geometry: "roundRect",
      fill: colors.white,
      line: { style: "solid", fill: colors.primary, width: 2 },
      fontSize: 22,
      color: colors.darkBlue,
      bold: true,
      shadow: "shadow-sm",
    });
    f.addText(`factor:${index + 1}`, {
      text: factors[index] ?? "",
      position: { left: start + index * (nodeWidth + gap) + 14, top: 452, width: nodeWidth - 28, height: 120 },
      geometry: "roundRect",
      fill: colors.lightBlue,
      fontSize: TOKENS.fontSizes.body,
      color: colors.text,
    });
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}

export function renderWealthFormulaTree(slide, options = {}) {
  return renderFormulaTree(slide, options, "relation-wealth-formula-tree-001", "财富管理财务模型分解", {
    root: "财富管理收入 = 规模 × 费率",
    nodes: ["客户规模", "户均资产", "综合费率"],
    factors: ["示例因子：客户数增长", "示例因子：资产提升", "示例因子：结构优化"],
  });
}

export function renderLoanFormulaTree(slide, options = {}) {
  return renderFormulaTree(slide, options, "relation-loan-formula-tree-001", "零售贷款财务模型分解", {
    root: "零售贷款收入 = 余额 × 利差",
    nodes: ["贷款余额", "定价水平", "风险成本"],
    factors: ["示例因子：余额增长", "示例因子：定价管理", "示例因子：风险控制"],
  });
}
