import { TOKENS } from "../shared/tokens.mjs";

export function hex(value) {
  if (value === "none" || String(value).startsWith("#")) return value;
  return `#${value}`;
}

export function palette(overrides = {}) {
  return { ...TOKENS.colors, ...overrides };
}

export function exactArray(value, defaults, label, count) {
  const items = value === undefined ? defaults : value;
  if (!Array.isArray(items) || items.length !== count) {
    throw new Error(`${label} must contain exactly ${count} items`);
  }
  return items;
}

export function stringArray(value, defaults, label, count) {
  const items = exactArray(value, defaults, label, count);
  items.forEach((item, index) => {
    if (typeof item !== "string" || item.trim().length === 0) {
      throw new Error(`${label}[${index}] must be a non-empty string`);
    }
  });
  return items;
}

export function numberArray(value, defaults, label, count) {
  const items = exactArray(value, defaults, label, count);
  items.forEach((item, index) => {
    if (typeof item !== "number" || !Number.isFinite(item)) {
      throw new Error(`${label}[${index}] must be a finite number`);
    }
  });
  return items;
}

export function numberMatrix(value, defaults, label, rows, columns) {
  const matrix = exactArray(value, defaults, label, rows);
  matrix.forEach((row, rowIndex) => {
    numberArray(row, [], `${label} row ${rowIndex + 1}`, columns);
  });
  return matrix;
}

export function uniqueUnits(units) {
  return units.join(" / ");
}

export function formatValue(value, unit) {
  return `${value} ${unit}`;
}

function validateImageSlot(slot = {}) {
  const concreteKeys = ["blob", "dataUrl", "uri", "path", "src"];
  if (concreteKeys.some((key) => Object.hasOwn(slot, key))) {
    throw new Error("imageSlot must remain a placeholder and cannot include a concrete image source");
  }
  const alt = slot.alt ?? "可替换人物图片占位符";
  const prompt = slot.prompt ?? "替换为通用人物图片";
  if (typeof alt !== "string" || alt.trim().length === 0) {
    throw new Error("imageSlot.alt must be a non-empty string");
  }
  if (typeof prompt !== "string" || prompt.trim().length === 0) {
    throw new Error("imageSlot.prompt must be a non-empty string");
  }
  return { alt, prompt };
}

export function dataFactory(slide, componentId) {
  const objectNames = [];
  const nameFor = (role) => `component:${componentId}:${role}`;

  function track(role, object) {
    const name = nameFor(role);
    object.name = name;
    objectNames.push(name);
    return object;
  }

  function addShape(role, config) {
    return track(role, slide.shapes.add({
      ...config,
      name: nameFor(role),
      fill: config.fill == null ? "none" : hex(config.fill),
      line: config.line
        ? { ...config.line, fill: hex(config.line.fill ?? "none") }
        : { style: "solid", fill: "none", width: 0 },
    }));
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
    shadow,
    insets = { top: 6, right: 8, bottom: 6, left: 8 },
  }) {
    const shape = addShape(role, { geometry, position, fill, line, shadow });
    shape.text = String(text);
    shape.text.style = {
      typeface: TOKENS.typeface,
      fontSize,
      color: hex(color),
      bold,
      alignment,
      verticalAlignment,
      autoFit: "none",
      wrap: "none",
      insets,
    };
    return shape;
  }

  function addChart(role, chartType, config) {
    return track(role, slide.charts.add(chartType, config));
  }

  function addTable(role, config, {
    headerFill = TOKENS.colors.darkBlue,
    headerText = TOKENS.colors.white,
    bodyText = TOKENS.colors.text,
    accentColumn,
  } = {}) {
    const table = track(role, slide.tables.add(config));
    table.styleOptions = { headerRow: true, bandedRows: true };
    table.borders.assign({ style: "solid", fill: hex(TOKENS.colors.border), width: 1 });
    for (let row = 0; row < config.rows; row += 1) {
      for (let column = 0; column < config.columns; column += 1) {
        const cell = table.getCell(row, column);
        cell.text.style = {
          typeface: TOKENS.typeface,
          fontSize: row === 0 ? 17 : 16,
          color: hex(row === 0 ? headerText : bodyText),
          bold: row === 0 || column === accentColumn,
          alignment: column === 0 ? "center" : "left",
          verticalAlignment: "middle",
          autoFit: "none",
          wrap: "none",
          insets: { top: 5, right: 8, bottom: 5, left: 8 },
        };
        if (row === 0) cell.fill = hex(headerFill);
        else if (row % 2 === 0) cell.fill = hex(TOKENS.colors.background);
      }
    }
    return table;
  }

  function addImageSlot(role, slot, config) {
    const { alt, prompt } = validateImageSlot(slot);
    return track(role, slide.images.add({
      prompt,
      alt,
      fit: "cover",
      ...config,
    }));
  }

  function addHeading(title, subtitle) {
    addText("title", {
      text: title,
      position: { left: 170, top: 42, width: 940, height: 56 },
      fontSize: TOKENS.fontSizes.title,
      color: TOKENS.colors.darkBlue,
      bold: true,
    });
    if (subtitle) {
      addText("subtitle", {
        text: subtitle,
        position: { left: 170, top: 102, width: 940, height: 34 },
        fontSize: TOKENS.fontSizes.body,
        color: TOKENS.colors.mutedText,
      });
    }
  }

  return {
    addShape,
    addText,
    addChart,
    addTable,
    addImageSlot,
    addHeading,
    finish(extra = {}) {
      return { componentId, objectNames, ...extra };
    },
  };
}

export function chartTextStyle(color = TOKENS.colors.mutedText, fontSize = TOKENS.fontSizes.body) {
  return { fill: hex(color), fontSize };
}

export function standardChartFrame() {
  return {
    chartFill: hex(TOKENS.colors.white),
    chartLine: { style: "solid", fill: "none", width: 0 },
    plotAreaFill: hex(TOKENS.colors.white),
    plotAreaLine: { style: "solid", fill: "none", width: 0 },
  };
}
