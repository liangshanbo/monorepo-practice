# 第六课：Monorepo Git 检出优化与大型仓库性能治理

## 1. Shallow Clone：限制历史深度

```bash
git clone --depth 1 <repository-url>
git rev-parse --is-shallow-repository
```

- `--depth 1` 只获取指定深度的提交历史，不代表只下载一个文件。
- `git rev-parse --is-shallow-repository` 可以判断是否为浅克隆仓库。
- 日志中的 `(grafted)` 表示浅历史边界，Git 不继续遍历边界之外的父提交。
- 需要完整历史时，可以执行 `git fetch --unshallow`。

适合只需要当前代码快照的 CI 场景；需要完整历史分析、历史版本比较等场景时要谨慎使用。

## 2. Partial Clone：按需获取 Git 对象

```bash
git clone --filter=blob:none --no-checkout <repository-url>
git config --get remote.origin.promisor
git config --get remote.origin.partialclonefilter
```

- Git 对象主要包括 Commit、Tree、Blob。
- Commit 描述提交，Tree 描述目录结构，Blob 保存文件内容。
- `--filter=blob:none` 表示初始克隆时不主动获取 Blob。
- `promisor=true` 表示远程仓库可以提供尚未获取的对象。
- `partialclonefilter=blob:none` 表示当前使用的对象过滤规则。
- 当 Checkout 或其他操作需要文件内容时，Git 可以向远程按需获取缺失 Blob。

Partial Clone 与 Shallow Clone 不同：前者过滤对象类型，后者限制提交历史深度。

## 3. Sparse Checkout：只检出指定目录

```bash
git sparse-checkout init --cone
git sparse-checkout set apps/admin-web packages/shared-types packages/shared-utils scripts
git sparse-checkout list
```

- Sparse Checkout 控制哪些路径出现在工作区，不等于删除仓库中的其他文件。
- `--cone` 使用目录为核心的规则，根目录文件仍然保留。
- Monorepo 不能只选择目标应用目录，还要考虑 workspace 依赖闭包和工程工具依赖。
- `pnpm-workspace.yaml` 的 glob 规则不会自动补齐被 Git 排除的目录。
- 本课验证了 admin-web、shared-types、shared-utils 和 scripts 必须同时检出，才能完成 pnpm workspace 识别与构建。

**工程结论：** 稀疏检出范围 = 目标应用 + workspace 依赖 + 构建工具及配置依赖。

## 4. Git Worktree：多个工作目录并行开发

```bash
git worktree list
git worktree add ../monorepo-practice-wt chapter/05-build-cache
git worktree list
git worktree remove ../monorepo-practice-wt
```

- Worktree 为同一个 Git 仓库提供多个独立工作目录。
- 各工作区拥有独立的工作目录、HEAD 和索引等状态。
- 多个工作区共享 Git 对象数据库等仓库资源，不需要完整复制一份仓库历史。
- 同一个本地分支不能同时被多个 Worktree 检出。
- 适合同时维护功能开发、线上修复和历史分支，不必反复 stash 和 switch。

## 5. 四种优化手段的区别

| 能力            | 解决的问题       | 核心参数或命令        |
| --------------- | ---------------- | --------------------- |
| Shallow Clone   | 历史太深         | `--depth`             |
| Partial Clone   | 对象传输过多     | `--filter`            |
| Sparse Checkout | 工作区文件太多   | `git sparse-checkout` |
| Worktree        | 多分支切换不方便 | `git worktree`        |

四种能力可以组合使用，但不能互相替代。

## 6. 工程边界

- Shallow Clone：需要完整历史或历史标签的任务可能不适用。
- Partial Clone：依赖远程服务端支持对象过滤，缺失对象在后续操作中可能触发网络请求。
- Sparse Checkout：需要维护正确的依赖闭包，尤其要覆盖 Monorepo 的构建脚本和配置。
- Worktree：需要管理额外工作目录，删除前确认没有未提交的重要修改。

## 7. 面试表达

大型 Monorepo 的 Git 性能治理，需要区分历史、对象、工作区和并行开发四个维度。

Shallow Clone 通过限制历史深度减少历史获取量；Partial Clone 通过对象过滤延迟获取文件内容；Sparse Checkout 控制实际检出的路径；Worktree 则允许多个分支在独立工作目录中并行开发。

在 Monorepo 中使用 Sparse Checkout 时，还需要考虑 workspace 依赖闭包以及构建脚本、配置文件等工程依赖，否则可能出现包能被识别但无法构建的情况。

## 一句话总结

Shallow Clone 管历史，Partial Clone 管对象，Sparse Checkout 管工作区文件，Worktree 管并行工作目录。
