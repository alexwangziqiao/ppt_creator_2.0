import {
  dataFactory,
  numberArray,
  palette,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

function renderRankingTable(slide, options, componentId, fallbackTitle, defaults) {
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const headers = stringArray(options.tableHeaders ?? options.columns, defaults.headers, "tableHeaders", 4);
  const rows = stringArray(options.tableRows ?? options.rows, defaults.rows, "tableRows", 8);
  const values = numberArray(options.values, defaults.values, "values", 8);
  const rates = stringArray(options.completionRates, defaults.rates, "completionRates", 8);
  const units = stringArray(options.units, defaults.units, "units", 8);

  f.addHeading(
    options.title ?? fallbackTitle,
    options.summaryCopy ?? `示例口径：分支机构完成情况排名｜单位：${uniqueUnits(units)}`,
  );
  const tableRows = rows.map((row, index) => [
    String(index + 1),
    row,
    `${values[index]} ${units[index]}`,
    rates[index],
  ]);
  f.addTable("table", {
    rows: 9,
    columns: 4,
    left: 100,
    top: 156,
    width: 1080,
    height: 480,
    columnWidths: [120, 420, 300, 240],
    values: [headers, ...tableRows],
  }, { headerFill: colors.darkBlue, accentColumn: 3 });
  return f.finish();
}

export function renderAssessmentRankingTable(slide, options = {}) {
  return renderRankingTable(slide, options, "data-assessment-ranking-table-001", "分行零售条线考核完成情况", {
    headers: ["名次", "示例分行", "考核得分", "完成率"],
    rows: ["示例分行一", "示例分行二", "示例分行三", "示例分行四", "示例分行五", "示例分行六", "示例分行七", "示例分行八"],
    values: [96, 92, 89, 85, 82, 78, 75, 71],
    rates: ["108%", "104%", "101%", "98%", "95%", "91%", "88%", "84%"],
    units: ["分", "分", "分", "分", "分", "分", "分", "分"],
  });
}

export function renderCampaignRankingTable(slide, options = {}) {
  return renderRankingTable(slide, options, "data-campaign-ranking-table-001", "旺季营销综合完成情况", {
    headers: ["名次", "示例分行", "营销成果", "完成率"],
    rows: ["示例分行一", "示例分行二", "示例分行三", "示例分行四", "示例分行五", "示例分行六", "示例分行七", "示例分行八"],
    values: [58, 54, 51, 47, 44, 41, 38, 35],
    rates: ["112%", "106%", "102%", "97%", "93%", "90%", "86%", "82%"],
    units: ["亿元", "亿元", "亿元", "亿元", "亿元", "亿元", "亿元", "亿元"],
  });
}
