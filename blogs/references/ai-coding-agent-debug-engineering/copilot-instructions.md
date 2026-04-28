# Copilot Agent Instructions

> 本文件是 AI Coding Agent 的项目说明书。在修改任何代码前必须完整阅读。

---

## 1. 项目全景

| 维度 | 说明 |
|------|------|
| Monorepo 工具 | Turborepo + pnpm workspace |
| Electron 应用 | `apps/electron-app` — electron-vite + React + TypeScript |
| 移动应用 | `apps/expo-app` — Expo + React Native + TypeScript |
| 共享类型 | `packages/types` |
| 共享业务 hooks | `packages/hooks` |
| 共享 API client | `packages/api` |
| 数据层 | `packages/db` — supabase-js，schema: `freeter` |
| 开发平台 | macOS M1 (arm64) + Ubuntu 24.x (x64) |
| IDE | VS Code，调试入口见 `.vscode/launch.json` |

---

## 2. 目录结构

```
├── apps/
│   ├── electron-app/
│   │   ├── src/
│   │   │   ├── main/          # Node.js 主进程
│   │   │   │   └── ipc/       # 所有 IPC handler，按业务域拆文件
│   │   │   ├── preload/       # contextBridge 桥接层
│   │   │   └── renderer/      # React 前端
│   │   ├── .env               # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
│   │   └── electron.vite.config.ts
│   └── expo-app/
│       ├── src/
│       ├── app.config.ts      # extra.supabaseUrl, extra.supabaseAnonKey
│       └── app/               # Expo Router 页面
├── packages/
│   ├── types/src/             # 零依赖纯类型
│   ├── api/src/               # 非 Supabase 的 HTTP 接口层
│   ├── hooks/src/             # 共享业务 hooks
│   └── db/
│       ├── src/
│       │   ├── client.ts      # Supabase 单例，schema 已锁定 freeter
│       │   ├── types/
│       │   │   └── database.ts  # ⚠️ 自动生成，禁止手动编辑
│       │   └── queries/       # 按业务域拆分的查询函数
│       └── migrations/        # SQL migration 文件，含 RLS policy
├── .github/
│   └── copilot-instructions.md  # 即本文件
├── .vscode/
│   └── launch.json
├── turbo.json
└── pnpm-workspace.yaml
```

---

## 3. Electron 进程模型

```
┌─────────────────────────────────────────────────────┐
│  Main Process (Node.js)    src/main/                │
│  - 可访问文件系统、原生 API、Node built-in            │
│  - 所有 IPC handler 在 src/main/ipc/ 下             │
├─────────────────────────────────────────────────────┤
│  Preload Script            src/preload/index.ts     │
│  - 唯一合法的 Main ↔ Renderer 桥梁                  │
│  - 通过 contextBridge.exposeInMainWorld 暴露 API     │
├─────────────────────────────────────────────────────┤
│  Renderer Process (Chromium)  src/renderer/         │
│  - 标准 React 应用                                   │
│  - 通过 window.electronAPI 调用 preload 暴露的方法   │
└─────────────────────────────────────────────────────┘
```

**铁律，违反会导致安全漏洞或运行崩溃：**
- ❌ 禁止在 Renderer 中 `import` 任何 `electron` 模块
- ❌ 禁止在 Renderer 中 `import` 任何 Node.js built-in（`fs`、`path` 等）
- ✅ Renderer 访问原生能力，必须通过 `window.electronAPI.*`

---

## 4. IPC 通信规范

### Channel 定义位置
所有 IPC channel 名称和类型定义在 `packages/types/src/ipc.ts`，不在 app 内部。

```typescript
// packages/types/src/ipc.ts 结构示例
export const IPC_CHANNELS = {
  FILE: { READ: 'file:read', WRITE: 'file:write' },
} as const

export interface IpcHandlers {
  'file:read': {
    request: { path: string }
    response: { content: string; error?: string }
  }
}
```

### 新增 IPC 的完整路径
新增一个 IPC channel 必须按顺序更新以下 4 个位置，缺一不可：

1. `packages/types/src/ipc.ts` — 添加 channel 名和类型
2. `apps/electron-app/src/main/ipc/<domain>-handler.ts` — 实现 handler
3. `apps/electron-app/src/preload/index.ts` — 通过 contextBridge 暴露
4. `apps/electron-app/src/renderer/` — 调用 `window.electronAPI.*`

### 使用 `ipcMain.handle`，不用 `ipcMain.on`
- `ipcMain.handle` — 双向，支持 async/await，返回值
- `ipcMain.on` — 单向，不返回值，仅用于"fire and forget"场景

---

## 5. 数据层规范（packages/db）

### Supabase 配置
- 自部署实例，所有业务表在 **schema: `freeter`** 下
- `packages/db/src/client.ts` 中已全局设置 `db: { schema: 'freeter' }`
- 写查询时**不需要也不应该**手动指定 schema

### 数据访问规范
- ❌ 禁止在 `apps/*` 中直接调用 supabase-js
- ✅ 必须通过 `packages/db` 导出的函数访问数据
- ❌ 禁止手动编辑 `packages/db/src/types/database.ts`（由 CLI 生成）
- ✅ 新增查询在 `packages/db/src/queries/` 下按业务域建文件
- ✅ 所有查询函数必须处理 `error` 字段，禁止忽略

### 类型使用方式
```typescript
// ✅ 正确：从生成类型推导
import type { Database } from '@repo/db'
type Project = Database['freeter']['Tables']['projects']['Row']
type ProjectInsert = Database['freeter']['Tables']['projects']['Insert']

// ❌ 错误：手写表类型
interface Project { id: string; name: string }
```

### 重新生成类型
```bash
pnpm db:types
# 等价于：supabase gen types typescript --schema freeter --local > packages/db/src/types/database.ts
```

### 环境变量位置
| App | 变量位置 | 变量名 |
|-----|---------|--------|
| Electron | `apps/electron-app/.env` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| Expo | `apps/expo-app/app.config.ts` extra 字段 | `supabaseUrl`, `supabaseAnonKey` |

---

## 6. 共享包规范（packages/*）

### 依赖铁律
| 包 | 允许的依赖 | 禁止的依赖 |
|----|-----------|-----------|
| `@repo/types` | 无 | 任何外部包 |
| `@repo/db` | `@supabase/supabase-js`, `@repo/types` | `electron`, `react-native`, `expo` |
| `@repo/api` | `@repo/types`, `@repo/db` | `electron`, `react-native`, `expo` |
| `@repo/hooks` | `react`, `@repo/types`, `@repo/db`, `@repo/api` | `react-native`, `react-dom`, `electron` |

### package.json 指向源文件
```json
{
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": { ".": "./src/index.ts" }
}
```
共享包直接指向 `.ts` 源文件，由消费方（electron-vite / Metro）各自编译，**不需要单独构建步骤**。

---

## 7. 跨平台注意事项

### 文件系统
- **macOS**：默认大小写不敏感；**Ubuntu**：大小写敏感
- `tsconfig.base.json` 已开启 `forceConsistentCasingInFileNames: true`，macOS 开发时就能拦截大小写 bug
- 路径拼接统一用 `path.join()`，禁止硬编码 `/` 分隔符

### Ubuntu 专项
- Expo 启动需设置环境变量 `EXPO_NO_DOCTOR=1`，跳过环境检查
- Electron 调试端口可能被防火墙拦截，运行 `scripts/setup-debug-ubuntu.sh`（见附件）

### macOS M1 专项
- 涉及 Electron 原生模块时，修改后需运行 `electron-rebuild`
- 确认 `node_modules/.bin/electron` 为 arm64 二进制

---

## 8. 调试方法速查

### 启动调试
在 VS Code 按 `F5`，选择以下配置之一：

| 配置名 | 用途 |
|--------|------|
| `🚀 Debug Electron (Full Stack)` | 同时调试 Main + Renderer，**日常首选** |
| `Debug Electron - Main` | 仅调试 Main 进程（Node.js） |
| `Debug Electron - Renderer` | 仅附加到 Renderer（Chrome） |
| `Debug Expo - Metro` | 启动 Expo 开发服务器 |

### 日志位置
| 来源 | 查看位置 |
|------|---------|
| Electron Main 进程 | VS Code 终端 stdout，带 `[IPC ▶]` / `[IPC ◀]` / `[IPC ✗]` 前缀 |
| Electron Renderer | DevTools Console（`Cmd+Option+I` / `F12`） |
| IPC 调用追踪 | Main 终端（开发模式下自动记录所有 invoke 的入参/出参） |
| Expo | Metro 终端 或 Expo Dev Tools |
| Supabase 权限问题 | Supabase Dashboard → Authentication → Logs |

### Supabase 调试检查顺序
1. 查看 Supabase Dashboard Logs，确认是否被 RLS policy 拦截
2. 确认查询的 schema 是否为 `freeter`（检查 client.ts 初始化）
3. 确认 anon key 未过期（自部署需手动轮换）
4. 在 `packages/db/src/client.ts` 临时开启 debug 模式

---

## 9. 常见陷阱

| 陷阱 | 现象 | 解法 |
|------|------|------|
| contextBridge 传递不可序列化数据 | Renderer 收到 `undefined` 或报错 | 只传 plain object / 基础类型，不传 class 实例、函数 |
| Renderer 直接 import electron | 打包报错或白屏 | 改用 `window.electronAPI.*` |
| 共享包引入平台依赖 | 另一个 app 构建失败 | 检查 packages/* 的 import，遵守第 6 节依赖铁律 |
| macOS 大小写不一致 | 本地正常，Ubuntu CI 失败 | `tsconfig` 已开启强制检查，修正文件名大小写 |
| Supabase 查询返回空但无报错 | data 为 `[]` 或 `null` | 先检查 RLS policy，再检查 schema 是否为 freeter |
| packages/* 需要先 build | `Module not found @repo/xxx` | 确认 package.json main 指向 `.ts` 源文件而非 `dist/` |
| Expo Metro 无法解析 monorepo 包 | `Unable to resolve @repo/xxx` | 检查 `metro.config.js` 的 `watchFolders` 是否包含 `packages/` |

---

## 10. 标准 Bug 报告格式

向 Agent 提交问题时，使用以下格式可显著提高定位精度：

```
【受影响范围】
electron-app / expo-app / packages/db / packages/hooks（选其一）

【运行平台】
macOS M1 / Ubuntu 24.x

【Bug 描述】
一句话描述现象

【复现步骤】
1.
2.

【相关日志】
// 粘贴完整日志，Electron 包含 [IPC] 前缀行

【相关文件】
- 文件路径1（说明角色）
- 文件路径2（说明角色）
```

---

## 11. 常用命令

```bash
# 开发
pnpm dev:electron          # 启动 Electron 开发模式
pnpm dev:expo              # 启动 Expo 开发服务器
pnpm dev                   # 同时启动两个 app

# 类型检查
pnpm typecheck             # 全量类型检查（含所有 packages）

# 数据库
pnpm db:types              # 重新生成 Supabase 类型（schema: freeter）

# 构建
pnpm build:packages        # 仅构建共享包

# Ubuntu 环境初始化（首次或端口被防火墙拦截时）
bash scripts/setup-debug-ubuntu.sh
```
