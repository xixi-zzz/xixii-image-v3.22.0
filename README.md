# xixi的主图设计（xixi-main-image-design）

一个可直接安装的 Agent Skill：上传产品图，用普通聊天补资料、确认风格、策划主图文案、制作小样与高清图。支持「只做 1 张主图」和「六张全套」两种输出。

**当前版本：v3.22.0**

## 快速开始

1. 把本仓库压缩包交给任意能操作电脑的 Agent（WorkBuddy / Codex / 豆包工作等）：

   > 请安装“xixi的主图设计”。先读 INSTALL.md，按你当前平台和电脑环境完成安装。

2. 安装后新开一个聊天，**上传产品图**，然后说：

   > **使用xixi生图**

3. 按提示在普通聊天里补资料 → 确认风格 → 回复 `1`（主图 1 张）或 `2`（六张全套）→ 确认方案与小样 → 出高清图。

也支持「用xixi生图」「用xixi的主图设计」「用xixi的出图设计」「调用xixi的主图设计」等触发词。

## 运行环境

- Node.js 20+
- Python 3.9+ 与 Pillow（`python -m pip install Pillow`）
- 一个支持参考图输入的生图工具（由宿主平台提供）

## 目录结构

| 路径 | 说明 |
|---|---|
| `SKILL.md` | 入口：触发词、流程、确认口令 |
| `INSTALL.md` | 安装说明（给宿主 Agent 看） |
| `使用说明.md` / `发布说明.md` | 用户文档与版本记录 |
| `references/` | 分阶段指令（补资料、平台适配、高清、修图等） |
| `scripts/` | CLI 与工作流脚本（Node.js） |
| `tests/` | 自动化测试 |
| `bundle-manifest.json` / `release-manifest.json` | 文件完整性与本机改动记录 |
| `LICENSE` | 版权声明（xixi 所有，未经书面许可不得复制或再分发） |

## 验证

```bash
node scripts/verify.mjs
```

输出 `{"status":"pass",...}` 表示文件完整、语法与内部链接正常。

## 许可

版权归 xixi 所有。未经书面许可，不得复制、修改、再分发或用于商业用途。详见 [LICENSE](LICENSE)。
