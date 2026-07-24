import { TOKENS } from "../shared/tokens.mjs";
import { componentFactory, list, palette } from "./_helpers.mjs";

function renderFactorCards(slide, options, componentId, fallbackTitle, defaults) {
  const colors = palette(options.colors);
  const f = componentFactory(slide, componentId);
  const titles = list(options.factorTitles ?? options.items ?? options.labels, defaults.titles).slice(0, 6);
  const descriptions = list(options.factorDescriptions, defaults.descriptions).slice(0, 6);
  const values = list(options.factorValues, defaults.values).slice(0, 6);
  const columns = 3;
  const cardWidth = 352;
  const cardHeight = 200;
  const gapX = 32;
  const gapY = 32;
  const startX = (TOKENS.slide.width - cardWidth * columns - gapX * (columns - 1)) / 2;
  const startY = 150;

  f.addText("title", {
    text: options.title ?? fallbackTitle,
    position: { left: 184, top: 48, width: 912, height: 58 },
    fontSize: options.titleFontSize ?? TOKENS.fontSizes.title,
    color: colors.darkBlue,
    bold: true,
  });
  titles.forEach((title, index) => {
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
    f.addText(`node:${index + 1}:factor-title`, {
      text: title,
      position: { left: left + 20, top: top + 16, width: cardWidth - 40, height: 44 },
      fontSize: 20,
      color: colors.darkBlue,
      bold: true,
      alignment: "left",
    });
    f.addText(`node:${index + 1}:value`, {
      text: values[index] ?? "",
      position: { left: left + 20, top: top + 66, width: cardWidth - 40, height: 40 },
      fontSize: TOKENS.fontSizes.subtitle,
      color: colors.primary,
      bold: true,
      alignment: "left",
    });
    f.addText(`node:${index + 1}:description`, {
      text: descriptions[index] ?? "",
      position: { left: left + 20, top: top + 112, width: cardWidth - 40, height: 72 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.mutedText,
      alignment: "left",
    });
  });
  f.addLogoSlot(options.logoSlot, colors);
  return f.finish();
}

export function renderWealthFactorCards(slide, options = {}) {
  return renderFactorCards(slide, options, "relation-wealth-factor-cards-001", "财富管理增收创利因子", {
    titles: ["客户增长", "资产提升", "结构优化", "定价管理", "渠道协同", "成本管控"],
    descriptions: [
      "示例说明：扩大客户基础",
      "示例说明：提升户均资产",
      "示例说明：优化产品结构",
      "示例说明：精细定价管理",
      "示例说明：强化渠道联动",
      "示例说明：控制运营成本",
    ],
    values: ["示例值+8%", "示例值+6%", "示例值+5%", "示例值+4%", "示例值+3%", "示例值-2%"],
  });
}

export function renderLoanFactorCards(slide, options = {}) {
  return renderFactorCards(slide, options, "relation-loan-factor-cards-001", "零售贷款增收创利因子", {
    titles: ["余额增长", "定价提升", "风险控制", "客群优化", "流程提效", "资产质量"],
    descriptions: [
      "示例说明：扩大贷款余额",
      "示例说明：提升综合定价",
      "示例说明：降低风险成本",
      "示例说明：优化客群结构",
      "示例说明：提升流程效率",
      "示例说明：改善资产质量",
    ],
    values: ["示例值+9%", "示例值+5%", "示例值-3%", "示例值+4%", "示例值+6%", "示例值+2%"],
  });
}
