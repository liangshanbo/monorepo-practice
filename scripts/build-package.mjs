import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const packageJson = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8"),
);

// 优先使用 src/index.js，没有则使用包根目录 index.js。
const source = fs.existsSync(path.join(root, "src/index.js"))
  ? path.join(root, "src/index.js")
  : path.join(root, "index.js");

const outputDir = path.join(root, "dist");
const output = path.join(outputDir, "index.js");

if (!fs.existsSync(source)) {
  throw new Error(`${packageJson.name} 找不到构建入口：${source}`);
}

// 构建前先检查 JavaScript 语法。
const check = spawnSync(process.execPath, ["--check", source], {
  stdio: "inherit",
});

if (check.status !== 0) {
  process.exitCode = check.status ?? 1;
  process.exit();
}

// 创建 dist，并将入口文件复制为构建产物。
fs.mkdirSync(outputDir, { recursive: true });
fs.copyFileSync(source, output);

console.log(`构建完成：${packageJson.name} -> dist/index.js`);
