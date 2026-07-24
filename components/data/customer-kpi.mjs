import {
  dataFactory,
  numberArray,
  palette,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

export function renderCustomerKpiPanel(slide, options = {}) {
  const componentId = "data-customer-kpi-panel-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const labels = stringArray(options.kpiLabels ?? options.metrics, ["客户总数", "有效客户", "贵宾客户", "私行客户", "新增客户", "活跃客户"], "kpiLabels", 6);
  const values = numberArray(options.values, [1280, 860, 96, 12, 145, 920], "values", 6);
  const deltas = stringArray(options.kpiDeltas, ["+5.2%", "+4.1%", "+8.6%", "+11.2%", "+6.4%", "+3.8%"], "kpiDeltas", 6);
  const units = stringArray(options.units, ["万户", "万户", "万户", "户", "万户", "万户"], "units", 6);

  f.addHeading(
    options.title ?? "零售客户核心经营指标",
    options.summaryCopy ?? `示例口径：客户规模与质量指标｜单位：${uniqueUnits(units)}`,
  );

  const columns = 3;
  const cardWidth = 352;
  const cardHeight = 200;
  const gapX = 32;
  const gapY = 36;
  const startX = 88;
  const startY = 168;
  labels.forEach((label, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const left = startX + column * (cardWidth + gapX);
    const top = startY + row * (cardHeight + gapY);
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top, width: cardWidth, height: cardHeight },
      fill: colors.white,
      line: { style: "solid", fill: colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    f.addText(`node:${index + 1}:kpi-label`, {
      text: label,
      position: { left: left + 24, top: top + 18, width: cardWidth - 48, height: 36 },
      fontSize: 18,
      color: colors.mutedText,
      bold: true,
      alignment: "left",
    });
    f.addText(`node:${index + 1}:value`, {
      text: `${values[index]} ${units[index]}`,
      position: { left: left + 24, top: top + 62, width: cardWidth - 48, height: 64 },
      fontSize: 34,
      color: colors.darkBlue,
      bold: true,
      alignment: "left",
    });
    f.addText(`node:${index + 1}:delta`, {
      text: `同比 ${deltas[index]}`,
      position: { left: left + 24, top: top + 140, width: cardWidth - 48, height: 34 },
      fontSize: 16,
      color: colors.primary,
      bold: true,
      alignment: "left",
    });
  });
  return f.finish();
}
