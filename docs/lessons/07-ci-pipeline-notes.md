# 第七课：Monorepo 企业级 CI 流水线与质量门禁

## 1. 核心问题

Monorepo 包含多个应用和共享包。每次提交都全量构建会浪费 CI 资源，只构建直接修改的包又可能遗漏下游依赖者。

增量 CI 的目标是：根据 Git 变化和 Workspace 依赖关系，准确计算受影响的包。

## 2. 增量构建机制

执行流程：

1. 获取比较基线 BASE_SHA 和目标提交 HEAD_SHA。
2. 使用 git merge-base 找到共同祖先。
3. 使用 git diff --name-only 获取变化文件。
4. 根据文件路径识别变化的 Workspace 包。
5. 读取 package.json，建立反向依赖图。
6. 使用 BFS 遍历所有下游依赖者。
7. 使用 pnpm --filter 定向构建受影响的包。

例如：

shared-utils
    ├── admin-web
    └── user-web

修改 shared-utils 后，需要重新构建它自己以及依赖它的两个应用。

## 3. 为什么使用反向依赖图

普通依赖关系记录：

admin-web -> shared-utils

但修改 shared-utils 时，我们需要知道哪些包依赖它，因此需要反转关系：

shared-utils -> admin-web
             -> user-web

再通过 BFS 逐层遍历，找出所有直接和间接受影响的包，避免遗漏。

## 4. 全量构建兜底

增量构建不能牺牲正确性。

本项目采用保守策略：

- Workspace 包源码变化：增量构建。
- Workspace 包 package.json 变化：全量构建。
- 根配置、构建脚本、CI 配置变化：全量构建。
- 首次 Push 或比较基线无效：全量构建。
- 没有文件变化：无需构建。

核心原则：无法可靠判断影响范围时，优先保证正确性，退回全量构建。

## 5. GitHub Actions 流水线

主要步骤：

1. actions/checkout 获取完整 Git 历史。
2. 安装 pnpm。
3. 安装 Node.js，启用 pnpm store 缓存。
4. 执行 pnpm install --frozen-lockfile。
5. 根据 GitHub 事件确定比较提交。
6. 执行 pnpm build:affected，必要时退回 pnpm build。

比较区间：

- Pull Request：PR Base SHA -> PR Head SHA。
- Push：Push Before SHA -> Push Head SHA。

concurrency 用于取消同一 PR 或分支中过期的 CI 运行，避免浪费资源。

## 6. 本课验证结果

修改 packages/shared-utils/src/index.js 后，增量分析识别出：

- @enterprise/shared-utils
- @enterprise/admin-web
- @enterprise/user-web

最终 Scope: 3 of 7 workspace projects，三个包均构建成功。

包外配置变化触发全量构建兜底，GitHub Actions 云端运行成功。

## 7. 工程边界

- 当前依赖图基于工作区当前 package.json 构建。
- package.json 变化时全量构建，避免依赖图变化造成漏构建。
- 文件删除、重命名和包整体删除需要特别考虑。
- 当前 CI 只有依赖安装和构建，尚未配置测试、Lint、TypeScript 类型检查门禁。
- 后续可以增加测试、类型检查、安全审计和构建产物检查。

## 8. 面试表达

Monorepo 增量 CI 不能只根据 Git 变化文件决定构建目标，还必须结合 Workspace 依赖关系。

我们的实现是先通过 Git Diff 找出变化文件，再映射到变化包；随后建立反向依赖图，通过 BFS 找出所有下游受影响的包，最后使用 pnpm filter 执行定向构建。

为了保证正确性，根配置、包依赖配置、构建脚本以及 CI 配置发生变化时采用全量构建兜底。

## 一句话总结

Git Diff 确定变化，反向依赖图确定影响范围，BFS 传播影响，pnpm filter 执行增量构建，全量兜底保证正确性。
