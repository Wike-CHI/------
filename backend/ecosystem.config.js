/**
 * PM2 集群模式配置文件
 * 用于提升并发能力和充分利用多核 CPU
 * 
 * 使用方法：
 *   pm2 start ecosystem.config.js
 *   pm2 stop ecosystem.config.js
 *   pm2 restart ecosystem.config.js
 *   pm2 delete ecosystem.config.js
 *   pm2 logs
 *   pm2 monit
 */

module.exports = {
  apps: [{
    name: 'naodong-backend',
    script: './server.js',
    instances: 'max', // 使用所有 CPU 核心（推荐）
    // instances: 4, // 或者指定实例数量（如 4 个）
    exec_mode: 'cluster', // 集群模式
    watch: false, // 生产环境关闭文件监听
    max_memory_restart: '1G', // 内存超过 1G 自动重启
    env: {
      NODE_ENV: 'production',
      PORT: 10015
    },
    env_development: {
      NODE_ENV: 'development',
      PORT: 10015
    },
    // 日志配置
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true, // 合并所有实例的日志
    // 自动重启配置
    autorestart: true,
    max_restarts: 10, // 最多重启 10 次
    min_uptime: '10s', // 运行至少 10 秒才算成功启动
    // 优雅关闭
    kill_timeout: 5000, // 5 秒内优雅关闭
    wait_ready: true, // 等待应用就绪
    listen_timeout: 10000, // 10 秒内必须监听端口
    // 监控
    pmx: true, // 启用 PM2 Plus 监控
    // 实例间负载均衡
    instance_var: 'INSTANCE_ID'
  }]
};

