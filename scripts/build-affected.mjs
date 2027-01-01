
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const root = process.cwd();

function git(...args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter(Boolean);
}

// CI 必须明确提供比较基线和目标提交。
const baseSha = process.env.BASE_SHA;
const headSha = process.env.HEAD_SHA;

if (!baseSha || !headSha) {
  throw new Error("缺少 BASE_SHA 或 HEAD_SHA 环境变量");
}

function getWorkspacePackages() {
  const packages = [];

  for (const workspaceDir of ["apps", "packages"]) {
    const absoluteDir = path.join(root, workspaceDir);

    if (!fs.existsSync(absoluteDir)) continue;

    for (const entry of fs.readdirSync(absoluteDir, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory()) continue;

      const packageDir = path.join(workspaceDir, entry.name);
      const manifestPath = path.join(root, packageDir, "package.json");

      if (!fs.existsSync(manifestPath)) continue;

      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

      packages.push({
        name: manifest.name,
        dir: packageDir,
        manifest,
      });
    }
  }

  return packages;
}

function createDependentsMap(packages) {
  const dependents = new Map();

  for (const pkg of packages) {
    dependents.set(pkg.name, new Set());
  }

  for (const pkg of packages) {
    const dependencies = {
      ...pkg.manifest.dependencies,
      ...pkg.manifest.devDependencies,
      ...pkg.manifest.optionalDependencies,
      ...pkg.manifest.peerDependencies,
    };

    for (const dependencyName of Object.keys(dependencies)) {
      if (dependents.has(dependencyName)) {
        dependents.get(dependencyName).add(pkg.name);
      }
    }
  }

  return dependents;
}

function getAffectedPackages(changedPackages, dependents) {
  const affected = new Set(changedPackages);
  const queue = [...changedPackages];

  while (queue.length > 0) {
    const current = queue.shift();

    for (const dependent of dependents.get(current) ?? []) {
      if (affected.has(dependent)) continue;

      affected.add(dependent);
      queue.push(dependent);
    }
  }

  return affected;
}

function main() {
  // 验证两个提交确实存在于本地 Git 对象库。
  git("cat-file", "-e", `${baseSha}^{commit}`);
  git("cat-file", "-e", `${headSha}^{commit}`);

  // 找到 base 和 head 的共同祖先。
  const mergeBase = git("merge-base", baseSha, headSha)[0];

  // 比较共同祖先到 PR head 的变化。
  const changedFiles = git(
    "diff",
    "--name-only",
    mergeBase,
    headSha,
  );

  if (changedFiles.length === 0) {
    console.log("没有文件变化，无需构建。");
    return;
  }

  console.log("\nGit 变更文件：");
  for (const file of changedFiles) {
    console.log(`  ${file}`);
  }

  const packages = getWorkspacePackages();
  const changedPackages = new Set();
  let shouldBuildAll = false;

  for (const file of changedFiles) {
    const pkg = packages.find(
      (item) =>
        file === item.dir ||
        file.startsWith(`${item.dir}/`),
    );

    if (!pkg) {
      // 根配置、构建脚本、CI 配置等变化，保守执行全量构建。
      shouldBuildAll = true;
      continue;
    }

    changedPackages.add(pkg.name);

    // Package 配置变化可能改变依赖关系或构建行为。
    if (file === `${pkg.dir}/package.json`) {
      shouldBuildAll = true;
    }
  }

  const dependents = createDependentsMap(packages);

  const affected = shouldBuildAll
    ? new Set(packages.map((pkg) => pkg.name))
    : getAffectedPackages(changedPackages, dependents);

  console.log("\n本次受影响的 workspace 包：");

  for (const name of affected) {
    console.log(`  ${name}`);
  }

  if (affected.size === 0) {
    console.log("没有受影响的 workspace 包。");
    return;
  }

  const filters = [...affected].flatMap((name) => [
    "--filter",
    name,
  ]);

  const result = spawnSync(
    "pnpm",
    [
      ...filters,
      "-r",
      "--workspace-concurrency=3",
      "--if-present",
      "run",
      "build",
    ],
    {
      cwd: root,
      stdio: "inherit",
    },
  );

  if (result.error) throw result.error;

  process.exitCode = result.status ?? 1;
}

main();
