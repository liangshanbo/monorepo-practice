import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const oldPackageName = '@enterprise/shared-utils';
const newPackageName = '@shanbo.liang/shared-utils';

const textExtensions = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.json',
  '.md',
  '.yaml',
  '.yml',
  '.html',
  '.css'
]);

function walk(directory) {
  if (!fs.existsSync(directory)) return;

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }

    if (!entry.isFile() || !textExtensions.has(path.extname(entry.name))) {
      continue;
    }

    const content = fs.readFileSync(fullPath, 'utf8');

    if (content.includes(oldPackageName)) {
      fs.writeFileSync(
        fullPath,
        content.replaceAll(oldPackageName, newPackageName)
      );

      console.log(`Updated reference: ${path.relative(root, fullPath)}`);
    }
  }
}

// 更新源码、文档、GitHub Actions 和 Changesets 中的包名引用。
for (const directory of ['apps', 'packages', '.changeset', '.github']) {
  walk(path.join(root, directory));
}

// 修改 shared-utils 的真实 npm 包名。
const sharedUtilsPath = path.join(root, 'packages/shared-utils/package.json');
const sharedUtils = JSON.parse(fs.readFileSync(sharedUtilsPath, 'utf8'));

sharedUtils.name = newPackageName;

fs.writeFileSync(
  sharedUtilsPath,
  `${JSON.stringify(sharedUtils, null, 2)}\n`
);

console.log('Updated package name: packages/shared-utils/package.json');

// 这些包尚未完成独立发布准备，暂时标记为 private。
for (const packageName of ['api-client', 'shared-types', 'ui-components']) {
  const packagePath = path.join(root, `packages/${packageName}/package.json`);
  const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));

  packageJson.private = true;

  fs.writeFileSync(
    packagePath,
    `${JSON.stringify(packageJson, null, 2)}\n`
  );

  console.log(`Marked private: packages/${packageName}/package.json`);
}

console.log('\nNPM scope migration completed.');
