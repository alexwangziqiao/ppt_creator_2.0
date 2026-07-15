import { TOKENS } from "../shared/tokens.mjs";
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

export function renderDualStackedBar(slide, options = {}) {
  const componentId = "data-dual-stacked-bar-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const categories = stringArray(options.categories, ["第一阶段", "第二阶段", "第三阶段"], "categories", 3);
  const series = stringArray(options.series, ["基础目标", "进阶目标"], "series", 2);
  const values = numberMatrix(options.values, [[120, 180, 240], [60, 90, 120]], "values", 2, 3);
  const units = stringArray(options.units, ["人", "人", "人"], "units", 3);

  f.addHeading(options.title ?? "分阶段目标由基础与进阶两部分构成", `单位：${uniqueUnits(units)}`);
  f.addChart("chart", "bar", {
    position: { left: 100, top: 156, width: 1080, height: 474 },
    categories,
    series: [
      { name: series[0], values: values[0], fill: `#${colors.primary}` },
      { name: series[1], values: values[1], fill: `#${colors.cyan}` },
    ],
    hasLegend: true,
    legend: { position: "bottom", overlay: false, textStyle: chartTextStyle(colors.text, 16) },
    barOptions: { direction: "column", grouping: "stacked", gapWidth: 72 },
    xAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    dataLabels: { showValue: true, position: "center", textStyle: chartTextStyle(colors.white, 16) },
    ...standardChartFrame(),
  });
  return f.finish({ seriesCount: 2 });
}

export function renderThreeYearTarget(slide, options = {}) {
  const componentId = "data-three-year-target-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const years = stringArray(options.years, ["第一年", "第二年", "第三年"], "years", 3);
  const targetValues = numberArray(options.targetValues, [120, 220, 360], "targetValues", 3);
  const units = stringArray(options.units, ["人", "人", "人"], "units", 3);
  const annotations = stringArray(options.annotations, ["完成基础覆盖", "扩大骨干规模", "形成持续梯队"], "annotations", 3);

  f.addHeading(options.title ?? "三年目标沿清晰路径逐级提升", `单位：${uniqueUnits(units)}`);
  f.addChart("chart", "line", {
    position: { left: 110, top: 150, width: 1060, height: 340 },
    categories: years,
    series: [{
      name: options.seriesName ?? "目标值",
      values: targetValues,
      line: { style: "solid", fill: `#${colors.primary}`, width: 4 },
      marker: { symbol: "circle", size: 12 },
    }],
    hasLegend: false,
    lineOptions: { smooth: false },
    xAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    dataLabels: { showValue: true, position: "outEnd", textStyle: chartTextStyle(colors.primary, 16) },
    ...standardChartFrame(),
  });
  annotations.forEach((annotation, index) => {
    const left = 112 + index * 354;
    f.addText(`annotation:${index + 1}`, {
      text: `${years[index]}｜${annotation}`,
      position: { left, top: 526, width: 324, height: 76 },
      geometry: "roundRect",
      fill: index === 2 ? colors.lightBlue : colors.background,
      line: { style: "solid", fill: index === 2 ? colors.accent : colors.border, width: 1.5 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.darkBlue,
      bold: true,
    });
  });
  return f.finish({ seriesCount: 1 });
}
