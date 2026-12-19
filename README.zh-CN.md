# StatWeaver

[English](README.md) | 简体中文

把你所有 Dota 2 账号的数据合在一起看。

StatWeaver 把多个 Dota 2 账号的比赛数据合并到一处。同一套代码（在 [`web/`](web/) 目录）提供两种形式：

- **网站**（Next.js，部署在 Vercel）：使用 [OpenDota](https://www.opendota.com) 公开 API，可以查看公开了比赛数据的账号。账号列表和比赛缓存只保存在你的浏览器里。
- **浏览器扩展**（Chrome、Edge、Brave）：界面相同，还能查看私密账号。为账号填入 [STRATZ](https://stratz.com) API token（用该账号登录 STRATZ 后生成），扩展就会从 STRATZ 读取这个账号的比赛。token 只保存在扩展的本地存储中。

页面：
- **总览**：合并及各账号的统计、位置分布、单排/组队、常用英雄
- **比赛**：所有账号的比赛列表，可查看比赛详情（双方阵容、物品、经济/经验曲线）
- **活跃度**：日历热力图、星期 × 时段热力图、当天第 N 场胜率

开发、测试、打包扩展和部署到 Vercel 的说明见 [web/README.md](web/README.md)。

## 许可证

[MIT](LICENSE)
