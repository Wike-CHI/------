#!/usr/bin/env node

/**
 * 开发服务器端口自动轮换脚本
 * 检查指定端口是否被占用，如果被占用则自动尝试下一个端口
 */

import { spawn } from 'child_process'
import net from 'net'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// 加载环境变量
function loadEnv() {
  const envPath = path.resolve(__dirname, '../.env')
  try {
    const envContent = await import('fs').then(fs => fs.readFileSync(envPath, 'utf-8'))
    const env = {}
    envContent.split('\n').forEach(line => {
      const [key, ...valueParts] = line.trim().split('=')
      if (key && valueParts.length) {
        env[key] = valueParts.join('=').trim()
      }
    })
    return env
  } catch {
    return {}
  }
}

// 检查端口是否被占用
function isPortInUse(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(true)
      } else {
        resolve(false)
      }
      server.close()
    })
    server.once('listening', () => {
      server.close()
      resolve(false)
    })
    server.listen(port, '127.0.0.1')
  })
}

// 查找可用端口
async function findAvailablePort(startPort, maxAttempts = 10) {
  for (let i = 0; i < maxAttempts; i++) {
    const port = startPort + i
    const inUse = await isPortInUse(port)
    if (!inUse) {
      return port
    }
    console.log(`端口 ${port} 已被占用，尝试下一个端口...`)
  }
  throw new Error(`在端口范围 ${startPort}-${startPort + maxAttempts - 1} 内未找到可用端口`)
}

// 启动 Vite 开发服务器
function startVite(port) {
  console.log(`🚀 启动开发服务器: http://localhost:${port}`)

  const proc = spawn('npx', ['vite', '--port', port.toString()], {
    stdio: 'inherit',
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      USED_DEV_PORT: port.toString(),
    },
  })

  proc.on('error', (err) => {
    console.error('启动失败:', err)
    process.exit(1)
  })

  // 优雅关闭
  process.on('SIGINT', () => {
    proc.kill('SIGINT')
    process.exit(0)
  })

  process.on('SIGTERM', () => {
    proc.kill('SIGTERM')
    process.exit(0)
  })
}

// 主函数
async function main() {
  console.log('🔍 检查可用端口...')

  const env = await loadEnv()
  const basePort = parseInt(env.VITE_DEV_PORT || process.env.VITE_DEV_PORT || '3000', 10)

  try {
    const availablePort = await findAvailablePort(basePort)
    startVite(availablePort)
  } catch (err) {
    console.error('错误:', err.message)
    process.exit(1)
  }
}

main()
