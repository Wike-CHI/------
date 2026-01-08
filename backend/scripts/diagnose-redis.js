/**
 * Redis 连接诊断脚本
 * 检查 Redis 配置、连接状态和常见问题
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const { createRedisClient, healthCheck, isRedisConnected } = require('../config/redis');
const net = require('net');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log(`\n${colors.cyan}=== ${title} ===${colors.reset}`);
}

// 检查环境变量
function checkEnvironment() {
  logSection('1. 环境变量检查');
  
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  const redisPassword = process.env.REDIS_PASSWORD;
  
  log(`REDIS_URL: ${redisUrl}`, redisUrl.includes('localhost') ? 'yellow' : 'green');
  log(`REDIS_PASSWORD: ${redisPassword ? '已设置' : '未设置'}`, redisPassword ? 'green' : 'yellow');
  
  // 解析 Redis URL
  try {
    const url = new URL(redisUrl);
    log(`主机: ${url.hostname}`);
    log(`端口: ${url.port || 6379}`);
    if (url.password) {
      log(`URL中包含密码: 是`);
    }
  } catch (error) {
    log(`❌ Redis URL 格式错误: ${error.message}`, 'red');
    return false;
  }
  
  return true;
}

// 检查端口是否可访问
async function checkPort(host, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const timeout = 5000;
    
    socket.setTimeout(timeout);
    
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    
    socket.on('error', () => {
      resolve(false);
    });
    
    socket.connect(port, host);
  });
}

// 检查网络连接
async function checkNetwork() {
  logSection('2. 网络连接检查');
  
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  let host, port;
  
  try {
    const url = new URL(redisUrl);
    host = url.hostname;
    port = parseInt(url.port || 6379);
  } catch (error) {
    log(`❌ 无法解析 Redis URL: ${error.message}`, 'red');
    return false;
  }
  
  log(`正在检查 ${host}:${port} 的连接...`);
  const isReachable = await checkPort(host, port);
  
  if (isReachable) {
    log(`✅ 端口 ${port} 可访问`, 'green');
    return true;
  } else {
    log(`❌ 端口 ${port} 不可访问`, 'red');
    log(`可能的原因:`, 'yellow');
    log(`  1. Redis 服务器未启动`);
    log(`  2. 防火墙阻止了连接`);
    log(`  3. 主机地址或端口错误`);
    log(`  4. 网络连接问题`);
    return false;
  }
}

// 测试 Redis 连接
async function testConnection() {
  logSection('3. Redis 连接测试');
  
  try {
    log('正在创建 Redis 客户端...');
    const client = await createRedisClient();
    
    if (!client) {
      log('❌ Redis 客户端创建失败', 'red');
      return false;
    }
    
    // 等待连接建立
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // 健康检查
    const health = await healthCheck();
    
    if (health.connected) {
      log('✅ Redis 连接成功', 'green');
      log(`状态: ${health.status}`);
      
      // 测试基本操作
      try {
        await client.set('diagnose:test', 'success', { EX: 10 });
        const value = await client.get('diagnose:test');
        await client.del('diagnose:test');
        
        if (value === 'success') {
          log('✅ Redis 读写操作正常', 'green');
          return true;
        } else {
          log('⚠️ Redis 读写操作异常', 'yellow');
          return false;
        }
      } catch (opError) {
        log(`❌ Redis 操作失败: ${opError.message}`, 'red');
        if (opError.message.includes('READONLY')) {
          log('⚠️ Redis 处于只读模式', 'yellow');
        }
        return false;
      }
    } else {
      log('❌ Redis 连接失败', 'red');
      if (health.error) {
        log(`错误: ${health.error}`, 'red');
      }
      return false;
    }
  } catch (error) {
    log(`❌ 连接测试失败: ${error.message}`, 'red');
    log(`错误堆栈: ${error.stack}`, 'red');
    return false;
  }
}

// 提供修复建议
function provideSuggestions() {
  logSection('4. 修复建议');
  
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  const isLocal = redisUrl.includes('localhost') || redisUrl.includes('127.0.0.1');
  
  if (isLocal) {
    log('本地 Redis 修复步骤:', 'cyan');
    log('1. 检查 Redis 是否安装:');
    log('   Windows: 检查服务是否运行');
    log('   Linux/Mac: redis-cli ping');
    log('');
    log('2. 启动 Redis:');
    log('   Windows: 启动 Redis 服务');
    log('   Linux: sudo systemctl start redis');
    log('   Mac: brew services start redis');
    log('   Docker: docker-compose up -d redis');
    log('');
    log('3. 验证 Redis 运行:');
    log('   redis-cli ping (应该返回 PONG)');
  } else {
    log('远程 Redis 修复步骤:', 'cyan');
    log('1. 检查服务器 Redis 是否运行');
    log('2. 检查防火墙规则（端口 6379）');
    log('3. 验证 REDIS_URL 配置正确');
    log('4. 如果设置了密码，确保 REDIS_PASSWORD 正确');
    log('5. 检查网络连接');
  }
  
  log('');
  log('如果使用 Docker Compose:', 'cyan');
  log('  cd kairos-backend');
  log('  docker-compose up -d redis');
}

// 主函数
async function main() {
  console.clear();
  log('🔍 Redis 连接诊断工具', 'cyan');
  log('='.repeat(50), 'cyan');
  
  const envOk = checkEnvironment();
  if (!envOk) {
    process.exit(1);
  }
  
  const networkOk = await checkNetwork();
  if (!networkOk) {
    provideSuggestions();
    process.exit(1);
  }
  
  const connectionOk = await testConnection();
  if (!connectionOk) {
    provideSuggestions();
    process.exit(1);
  }
  
  logSection('诊断结果');
  log('✅ 所有检查通过，Redis 连接正常！', 'green');
  process.exit(0);
}

// 运行诊断
main().catch(error => {
  log(`\n❌ 诊断过程出错: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});

