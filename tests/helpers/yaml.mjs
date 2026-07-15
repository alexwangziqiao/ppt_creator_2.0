import { readFile } from "node:fs/promises";

export function parseYamlText(text) {
  return JSON.parse(text);
}

export async function loadYamlFile(path) {
  return parseYamlText(await readFile(path, "utf8"));
}
