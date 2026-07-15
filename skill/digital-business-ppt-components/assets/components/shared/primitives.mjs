import { TOKENS } from "./tokens.mjs";

function color(value) {
  if (value === "none" || value.startsWith("#")) return value;
  return `#${value}`;
}

function rendererResult(componentId, shapes) {
  return {
    componentId,
    objectNames: shapes.map((shape) => shape.config?.name ?? shape.name).filter(Boolean),
  };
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

export function renderTitleBar(slide, {
  title,
  position = { left: 72, top: 48, width: 1136, height: 56 },
  fill = TOKENS.colors.primary,
  textColor = TOKENS.colors.white,
  logoSlot = false,
} = {}) {
  const componentId = "frame-titlebar-blue-001";
  const shapes = [addTitleBar(slide, {
    title,
    name: `component:${componentId}:bar`,
    position,
    fill,
    textColor,
  })];
  shapes.push(slide.shapes.add({
    geometry: "rect",
    name: `component:${componentId}:accent`,
    position: { left: position.left, top: position.top + position.height - 5, width: position.width, height: 5 },
    fill: color(TOKENS.colors.accent),
    line: { style: "solid", fill: "none", width: 0 },
  }));
  if (logoSlot) {
    shapes.push(addTextShape(slide, {
      geometry: "roundRect",
      name: `component:${componentId}:logo-slot`,
      position: { left: position.left + position.width - 116, top: position.top + 10, width: 96, height: 36 },
      fill: TOKENS.colors.white,
      line: { style: "solid", fill: TOKENS.colors.white, width: 1 },
      text: "LOGO",
      fontSize: TOKENS.fontSizes.body,
      textColor: fill,
      bold: true,
      alignment: "center",
    }));
  }
  return rendererResult(componentId, shapes);
}

export function addPill(slide, {
  text,
  label,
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
    text: label ?? text ?? "标签",
    fontSize: TOKENS.fontSizes.body,
    textColor,
    bold: true,
    alignment: "center",
  });
}

export function renderLabelPill(slide, {
  label,
  text,
  position = { left: 72, top: 128, width: 176, height: 40 },
  fill = TOKENS.colors.lightBlue,
  textColor = TOKENS.colors.primary,
  accent = TOKENS.colors.primary,
} = {}) {
  const componentId = "info-label-pill-001";
  const shapes = [addPill(slide, {
    label: label ?? text,
    name: `component:${componentId}:pill`,
    position,
    fill,
    textColor,
  })];
  shapes.push(slide.shapes.add({
    geometry: "ellipse",
    name: `component:${componentId}:dot`,
    position: { left: position.left + 12, top: position.top + position.height / 2 - 4, width: 8, height: 8 },
    fill: color(accent),
    line: { style: "solid", fill: "none", width: 0 },
  }));
  return rendererResult(componentId, shapes);
}

export function renderSectionDivider(slide, {
  sectionNumber = "01",
  title = "战略重点",
  subtitle = "围绕共同目标展开关键能力建设",
  fill = TOKENS.colors.primary,
  logoSlot = false,
} = {}) {
  const componentId = "frame-section-divider-001";
  const shapes = [];
  shapes.push(slide.shapes.add({
    geometry: "rect",
    name: `component:${componentId}:background`,
    position: { left: 0, top: 0, width: TOKENS.slide.width, height: TOKENS.slide.height },
    fill: color(fill),
    line: { style: "solid", fill: "none", width: 0 },
  }));
  shapes.push(addTextShape(slide, {
    name: `component:${componentId}:number`,
    position: { left: 88, top: 150, width: 220, height: 100 },
    text: sectionNumber,
    fontSize: 72,
    textColor: TOKENS.colors.white,
    bold: true,
  }));
  shapes.push(slide.shapes.add({
    geometry: "rect",
    name: `component:${componentId}:rule`,
    position: { left: 92, top: 270, width: 96, height: 6 },
    fill: color(TOKENS.colors.accent),
    line: { style: "solid", fill: "none", width: 0 },
  }));
  shapes.push(addTextShape(slide, {
    name: `component:${componentId}:title`,
    position: { left: 88, top: 305, width: 900, height: 70 },
    text: title,
    fontSize: TOKENS.fontSizes.deckTitle,
    textColor: TOKENS.colors.white,
    bold: true,
  }));
  shapes.push(addTextShape(slide, {
    name: `component:${componentId}:subtitle`,
    position: { left: 92, top: 395, width: 880, height: 46 },
    text: subtitle,
    fontSize: TOKENS.fontSizes.subtitle,
    textColor: TOKENS.colors.white,
  }));
  if (logoSlot) {
    shapes.push(addTextShape(slide, {
      geometry: "roundRect",
      name: `component:${componentId}:logo-slot`,
      position: { left: 1080, top: 56, width: 120, height: 44 },
      fill: TOKENS.colors.white,
      text: "LOGO",
      fontSize: TOKENS.fontSizes.body,
      textColor: fill,
      bold: true,
      alignment: "center",
    }));
  }
  return rendererResult(componentId, shapes);
}

export function renderConclusionStrip(slide, {
  label = "关键结论",
  text = "统一目标与协同机制，让能力建设持续转化为业务价值",
  position = { left: 72, top: 552, width: 1136, height: 96 },
  fill = TOKENS.colors.darkBlue,
  accent = TOKENS.colors.accent,
} = {}) {
  const componentId = "frame-conclusion-strip-001";
  const shapes = [];
  shapes.push(slide.shapes.add({
    geometry: "roundRect",
    name: `component:${componentId}:background`,
    position,
    fill: color(fill),
    line: { style: "solid", fill: "none", width: 0 },
  }));
  shapes.push(addTextShape(slide, {
    geometry: "roundRect",
    name: `component:${componentId}:label`,
    position: { left: position.left + 20, top: position.top + 22, width: 148, height: 52 },
    fill: accent,
    text: label,
    fontSize: TOKENS.fontSizes.body,
    textColor: TOKENS.colors.white,
    bold: true,
    alignment: "center",
  }));
  shapes.push(addTextShape(slide, {
    name: `component:${componentId}:text`,
    position: { left: position.left + 192, top: position.top + 18, width: position.width - 220, height: 60 },
    text,
    fontSize: TOKENS.fontSizes.subtitle,
    textColor: TOKENS.colors.white,
    bold: true,
  }));
  return rendererResult(componentId, shapes);
}

export function renderNumberHighlight(slide, {
  value = "98",
  unit = "%",
  label = "目标达成率",
  note = "示例数据，可直接替换",
  position = { left: 420, top: 180, width: 440, height: 300 },
  fill = TOKENS.colors.white,
  accent = TOKENS.colors.primary,
} = {}) {
  const componentId = "info-number-highlight-001";
  const shapes = [];
  shapes.push(slide.shapes.add({
    geometry: "roundRect",
    name: `component:${componentId}:card`,
    position,
    fill: color(fill),
    line: { style: "solid", fill: color(TOKENS.colors.border), width: 1 },
    shadow: "shadow-md",
  }));
  shapes.push(slide.shapes.add({
    geometry: "rect",
    name: `component:${componentId}:accent`,
    position: { left: position.left, top: position.top, width: 12, height: position.height },
    fill: color(accent),
    line: { style: "solid", fill: "none", width: 0 },
  }));
  shapes.push(addTextShape(slide, {
    name: `component:${componentId}:value`,
    position: { left: position.left + 42, top: position.top + 42, width: position.width - 150, height: 100 },
    text: value,
    fontSize: 64,
    textColor: accent,
    bold: true,
    alignment: "center",
  }));
  shapes.push(addTextShape(slide, {
    name: `component:${componentId}:unit`,
    position: { left: position.left + position.width - 128, top: position.top + 66, width: 84, height: 58 },
    text: unit,
    fontSize: 30,
    textColor: accent,
    bold: true,
    alignment: "left",
  }));
  shapes.push(addTextShape(slide, {
    name: `component:${componentId}:label`,
    position: { left: position.left + 42, top: position.top + 150, width: position.width - 80, height: 42 },
    text: label,
    fontSize: TOKENS.fontSizes.subtitle,
    textColor: TOKENS.colors.text,
    bold: true,
    alignment: "center",
  }));
  shapes.push(addTextShape(slide, {
    name: `component:${componentId}:note`,
    position: { left: position.left + 42, top: position.top + 208, width: position.width - 80, height: 36 },
    text: note,
    fontSize: TOKENS.fontSizes.body,
    textColor: TOKENS.colors.mutedText,
    alignment: "center",
  }));
  return rendererResult(componentId, shapes);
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
