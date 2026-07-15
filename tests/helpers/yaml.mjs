import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";

const PSYCH_TO_JSON = String.raw`
input = STDIN.read
begin
  value = Psych.safe_load(
    input,
    permitted_classes: [],
    permitted_symbols: [],
    aliases: false
  )
  STDOUT.write(JSON.generate(value))
rescue Psych::Exception => error
  STDERR.write("#{error.class}: #{error.message}")
  exit 2
end
`;

export function parseYamlText(text) {
  const result = spawnSync(
    "ruby",
    ["-rpsych", "-rjson", "-e", PSYCH_TO_JSON],
    {
      input: text,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    },
  );

  if (result.error) {
    throw new Error(`YAML parse failed: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`YAML parse failed: ${result.stderr.trim()}`);
  }

  try {
    return JSON.parse(result.stdout);
  } catch (error) {
    throw new Error(`YAML parse failed: Psych returned invalid JSON: ${error.message}`);
  }
}

export async function loadYamlFile(path) {
  return parseYamlText(await readFile(path, "utf8"));
}
