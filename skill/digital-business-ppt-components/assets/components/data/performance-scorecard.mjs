import { TOKENS } from "../shared/tokens.mjs";
import {
  chartTextStyle,
  dataFactory,
  exactArray,
  formatValue,
  numberArray,
  palette,
  standardChartFrame,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

const KPI_METRICS = ["访问客户", "活跃客户", "触达次数", "转化客户"];
const KPI_VALUES = [1260, 980, 3520, 420];
const KPI_UNITS = ["户", "户", "次", "户"];

export function renderKpiRow(slide, options = {}) {
  const componentId = "data-kpi-row-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const metrics = stringArray(options.metrics, KPI_METRICS, "metrics", 4);
  const values = numberArray(options.values, KPI_VALUES, "values", 4);
  const units = stringArray(options.units, KPI_UNITS, "units", 4);
  const basis = options.comparisonBasis === undefined ? "对比口径：上年同期" : options.comparisonBasis;
  if (typeof basis !== "string" || basis.trim().length === 0) {
    throw new Error("comparisonBasis must be a non-empty string");
  }

  f.addHeading(options.title ?? "核心经营指标一屏掌握", basis);
  metrics.forEach((metric, index) => {
    const left = 78 + index * 288;
    f.addShape(`metric:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top: 178, width: 260, height: 358 },
      fill: colors.white,
      line: { style: "solid", fill: index === 3 ? colors.accent : colors.border, width: 2 },
      shadow: "shadow-sm",
    });
    f.addText(`metric:${index + 1}:label`, {
      text: metric,
      position: { left: left + 22, top: 210, width: 216, height: 42 },
      fontSize: 20,
      color: colors.mutedText,
      bold: true,
    });
    f.addText(`metric:${index + 1}:value`, {
      text: values[index],
      position: { left: left + 22, top: 280, width: 216, height: 92 },
      fontSize: TOKENS.fontSizes.metric,
      color: index === 3 ? colors.accent : colors.primary,
      bold: true,
    });
    f.addText(`metric:${index + 1}:unit`, {
      text: units[index],
      position: { left: left + 58, top: 394, width: 144, height: 42 },
      geometry: "roundRect",
      fill: colors.lightBlue,
      line: { style: "solid", fill: colors.border, width: 1 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.darkBlue,
      bold: true,
    });
  });
  return f.finish();
}

export function renderYearOverYear(slide, options = {}) {
  const componentId = "data-year-over-year-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const categories = stringArray(options.categories, ["客户规模", "访问次数", "业务转化"], "categories", 3);
  const currentValues = numberArray(options.currentValues, [1260, 3520, 420], "currentValues", 3);
  const comparisonValues = numberArray(options.comparisonValues, [1080, 2860, 360], "comparisonValues", 3);
  const units = stringArray(options.units, ["户", "次", "户"], "units", 3);
  const currentLabel = options.currentLabel ?? "本期";
  const comparisonLabel = options.comparisonLabel ?? "上年同期";

  f.addHeading(options.title ?? "本期经营表现较对比期稳步提升", `单位：${uniqueUnits(units)}`);
  f.addChart("chart", "bar", {
    position: { left: 100, top: 158, width: 1080, height: 462 },
    categories,
    series: [
      { name: currentLabel, values: currentValues, fill: `#${colors.primary}` },
      { name: comparisonLabel, values: comparisonValues, fill: `#${colors.cyan}` },
    ],
    hasLegend: true,
    legend: { position: "bottom", overlay: false, textStyle: chartTextStyle(colors.text, 16) },
    barOptions: { direction: "column", grouping: "clustered", gapWidth: 72 },
    xAxis: { textStyle: chartTextStyle(colors.text, 16), line: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    yAxis: { textStyle: chartTextStyle(colors.mutedText, 16), majorGridlines: { style: "solid", fill: `#${colors.border}`, width: 1 } },
    dataLabels: { showValue: true, position: "outEnd", textStyle: chartTextStyle(colors.text, 16) },
    ...standardChartFrame(),
  });
  return f.finish({ seriesCount: 2 });
}

export function renderRankingTable(slide, options = {}) {
  const componentId = "data-ranking-table-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const rankLabels = stringArray(options.rankLabels, ["1", "2", "3", "4", "5"], "rankLabels", 5);
  const names = stringArray(options.names, ["区域一", "区域二", "区域三", "区域四", "区域五"], "names", 5);
  const values = numberArray(options.values, [986, 864, 752, 641, 528], "values", 5);
  const units = stringArray(options.units, ["户", "户", "户", "户", "户"], "units", 5);
  const rows = rankLabels.map((rank, index) => [rank, names[index], formatValue(values[index], units[index])]);

  f.addHeading(options.title ?? "经营排行榜突出头部表现", `指标单位：${uniqueUnits(units)}`);
  f.addTable("table", {
    rows: 6,
    columns: 3,
    left: 150,
    top: 164,
    width: 980,
    height: 450,
    columnWidths: [160, 480, 340],
    values: [["名次", "团队", "经营指标"], ...rows],
  }, { headerFill: colors.darkBlue, accentColumn: 2 });
  return f.finish();
}

function personMetrics(value) {
  const defaults = [
    { label: "服务客户", value: 126, unit: "户" },
    { label: "触达次数", value: 348, unit: "次" },
    { label: "转化客户", value: 42, unit: "户" },
  ];
  const metrics = exactArray(value, defaults, "metrics", 3);
  metrics.forEach((metric, index) => {
    if (!metric || typeof metric !== "object") throw new Error(`metrics[${index}] must be an object`);
    if (typeof metric.label !== "string" || metric.label.trim().length === 0) throw new Error(`metrics[${index}].label must be a non-empty string`);
    if (typeof metric.unit !== "string" || metric.unit.trim().length === 0) throw new Error(`metrics[${index}].unit must be a non-empty string`);
    if (typeof metric.value !== "number" || !Number.isFinite(metric.value)) throw new Error(`metrics[${index}].value must be a finite number`);
  });
  return metrics;
}

export function renderPersonScoreCard(slide, options = {}) {
  const componentId = "data-person-score-card-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const metrics = personMetrics(options.metrics);
  const name = options.name === undefined ? "示例员工" : options.name;
  const role = options.role === undefined ? "客户经营岗位" : options.role;
  if (typeof name !== "string" || name.trim().length === 0) throw new Error("name must be a non-empty string");
  if (typeof role !== "string" || role.trim().length === 0) throw new Error("role must be a non-empty string");

  f.addHeading(options.title ?? "人员成绩卡聚焦可复制的经营贡献", "人物区域为可替换图片占位符，不嵌入真实人物照片");
  f.addShape("card", {
    geometry: "roundRect",
    position: { left: 92, top: 158, width: 1096, height: 474 },
    fill: colors.white,
    line: { style: "solid", fill: colors.border, width: 2 },
    shadow: "shadow-sm",
  });
  f.addImageSlot("image-slot", options.imageSlot, {
    position: { left: 140, top: 234, width: 190, height: 190 },
    geometry: "ellipse",
  });
  f.addText("image-slot:label", {
    text: "图片槽",
    position: { left: 167, top: 426, width: 136, height: 26 },
    geometry: "roundRect",
    fill: colors.white,
    fontSize: TOKENS.fontSizes.body,
    color: colors.darkBlue,
    bold: true,
    insets: { top: 1, right: 4, bottom: 1, left: 4 },
  });
  f.addText("name", {
    text: name,
    position: { left: 118, top: 454, width: 234, height: 48 },
    fontSize: 24,
    color: colors.darkBlue,
    bold: true,
  });
  f.addText("role", {
    text: role,
    position: { left: 118, top: 506, width: 234, height: 40 },
    fontSize: TOKENS.fontSizes.body,
    color: colors.mutedText,
  });
  metrics.forEach((metric, index) => {
    const left = 406 + index * 250;
    f.addShape(`metric:${index + 1}:card`, {
      geometry: "roundRect",
      position: { left, top: 238, width: 218, height: 278 },
      fill: index === 2 ? colors.lightBlue : colors.background,
      line: { style: "solid", fill: index === 2 ? colors.accent : colors.border, width: 2 },
    });
    f.addText(`metric:${index + 1}:label`, {
      text: metric.label,
      position: { left: left + 20, top: 274, width: 178, height: 42 },
      fontSize: 18,
      color: colors.mutedText,
      bold: true,
    });
    f.addText(`metric:${index + 1}:value`, {
      text: metric.value,
      position: { left: left + 18, top: 342, width: 182, height: 78 },
      fontSize: 34,
      color: index === 2 ? colors.accent : colors.primary,
      bold: true,
    });
    f.addText(`metric:${index + 1}:unit`, {
      text: metric.unit,
      position: { left: left + 58, top: 438, width: 102, height: 36 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.darkBlue,
      bold: true,
    });
  });
  return f.finish();
}
