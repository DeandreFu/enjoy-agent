/**
 * IPC 调试中间件
 * 位置：apps/electron-app/src/main/ipc/logger.ts
 *
 * 作用：拦截所有 ipcMain.handle 调用，自动打印入参/出参/错误
 * 仅在 development 模式下生效，生产构建无任何开销
 *
 * 使用：在 src/main/index.ts 的 app.whenReady() 中调用 setupIpcLogger()
 */

import { ipcMain } from 'electron'

type AnyFunction = (...args: unknown[]) => unknown

export function setupIpcLogger(): void {
  if (process.env.NODE_ENV !== 'development') return

  const originalHandle = ipcMain.handle.bind(ipcMain)

  // 覆盖 ipcMain.handle，注入日志
  ;(ipcMain as typeof ipcMain).handle = (
    channel: string,
    handler: AnyFunction
  ) => {
    return originalHandle(channel, async (event, ...args: unknown[]) => {
      console.log(`[IPC ▶] ${channel}`, safeStringify(args))
      try {
        const result = await handler(event, ...args)
        console.log(`[IPC ◀] ${channel}`, safeStringify(result))
        return result
      } catch (err) {
        console.error(`[IPC ✗] ${channel}`, err)
        throw err
      }
    })
  }
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value, null, 0)
  } catch {
    return String(value)
  }
}
