import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";

const root = process.cwd();
const cacheRoot = path.join(root, ".cache", "build");

// 读取文件内容并计算 SHA-256。
function hashContent(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

// 获取文件夹下所有文件，排除构建产物和缓存。
function getFiles(dir, relative = "") {
  const absolute = path.join(dir, relative);
  const result = [];

  for (const entry of fs.readdirSync(absolute, {
    withFileTypes: true,
  })) {
    if (
      entry.name === "node_modules" ||
      entry.name === "dist" ||
      entry.name === ".cache" ||
      entry.name === "CHANGELOG.md"
    ) {
      continue;
    }

    const relativePath = path.join(relative, entry.name);
    const fullPath = path.join(dir, relativePath);

    if (entry.isDirectory()) {
      result.push(...getFiles(dir, relativePath));
    } else if (entry.isFile()) {
      result.push(relativePath);
    }
  }

  return result.sort();
}

// 读取所有 workspace 包。
function getPackages() {
  const packages = [];

  for (const workspaceDir of ["apps", "packages"]) {
    const absoluteDir = path.join(root, workspaceDir);

    if (!fs.existsSync(absoluteDir)) continue;

    for (const entry of fs.readdirSync(absoluteDir, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory()) continue;

      const dir = path.join(workspaceDir, entry.name);
      const manifestPath = path.join(root, dir, "package.json");

      if (!fs.existsSync(manifestPath)) continue;

      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

      packages.push({
        name: manifest.name,
        dir,
        manifest,
      });
    }
  }

  return packages;
}

// 收集一个包声明的 workspace 依赖。
function getWorkspaceDependencies(pkg, packageMap) {
  const dependencies = {
    ...pkg.manifest.dependencies,
    ...pkg.manifest.devDependencies,
    ...pkg.manifest.optionalDependencies,
    ...pkg.manifest.peerDependencies,
  };

  return Object.keys(dependencies).filter((name) => packageMap.has(name));
}

// 按依赖顺序排列包，避免先构建下游。
function sortPackages(packages, packageMap) {
  const visited = new Set();
  const visiting = new Set();
  const result = [];

  function visit(pkg) {
    if (visited.has(pkg.name)) return;

    if (visiting.has(pkg.name)) {
      throw new Error(`检测到循环依赖：${pkg.name}`);
    }

    visiting.add(pkg.name);

    for (const dependency of getWorkspaceDependencies(pkg, packageMap)) {
      visit(packageMap.get(dependency));
    }

    visiting.delete(pkg.name);
    visited.add(pkg.name);
    result.push(pkg);
  }

  for (const pkg of packages) {
    visit(pkg);
  }

  return result;
}

// 计算包指纹：源码、配置、构建脚本、lockfile、上游指纹。
function calculateHash(pkg, packageMap, packageHashes) {
  const packageRoot = path.join(root, pkg.dir);
  const files = getFiles(packageRoot);

  const inputs = files.map((file) => ({
    file,
    content: fs.readFileSync(path.join(packageRoot, file)).toString("base64"),
  }));

  const dependencies = {};

  for (const dependency of getWorkspaceDependencies(pkg, packageMap)) {
    dependencies[dependency] = packageHashes.get(dependency);
  }

  const globalInputs = [
    "pnpm-lock.yaml",
    "scripts/build-package.mjs",
    "scripts/build-cache.mjs",
  ];

  const globalContents = globalInputs.map((file) => ({
    file,
    content: fs.existsSync(path.join(root, file))
      ? fs.readFileSync(path.join(root, file)).toString("base64")
      : null,
  }));

  return hashContent(
    JSON.stringify({
      package: pkg.name,
      inputs,
      dependencies,
      globalContents,
    }),
  );
}

// 清理旧的构建产物。
function clearDist(pkg) {
  const dist = path.join(root, pkg.dir, "dist");
  fs.rmSync(dist, { recursive: true, force: true });
}

// 恢复缓存中的构建产物。
function restoreCache(pkg, cacheDir) {
  const cachedDist = path.join(cacheDir, "dist");
  const dist = path.join(root, pkg.dir, "dist");

  if (!fs.existsSync(cachedDist)) {
    return false;
  }

  clearDist(pkg);
  fs.cpSync(cachedDist, dist, { recursive: true });

  return true;
}

// 执行单个包的构建。
function buildPackage(pkg) {
  const result = spawnSync("pnpm", ["--filter", pkg.name, "run", "build"], {
    cwd: root,
    stdio: "inherit",
  });

  if (result.error) throw result.error;

  if (result.status !== 0) {
    throw new Error(`构建失败：${pkg.name}`);
  }
}

function main() {
  const packages = getPackages();
  const packageMap = new Map(packages.map((pkg) => [pkg.name, pkg]));

  const orderedPackages = sortPackages(packages, packageMap);
  const packageHashes = new Map();

  fs.mkdirSync(cacheRoot, { recursive: true });

  for (const pkg of orderedPackages) {
    const hash = calculateHash(pkg, packageMap, packageHashes);

    packageHashes.set(pkg.name, hash);

    // 没有 build 脚本的包仍然参与依赖 Hash，
    // 但不作为独立构建任务执行。
    if (!pkg.manifest.scripts?.build) continue;

    const packageCacheDir = path.join(
      cacheRoot,
      pkg.name.replaceAll("/", "__"),
      hash,
    );

    console.log(`\n${pkg.name}`);

    // 缓存命中：恢复 dist，不再执行构建。
    if (restoreCache(pkg, packageCacheDir)) {
      console.log("缓存命中，已恢复 dist。");
      continue;
    }

    console.log("缓存未命中，执行构建。");

    clearDist(pkg);
    buildPackage(pkg);

    const dist = path.join(root, pkg.dir, "dist");

    if (!fs.existsSync(dist)) {
      throw new Error(`${pkg.name} 构建成功，但没有生成 dist`);
    }

    // 只有构建成功后，才保存缓存。
    fs.mkdirSync(packageCacheDir, { recursive: true });

    fs.cpSync(dist, path.join(packageCacheDir, "dist"), { recursive: true });

    console.log("构建产物已保存到缓存。");
  }
}

main();
