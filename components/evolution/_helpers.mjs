import { TOKENS } from "../shared/tokens.mjs";
import {
  componentFactory,
  hex,
  palette,
} from "../architecture/_helpers.mjs";

export { componentFactory, palette };

export function exactList(value, defaults, label, count) {
  const items = value === undefined ? defaults : value;
  if (!Array.isArray(items) || items.length !== count) {
    throw new Error(`${label} must contain exactly ${count} items`);
  }
  return items;
}
export function optionList(options, keys, defaults, label, count) {
  for (const key of keys) {
    if (Object.hasOwn(options, key)) {
      return exactList(options[key], defaults, label, count);
    }
  }
  return exactList(defaults, defaults, label, count);
}

function estimatedSingleLineWidth(text, fontSize) {
  return [...String(text)].reduce(
    (sum, character) => sum + fontSize * (/\p{Script=Han}/u.test(character) ? 1 : /\s/u.test(character) ? 0.33 : 0.58),
    0,
  );
}

export function assertSingleLine(text, width, fontSize, label = "heading") {
  if (!Number.isFinite(fontSize) || fontSize < TOKENS.fontSizes.minimum) {
    throw new Error(`${label} cannot use a font below the minimum font size`);
  }
  if (/[\r\n]/u.test(String(text))) {
    throw new Error(`${label} must fit on a single line`);
  }
  const availableWidth = width - 16;
  if (estimatedSingleLineWidth(text, fontSize) > availableWidth) {
    throw new Error(`${label} must fit on a single line at the minimum font size`);
  }
}

export function addStrictText(factory, role, config, label) {
  const fontSize = config.fontSize ?? TOKENS.fontSizes.body;
  assertSingleLine(config.text, config.position.width, fontSize, label);
  const shape = factory.addText(role, config);
  shape.text.style = {
    typeface: TOKENS.typeface,
    fontSize,
    color: hex(config.color ?? TOKENS.colors.text),
    bold: config.bold ?? false,
    alignment: config.alignment ?? "center",
    verticalAlignment: config.verticalAlignment ?? "middle",
    autoFit: "none",
    insets: { top: 6, right: 8, bottom: 6, left: 8 },
  };
  return shape;
}
