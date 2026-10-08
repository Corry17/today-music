# 今日听见

> 从最近听的歌里，找到一句今天想对自己说的话。

一个手机端优先的私人音乐心情日记网页：读取已授权音乐账号的近期歌曲，结合所在城市天气，生成一张当日状态卡、一句可以收藏的话，以及一个容易开始的小建议。

它不是音乐播放器，不是心理测评工具，也不是社交社区。

## 项目状态

| 模块 | 状态 |
| --- | --- |
| 页面与交互（今天 / 往日 / 我的） | 已完成 |
| 本机日记（IndexedDB，保留 30 天） | 已完成 |
| 心情修正、换句、收藏 | 已完成 |
| 保存卡片图片、系统分享、复制文字 | 已完成 |
| 天气建议（和风天气） | 已完成；未配置密钥时降级为室内建议 |
| 网易云音乐接入 | 代码链路就绪，待回调地址与用途确认 |
| QQ 音乐 / Apple Music | 未开始 |

测试：71 项单元与接口测试、13 项 Playwright 浏览器测试，覆盖授权降级、跨日切换、多标签页清除与离线重开。

### 网易云接入尚缺的三项

授权链路（H5 授权 → 换取令牌 → 读取最近播放 → 氛围分析）已实现并验证，但真实联调仍缺：

1. 一个在开放平台登记过的**公网 https 回调地址**
2. `accessToken` 接口的**真实路径**（当前为占位，见 `src/lib/music/openapi.ts` 的 `pendingPaths`）
3. `deviceType` / `os` 的**正式分配值**（当前暂用官方示例值 `openapi`）

另有一个待与平台确认的产品级问题：开放平台的「最近播放」可能是接入方回传数据的回流，而非用户在网易云 App 内的全平台收听历史。该结论将决定此数据源是否可用。

## 设计原则

**诚实降级**。未接入时界面如实显示「尚未接入」并列出缺失的配置项，不会伪造听歌记录、同步成功状态或天气数据。音乐氛围只描述歌曲，不判断用户情绪；用户自述永远优先于算法推断。

## 技术栈

- Next.js 16（App Router）+ React 19 + TypeScript
- Tailwind CSS 4 + 自定义 CSS 变量
- Zod 做运行时数据校验
- IndexedDB 存本机日记，Service Worker 只缓存应用外壳
- Vitest 单元测试 + Playwright 浏览器测试

## 本地运行

```bash
npm install
npm run dev          # 开发服务器，监听 0.0.0.0
```

其他命令：

```bash
npm run test         # Vitest 单元与接口测试
npm run typecheck    # TypeScript 类型检查
npm run lint         # ESLint
npm run build        # 生产构建
npm run start        # 启动生产服务
npm run test:e2e     # 构建后跑 Playwright（需本机 Chrome）
```

### 环境变量

复制 `.env.example` 为 `.env.local` 填写。缺省状态下应用完全可用，只是音乐连接与天气会降级。

```bash
# 和风天气（可选）
QWEATHER_API_HOST=
QWEATHER_API_KEY=

# 网易云开放平台（可选，需公网回调地址才能跑通授权）
NETEASE_APP_ID=
NETEASE_PRIVATE_KEY=
NETEASE_DEVICE_TYPE=
NETEASE_DEVICE_OS=
NETEASE_CLIENT_IP=
MUSIC_REDIRECT_ORIGIN=
MUSIC_TOKEN_SECRET=
NETEASE_LABEL_PERMITTED=false
NETEASE_DISPLAY_METADATA=false
```

注意：`next start` 只在启动时读取环境变量，修改后需重启服务。

## 项目结构

```
src/
  app/                     页面与 API 路由
    api/music/             音乐连接状态、授权、回调、同步、断开
    api/weather/           天气查询（仅服务端持有密钥）
  components/
    music-journal.tsx      主界面：状态卡、历史、设置抽屉
    use-journal.ts         本机日记状态
    use-music-status.ts    音乐平台连接状态
    use-weather.ts         天气获取与降级
  lib/
    domain.ts              心情、风格、卡片的数据契约
    insight/               句库、氛围分析规则
    music/                 签名、授权、令牌托管、平台适配器
    weather/               天气模型、建议筛选、服务端请求
    storage/               本机日记读写与过期清理
tests/                     单元测试与 e2e 用例
docs/                      阶段 0 接入核查报告
```

## 隐私与安全

- 平台凭据只写在服务端 `.env.local`，`.gitignore` 已忽略全部 `.env*`（仅保留空模板 `.env.example`）
- 开放平台请求全部由服务端签名（`encryptType=server`），拒绝官方允许的"前端私钥"方案；私钥与访问令牌不会下发浏览器
- 访问令牌以 AES-256-GCM 加密托管，密钥不符时拒绝保存而不是退化为明文
- 授权回调使用 CSPRNG 生成 state，存 HttpOnly Cookie 并做等长比较，回调跳转目标固定、不受请求参数控制
- 音乐适配器只取歌曲 ID、曲风标签等必要元数据，不取播放地址、音频校验值与音质信息
- 日记只存本机 IndexedDB，30 天后自动清理；Service Worker 不缓存任何 `/api` 请求

## 已知约束

- 音乐平台未接入前，「今日状态卡」展示的是原创随笺或公版古诗文，不是听歌分析
- 分享图片默认不含城市、心情标签与账号信息
- 历史记录仅属于当前浏览器，换设备或清理网站数据会丢失
- 网易云的「最近播放」没有播放时间字段，因此产品语义是「最近听过」而非「今天听的」
