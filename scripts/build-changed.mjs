import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const root = process.cwd();

// 执行 Git 命令，返回文本结果。
function git(...args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter(Boolean);
}

// 获取当前工作区所有 workspace 包。
function getWorkspacePackages() {
  const packages = [];

  for (const workspaceDir of ["apps", "packages"]) {
    const absoluteDir = path.join(root, workspaceDir);

    if (!fs.existsSync(absoluteDir)) continue;

    for (const entry of fs.readdirSync(absoluteDir, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory()) continue;

      const packageDir = path.join(absoluteDir, entry.name);
      const packageJsonPath = path.join(packageDir, "package.json");

      if (!fs.existsSync(packageJsonPath)) continue;

      const manifest = JSON.parse(
        fs.readFileSync(packageJsonPath, "utf8"),
      );

      packages.push({
        name: manifest.name,
        dir: `${workspaceDir}/${entry.name}`,
        manifest,
      });
    }
  }

  return packages;
}

// 获取 Git 中已修改、已暂存和新增的文件。
function getChangedFiles() {
  const trackedChanges = git("diff", "--name-only", "HEAD");

  const untrackedFiles = git(
    "ls-files",
    "--others",
    "--exclude-standard",
  );

  return [...new Set([...trackedChanges, ...untrackedFiles])];
}

// 判断文件属于哪个 workspace 包。
function findPackageByFile(file, packages) {
  return packages.find(
    (pkg) =>
      file === pkg.dir ||
      file.startsWith(`${pkg.dir}/`),
  );
}

// 建立反向依赖图：被修改的包影响哪些下游包。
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
      if (!dependents.has(dependencyName)) continue;

      dependents.get(dependencyName).add(pkg.name);
    }
  }

  return dependents;
}

// 获取发生变化的包及所有下游依赖者。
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
  const packages = getWorkspacePackages();
  const changedFiles = getChangedFiles();

  if (changedFiles.length === 0) {
    console.log("没有检测到文件变化，无需构建。");
    return;
  }

  console.log("\n发生变化的文件：");
  for (const file of changedFiles) {
    console.log(`  ${file}`);
  }

  const changedPackages = new Set();
  let shouldBuildAll = false;

  for (const file of changedFiles) {
    const pkg = findPackageByFile(file, packages);

    if (!pkg) {
        // workspace 包之外的文件发生变化，保守地全量构建。
        shouldBuildAll = true;
        continue;
        }

        changedPackages.add(pkg.name);

        // 包自身的 package.json 变化可能影响依赖图、入口和构建行为。
        // 为保证正确性，直接全量构建。
        if (file === `${pkg.dir}/package.json`) {
        console.log(`检测到包配置变化：${file}`);
        shouldBuildAll = true;
        }
  }

  const dependents = createDependentsMap(packages);

  const affected = shouldBuildAll
    ? new Set(packages.map((pkg) => pkg.name))
    : getAffectedPackages(changedPackages, dependents);

  if (affected.size === 0) {
    console.log("没有受影响的 workspace 包，无需构建。");
    return;
  }

  console.log("\n本次需要构建的包：");
  for (const name of affected) {
    console.log(`  ${name}`);
  }

  // 将选中的包交给 pnpm，pnpm 负责拓扑排序和任务执行。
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

  if (result.error) {
    throw result.error;
  }

  process.exitCode = result.status ?? 1;
}

main();