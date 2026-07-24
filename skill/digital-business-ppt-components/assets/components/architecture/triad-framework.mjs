import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

export function renderTripleTriadFramework(slide, options = {}) {
  const componentId = "relation-triple-triad-framework-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const tiers = list(options.tierTitles, ["标准制定", "标准落地", "标准评价"]).slice(0, 3);
  const groups = list(options.groupTitles, ["管理标准", "作业标准", "服务标准"]).slice(0, 3);
  const items = list(options.itemLabels ?? options.items ?? options.labels, [
    "制度规范", "流程指引", "职责清单",
    "作业模板", "操作手册", "质检要点",
    "服务规范", "响应时限", "体验评价",
  ]).slice(0, 9);
  const tierWidth = 210;
  const groupWidth = 268;
  const gap = 18;
  const gridLeft = 330;
  const startY = 150;
  const rowHeight = 132;

  f.addText("title", {
    text: options.title ?? "3+3+3标准化体系框架",
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  });

  // Group header row precedes every item node.
  groups.forEach((group, index) => {
    f.addText(`group:${index + 1}`, {
      text: group,
      position: { left: gridLeft + index * (groupWidth + gap), top: 118, width: groupWidth, height: 44 },
      geometry: "roundRect",
      fill: colors.primary,
      fontSize: TOKENS.fontSizes.body,
      color: colors.white,
      bold: true,
    });
  });
  tiers.forEach((tier, row) => {
    const top = startY + row * (rowHeight + 24);
    f.addText(`node:${row + 1}:tier`, {
      text: tier,
      position: { left: 88, top, width: tierWidth, height: rowHeight },
      geometry: "roundRect",
      fill: row === 2 ? colors.darkBlue : colors.secondary,
      fontSize: TOKENS.fontSizes.subtitle,
      color: colors.white,
      bold: true,
    });
    groups.forEach((_, column) => {
      const label = items[row * 3 + column] ?? "";
      f.addText(`node:${row + 1}:${column + 1}`, {
        text: label,
        position: { left: gridLeft + column * (groupWidth + gap), top, width: groupWidth, height: rowHeight },
        geometry: "roundRect",
        fill: colors.white,
        line: { style: "solid", fill: colors.border, width: 1.5 },
        fontSize: 20,
        color: colors.darkBlue,
        bold: true,
        shadow: "shadow-sm",
      });
    });
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}
