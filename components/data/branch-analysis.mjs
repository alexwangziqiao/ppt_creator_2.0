import {
  chartTextStyle,
  dataFactory,
  numberArray,
  numberMatrix,
  palette,
  standardChartFrame,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

export function renderBranchAnalysisPanel(slide, options = {}) {
  const componentId = "data-branch-analysis-panel-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const headers = stringArray(options.tableHeaders ?? options.columns, ["业务板块", "规模", "同比", "完成率"], "tableHeaders", 4);
  const rows = stringArray(options.tableRows ?? options.rows, ["零售存款", "财富管理", "零售贷款", "中间业务"], "tableRows", 4);
  const values = numberMatrix(options.values, [[420, 6.2, 102], [180, 8.1, 105], [260, 5.4, 98], [36, 9.6, 110]], "values", 4, 3);
  const categories = stringArray(options.categories, ["一季度", "二季度", "三季度", "四季度"], "categories", 4);
  const series = stringArray(options.chartSeries ?? options.series, ["本期", "同期"], "chartSeries", 2);
  const chartValues = numberMatrix(options.chartValues, [[96, 108, 118, 132], [88, 96, 104, 112]], "chartValues", 2, 4);
  const units = stringArray(options.units, ["亿元", "%", "%"], "units", 3);

  f.addHeading(
    options.title ?? "分支机构经营分析",
    options.summaryCopy ?? `示例口径：分板块经营表现｜列单位：${uniqueUnits(units)}`,
  );
  const tableRows = rows.map((row, index) => [
    row,
    `${values[index][0]} ${units[0]}`,
    `+${values[index][1]}${units[1]}`,
    `${values[index][2]}${units[2]}`,
  ]);
  f.addTable("table", {
    rows: 5,
    columns: 4,
    left: 72,
    top: 156,
    width: 620,
    height: 300,
    columnWidths: [170, 170, 130, 150],
    values: [headers, ...tableRows],
  }, { headerFill: colors.darkBlue, accentColumn: 3 });
  f.addChart("chart", "bar", {
    position: { left: 720, top: 156, width: 490, height: 300 },
    categories,
    series: [
      { name: series[0], values: chartValues[0], fill: `#${colors.primary}` },
      { name: series[1], values: chartValues[1], fill: `#${colors.border}` },
    ],
    hasLegend: true,
    legend: { position: "bottom", overlay: false, textStyle: chartTextStyle(colors.text, 16) },
    barOptions: { direction: "column", grouping: "clustered", gapWidth: 68 },
    xAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    ...standardChartFrame(),
  });
  f.addText("commentary", {
    text: options.commentaryCopy ?? "示例点评：各板块总体保持稳健增长，财富管理贡献持续提升，需关注贷款收益率变化。",
    position: { left: 72, top: 490, width: 1136, height: 120 },
    geometry: "roundRect",
    fill: colors.lightBlue,
    fontSize: 18,
    color: colors.darkBlue,
    alignment: "left",
    insets: { top: 12, right: 20, bottom: 12, left: 20 },
  });
  return f.finish({ seriesCount: 2 });
}
