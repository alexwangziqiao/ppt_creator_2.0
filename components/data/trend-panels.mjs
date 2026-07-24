import {
  chartTextStyle,
  dataFactory,
  numberArray,
  palette,
  standardChartFrame,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

export function renderRevenueTrendPanel(slide, options = {}) {
  const componentId = "data-revenue-trend-panel-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const categories = stringArray(options.categories, ["2022年", "2023年", "2024年", "2025年"], "categories", 4);
  const series = stringArray(options.chartSeries ?? options.series, ["零售营收", "中间业务收入"], "chartSeries", 2);
  const values = options.values === undefined
    ? [[120, 138, 152, 171], [36, 42, 49, 58]]
    : options.values;
  if (!Array.isArray(values) || values.length !== 2) {
    throw new Error("values must contain exactly 2 items");
  }
  numberArray(values[0], [], "values row 1", 4);
  numberArray(values[1], [], "values row 2", 4);
  const units = stringArray(options.units, ["亿元", "亿元", "亿元", "亿元"], "units", 4);

  f.addHeading(
    options.title ?? "零售营收发展趋势",
    options.summaryCopy ?? `示例口径：营收与中间业务收入同步增长｜单位：${uniqueUnits(units)}`,
  );
  f.addChart("chart", "bar", {
    position: { left: 100, top: 156, width: 800, height: 464 },
    categories,
    series: [
      { name: series[0], values: values[0], fill: `#${colors.primary}` },
      { name: series[1], values: values[1], fill: `#${colors.accent}` },
    ],
    hasLegend: true,
    legend: { position: "bottom", overlay: false, textStyle: chartTextStyle(colors.text, 16) },
    barOptions: { direction: "column", grouping: "clustered", gapWidth: 68 },
    xAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    dataLabels: { showValue: true, position: "outEnd", textStyle: chartTextStyle(colors.text, 14) },
    ...standardChartFrame(),
  });
  const highlights = options.highlights ?? ["示例：营收稳步增长", "示例：结构持续优化", "示例：贡献稳步提升"];
  stringArray(highlights, ["示例：营收稳步增长", "示例：结构持续优化", "示例：贡献稳步提升"], "highlights", 3);
  highlights.forEach((text, index) => {
    f.addText(`node:${index + 1}`, {
      text,
      position: { left: 940, top: 190 + index * 140, width: 260, height: 110 },
      geometry: "roundRect",
      fill: colors.lightBlue,
      fontSize: 18,
      color: colors.darkBlue,
      bold: true,
    });
  });
  return f.finish({ seriesCount: 2 });
}
