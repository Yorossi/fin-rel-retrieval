# 财务关系检索（fin-rel-retrieval）

[![npm version](https://img.shields.io/npm/v/fin-rel-retrieval.svg)](https://www.npmjs.com/package/fin-rel-retrieval)
[![license](https://img.shields.io/npm/l/fin-rel-retrieval.svg)](./LICENSE)
![DSh](https://img.shields.io/badge/DSH-plugin-1f6feb)
![platforms](https://img.shields.io/badge/platforms-Claude%20Code%20%7C%20Codex%20%7C%20Cursor-lightgrey)

把「关系检索技能包 v1.1.6」转化为一个可安装的插件/技能包：四个 SKILL.md 以 **运行时技能** 的方式注册进
DSH 的 `ctx.skills`，或由安装器写入 Claude Code / Codex / Cursor 的技能目录，模型按 description 按需加载，
不需要每次粘贴长指令。

维护者已用真实财务数据完成《使用说明》里的四项验收（断边停不停 / 是否静默外取 / 五槽位完整 / 请求单四要素），未见违例。

- 包名：`@local/fin-rel-retrieval`（本地/开发安装用）
- 发布包名：`fin-rel-retrieval`（npm 上同一个包同时是 DSH 插件与跨平台技能包，不带 `dsh-` 前缀）
- 版本：`1.2.0`（技能包 1.1.6 原文 + 两项规则补充：库级缺口层、恒等校验组；按"第二位=边规则变化"递增）
- 形态：纯 Host 技能插件，无 Client 面板、无工具授权、无网络访问、无构建步骤
- 来源：`关系检索技能包_跨平台_v1.1.6.zip`（skills/ 四个 SKILL.md 原文；规则补充直接并入技能正文，未新增"补丁"章节）

## 技能清单

| 技能 | 何时被触发 | 职责 |
|---|---|---|
| `build-network` | 用户给年报/财报/业务数据、要求"分析这家公司""做业财分析" | 建网第一道工序：八属性边、模式库逐条裁定、缺口预开单、种子文件与种子库索引 |
| `query-walk` | 针对某公司提问，且网络已存在（或刚建好） | 主入口：装载协议、双重审计、行走规则、五槽位输出契约、桥规则、游走留痕 |
| `ingest-period` | 用户给新一期年报/季报/快报，或说"更新这家公司的数据" | 分级入库、口径准入、边状态流转、精度升档声明、休眠转换 |
| `diff-audit` | 用户问"网络发生了什么变化""上次的预判对了没有" | 状态迁移表、预判核销、边交互审计、修正留痕、模式库反馈 |

技能正文以原包为基础，1.2.0 起并入两项规则（库级缺口层、恒等校验组，见"规则变更"一节），其余原文未改写；`docs/跨平台迁移说明.md` 保留原包的迁移说明（含各平台安装方式与回归测试点）。

## 规则变更（相对于原包 v1.1.6）

1. **库级缺口层**：缺口分两级——跨公司共有的缺口（无月度分解、无底层凭证）登记在种子库索引的"库级缺口表"，各网只写引用 ID；补齐时索引一处核销，引用它的各网自动解套。
2. **边密度无配额 + 恒等校验组**：边数按真实风险面长，禁止骨架均质；纯勾稽关系压成一条"恒等校验组"边，默认 14 项校验（表内 7 / 表间 4 / 主表附注 3）写进 `validation_items`，任一项挂则整组 broken 并点名。

## 目录结构

```
fin-rel-retrieval/
├── index.js              # Host 半：读取 skills/*/SKILL.md 并注册为运行时技能
├── cordis.patch.yml      # Loader 补丁：插入 fin-rel-retrieval 一行
├── package.json          # manifest（dsh.bundle.patch / meta / icon / exports）
├── icon.svg              # 插件管理器卡片图标
├── locale/{zh,en}.json   # 卡片标题与描述
├── skills/               # 四个技能原文（技能正文的唯一来源）
│   ├── build-network/SKILL.md
│   ├── query-walk/SKILL.md
│   ├── ingest-period/SKILL.md
│   └── diff-audit/SKILL.md
├── docs/
│   ├── 使用说明.md        # 面向使用者的说明书（安装 / 验收 / 口令 / 种子库 / 脱敏）
│   └── 跨平台迁移说明.md   # 原技能包的迁移说明
├── scripts/              # 发布工具（publish-npm.ps1）
├── LICENSE               # MIT
└── test/host-smoke.mjs   # 用假 ctx 验证四个技能都按契约注册
```

## 安装

在 DSH 里用插件管理器安装本目录（推荐，管理器会完成依赖链接与 bundle 选择）：

```
plugin_manager action=install_bundle target="<本目录绝对路径>"
```

安装后确认：

1. `plugin_manager action=list_plugins`（或 `list_bundles`）中出现 `fin-rel-retrieval`；
2. 新会话的技能目录里能看到 `build-network` / `query-walk` / `ingest-period` / `diff-audit`；
3. 让模型解释某个技能（例如"用 query-walk"）能加载出正文。

自检（不装插件也能跑）：

```
node test/host-smoke.mjs
```

## 与原始技能包的差异

只有一处工程化适配，方法论零改动：

- 原包靠平台自动发现 `skills/` 目录；DSH 里改为在插件 `apply` 时用
  `ctx.skills.register()` 注册，`resourceBase` 指向各自的技能目录，`path` 指向 SKILL.md，
  因此技能目录、文件预览和相对资源解析都保持可用。

正文里的种子库路径仍然没有写死（原包就是这样）：本地使用时把"网络种子库"文件夹放在任意固定位置，
在会话里告诉智能体路径即可，不必每次打包上传。

## 换模型后的回归测试点

来自原包迁移说明，换模型（含本机降级/升级）后建议逐条验证：

1. 断边是否即停（不拿推理搭桥跨过 broken 边）；
2. 是否静默外取数据（改用外部数据前必须先声明并获确认）；
3. 五槽位是否完整（空槽是否塌缩并说明原因）；
4. 过程触发游走是否留痕（未交五槽位的供数任务也要记一条轻量日志）。

## 分发：让别人在自己的电脑上用

先说结论：**当前 DSH 没有插件市场，也没有"搜索插件"的入口。** 插件页只有两组——「官方」（随 DSH 安装、
默认关闭的那些）和「已安装」（本 profile 装过的）。装新插件只有一个入口：**添加插件**对话框，接受
包名（可带版本）、Git 地址、压缩包、本地绝对路径；它会先问注册表这个 spec 是什么（名称/版本/描述/是否含 bundle），
确认后才装。所以要"别人装得上",只有两条路：

| 方式 | 对方的动作 | 适合 |
|---|---|---|
| 发压缩包 / tarball | 解压后用**添加插件**填本地路径，或在对话里让我装 | 给几个人、内网、离线 |
| 发布到 npm（公共或私有 registry） | **添加插件**里填包名，装完长期可用 | 想"报个名字就能装"、以后能升级 |

仓库里的 `scripts/publish-npm.ps1` 用来做第二种：

```powershell
# 只打包（不联网）：产出 dist\fin-rel-retrieval-<版本>.tgz，并打印后续命令
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\publish-npm.ps1 -PackageName fin-rel-retrieval

# 打包并发布（需先 npm login；-Registry 可指向公司私有源）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\publish-npm.ps1 -PackageName fin-rel-retrieval -Publish
```

脚本只改**发布用的副本**（`dist\publish\`），不动本目录：把 `@local/...` 换成可发布的包名、去掉
`private`、同步 `cordis.patch.yml` 里的 `name`、补 `license` 与 `keywords`。

**包名不带 `dsh-` 前缀**：`fin-rel-retrieval` 一个名字同时覆盖两类用户——DSH 用户按插件装（`添加插件` 填
`fin-rel-retrieval`），Claude Code / Codex / Cursor 用户按技能包装（`npx fin-rel-retrieval`，由 `bin/install.mjs`
写进各自的技能目录）。DSH 的插件管理器不要求包名前缀，只认 `dsh.bundle.patch`。

三条注意：

1. **不改包名不能发**：`@local/` 是本地作用域，`private: true` 也会被 npm 拒绝；`cordis.patch.yml` 里的
   `name` 必须与包名一致，漏改装上去就是空行。
2. **升级要卸载重装**：当前 DSH 不支持插件自动更新，换版本 = 卸载 → 装新版 → 重启。
3. **每次发版都要涨 `version`**，否则 registry 会拒绝覆盖同名同版本。

## 卸载

```
plugin_manager action=remove_bundle target="@local/fin-rel-retrieval"
```

（发布到 registry 的版本，target 换成发布时的包名。）

## 许可

技能内容沿原包 MIT 许可，保留版权声明即可自由修改再分发。
