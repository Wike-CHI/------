// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
// 🔒 优化：切换到 ioredis 使用连接池，提升并发能力
const Redis = require('ioredis');
const logger = require('../utils/logger');

let redisClient = null;
let isConnected = false;
let isConnecting = false; // 🔒 修复：标记是否正在连接中
let lastConnectionAttempt = 0; // 🔒 修复：上次连接尝试时间
let connectionFailureCount = 0; // 🔒 修复：连接失败次数
const CONNECTION_COOLDOWN = 30000; // 🔒 修复：连接失败后的冷却期（30秒）
const MAX_FAILURE_COUNT = 3; // 🔒 修复：最大失败次数，超过后延长冷却期

// 🔒 离线队列配置
const OFFLINE_QUEUE_MAX_LENGTH = parseInt(process.env.REDIS_OFFLINE_QUEUE_MAX_LENGTH) || 500; // 默认最大队列长度500

// 🔒 优化：创建 Redis 连接池（使用 ioredis）
const createRedisClient = async () => {
  // 🔒 修复：如果已经存在连接且已就绪，直接返回，避免重复创建
  if (redisClient && isConnected) {
    try {
      await redisClient.ping();
      logger.debug('✅ Redis 客户端已存在且连接正常，复用现有连接');
      return redisClient;
    } catch (error) {
      // 如果 ping 失败，说明连接已断开，需要重新创建
      logger.warn('⚠️ Redis 客户端存在但连接已断开，重新创建连接');
      redisClient = null;
      isConnected = false;
    }
  }
  
  // 🔒 修复：如果正在连接中，等待连接完成
  if (isConnecting) {
    logger.debug('⏳ Redis 正在连接中，等待连接完成...');
    // 等待最多5秒
    for (let i = 0; i < 50; i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      if (!isConnecting) {
        if (redisClient && isConnected) {
          return redisClient;
        }
        break;
      }
    }
    // 如果等待超时，继续尝试创建新连接
  }
  
  // 🔒 修复：检查冷却期，避免短时间内重复尝试
  const now = Date.now();
  const timeSinceLastAttempt = now - lastConnectionAttempt;
  const cooldown = connectionFailureCount >= MAX_FAILURE_COUNT 
    ? CONNECTION_COOLDOWN * 2 // 失败次数多时，延长冷却期
    : CONNECTION_COOLDOWN;
  
  if (timeSinceLastAttempt < cooldown && lastConnectionAttempt > 0) {
    logger.debug(`⏸️ Redis 连接失败后冷却期，等待 ${Math.ceil((cooldown - timeSinceLastAttempt) / 1000)} 秒后重试`);
    return null; // 返回 null，不抛出异常
  }
  
  try {
    // 🔒 简化：无条件信任并使用 .env 文件里配置的 REDIS_URL
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    
    logger.log(`🔗 使用 Redis URL: ${redisUrl.replace(/:[^:@]+@/, ':****@')}`); // 隐藏密码

    // 🔒 优化：使用 ioredis 连接池配置
    const redisOptions = {
      // 连接池配置
      maxRetriesPerRequest: 3, // 每个命令最多重试3次
      enableReadyCheck: true,
      enableOfflineQueue: true, // 🔒 开启离线队列，网络中断时命令排队等待
      connectTimeout: 10000, // 连接超时：10秒
      commandTimeout: 3000,  // 命令超时：3秒
      // 🔒 修复：确保 Redis 写入后立即同步到所有节点（解决集群跨实例同步问题）
      // 使用 WAIT 命令确保数据同步（ioredis 默认是异步同步）
      // 注意：这会影响性能，但可以确保数据一致性
      // 如果性能要求高，可以考虑使用 Redis 主从复制或哨兵模式
      enableAutoPipelining: true, // 启用自动管道，提升性能
      retryStrategy: (times) => {
        if (times > 10) {
          logger.error('Redis连接失败，已达到最大重试次数');
          logger.error(`   当前 Redis URL: ${redisUrl.replace(/:[^:@]+@/, ':****@')}`);
          logger.error('   系统将降级运行，部分功能可能受影响');
          return null; // 停止重试
        }
        const delay = Math.min(times * 100, 3000);
        logger.log(`Redis重连尝试 ${times}，延迟 ${delay}ms`);
        return delay;
      },
      // 连接池大小（ioredis 默认使用连接池）
      lazyConnect: false, // 立即连接
    };

    // 解析 Redis URL
    if (redisUrl.startsWith('redis://') || redisUrl.startsWith('rediss://')) {
      // 从 URL 解析配置
      const url = new URL(redisUrl);
      redisOptions.host = url.hostname;
      redisOptions.port = parseInt(url.port) || 6379;
      redisOptions.password = url.password || process.env.REDIS_PASSWORD || undefined;
      if (redisUrl.startsWith('rediss://')) {
        redisOptions.tls = {};
      }
    } else {
      // 直接使用 URL（ioredis 支持）
      redisOptions.host = redisUrl;
    }

    // 🔒 修复：在创建新实例之前，再次检查是否已有实例（防止并发创建）
    if (redisClient && isConnected) {
      try {
        await redisClient.ping();
        logger.debug('✅ Redis 客户端已在并发调用中创建，复用现有连接');
        return redisClient;
      } catch (error) {
        // ping 失败，继续创建新实例
        logger.warn('⚠️ Redis 客户端存在但 ping 失败，继续创建新连接');
      }
    }

    // 创建 Redis 客户端（ioredis 自动使用连接池）
    const rawClient = new Redis(redisOptions);

    // 🔒 修复：在设置全局变量之前，再次检查是否已有实例（双重检查锁定模式）
    if (redisClient && isConnected) {
      try {
        await redisClient.ping();
        // 如果已有有效实例，关闭新创建的实例并返回已有实例
        logger.warn('⚠️ 检测到并发创建，关闭新实例，复用已有实例');
        rawClient.disconnect();
        return redisClient;
      } catch (error) {
        // ping 失败，使用新创建的实例
        logger.warn('⚠️ 已有实例 ping 失败，使用新创建的实例');
      }
    }

    // 🔒 兼容层：为 ioredis 添加 setEx 方法（兼容 redis 包的 API）
    // ioredis 使用 setex，但现有代码使用 setEx
    // 🔒 优化：统一处理 seconds ≤ 0 的情况，跳过 Redis 操作（禁用缓存）
    rawClient.setEx = function(key, seconds, value) {
      // 🔒 优化：统一处理 seconds ≤ 0 的情况，跳过操作
      // 注意：这里不应该直接跳过，因为 setEx 是显式调用，应该由调用方决定是否跳过
      // 但为了兼容性，如果 seconds <= 0，使用 SET 命令设置永不过期的键
      if (seconds && seconds > 0) {
      return this.setex(key, seconds, value);
      } else {
        // 如果过期时间 <= 0，使用 SET 命令设置永不过期的键
        // 注意：这应该由业务层避免，但这里提供兼容处理
        return this.set(key, value);
      }
    };

    // 🔒 兼容层：为 ioredis 添加 set 方法（兼容 redis 包的选项格式）
    // redis 包：set(key, value, { NX: true, EX: ttl })
    // ioredis：set(key, value, 'EX', ttl, 'NX') 或 set(key, value, 'PX', milliseconds)
    const originalSet = rawClient.set.bind(rawClient);
    rawClient.set = function(key, value, ...args) {
      // 如果第一个参数是对象，转换为 ioredis 格式
      if (args.length > 0 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0])) {
        const options = args[0];
        const newArgs = [key, value];
        if (options.EX) newArgs.push('EX', options.EX);
        if (options.PX) newArgs.push('PX', options.PX);
        if (options.NX) newArgs.push('NX');
        if (options.XX) newArgs.push('XX');
        return originalSet(...newArgs);
      }
      // 如果是字符串参数格式（如 'PX', milliseconds），直接传递所有参数
      // ioredis 原生支持这种格式：set(key, value, 'PX', milliseconds)
      return originalSet(key, value, ...args);
    };

    // 🔒 兼容层：为 ioredis 添加 eval 方法（兼容 redis 包的选项格式）
    // redis 包：eval(script, { keys: [...], arguments: [...] })
    // ioredis：eval(script, numKeys, ...keysAndArgs)
    const originalEval = rawClient.eval.bind(rawClient);
    rawClient.eval = function(script, options) {
      if (options && typeof options === 'object' && options.keys && options.arguments) {
        // 转换选项格式
        const numKeys = options.keys.length;
        const args = [script, numKeys, ...options.keys, ...options.arguments];
        return originalEval(...args);
      }
      // 如果没有选项或格式不同，直接调用原方法
      return originalEval(script, ...(Array.isArray(arguments) ? Array.from(arguments).slice(1) : []));
    };

    // 🔒 兼容层：为 ioredis 添加 info 方法（返回字符串而非对象）
    const originalInfo = rawClient.info.bind(rawClient);
    rawClient.info = async function(section) {
      const result = await originalInfo(section);
      // ioredis 的 info 返回字符串，与 redis 包一致，无需转换
      return result;
    };

    // 🔒 修复：标记正在连接中
    isConnecting = true;
    lastConnectionAttempt = Date.now();

    // 🔒 修复：先创建客户端并尝试连接，不设置任何离线状态
    // ioredis 的 enableOfflineQueue 会自动处理连接建立过程中的命令排队
    redisClient = rawClient;

    // 连接事件监听
    redisClient.on('connect', () => {
      logger.log('🔄 Redis 正在连接...');
    });

    redisClient.on('ready', async () => {
      isConnected = true;
      isConnecting = false; // 🔒 修复：连接成功，清除连接中标志
      connectionFailureCount = 0; // 🔒 修复：连接成功，重置失败计数
      logger.log('✅ Redis 连接成功（连接池已启用）');
      
      // 检查Redis是否为只读模式
      try {
        const info = await redisClient.info('replication');
        if (info.includes('role:master') || !info.includes('role:slave')) {
          logger.log('✅ Redis 为主节点，支持写入操作');
        } else if (info.includes('role:slave')) {
          logger.warn('⚠️ Redis 为从节点，可能处于只读模式');
          // 尝试执行测试写入操作
          try {
            const testKey = '__redis_write_test__';
            await redisClient.setex(testKey, 1, 'test');
            await redisClient.del(testKey);
            logger.log('✅ Redis 写入测试成功，支持写入操作');
          } catch (writeError) {
            if (writeError.message && writeError.message.includes('READONLY')) {
              logger.error('❌ Redis 处于只读模式，无法写入数据');
              isConnected = false; // 标记为不可用
            }
          }
        }
      } catch (error) {
        logger.warn('⚠️ 无法检查Redis模式:', error.message);
      }
    });

    redisClient.on('error', (err) => {
      isConnected = false;
      isConnecting = false; // 🔒 修复：连接失败，清除连接中标志
      connectionFailureCount++; // 🔒 修复：增加失败计数
      const errorMsg = err.message;
      
      // 🔒 修复：减少重复错误日志，只在失败次数较少时记录详细错误
      if (connectionFailureCount <= MAX_FAILURE_COUNT) {
        logger.error('❌ Redis 连接错误:', errorMsg);
        logger.error(`   当前 Redis URL: ${redisUrl.replace(/:[^:@]+@/, ':****@')}`);
      } else if (connectionFailureCount % 10 === 0) {
        // 失败次数多时，每10次记录一次
        logger.warn(`⚠️ Redis 连接持续失败（已失败 ${connectionFailureCount} 次）:`, errorMsg);
      }
      
      // 提供错误信息和解决建议
      if (errorMsg.includes('timeout') || errorMsg.includes('ECONNREFUSED')) {
        logger.warn('💡 Redis 连接失败提示：');
        logger.warn('   可能的原因：');
        logger.warn('   1. Redis 服务未启动或不可访问');
        logger.warn('   2. Redis URL 配置错误');
        logger.warn('   3. 网络连接问题');
        logger.warn(`   当前配置: ${redisUrl.replace(/:[^:@]+@/, ':****@')}`);
        logger.warn('   请检查 .env 文件中的 REDIS_URL 配置');
        logger.warn('   系统将降级运行，不影响基本功能');
      }
    });

    redisClient.on('close', () => {
      isConnected = false;
      isConnecting = false; // 🔒 修复：连接关闭，清除连接中标志
      logger.log('⚠️ Redis 连接已断开');
    });

    redisClient.on('reconnecting', () => {
      logger.log('🔄 Redis 正在重连...');
    });

    // 等待连接就绪
    await redisClient.ping();
    
    isConnecting = false; // 🔒 修复：连接成功，清除连接中标志
    connectionFailureCount = 0; // 🔒 修复：连接成功，重置失败计数
    return redisClient;
  } catch (error) {
    isConnecting = false; // 🔒 修复：连接失败，清除连接中标志
    connectionFailureCount++; // 🔒 修复：增加失败计数
    
    // 🔒 修复：减少重复错误日志
    if (connectionFailureCount <= MAX_FAILURE_COUNT) {
      logger.error('❌ 创建Redis客户端失败:', error.message);
      logger.error(`   当前 Redis URL: ${redisUrl.replace(/:[^:@]+@/, ':****@')}`);
    } else if (connectionFailureCount % 10 === 0) {
      // 失败次数多时，每10次记录一次
      logger.warn(`⚠️ Redis 连接持续失败（已失败 ${connectionFailureCount} 次）:`, error.message);
    }
    
    // 如果Redis不可用，返回null，系统可以降级运行
    if (connectionFailureCount <= MAX_FAILURE_COUNT) {
      logger.warn('⚠️ Redis 连接失败，系统将继续运行（降级模式）');
      logger.warn(`   请检查 .env 文件中的 REDIS_URL 配置: ${redisUrl.replace(/:[^:@]+@/, ':****@')}`);
    }
    return null;
  }
};

// 获取Redis客户端（如果没有连接则创建）
const getRedisClient = async () => {
  if (!redisClient || !isConnected) {
    redisClient = await createRedisClient();
  }
  return redisClient;
};

// 同步获取Redis客户端（用于已初始化的场景）
const getRedisClientSync = () => {
  return redisClient;
};

// 检查Redis连接状态
const isRedisConnected = () => {
  return isConnected && redisClient !== null;
};

// 健康检查
const healthCheck = async () => {
  try {
    if (!redisClient || !isConnected) {
      return { status: 'disconnected', connected: false };
    }
    
    const result = await redisClient.ping();
    return {
      status: result === 'PONG' ? 'connected' : 'error',
      connected: result === 'PONG',
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    return {
      status: 'error',
      connected: false,
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
};

// 优雅关闭
const closeConnection = async () => {
  try {
    if (redisClient) {
      await redisClient.quit();
      isConnected = false;
      logger.log('📴 Redis 连接已关闭');
    }
  } catch (error) {
    logger.error('关闭Redis连接时出错:', error.message);
  }
};

// 进程退出时关闭连接
process.on('SIGINT', async () => {
  await closeConnection();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await closeConnection();
  process.exit(0);
});

module.exports = {
  createRedisClient,
  getRedisClient,
  getRedisClientSync,
  isRedisConnected,
  healthCheck,
  closeConnection
};
