import {
  chartTextStyle,
  dataFactory,
  numberMatrix,
  palette,
  standardChartFrame,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

function renderTrendBenchmark(slide, options, componentId, fallbackTitle, defaults) {
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const categories = stringArray(options.categories, defaults.categories, "categories", 4);
  const series = stringArray(options.chartSeries ?? options.series, defaults.series, "chartSeries", 2);
  const values = numberMatrix(options.values, defaults.values, "values", 2, 4);
  const benchmarks = stringArray(options.benchmarkValues, defaults.benchmarks, "benchmarkValues", 3);
  const units = stringArray(options.units, defaults.units, "units", 4);

  f.addHeading(
    options.title ?? fallbackTitle,
    options.summaryCopy ?? `示例口径：趋势与同业对标｜单位：${uniqueUnits(units)}`,
  );
  f.addChart("chart", "line", {
    position: { left: 90, top: 156, width: 720, height: 464 },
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
  f.addTable("table", {
    rows: 4,
    columns: 2,
    left: 850,
    top: 190,
    width: 350,
    height: 330,
    columnWidths: [190, 160],
    values: [
      ["对标维度", "示例水平"],
      ["示例同业A", benchmarks[0]],
      ["示例同业B", benchmarks[1]],
      ["示例同业C", benchmarks[2]],
    ],
  }, { headerFill: colors.darkBlue });
  return f.finish({ seriesCount: 2 });
}

export function renderWealthTrendBenchmark(slide, options = {}) {
  return renderTrendBenchmark(slide, options, "data-wealth-trend-benchmark-001", "财富管理趋势与同业对标", {
    categories: ["2022年", "2023年", "2024年", "2025年"],
    series: ["管理规模", "同业均值"],
    values: [[520, 586, 664, 742], [480, 530, 590, 655]],
    benchmarks: ["前25%", "前30%", "前20%"],
    units: ["亿元", "亿元", "亿元", "亿元"],
  });
}

export function renderLoanTrendBenchmark(slide, options = {}) {
  return renderTrendBenchmark(slide, options, "data-loan-trend-benchmark-001", "零售贷款趋势与同业对标", {
    categories: ["2022年", "2023年", "2024年", "2025年"],
    series: ["贷款余额", "同业均值"],
    values: [[380, 426, 471, 528], [350, 388, 425, 470]],
    benchmarks: ["前30%", "前35%", "前25%"],
    units: ["亿元", "亿元", "亿元", "亿元"],
  });
}
