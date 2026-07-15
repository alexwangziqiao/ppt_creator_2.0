import { TOKENS } from "./tokens.mjs";

function color(value) {
  if (value === "none" || value.startsWith("#")) return value;
  return `#${value}`;
}

function addTextShape(slide, {
  geometry = "textbox",
  name,
  position,
  fill = "none",
  line = { style: "solid", fill: "none", width: 0 },
  text,
  fontSize,
  textColor = TOKENS.colors.text,
  bold = false,
  alignment = "left",
  verticalAlignment = "middle",
}) {
  const shape = slide.shapes.add({
    geometry,
    name,
    position,
    fill: color(fill),
    line: {
      ...line,
      fill: color(line.fill),
    },
  });
  shape.text = text;
  shape.text.style = {
    typeface: TOKENS.typeface,
    fontSize,
    color: color(textColor),
    bold,
    alignment,
    verticalAlignment,
  };
  return shape;
}

export function addTitleBar(slide, {
  title,
  name = "primitive:title-bar",
  position = { left: 72, top: 48, width: 1136, height: 56 },
  fill = TOKENS.colors.primary,
  textColor = TOKENS.colors.white,
} = {}) {
  return addTextShape(slide, {
    geometry: "rect",
    name,
    position,
    fill,
    text: title ?? "页面标题",
    fontSize: TOKENS.fontSizes.title,
    textColor,
    bold: true,
  });
}

export function addPill(slide, {
  text,
  name = "primitive:pill",
  position = { left: 72, top: 128, width: 176, height: 40 },
  fill = TOKENS.colors.lightBlue,
  textColor = TOKENS.colors.primary,
} = {}) {
  return addTextShape(slide, {
    geometry: "roundRect",
    name,
    position,
    fill,
    line: {
      style: "solid",
      fill: TOKENS.colors.primary,
      width: TOKENS.lineWidths.hairline,
    },
    text: text ?? "标签",
    fontSize: TOKENS.fontSizes.body,
    textColor,
    bold: true,
    alignment: "center",
  });
}

export function addArrow(slide, {
  text,
  name = "primitive:arrow",
  position = { left: 272, top: 128, width: 224, height: 48 },
  fill = TOKENS.colors.primary,
  textColor = TOKENS.colors.white,
} = {}) {
  return addTextShape(slide, {
    geometry: "rightArrow",
    name,
    position,
    fill,
    text: text ?? "下一阶段",
    fontSize: TOKENS.fontSizes.body,
    textColor,
    bold: true,
    alignment: "center",
  });
}

export function addMetric(slide, {
  label,
  value,
  name = "primitive:metric",
  position = { left: 72, top: 208, width: 272, height: 152 },
  fill = TOKENS.colors.white,
  accent = TOKENS.colors.primary,
} = {}) {
  const background = slide.shapes.add({
    geometry: "roundRect",
    name: `${name}:background`,
    position,
    fill: color(fill),
    line: {
      style: "solid",
      fill: color(TOKENS.colors.border),
      width: TOKENS.lineWidths.hairline,
    },
  });
  const metricValue = addTextShape(slide, {
    name: `${name}:value`,
    position: {
      left: position.left + 20,
      top: position.top + 20,
      width: position.width - 40,
      height: 64,
    },
    text: value ?? "100",
    fontSize: TOKENS.fontSizes.metric,
    textColor: accent,
    bold: true,
    alignment: "center",
  });
  const metricLabel = addTextShape(slide, {
    name: `${name}:label`,
    position: {
      left: position.left + 20,
      top: position.top + 92,
      width: position.width - 40,
      height: 36,
    },
    text: label ?? "核心指标",
    fontSize: TOKENS.fontSizes.body,
    textColor: TOKENS.colors.mutedText,
    alignment: "center",
  });
  return { background, value: metricValue, label: metricLabel };
}

export function addCard(slide, {
  title,
  body,
  name = "primitive:card",
  position = { left: 376, top: 208, width: 352, height: 192 },
  fill = TOKENS.colors.white,
} = {}) {
  const background = slide.shapes.add({
    geometry: "roundRect",
    name: `${name}:background`,
    position,
    fill: color(fill),
    line: {
      style: "solid",
      fill: color(TOKENS.colors.border),
      width: TOKENS.lineWidths.hairline,
    },
  });
  const cardTitle = addTextShape(slide, {
    name: `${name}:title`,
    position: {
      left: position.left + 24,
      top: position.top + 20,
      width: position.width - 48,
      height: 40,
    },
    text: title ?? "卡片标题",
    fontSize: TOKENS.fontSizes.subtitle,
    textColor: TOKENS.colors.darkBlue,
    bold: true,
  });
  const cardBody = addTextShape(slide, {
    name: `${name}:body`,
    position: {
      left: position.left + 24,
      top: position.top + 72,
      width: position.width - 48,
      height: position.height - 92,
    },
    text: body ?? "可替换的业务说明文本",
    fontSize: TOKENS.fontSizes.body,
    textColor: TOKENS.colors.text,
    verticalAlignment: "top",
  });
  return { background, title: cardTitle, body: cardBody };
}
