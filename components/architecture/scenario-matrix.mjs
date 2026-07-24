import { TOKENS } from "../shared/tokens.mjs";
import { dataFactory, palette, stringArray } from "../data/_helpers.mjs";

export function renderScenarioMatrix(slide, options = {}) {
  const componentId = "relation-scenario-matrix-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const axisLabels = stringArray(
    options.axisLabels,
    ["高频场景", "低频场景", "大众客群", "细分客群"],
    "axisLabels",
    4,
  );
  const cellTitles = stringArray(
    options.cellTitles ?? options.items ?? options.labels,
    ["生活缴费", "消费分期", "养老储备", "财富增值", "经营周转"],
    "cellTitles",
    5,
  );
  const cellDescriptions = stringArray(
    options.cellDescriptions,
    ["示例：便民缴费场景", "示例：消费信贷场景", "示例：养老金融场景", "示例：资产配置场景", "示例：小微经营场景"],
    "cellDescriptions",
    5,
  );
  const slots = options.imageSlots === undefined
    ? cellTitles.map((title) => ({ alt: `${title}图片槽`, prompt: `替换为通用${title}场景图片` }))
    : options.imageSlots;
  if (!Array.isArray(slots) || slots.length !== 5) {
    throw new Error("imageSlots must contain exactly 5 items");
  }

  f.addHeading(options.title ?? "场景金融分类矩阵", options.subtitle ?? "按频次与客群划分的中性示例矩阵");

  const cellWidth = 208;
  const cellHeight = 216;
  const gapX = 20;
  const gapY = 24;
  const startX = 100;
  const startY = 190;
  const positions = [
    { row: 0, column: 0 }, { row: 0, column: 1 }, { row: 0, column: 2 },
    { row: 1, column: 0 }, { row: 1, column: 1 },
  ];
  const axisPosition = [
    { left: 100, top: 150, width: 300, height: 30, text: axisLabels[0] },
    { left: 640, top: 150, width: 300, height: 30, text: axisLabels[1] },
    { left: 16, top: 280, width: 80, height: 30, text: axisLabels[2] },
    { left: 16, top: 500, width: 80, height: 30, text: axisLabels[3] },
  ];
  axisPosition.forEach((axis, index) => {
    f.addText(`axis:${index + 1}`, {
      text: axis.text,
      position: { left: axis.left, top: axis.top, width: axis.width, height: axis.height },
      fontSize: TOKENS.fontSizes.body,
      color: colors.mutedText,
      bold: true,
      alignment: index < 2 ? "center" : "left",
    });
  });

  positions.forEach(({ row, column }, index) => {
    const left = startX + column * (cellWidth + gapX) + (row === 1 ? 74 : 0);
    const top = startY + row * (cellHeight + gapY);
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top, width: cellWidth, height: cellHeight },
      fill: colors.white,
      line: { style: "solid", fill: colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    f.addImageSlot(`image-slot:${index + 1}`, slots[index], {
      position: { left: left + 54, top: top + 14, width: 100, height: 100 },
    });
    f.addText(`node:${index + 1}:cell-title`, {
      text: cellTitles[index],
      position: { left: left + 12, top: top + 120, width: cellWidth - 24, height: 36 },
      fontSize: 20,
      color: colors.darkBlue,
      bold: true,
    });
    f.addText(`node:${index + 1}:description`, {
      text: cellDescriptions[index],
      position: { left: left + 12, top: top + 158, width: cellWidth - 24, height: 48 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.mutedText,
    });
  });
  return f.finish();
}
