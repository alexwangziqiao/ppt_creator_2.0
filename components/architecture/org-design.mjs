import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

export function renderOrgDesignBlueprint(slide, options = {}) {
  const componentId = "relation-org-design-blueprint-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const pillars = list(options.pillarTitles ?? options.items ?? options.labels, [
    "定岗", "定编", "定责", "定级", "定薪",
  ]).slice(0, 5);
  const items = list(options.pillarItems, [
    ["示例：岗位体系", "示例：职责边界"],
    ["示例：编制模型", "示例：人员配置"],
    ["示例：责任清单", "示例：考核口径"],
    ["示例：职级序列", "示例：晋升通道"],
    ["示例：薪酬结构", "示例：激励机制"],
  ]);
  const cardWidth = 208;
  const gap = 24;
  const start = (TOKENS.slide.width - cardWidth * 5 - gap * 4) / 2;

  f.addText("title", {
    text: options.title ?? "组织三定设计架构",
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  });

  // Foundation spine is authored before the pillar nodes.
  f.addShape("connector:foundation", {
    geometry: "rect",
    position: { left: start - 12, top: 560, width: cardWidth * 5 + gap * 4 + 24, height: 56 },
    fill: colors.lightBlue,
    line: { style: "solid", fill: colors.border, width: 1 },
  });
  f.addText("foundation:label", {
    text: options.summaryCopy ?? "示例底座：统一标准 · 分层实施 · 持续优化",
    position: { left: start - 12, top: 560, width: cardWidth * 5 + gap * 4 + 24, height: 56 },
    fontSize: TOKENS.fontSizes.body,
    color: colors.darkBlue,
    bold: true,
  });
  pillars.forEach((pillar, index) => {
    const left = start + index * (cardWidth + gap);
    f.addText(`node:${index + 1}:pillar`, {
      text: pillar,
      position: { left, top: 150, width: cardWidth, height: 74 },
      geometry: "roundRect",
      fill: index === 0 ? colors.primary : colors.darkBlue,
      fontSize: TOKENS.fontSizes.subtitle,
      color: colors.white,
      bold: true,
    });
    const values = Array.isArray(items[index]) ? items[index] : [];
    values.slice(0, 3).forEach((label, row) => {
      f.addText(`node:${index + 1}:${row + 1}`, {
        text: label,
        position: { left, top: 250 + row * 96, width: cardWidth, height: 78 },
        geometry: "roundRect",
        fill: colors.white,
        line: { style: "solid", fill: colors.border, width: 1.5 },
        fontSize: TOKENS.fontSizes.body,
        color: colors.text,
        shadow: "shadow-sm",
      });
    });
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}
