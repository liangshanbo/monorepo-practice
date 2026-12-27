# Enterprise Monorepo

一个面向企业级前端工程实践的 Monorepo 项目。

本项目以 pnpm Workspace 为基础，从零构建多应用、多共享包的工程体系，逐步实践 Monorepo 的核心机制、依赖管理、代码复用与工程规范。

## 技术栈

- Node.js >= 20
- pnpm 9.15.4
- TypeScript
- JavaScript ES Modules

## 项目结构

```text
monorepo-practice/
├── apps/
│   ├── admin-web/          # 后台管理应用
│   └── user-web/           # 用户端应用
├── packages/
│   ├── shared-utils/       # 公共工具库
│   ├── shared-types/       # 公共类型库
│   ├── api-client/         # API 请求库
│   └── ui-components/      # 公共 UI 组件库
├── scripts/                # 工程脚本
├── package.json
├── pnpm-workspace.yaml
├── .gitignore
└── README.md
```

## 环境要求

- Node.js >= 20
- pnpm 9.15.4

## 快速开始

```bash
# 安装依赖
pnpm install

# 查看 Workspace 项目
pnpm -r list --depth -1

# 查看指定应用的依赖
pnpm --filter @enterprise/admin-web list --depth 0
```

## 课程目录

| 课程 | 内容 | 分支 |
|---|---|---|
| 第 1 篇 | Monorepo 与 pnpm Workspace 基础 | chapter/01-monorepo-workspace |
| 第 2 篇 | pnpm 依赖安装底层原理 | chapter/02-pnpm-install-mechanism |
| 后续课程 | 持续更新 | - |

## 学习目标

1. 理解 Monorepo 与 Multi-repo 的架构差异。
2. 理解 pnpm Workspace 的项目识别与依赖链接机制。
3. 理解 pnpm 的依赖安装、虚拟存储和内容寻址机制。
4. 构建可复用的企业级前端共享包。
5. 建立统一的工程规范、构建流程和质量保障体系。

## 课程实践原则

- 每篇课程对应一个 Git 分支。
- 每篇课程都包含完整的工程实践和验证过程。
- 以真实项目结构为基础，不以孤立 Demo 代替工程实践。
- 优先使用 pnpm 原生能力，不引入 Turborepo、Nx 等额外编排工具。

## License

MIT

