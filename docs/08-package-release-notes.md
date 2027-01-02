
# 第八课：Changesets 版本管理与 npm 自动发布

## 1. Changesets 解决什么问题

Monorepo 中有多个独立发布的 package。修改代码不代表每个包都需要发布新版本。

Changesets 负责记录变更影响、版本升级类型和发布说明，让版本管理从人工操作变成可追踪的工程流程。

核心流程：

```text
修改 package
    ↓
创建 Changeset
    ↓
合并到 main
    ↓
自动创建 Version Packages PR
    ↓
合并版本 PR
    ↓
构建和打包
    ↓
发布到 npm
```

## 2. Changeset 文件如何工作

执行：

```bash
pnpm changeset
```

交互式选择受影响的 package 和版本升级类型：

- patch：修复问题，兼容性更新。
- minor：新增向后兼容功能。
- major：存在不兼容变更。

Changeset 文件示例：

```md
---
"@shanbo.liang/shared-utils": patch
---

Fix shared utility behavior.
```

Changeset 本质上是一份版本变更声明。它不直接发布 package，而是为后续版本计算提供输入。

合并 Changeset 后，Changesets Action 根据声明计算目标版本，更新 package.json 和 CHANGELOG.md，并创建 Version Packages PR。

## 3. 版本管理与发布是两个阶段

本项目使用 Changesets Action 的多阶段工作流。

### Version 阶段

当 main 中存在尚未消费的 Changeset：

1. 选择 version 模式。
2. 计算需要升级的 package。
3. 更新 package.json。
4. 更新 CHANGELOG.md。
5. 删除已经消费的 Changeset。
6. 创建 Version Packages PR。

### Publish 阶段

Version Packages PR 合并后：

1. 选择 publish 模式。
2. 根据发布计划构建 package。
3. 将 package 打包为 npm 可发布制品。
4. 使用 npm OIDC 身份认证。
5. 发布 package，并更新 dist-tag。

版本计算与实际发布分离，可以让版本变更先经过代码审查，再执行发布。

## 4. 为什么 Pack 和 Publish 分开

Pack 负责生成待发布的 package 制品，Publish 负责把制品上传到 registry。

分离后：

- 构建和打包可以在不具备发布权限的 Job 中执行。
- 发布权限只授予真正需要发布的 Job。
- Job 之间通过 artifact 传递打包结果。
- 减少 npm 发布凭证暴露范围。

本项目的 Release 工作流包含四个 Job：

| Job | 职责 |
| --- | --- |
| select-mode | 判断当前是 version 还是 publish |
| version | 更新版本并创建 PR |
| pack | 构建并打包 package |
| publish | 通过 OIDC 发布 npm package |

## 5. npm Trusted Publishing：OIDC 机制

传统 npm 发布通常使用长期有效的 NPM_TOKEN。

Trusted Publishing 使用 GitHub Actions 的 OIDC 身份与 npm 建立信任关系。

核心过程：

```text
GitHub Actions Publish Job
          ↓
申请 OIDC 身份令牌
          ↓
GitHub 提供工作流身份声明
          ↓
npm 校验 Trusted Publisher 配置
          ↓
npm 授予本次发布权限
          ↓
发布 package
```

关键配置：

```yaml
permissions:
  contents: write
  id-token: write
```

`id-token: write` 允许当前 Job 向 GitHub OIDC 服务申请身份令牌，不代表它获得了仓库文件写权限。

npm Trusted Publisher 需要匹配仓库和 workflow 文件，并且发布环境满足 npm 对 Node.js 和 npm CLI 的要求。

本项目使用 Node 24，并在发布 Job 中升级 npm CLI。

OIDC 的优势：

- 不需要保存长期有效的 NPM_TOKEN。
- 身份与具体 GitHub Actions 工作流绑定。
- 发布权限可以限制在独立 Job。
- 降低凭证泄漏和长期滥用风险。

## 6. pnpm 版本必须只有一个来源

根 package.json 使用 packageManager 字段固定 pnpm 版本：

```json
{
  "packageManager": "pnpm@10.34.11+sha512..."
}
```

GitHub Actions 中使用：

```yaml
- name: Setup pnpm
  uses: pnpm/action-setup@v4
```

不再额外声明 `version`。

原因是 pnpm/action-setup 可以读取根 package.json 的 packageManager 字段。如果 Action 配置和 packageManager 同时声明版本，可能触发 Multiple versions of pnpm specified。

工程原则：版本信息集中管理，避免多处配置产生冲突。

## 7. 本项目真实发布记录

发布 package：

`@shanbo.liang/shared-utils`

关键过程：

1. 首次发布 `1.4.1`。
2. 配置 Changesets 自动版本管理。
3. 配置 GitHub Actions 多 Job Release 工作流。
4. 配置 npm Trusted Publisher。
5. 删除长期使用的 npm Access Token。
6. 修复 pnpm 版本重复声明问题。
7. 合并 Version Packages PR，将版本升级到 `1.4.2`。
8. GitHub Actions 自动完成构建、打包和 OIDC 发布。
9. npm Registry 最终确认 `latest` 为 `1.4.2`。

验证命令：

```bash
npm view @shanbo.liang/shared-utils versions --json
npm view @shanbo.liang/shared-utils@latest version
npm view @shanbo.liang/shared-utils dist-tags
```

这些命令分别查看已发布版本、latest 指向的版本和所有 dist-tag。

## 8. 常用命令

```bash
pnpm changeset
pnpm changeset status
pnpm changeset version
pnpm changeset publish
```

- `pnpm changeset`：创建变更声明。
- `pnpm changeset status`：查看当前 Changesets 状态和版本计划。
- `pnpm changeset version`：消费 Changesets，更新 package 版本和 CHANGELOG。
- `pnpm changeset publish`：发布满足发布条件的 package。

实际项目中，版本计算和发布由 GitHub Actions 自动执行，不需要开发者日常手动发布。

## 9. 面试表达

我们在 Monorepo 中使用 Changesets 管理独立 package 的版本。

开发者提交代码时创建 Changeset，声明受影响的 package 和 semver 升级类型。Changesets Action 在 main 分支检测到变更声明后，自动生成 Version Packages PR，统一更新 package.json 和 CHANGELOG。

版本 PR 合并后，Release 工作流进入发布阶段，依次完成模式选择、构建、打包和发布。

安全方面，我们没有把长期有效的 npm Token 放进 GitHub Secrets，而是使用 npm Trusted Publishing。GitHub Actions 通过 OIDC 提供工作流身份，npm 根据仓库和 workflow 的信任配置授予发布权限。

同时，发布 Job 单独配置 `id-token: write`，将发布权限限制在最小范围。

## 10. 一句话总结

Changesets 负责回答“哪些 package 应该升级到什么版本”，GitHub Actions 负责自动执行版本 PR、构建和打包，npm Trusted Publishing 通过 OIDC 解决安全的自动发布身份认证问题。

## 课后测试

1. Changesets 为什么不在每次代码提交时直接发布 package？
2. patch、minor、major 分别适用于什么情况？
3. Version Packages PR 和 Publish 阶段有什么区别？
4. 为什么 Pack 和 Publish 要拆成不同 Job？
5. npm Trusted Publishing 如何证明发布者来自可信的 GitHub Actions 工作流？
6. `id-token: write` 和 `contents: write` 分别解决什么问题？
7. 为什么 pnpm/action-setup 不应该再重复声明 version？
8. 如果 GitHub Actions 显示成功，但 npm 上没有新版本，应该检查哪些 Job 和 Registry 信息？

