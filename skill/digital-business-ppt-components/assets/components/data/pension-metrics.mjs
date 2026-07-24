import {
  chartTextStyle,
  dataFactory,
  numberArray,
  palette,
  standardChartFrame,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

export function renderPensionMetricsPanel(slide, options = {}) {
  const componentId = "data-pension-metrics-panel-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const labels = stringArray(options.metricLabels ?? options.metrics, ["开户数", "缴存金额", "户均缴存", "产品覆盖"], "metricLabels", 4);
  const values = numberArray(options.values, [86, 42, 4900, 18], "values", 4);
  const units = stringArray(options.units, ["万户", "亿元", "元", "只"], "units", 4);
  const categories = stringArray(options.categories, ["一季度", "二季度", "三季度", "四季度"], "categories", 4);
  const series = stringArray(options.chartSeries ?? options.series, ["开户数", "缴存金额"], "chartSeries", 2);
  const chartValues = options.chartValues === undefined
    ? [[12, 20, 26, 28], [5, 9, 13, 15]]
    : options.chartValues;
  if (!Array.isArray(chartValues) || chartValues.length !== 2) {
    throw new Error("chartValues must contain exactly 2 items");
  }
  numberArray(chartValues[0], [], "chartValues row 1", 4);
  numberArray(chartValues[1], [], "chartValues row 2", 4);

  f.addHeading(
    options.title ?? "个人养老金融数据页",
    options.summaryCopy ?? `示例口径：个人养老金业务核心指标｜单位：${uniqueUnits(units)}`,
  );

  const cardWidth = 262;
  const gap = 28;
  const startX = 88;
  labels.forEach((label, index) => {
    const left = startX + index * (cardWidth + gap);
    f.addShape(`node:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top: 160, width: cardWidth, height: 150 },
      fill: colors.white,
      line: { style: "solid", fill: colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    f.addText(`node:${index + 1}:metric-label`, {
      text: label,
      position: { left: left + 20, top: 176, width: cardWidth - 40, height: 34 },
      fontSize: 18,
      color: colors.mutedText,
      bold: true,
      alignment: "left",
    });
    f.addText(`node:${index + 1}:value`, {
      text: `${values[index]} ${units[index]}`,
      position: { left: left + 20, top: 222, width: cardWidth - 40, height: 62 },
      fontSize: 30,
      color: colors.darkBlue,
      bold: true,
      alignment: "left",
    });
  });
  f.addChart("chart", "bar", {
    position: { left: 100, top: 350, width: 1080, height: 290 },
    categories,
    series: [
      { name: series[0], values: chartValues[0], fill: `#${colors.primary}` },
      { name: series[1], values: chartValues[1], fill: `#${colors.accent}` },
    ],
    hasLegend: true,
    legend: { position: "bottom", overlay: false, textStyle: chartTextStyle(colors.text, 16) },
    barOptions: { direction: "column", grouping: "clustered", gapWidth: 68 },
    xAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    dataLabels: { showValue: true, position: "outEnd", textStyle: chartTextStyle(colors.text, 14) },
    ...standardChartFrame(),
  });
  return f.finish({ seriesCount: 2 });
}
