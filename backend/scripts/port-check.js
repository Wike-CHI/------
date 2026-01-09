#!/usr/bin/env node

/**
 * 后端开发服务器端口自动轮换脚本
 * 先尝试启动 server.js，如果端口被占用则自动尝试下一个端口
 */

const { spawn } = require('child_process');
const path = require('path');

// 启动 server.js 并返回进程
function spawnServer(port) {
  const proc = spawn('node', ['server.js'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      USED_PORT: port.toString(),
    },
  });

  return proc;
}

// 检查输出中是否包含端口冲突错误
function isPortInUseError(output) {
  const text = output.toString().toLowerCase();
  return text.includes('eaddrinuse') ||
         text.includes('端口') && text.includes('已被占用') ||
         text.includes('port') && text.includes('in use');
}

// 主函数
async function main() {
  const startPort = parseInt(process.env.PORT || '10015', 10);
  const maxAttempts = parseInt(process.env.PORT_MAX_ATTEMPTS || '10', 10);

  console.log('🔍 启动后端服务（自动端口轮换）...');

  for (let i = 0; i < maxAttempts; i++) {
    const port = startPort + i;
    let proc = null;
    let resolved = false;
    let startSuccess = false;

    proc = spawnServer(port);

    const stdoutChunks = [];
    const stderrChunks = [];

    proc.stdout.on('data', (chunk) => {
      stdoutChunks.push(chunk);
      process.stdout.write(chunk);

      // 检测服务启动成功的标志
      const text = chunk.toString();
      if (text.includes('后端服务已启动') || text.includes('MongoDB 连接成功')) {
        startSuccess = true;
      }
    });

    proc.stderr.on('data', (chunk) => {
      stderrChunks.push(chunk);
      process.stderr.write(chunk);
    });

    // 监听进程退出
    await new Promise((resolve) => {
      proc.on('close', (code) => {
        resolved = true;

        const stderr = Buffer.concat(stderrChunks).toString();

        // 检查是否是端口冲突错误（退出码 69）
        if (code === 69 || isPortInUseError(stderr)) {
          if (i < maxAttempts - 1) {
            console.log(`⚠️ 端口 ${port} 已被占用，尝试端口 ${port + 1}...`);
            resolve('retry');
          } else {
            console.error(`❌ 所有端口（${startPort}-${port}）均被占用，无法启动服务`);
            process.exit(1);
          }
        } else if (code === 0 || startSuccess) {
          // 正常退出 或 启动成功后被信号终止（应该是手动关闭）
          if (startSuccess) {
            console.log('\n🛑 服务已关闭');
          }
          resolve('success');
        } else {
          // 其他错误（非端口冲突），退出
          console.error(`❌ 服务启动失败，退出码: ${code}`);
          process.exit(code || 1);
        }
      });

      proc.on('error', (err) => {
        resolved = true;
        console.error('❌ 启动失败:', err.message);
        process.exit(1);
      });
    }).then((result) => {
      if (result === 'success') {
        setupGracefulShutdown(proc);
        return;
      }
      // result === 'retry'，继续循环
    });
  }

  // 优雅关闭处理
  function setupGracefulShutdown(proc) {
    const signals = ['SIGINT', 'SIGTERM'];
    signals.forEach((sig) => {
      process.on(sig, () => {
        console.log('\n🛑 正在关闭服务...');
        proc.kill(sig);
        process.exit(0);
      });
    });
  }
}

main().catch((err) => {
  console.error('❌ 错误:', err.message);
  process.exit(1);
});
