import {
  dataFactory,
  numberArray,
  palette,
  stringArray,
  uniqueUnits,
} from "./_helpers.mjs";

export function renderProfitWaterfall(slide, options = {}) {
  const componentId = "data-profit-waterfall-001";
  const colors = palette(options.colors);
  const f = dataFactory(slide, componentId);
  const steps = stringArray(options.waterfallSteps ?? options.steps, ["期初利润", "收入增长", "成本变化", "风险计提", "其他损益", "期末利润"], "waterfallSteps", 6);
  const values = numberArray(options.values, [80, 26, -9, -12, 5, 90], "values", 6);
  const comparisons = stringArray(options.comparisonValues, ["上年 76", "+8.2%", "-3.1%", "+2.4%", "-", "+11.5%"], "comparisonValues", 6);
  const units = stringArray(options.units, ["亿元", "亿元", "亿元", "亿元", "亿元", "亿元"], "units", 6);
  const slots = options.imageSlots === undefined
    ? [
      { alt: "趋势图图片槽", prompt: "替换为通用趋势图" },
      { alt: "对比图图片槽", prompt: "替换为通用对比图" },
    ]
    : options.imageSlots;
  if (!Array.isArray(slots) || slots.length !== 2) {
    throw new Error("imageSlots must contain exactly 2 items");
  }

  f.addHeading(
    options.title ?? "零售利润瀑布分解对比",
    options.summaryCopy ?? `示例口径：利润构成逐年分解｜单位：${uniqueUnits(units)}`,
  );

  const barWidth = 108;
  const gap = 42;
  const startX = 88;
  const baseY = 560;
  const scale = 3.2;
  let cumulative = 0;
  const bars = steps.map((step, index) => {
    const value = values[index];
    const isTotal = index === 0 || index === steps.length - 1;
    const left = startX + index * (barWidth + gap);
    let top;
    let height;
    if (isTotal) {
      height = Math.max(Math.abs(value) * scale, 24);
      top = baseY - height;
      cumulative = index === 0 ? value : cumulative;
    } else {
      const previous = cumulative;
      cumulative += value;
      const high = Math.max(previous, cumulative);
      height = Math.max(Math.abs(value) * scale, 18);
      top = baseY - high * scale;
    }
    return { step, value, isTotal, left, top, height };
  });

  // Waterfall connectors are authored before every bar node.
  bars.forEach((bar, index) => {
    if (!bar.isTotal && index > 0) {
      f.addShape(`connector:${index}`, {
        geometry: "rect",
        position: { left: bar.left - gap, top: bar.top - 1, width: gap, height: 2 },
        fill: colors.border,
      });
    }
  });

  bars.forEach((bar, index) => {
    const { step, value, isTotal, left, top, height } = bar;
    f.addShape(`node:${index + 1}:bar`, {
      geometry: "rect",
      position: { left, top, width: barWidth, height },
      fill: isTotal ? colors.darkBlue : value >= 0 ? colors.primary : colors.accent,
    });
    f.addText(`node:${index + 1}:value`, {
      text: `${value > 0 && !isTotal ? "+" : ""}${value}`,
      position: { left: left - 14, top: top - 36, width: barWidth + 28, height: 30 },
      fontSize: 18,
      color: isTotal ? colors.darkBlue : value >= 0 ? colors.primary : colors.accent,
      bold: true,
    });
    f.addText(`node:${index + 1}:step-title`, {
      text: step,
      position: { left: left - 14, top: baseY + 10, width: barWidth + 28, height: 30 },
      fontSize: 16,
      color: colors.text,
      bold: true,
    });
    f.addText(`node:${index + 1}:comparison`, {
      text: comparisons[index],
      position: { left: left - 14, top: baseY + 44, width: barWidth + 28, height: 30 },
      fontSize: 16,
      color: colors.mutedText,
    });
  });

  slots.forEach((slot, index) => {
    f.addImageSlot(`image-slot:${index + 1}`, slot, {
      position: { left: 940, top: 170 + index * 220, width: 200, height: 200 },
    });
  });
  return f.finish();
}
