import {
  chartTextStyle,
  dataFactory,
  exactArray,
  formatValue,
  numberArray,
  numberMatrix,
  palette,
  standardChartFrame,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

function validatedRankData(value) {
  const defaults = [
    { name: "团队一", value: 980 },
    { name: "团队二", value: 860 },
    { name: "团队三", value: 750 },
    { name: "团队四", value: 640 },
    { name: "团队五", value: 530 },
  ];
  const rows = exactArray(value, defaults, "rankData", 5);
  rows.forEach((row, index) => {
    if (!row || typeof row !== "object") throw new Error(`rankData[${index}] must be an object`);
    if (typeof row.name !== "string" || row.name.trim().length === 0) throw new Error(`rankData[${index}].name must be a non-empty string`);
    if (typeof row.value !== "number" || !Number.isFinite(row.value)) throw new Error(`rankData[${index}].value must be a finite number`);
  });
  return rows;
}

export function renderRankingChartSplit(slide, options = {}) {
  const componentId = "data-ranking-chart-split-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const rankData = validatedRankData(options.rankData);
  const chartData = numberArray(options.chartData, [520, 610, 730, 840, 960], "chartData", 5);
  const categories = stringArray(options.categories, ["区域一", "区域二", "区域三", "区域四", "区域五"], "categories", 5);
  const units = stringArray(options.units, ["户", "户", "户", "户", "户"], "units", 5);

  f.addHeading(options.title ?? "排行榜与区域对比共同定位经营差异", `单位：${uniqueUnits(units)}`);
  f.addTable("table", {
    rows: 6,
    columns: 3,
    left: 72,
    top: 158,
    width: 500,
    height: 452,
    columnWidths: [92, 228, 180],
    values: [
      ["名次", "团队", "经营指标"],
      ...rankData.map((row, index) => [String(index + 1), row.name, formatValue(row.value, units[index])]),
    ],
  }, { headerFill: colors.darkBlue, accentColumn: 2 });
  f.addChart("chart", "bar", {
    position: { left: 610, top: 158, width: 598, height: 452 },
    categories,
    series: [{ name: options.seriesName ?? "区域表现", values: chartData, fill: `#${colors.primary}` }],
    hasLegend: false,
    barOptions: { direction: "bar", grouping: "clustered", gapWidth: 50 },
    xAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    dataLabels: { showValue: true, position: "outEnd", textStyle: chartTextStyle(colors.text, 16) },
    ...standardChartFrame(),
  });
  return f.finish({ seriesCount: 1 });
}

export function renderGroupedBar(slide, options = {}) {
  const componentId = "data-grouped-bar-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const categories = stringArray(options.categories, ["区域一", "区域二", "区域三"], "categories", 3);
  const series = stringArray(options.series, ["本期", "对比期"], "series", 2);
  let rawValues;
  if (options.values !== undefined) {
    rawValues = options.values;
  } else if (Object.hasOwn(options, "current") || Object.hasOwn(options, "comparison")) {
    rawValues = [options.current, options.comparison];
  }
  const values = numberMatrix(rawValues, [[168, 234, 292], [117, 133, 114]], "values", 2, 3);
  const units = stringArray(options.units, ["户", "户", "户"], "units", 3);
  const basis = options.comparisonBasis === undefined ? "对比口径：同类区域" : options.comparisonBasis;
  if (typeof basis !== "string" || basis.trim().length === 0) throw new Error("comparisonBasis must be a non-empty string");

  f.addHeading(options.title ?? "分组对比揭示不同区域的经营差异", `${basis}｜单位：${uniqueUnits(units)}`);
  f.addChart("chart", "bar", {
    position: { left: 100, top: 158, width: 1080, height: 462 },
    categories,
    series: [
      { name: series[0], values: values[0], fill: `#${colors.primary}` },
      { name: series[1], values: values[1], fill: `#${colors.cyan}` },
    ],
    hasLegend: true,
    legend: { position: "bottom", overlay: false, textStyle: chartTextStyle(colors.text, 16) },
    barOptions: { direction: "column", grouping: "clustered", gapWidth: 68 },
    xAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    dataLabels: { showValue: true, position: "outEnd", textStyle: chartTextStyle(colors.text, 16) },
    ...standardChartFrame(),
  });
  return f.finish({ seriesCount: 2 });
}
