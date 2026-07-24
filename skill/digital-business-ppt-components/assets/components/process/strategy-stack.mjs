import { TOKENS } from "../shared/tokens.mjs";
import {
  addStrictText,
  componentFactory,
  optionList,
  palette,
} from "./_helpers.mjs";

export function renderStrategyStack(slide, options = {}) {
  const componentId = "process-strategy-stack-001";
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const layers = optionList(options, ["layerTitles", "layers"], ["目标定位", "客群策略", "产品体系", "运营保障"], "layerTitles", 4);
  const items = optionList(options, ["layerItems"], [
    ["示例：长期价值目标"],
    ["示例：核心客群", "示例：拓展客群"],
    ["示例：账户体系", "示例：产品组合"],
    ["示例：渠道协同", "示例：风控合规"],
  ], "layerItems", 4);
  const widths = [560, 720, 880, 1040];
  const startY = 150;
  const layerHeight = 108;
  const gapY = 22;

  addStrictText(f, "title", {
    text: options.title ?? "个人养老金融策略架构",
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  }, "component title");

  // Layer stack widens downward; each layer is authored after its connectors.
  for (let index = 0; index < 3; index += 1) {
    f.addShape(`connector:${index + 1}`, {
      geometry: "downArrow",
      position: { left: 622, top: startY + (index + 1) * layerHeight + index * gapY + 2, width: 36, height: gapY + 12 },
      fill: colors.accent,
    });
  }

  layers.forEach((layer, index) => {
    const width = widths[index];
    const left = (TOKENS.slide.width - width) / 2;
    const top = startY + index * (layerHeight + gapY);
    f.addText(`node:${index + 1}:layer`, {
      text: layer,
      position: { left, top, width: 180, height: layerHeight },
      geometry: "roundRect",
      fill: index === 0 ? colors.darkBlue : colors.primary,
      fontSize: 22,
      color: colors.white,
      bold: true,
    });
    const values = Array.isArray(items[index]) ? items[index] : [];
    values.slice(0, 2).forEach((label, column) => {
      const itemWidth = (width - 180 - 36 - (values.length > 1 ? 16 : 0) * (Math.min(values.length, 2) - 1)) / Math.min(values.length, 2) || width - 216;
      f.addText(`node:${index + 1}:${column + 1}`, {
        text: label,
        position: { left: left + 198 + column * (itemWidth + 16), top: top + 14, width: itemWidth, height: layerHeight - 28 },
        geometry: "roundRect",
        fill: colors.white,
        line: { style: "solid", fill: colors.border, width: 1.5 },
        fontSize: TOKENS.fontSizes.body,
        color: colors.darkBlue,
        bold: true,
        shadow: "shadow-sm",
      });
    });
  });
  addStrictText(f, "summary", {
    text: options.summaryCopy ?? "示例总结：目标牵引 · 客群分层 · 产品支撑 · 运营保障",
    position: { left: 240, top: 640, width: 800, height: 40 },
    fontSize: TOKENS.fontSizes.body,
    color: colors.mutedText,
    bold: true,
  }, "summary copy");
  return f.finish();
}
