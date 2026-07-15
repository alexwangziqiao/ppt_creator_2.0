import {
  chartTextStyle,
  dataFactory,
  formatValue,
  numberMatrix,
  palette,
  standardChartFrame,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

export function renderDetailTable(slide, options = {}) {
  const componentId = "data-detail-table-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const columns = stringArray(options.columns, ["区域", "使用次数", "新增客户", "转化率"], "columns", 4);
  const rows = stringArray(options.rows, ["区域一", "区域二", "区域三", "区域四", "区域五"], "rows", 5);
  const values = numberMatrix(options.values, [[520, 86, 12], [610, 98, 14], [730, 112, 16], [840, 126, 18], [960, 148, 21]], "values", 5, 3);
  const units = stringArray(options.units, ["次", "户", "%"], "units", 3);
  const tableRows = rows.map((row, rowIndex) => [
    row,
    ...values[rowIndex].map((value, columnIndex) => formatValue(value, units[columnIndex])),
  ]);

  f.addHeading(options.title ?? "经营明细把产品使用与业务结果放在同一口径下", `列单位：${uniqueUnits(units)}`);
  f.addTable("table", {
    rows: 6,
    columns: 4,
    left: 80,
    top: 156,
    width: 1120,
    height: 466,
    columnWidths: [250, 290, 290, 290],
    values: [columns, ...tableRows],
  }, { headerFill: colors.darkBlue, accentColumn: 3 });
  return f.finish();
}

export function renderDualTrend(slide, options = {}) {
  const componentId = "data-dual-trend-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const categories = stringArray(options.categories, ["一月", "二月", "三月", "四月", "五月", "六月"], "categories", 6);
  const series = stringArray(options.series, ["产品使用", "业务结果"], "series", 2);
  const values = numberMatrix(options.values, [[120, 146, 168, 194, 226, 258], [86, 98, 112, 132, 150, 176]], "values", 2, 6);
  const units = stringArray(options.units, ["次", "次", "次", "次", "次", "次"], "units", 6);

  f.addHeading(options.title ?? "产品使用与业务结果呈现同向变化趋势", `单位：${uniqueUnits(units)}｜对比口径：同周期趋势`);
  f.addChart("chart", "line", {
    position: { left: 100, top: 156, width: 1080, height: 464 },
    categories,
    series: [
      { name: series[0], values: values[0], line: { style: "solid", fill: `#${colors.primary}`, width: 4 }, marker: { symbol: "circle", size: 9 } },
      { name: series[1], values: values[1], line: { style: "solid", fill: `#${colors.accent}`, width: 4 }, marker: { symbol: "diamond", size: 9 } },
    ],
    hasLegend: true,
    legend: { position: "bottom", overlay: false, textStyle: chartTextStyle(colors.text, 16) },
    lineOptions: { smooth: false },
    xAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    dataLabels: { showValue: true, position: "outEnd", textStyle: chartTextStyle(colors.text, 14) },
    ...standardChartFrame(),
  });
  return f.finish({ seriesCount: 2 });
}
