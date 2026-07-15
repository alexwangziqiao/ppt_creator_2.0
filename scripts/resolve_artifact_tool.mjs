import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function explicitModuleUrl(value) {
  if (value.startsWith("file:")) return value;
  if (path.isAbsolute(value)) return pathToFileURL(value).href;
  return value;
}

function resolveFromPackageJson(packageJson) {
  try {
    return pathToFileURL(createRequire(packageJson).resolve("@oai/artifact-tool")).href;
  } catch {
    return null;
  }
}

export async function resolveArtifactToolModule({
  env = process.env,
  projectRoot = process.cwd(),
  workspaceHints = [path.join(process.cwd(), "work", "page-templates")],
} = {}) {
  if (env.ARTIFACT_TOOL_MODULE) return explicitModuleUrl(env.ARTIFACT_TOOL_MODULE);

  const local = resolveFromPackageJson(path.join(projectRoot, "package.json"));
  if (local) return local;

  const runtimeRoots = [
    env.CODEX_PRIMARY_RUNTIME,
    path.join(os.homedir(), ".cache", "codex-runtimes", "codex-primary-runtime"),
  ].filter(Boolean);
  for (const runtimeRoot of runtimeRoots) {
    const packageJson = path.join(runtimeRoot, "dependencies", "node", "node_modules", "@oai", "artifact-tool", "package.json");
    if (!(await exists(packageJson))) continue;
    const resolved = resolveFromPackageJson(packageJson);
    if (resolved) return resolved;
  }

  for (const workspace of workspaceHints) {
    const packageJson = path.join(workspace, "package.json");
    if (!(await exists(packageJson))) continue;
    const resolved = resolveFromPackageJson(packageJson);
    if (resolved) return resolved;
  }

  throw new Error(
    "Cannot resolve @oai/artifact-tool. Set ARTIFACT_TOOL_MODULE or initialize a workspace with the bundled presentation setup script.",
  );
}

export async function loadArtifactTool(options) {
  return import(await resolveArtifactToolModule(options));
}
