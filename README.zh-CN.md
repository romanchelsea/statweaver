# StatWeaver

[English](README.md) | 简体中文

**把你所有 Dota 2 账号的数据合在一起看。** StatWeaver 把你所有 Dota 2 账号（大号、小号、旧号）的比赛记录合并成一套统计、一个比赛列表和一份活跃度记录。

同一套代码提供两种形式：

| | 网站 | 浏览器扩展 |
|---|---|---|
| 运行环境 | 任意浏览器（部署在 Vercel） | Chrome、Edge、Brave |
| 公开账号 | 支持，数据来自 [OpenDota](https://www.opendota.com) | 支持，数据来自 OpenDota |
| 私密账号 | 不支持 | 支持，每个账号填一个 [STRATZ](https://stratz.com) token |
| 数据保存在哪里 | 只在你的浏览器里 | 只在扩展里 |

## 功能

- **账号**：用 Steam64 ID、Steam32 ID 或个人主页链接添加账号；可以选择哪些账号计入统计；时间范围（7 天到 1 年，或自定义）对所有页面生效。
- **总览**：合并 KPI、各账号对比、位置分布、单排/组队、常用英雄、最近比赛。
- **比赛**：所有账号的比赛合在一个列表里；打开一场比赛可以看到双方阵容、物品和经济/经验优势曲线。
- **活跃度**：全部历史的日历热力图、星期 × 时段热力图、当天第 N 场的胜率。
- **私密账号（扩展）**：填入用该账号登录 STRATZ 后生成的 API token。StatWeaver 会先检查 token，再从 STRATZ 同步这个账号的全部历史，显示精确位置，比赛详情里私密玩家也会显示名字。token 只保存在扩展的本地存储中，只会发给 `api.stratz.com`。
- **工具栏弹窗（扩展）**：一眼看到每个账号最近一场的结果和同步状态。
- **浅色 / 深色主题**，本地缓存加增量同步（最多每 6 小时更新一次，或者手动点刷新）。

下一步计划：**队友/对手**页面，列出你最常遇到的队友和对手，以及他们是强是坑（设计文档：[docs/superpowers/specs/2026-12-19-peers-design.md](docs/superpowers/specs/2026-12-19-peers-design.md)）。

每次更新的内容见 [CHANGELOG.md](CHANGELOG.md)。

## 项目结构

```
.
├── web/                        # 应用本体：网站和浏览器扩展
│   ├── src/
│   │   ├── app/                # Next.js 页面：总览（/）、比赛、活跃度；网站图标
│   │   ├── components/         # 界面：外壳、账号管理、STRATZ token 输入、弹窗、
│   │   │                       #     总览 / 比赛 / 活跃度面板、图表、基础组件
│   │   ├── hooks/              # React hooks：同步、数据查询、比赛详情
│   │   ├── lib/                # 数据层：OpenDota 和 STRATZ 客户端、数据转换、
│   │   │                       #     IndexedDB（Dexie）存储、同步、统计、设置
│   │   ├── platform/           # 宿主层：next.tsx（网站）/ extension.tsx（扩展）
│   │   └── assets/             # logo 和图标
│   ├── extension/
│   │   ├── entrypoints/        # 扩展页面：app（完整界面）、popup（弹窗）、background（后台）
│   │   ├── lib/                # STRATZ User-Agent 规则
│   │   └── public/icon/        # 工具栏图标
│   ├── wxt.config.ts           # 扩展打包（WXT）和 manifest
│   └── next.config.ts          # 网站构建
├── docs/superpowers/           # 设计文档（specs/）和实现计划（plans/）
├── CHANGELOG.md
└── LICENSE
```

共享代码通过 `@/platform` 引入和宿主有关的部分（链接、路由、懒加载、token 存储）。网站和测试里它指向 `src/platform/next.tsx`，打包扩展时指向 `src/platform/extension.tsx`，所以两边用的是同一套组件和数据层。

## 快速开始

```bash
cd web
npm install
npm run dev         # 网站：http://localhost:3000
npm test            # 单元测试（Vitest）
npm run build:ext   # 扩展输出到 web/.output/chrome-mv3
```

加载扩展：打开 `chrome://extensions`，打开右上角「开发者模式」，点「加载已解压的扩展程序」，选择 `web/.output/chrome-mv3`。

更多说明（安全响应头、打包扩展、部署到 Vercel）见 [web/README.md](web/README.md)（英文）。

## 许可证

[MIT](LICENSE)
