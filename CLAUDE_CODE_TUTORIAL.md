# Claude Code 基础入门教程

## 一、Claude Code 是什么？

Claude Code 是 Anthropic 官方的 AI 驱动开发工具，帮助你通过 AI 助手快速完成编程任务。它提供多种使用方式，覆盖不同的开发场景和工作流程。

---

## 二、使用方式对比（CLI vs App vs Extension）

### 1. CLI 版本（命令行）
**特点**
- 最轻量级，直接在终端运行
- 快速启动，适合自动化脚本
- 可以集成到 CI/CD 流程

**最适合场景**
- 快速代码修改和审查
- 自动化任务执行
- 脚本编写
- Git 工作流集成

**优缺点**
- ✅ 快速、轻量、可脚本化
- ❌ 需要一定终端知识、无可视化界面

---

### 2. 桌面应用（Desktop App）
**特点**
- 原生应用体验（Mac/Windows）
- 完整的 GUI 界面
- 实时反馈和可视化

**最适合场景**
- 日常开发工作
- 代码审查（直观看差异）
- 需要实时交互
- 多个项目同时管理

**优缺点**
- ✅ 界面友好、实时反馈、功能完整
- ❌ 需要安装、占用系统资源

---

### 3. Web 应用（claude.ai/code）
**特点**
- 无需安装，浏览器打开即用
- 完整的 Web UI
- 跨平台兼容

**最适合场景**
- 在陌生设备上工作
- 快速原型开发
- 简单代码修改
- 团队协作（可分享链接）

**优缺点**
- ✅ 无需安装、跨平台、易分享
- ❌ 浏览器依赖、可能有延迟

---

### 4. IDE 扩展（VS Code / JetBrains）
**特点**
- 原生集成到你常用的编辑器
- 使用熟悉的快捷键和工作流
- 即开即用，无需切换窗口

**最适合场景**
- 专业开发者（已有 IDE 习惯）
- 需要深度集成的工作流
- 长期、复杂项目开发
- 代码审查和 Git 操作

**优缺点**
- ✅ 原生集成、工作流统一、功能最完整
- ❌ 需要配置、IDE 依赖

---

### 📌 我该选哪个？（快速决策表）

| 场景 | 推荐方案 | 理由 |
|------|--------|------|
| 我是新手，想快速上手 | **Web App** 或 **桌面应用** | 无需配置，UI 直观 |
| 我日常编程，已有 IDE 习惯 | **IDE 扩展** | 工作流最顺畅 |
| 我需要自动化脚本和 CI/CD | **CLI** | 最轻量，易集成 |
| 我在多个设备间切换工作 | **Web App** | 无处不在 |
| 我要做深度代码审查和重构 | **IDE 扩展** 或 **桌面应用** | 最好的可视化 |

---

## 三、Worktree（工作树）详解

### Worktree 是什么？

**简单说**：Worktree 是 Git 提供的功能，让你在**同一个仓库**中创建多个**独立的工作目录**，就像有多个平行的项目副本，可以同时开发不同的功能。

**类比**
```
传统方式：
- 你在 main 分支上工作
- 要切换到新功能，需要 git stash / git checkout
- 频繁切换，容易遗漏或冲突

Worktree 方式：
- 主目录保持在 main 分支
- 在 .claude/worktrees/ 下为每个功能创建一个独立副本
- 同时开发 3 个功能，互不干扰
- 完成后直接删除对应目录
```

---

### Worktree 目录结构

当你在 Claude Code 中创建 worktree 时，会生成类似这样的结构：

```
项目根目录/
├── .git                              # Git 仓库
├── src/                              # 源代码
├── README.md
└── .claude/
    └── worktrees/
        ├── funny-vaughan-682096/     # Worktree 1（当前在这里）
        │   ├── src/
        │   ├── .git (worktree 的 Git 目录)
        │   └── [源代码的完整副本]
        └── mystifying-cohen-ddc405/  # Worktree 2（其他工作）
            ├── src/
            └── [源代码的完整副本]
```

**每个 Worktree 的特点**
- ✅ 完整的项目副本（可独立构建、运行、测试）
- ✅ 独立的 Git 分支（不会互相影响）
- ✅ 独立的工作状态（可以有不同的未提交更改）
- ✅ 独立的 Session 记录（你的对话历史分开存储）

---

### Worktree 工作流程

#### 第 1 步：创建 Worktree

当你启动 Claude Code 处理某个任务时，系统会自动创建一个新的 worktree。

**你需要做的**：nothing！这是自动的。

---

#### 第 2 步：在 Worktree 中工作

现在你在一个独立的环境中：

```bash
# 这些都是在 worktree 内进行的，不会影响主目录
edit src/components/Button.tsx         # 编辑代码
npm run test                           # 运行测试
git add src/components/Button.tsx      # 暂存更改
git commit -m "add Button component"   # 提交
git push origin claude/funny-vaughan-682096  # 推送（可选）
```

**Claude 会帮你做这些**，你需要：
- ✅ 告诉 Claude 你要做什么
- ✅ 审查 Claude 的代码修改
- ✅ 根据需要继续对话指导

---

#### 第 3 步：完成工作，退出 Worktree

工作完成后，使用 `ExitWorktree` 退出：

```
选项 1：保留 worktree（还要继续这个工作）
action: "keep"    # 保留目录和分支

选项 2：删除 worktree（工作已完成或放弃）
action: "remove"  # 删除目录和分支
```

**你需要做的**：
- 如果工作已创建 PR 并合并，选择 `remove`
- 如果还要继续这个工作，选择 `keep`（下次可以重新进入）
- 如果中途放弃，选择 `remove`

---

### ⚠️ Worktree 重要注意事项

#### 1. **Worktree 和 Session 的关系**
```
一个 Session = 一个 Worktree + 一段对话历史

- 每个新的 Claude Code 会话都会创建一个新的 worktree
- 退出 worktree 时不一定要关闭 session
- 你可以归档 session 来整理项目
```

#### 2. **千万别手动删除 Worktree**
```bash
# ❌ 不要这样做
rm -rf .claude/worktrees/funny-vaughan-682096

# ✅ 应该用这样做（Claude Code 提供的工具）
ExitWorktree({ action: "remove" })
```

因为这样 Git 的内部状态会混乱。

#### 3. **Worktree 的磁盘占用**
```
每个 worktree 是完整的源代码副本
- 小项目（<100MB）：不用担心
- 大项目（>1GB）：可能占用较多空间
- 建议定期清理已完成的 worktree
```

---

### 为什么 Claude Code 使用 Worktree？

| 优势 | 说明 |
|------|------|
| **完全隔离** | 不同功能的改动互不影响 |
| **并行开发** | 同时处理 3 个 Bug 修复，互不阻塞 |
| **快速切换** | 无需 stash/pop，直接切目录 |
| **清晰历史** | 各分支的 Git 历史独立清晰 |
| **安全恢复** | 某个 worktree 搞砸了，删就行 |
| **自动管理** | Claude Code 自动创建、清理 |

---

## 四、一般开发项目怎么使用（详细步骤）

### 场景 1：修复一个 Bug

**流程**
```
1. 打开项目
2. 描述 Bug
3. Claude 在新 worktree 中诊断和修复
4. 你审查代码
5. 创建 PR
6. PR 合并后清理 worktree
```

**第 1 步：准备**
- 用 Claude Code 打开你的项目
- 确保在主分支上（通常是 `main` 或 `master`）

**第 2 步：描述问题**
```
给 Claude：
"用户反馈登录页面在 Safari 上不显示验证码。
我怀疑是 CSS 兼容性问题。请帮我查看相关文件。"
```

**第 3 步：Claude 会**
- 自动创建一个新 worktree
- 查看相关文件
- 定位问题
- 修复代码
- 展示修改内容

**第 4 步：你需要**
- 审查代码修改（是否符合预期）
- 可选：运行测试或手动测试
- 说 "OK" 或 "请调整 X"

**第 5 步：提交和 PR**
```
你：
"创建一个 PR，标题为 'Fix: Safari login captcha display issue'"

Claude 会：
- git add / git commit / git push
- 创建 PR（使用 gh cli）
- 告诉你 PR 链接
```

**第 6 步：合并和清理**
```
PR 被审查通过并合并后：

你：
"PR 已合并，现在可以清理工作了"

Claude 会：
- 退出 worktree
- 选择 remove（删除临时分支和目录）
```

---

### 场景 2：开发一个新功能

**流程**
```
1. 打开项目
2. 描述新功能需求
3. Claude 创建 worktree 并开始开发
4. 多轮迭代和讨论
5. 功能完成，创建 PR
6. 代码审查，修改反馈
7. 合并，清理 worktree
```

**第 1 步：描述需求**
```
给 Claude：
"我想添加一个用户通知系统。需要：
1. 通知面板（右上角图标）
2. 显示最近 5 条未读通知
3. 点击标记为已读
4. 按时间排序"
```

**第 2 步：Claude 分析和规划**
- 查看现有代码结构
- 提出实现方案
- 确认技术栈
- 可能问你选择

**第 3 步：你给出选择**
```
"按照项目现有的技术栈实现"
```

**第 4 步：Claude 开始编码**
- 创建必要的文件
- 编写组件
- 添加相关逻辑
- 更新相关文件

**第 5 步：多轮迭代**
```
你：
"能否添加一个'全部标记为已读'的按钮？"

Claude：
"可以，我给通知面板加上这个按钮..."
```

**第 6 步：测试和 PR**
```
你：
"功能完成。请创建 PR，我们先做 code review"

Claude：
- 运行测试
- 创建 PR
- 给出 PR 链接和 summary
```

**第 7 步：合并和清理**
```
PR 被批准合并后：

你：
"PR 已经 merge，清理这个 worktree"

Claude 会清理工作环境
```

---

## 五、常见实用命令和工具

### 必备工具检查

1. **Git** ✓（必须）
   ```bash
   git --version
   ```

2. **Node.js** ✓（如果是 JavaScript/TypeScript 项目）
   ```bash
   node --version
   npm --version
   ```

3. **GitHub CLI (`gh`)** ✓（创建 PR 时需要）
   ```bash
   gh --version
   ```
   
   **如果 `gh` 没装，按系统安装：**
   ```bash
   # Windows (Chocolatey)
   choco install gh
   
   # Windows (WinGet)
   winget install GitHub.cli
   
   # Mac
   brew install gh
   
   # Linux
   sudo apt install gh
   ```
   
   **安装后需要授权：**
   ```bash
   gh auth login
   # 按照提示完成授权
   ```

4. **Git 和 GitHub CLI 的区别**
   ```
   ❌ 错：gh 是 Git 的一部分
   ✅ 对：gh 是 GitHub CLI，独立工具
   
   - Git：版本控制系统（git add, git commit 等）
   - gh：GitHub 命令行工具（gh pr create, gh issue 等）
   ```

---

### 基础 Slash 命令

| 命令 | 用途 |
|------|------|
| `/help` | 查看所有可用命令 |
| `/clear` | 清除当前对话历史 |
| `/config` | 修改设置（主题、模型等） |
| `/fast` | 切换到快速模式（Opus 4.6） |

---

### 常用 Skills（功能模块）

| Skill | 用途 |
|-------|------|
| `/init` | 初始化项目文档（CLAUDE.md） |
| `/review` | 代码审查（特别是 PR） |
| `/security-review` | 安全审查 |
| `/simplify` | 代码质量检查和改进 |
| `/schedule` | 创建定时任务 |
| `/loop` | 定时循环执行任务 |

---

### Git 工作流命令

```bash
# 查看当前状态
git status

# 查看改动
git diff

# 查看提交历史
git log --oneline -10

# 创建分支
git switch -c feature/my-feature

# 提交代码
git add .
git commit -m "description"

# 推送到远程
git push origin branch-name

# 创建 PR
gh pr create --title "PR Title" --body "Description"

# 查看 PR 状态
gh pr status
```

---

## 六、常见问题解答

### Q1: Worktree 里没有 node_modules，代码跑不动怎么办？

**A**: 这是最常见的问题！Worktree 是独立的目录，`node_modules` 不会自动复制。

**解决方案（推荐方案 1）**

```bash
cd .claude/worktrees/funny-vaughan-682096
npm install
```

这会在 worktree 中重新安装依赖。每个 worktree 需要独立安装。

---

### Q2: PR 创建失败怎么办？

**A**: 通常是因为没有 GitHub 授权。运行：
```bash
gh auth login
```

按照提示选择 GitHub.com 和 HTTPS，完成浏览器授权后就可以了。

---

### Q3: 我能在普通终端里进入 Worktree 吗？

**A**: 可以！
```bash
cd .claude/worktrees/funny-vaughan-682096
git status
```

但不推荐手动修改，应该用 Claude Code 管理。

---

### Q4: 如何在多个 Worktree 间同步更改？

**A**: 通常不需要同步。但如果需要：
```bash
# 在主目录更新
git pull origin main

# 在 worktree 中更新
cd .claude/worktrees/xxx
git merge origin/main
```

---

## 七、最佳实践

### ✅ 做这些

1. **清晰描述问题**
   ```
   ✅ "登录页面在 Safari 上验证码位置错误"
   ❌ "登录页面坏了"
   ```

2. **定期提交**
   ```bash
   # 每个小功能完成就提交
   git commit -m "add notification badge"
   git commit -m "fix notification count"
   ```

3. **充分利用 Worktree**
   - 同时处理多个任务，互不阻塞
   - 完成后按时清理

---

### ❌ 避免这些

1. **手动删除 Worktree**
   ```bash
   ❌ rm -rf .claude/worktrees/xxx
   ✅ 用 Claude Code 的 ExitWorktree
   ```

2. **长期不提交**
   ```bash
   ❌ 写了 3 小时都没 commit
   ✅ 每 30 分钟 commit 一次
   ```

3. **不清理 Worktree**
   - 工作完成就立即清理
   - 不要堆积无用的 worktree

---

## 八、PR 后的 Branch 清理（重要！）

### 问题：PR 合并后，GitHub Repo 多了一个 Branch

当你创建 PR 并合并后，你会发现 GitHub 上多了一个分支（比如 `claude/funny-vaughan-682096`），这个分支默认不会自动删除。

### 解决方案（三选一）

#### **方案 1：手动删除远程分支（一次性）**
```bash
# 查看所有分支
git branch -a

# 删除远程分支
git push origin --delete claude/funny-vaughan-682096
```

#### **方案 2：GitHub 自动删除（推荐）**

在 GitHub 仓库设置中：
1. 进入 **Settings → General → Pull Requests**
2. 勾选 **"Automatically delete head branches"**
3. 这样 PR 合并后会自动删除该分支

这是最方便的方案，一劳永逸！

#### **方案 3：让 Claude 自动处理（最佳）**

告诉 Claude：
```
"PR 合并后删除分支"
或
"创建 PR 后自动清理分支"
```

Claude 可以在创建 PR 时添加处理逻辑，或在 PR 合并后自动删除远程分支。

---

### 完整工作流程（包括清理）

```
1. 修改代码
   ↓
2. 创建 PR
   ↓
3. PR 合并
   ↓
4. 删除远程分支（三个方案选一个）
   ↓
5. 退出 Worktree (ExitWorktree { action: "remove" })
```

---

## 九、总结

| 问题 | 解决方案 |
|------|--------|
| **Worktree 没有 node_modules** | 运行 `npm install` |
| **PR 创建失败** | 运行 `gh auth login` |
| **PR 后多了 Branch** | GitHub 设置自动删除 或 手动删除 |
| **Branch 堆积太多** | 定期清理，或启用自动删除 |

---

## 快速参考

**三个关键步骤：**
1. 📝 描述需求给 Claude
2. ✅ 审查代码修改
3. 🗑️ 清理 Worktree 和 Branch

**三个重要工具：**
- `git` - 版本控制
- `gh` - GitHub 命令行
- `npm` - 依赖管理（如适用）

**三个常见问题：**
- node_modules 缺失 → `npm install`
- gh 工具缺失 → `gh auth login`
- Branch 堆积 → GitHub 自动删除设置

---

## 十、Worktree 删除完全指南

### 删除方法总览

| 方法 | 推荐度 | 用途 | 难度 |
|------|--------|------|------|
| 方法 1：ExitWorktree（Claude Code） | ⭐⭐⭐⭐⭐ | 正常情况下删除 | 简单 |
| 方法 2：git worktree remove | ⭐⭐⭐⭐ | Worktree 出问题时 | 中等 |
| 方法 3：git worktree prune | ⭐⭐⭐ | 清理孤立/损坏的 Worktree | 中等 |
| 方法 4：手动删除目录 | ⭐ | 紧急情况（不推荐） | 简单 |

---

### 方法 1：ExitWorktree（最推荐 ⭐⭐⭐⭐⭐）

**这是 Claude Code 提供的标准工具，最安全最方便。**

在 Claude Code 中，当要结束工作时：
```
你："删除这个 worktree"
或
"现在可以清理工作了"
```

**两个选项：**

```
选项 A：删除 Worktree（推荐）
action: "remove"
→ 删除目录、Git 分支、清理状态
→ 用于：工作已完成，PR 已合并

选项 B：保留 Worktree
action: "keep"
→ 保留目录和分支
→ 用于：工作还没完成，要暂停
```

**优点 ✅**
- 最安全，自动处理一切
- 不会 Git 混乱
- 一条命令搞定

---

### 方法 2：git worktree remove（推荐用于问题排查）

**使用 Git 原生命令删除，适合 Worktree 出问题时。**

```bash
# 查看所有 worktree
git worktree list

# 删除指定 worktree（正常情况）
git worktree remove .claude/worktrees/funny-vaughan-682096

# 强制删除（有未提交改动）
git worktree remove -f .claude/worktrees/funny-vaughan-682096

# 删除后清理孤立引用
git worktree remove .claude/worktrees/funny-vaughan-682096
git worktree prune
```

**注意**：`git worktree remove` 会删除本地分支，但不会删除 GitHub 上的分支。需要额外步骤：
```bash
git push origin --delete claude/funny-vaughan-682096
```

**优点 ✅**
- 直接可靠
- 可以强制删除
- 支持批量删除

---

### 方法 3：git worktree prune（清理孤立 Worktree）

**用于清理"损坏"的 Worktree 引用（Git 记录里有，但目录不存在）。**

```bash
# 清理所有孤立的 worktree 引用
git worktree prune

# 详细模式
git worktree prune --verbose
```

**常见场景**：
```bash
# 如果你不小心手动删除了 worktree 目录
rm -rf .claude/worktrees/funny-vaughan-682096

# 现在 git worktree list 可能报错
# 解决：清理孤立引用
git worktree prune

# 再次检查
git worktree list
```

---

### 方法 4：手动删除目录（不推荐 ⭐）

**⚠️ 直接删除目录会导致 Git 混乱。不推荐！**

```bash
# ❌ 不推荐
rm -rf .claude/worktrees/funny-vaughan-682096

# 如果已经这样做了，需要清理
git worktree prune
```

---

### 常见问题

#### **Q: 删除 Worktree 前需要清空它吗？**
**A**: 不需要，但改动要提交：
```bash
cd .claude/worktrees/funny-vaughan-682096
git status

# 如果有未提交改动：
# 选项 1：提交
git add . && git commit -m "save"

# 选项 2：丢弃
git reset --hard

# 选项 3：强制删除（会丢失改动）
git worktree remove -f <path>
```

#### **Q: 删除 Worktree 会删除 GitHub 分支吗？**
**A**: 取决于方法：
- `ExitWorktree` → 同时删除本地和远程分支 ✅
- `git worktree remove` → 只删除本地分支 ⚠️

所以用 `git worktree remove` 后还要手动删除远程分支：
```bash
git push origin --delete claude/funny-vaughan-682096
```

#### **Q: 能同时删除所有 Worktree 吗？**
**A**: 可以用脚本：
```bash
# 删除所有 worktree
for path in .claude/worktrees/*/; do
  git worktree remove "$path" -f
done

# 验证
git worktree list
```

#### **Q: Worktree 删除失败怎么办？**
**A**: 按顺序尝试：
```bash
# 第 1 步：正常删除
git worktree remove .claude/worktrees/funny-vaughan-682096

# 第 2 步：强制删除
git worktree remove -f .claude/worktrees/funny-vaughan-682096

# 第 3 步：清理孤立引用
git worktree prune -v

# 第 4 步：最后一招（最危险）
rm -rf .claude/worktrees/funny-vaughan-682096
git worktree prune
```

---

### 快速参考

```bash
# 查看所有 worktree
git worktree list

# 正常删除
git worktree remove .claude/worktrees/funny-vaughan-682096

# 强制删除
git worktree remove -f .claude/worktrees/funny-vaughan-682096

# 清理孤立引用
git worktree prune

# 删除后也删除 GitHub 分支
git push origin --delete claude/funny-vaughan-682096

# 删除所有 worktree
for path in .claude/worktrees/*/; do
  git worktree remove "$path" -f
done
```

---

### 完整删除流程（最佳实践）

```
1. 完成工作，确保改动已提交
   ↓
2. 创建并合并 PR
   ↓
3. 删除本地 Worktree
   方案 A：Claude Code → "删除这个 worktree"
   方案 B：git worktree remove .claude/worktrees/xxx
   ↓
4. 删除远程分支（如需要）
   git push origin --delete claude/xxx
   ↓
5. 验证完成
   git worktree list
```

---

### 为什么要定期删除 Worktree？

**✅ 好处：**
- 节省磁盘空间（每个 worktree 是完整副本）
- 保持 Git 仓库清洁
- 避免混淆和错误
- 提高性能

**❌ 不删除的后果：**
- 3 个月后可能堆积 10+ 个 worktree
- 每个占用几 GB 空间
- `git worktree list` 很混乱
- 不知道哪个是有用的

**建议**：每个工作完成就立即删除对应的 Worktree，不要囤积。
