import { TOKENS } from "../shared/tokens.mjs";

export function hex(value) {
  if (value === "none" || String(value).startsWith("#")) return value;
  return `#${value}`;
}

export function palette(overrides = {}) {
  return { ...TOKENS.colors, ...overrides };
}

export function componentFactory(slide, componentId) {
  const objectNames = [];

  function addShape(role, config) {
    const name = `component:${componentId}:${role}`;
    const shape = slide.shapes.add({
      ...config,
      name,
      fill: config.fill == null ? "none" : hex(config.fill),
      line: config.line
        ? { ...config.line, fill: hex(config.line.fill ?? "none") }
        : { style: "solid", fill: "none", width: 0 },
    });
    objectNames.push(name);
    return shape;
  }

  function addText(role, {
    text,
    position,
    geometry = "textbox",
    fill = "none",
    line,
    fontSize = TOKENS.fontSizes.body,
    color = TOKENS.colors.text,
    bold = false,
    alignment = "center",
    verticalAlignment = "middle",
    rotation,
    shadow,
  }) {
    const shape = addShape(role, {
      geometry,
      position: rotation == null ? position : { ...position, rotation },
      fill,
      line,
      shadow,
    });
    shape.text = text;
    shape.text.style = {
      typeface: TOKENS.typeface,
      fontSize,
      color: hex(color),
      bold,
      alignment,
      verticalAlignment,
      autoFit: "shrinkText",
      insets: { top: 6, right: 8, bottom: 6, left: 8 },
    };
    return shape;
  }

  function addLogoSlot(enabled, colors, label = "LOGO") {
    if (!enabled) return;
    addText("logo-slot", {
      text: label,
      position: { left: 1080, top: 36, width: 120, height: 42 },
      geometry: "roundRect",
      fill: colors.white,
      line: { style: "dashed", fill: colors.primary, width: 1 },
      fontSize: TOKENS.fontSizes.body,
      color: colors.primary,
      bold: true,
    });
  }

  return {
    addShape,
    addText,
    addLogoSlot,
    finish() {
      return { componentId, objectNames };
    },
  };
}

export function list(value, defaults) {
  return Array.isArray(value) && value.length ? value : defaults;
}
