/**
 * 缓存键生成器
 * 提供统一的缓存键格式：{namespace}:{version}:{key}
 * 支持命名空间管理、版本控制和键生成
 */

// 缓存命名空间定义
const CACHE_NAMESPACES = {
  // 用户会话
  USER_SESSION: 'user_session',
  // Token 黑名单
  TOKEN_BLACKLIST: 'token_blacklist',
  // 系统配置
  SYSTEM_CONFIG: 'system_config',
  // AI 工具配置
  AI_TOOL_CONFIG: 'ai_tool_config',
  // 订阅计划
  SUBSCRIPTION_PLAN: 'subscription_plan',
  // 用户订阅
  USER_SUBSCRIPTION: 'user_subscription',
  // 用户积分
  USER_CREDIT: 'user_credit',
  // AI 模型配置
  AI_MODEL_CONFIG: 'ai_model_config',
  // 提示词模板
  PROMPT_TEMPLATE: 'prompt_template',
  // 会话管理
  SESSION: 'session',
  // 速率限制
  RATE_LIMIT: 'rate_limit',
  // 缓存统计
  CACHE_STATS: 'cache_stats',
};

// 缓存版本管理
const CACHE_VERSIONS = {
  [CACHE_NAMESPACES.USER_SESSION]: 'v1',
  [CACHE_NAMESPACES.TOKEN_BLACKLIST]: 'v1',
  [CACHE_NAMESPACES.SYSTEM_CONFIG]: 'v1',
  [CACHE_NAMESPACES.AI_TOOL_CONFIG]: 'v1',
  [CACHE_NAMESPACES.SUBSCRIPTION_PLAN]: 'v1',
  [CACHE_NAMESPACES.USER_SUBSCRIPTION]: 'v1',
  [CACHE_NAMESPACES.USER_CREDIT]: 'v1',
  [CACHE_NAMESPACES.AI_MODEL_CONFIG]: 'v1',
  [CACHE_NAMESPACES.PROMPT_TEMPLATE]: 'v1',
  [CACHE_NAMESPACES.SESSION]: 'v1',
  [CACHE_NAMESPACES.RATE_LIMIT]: 'v1',
  [CACHE_NAMESPACES.CACHE_STATS]: 'v1',
};

/**
 * 缓存键生成器类
 */
class CacheKeyBuilder {
  /**
   * 构造函数
   * @param {Object} options 配置选项
   * @param {string} options.prefix 全局前缀（用于区分不同环境）
   * @param {Object} options.versions 自定义版本号覆盖
   */
  constructor(options = {}) {
    this.prefix = options.prefix || 'nd'; // nd = naodong
    this.versions = { ...CACHE_VERSIONS, ...options.versions };
  }

  /**
   * 构建完整缓存键
   * @param {string} namespace 命名空间
   * @param {string} key 键名
   * @param {string|number} [id] 可选的 ID 部分
   * @returns {string} 完整缓存键
   */
  build(namespace, key, id = null) {
    const version = this._getVersion(namespace);
    const keyPart = id ? `${key}:${id}` : key;
    return `${this.prefix}:${namespace}:${version}:${keyPart}`;
  }

  /**
   * 构建带有多级键的缓存键
   * @param {string} namespace 命名空间
   * @param {Array<string|number>} keyParts 键部分数组
   * @returns {string} 完整缓存键
   */
  buildMulti(namespace, ...keyParts) {
    const version = this._getVersion(namespace);
    const keyPart = keyParts.join(':');
    return `${this.prefix}:${namespace}:${version}:${keyPart}`;
  }

  /**
   * 获取命名空间的版本号
   * @param {string} namespace 命名空间
   * @returns {string} 版本号
   */
  _getVersion(namespace) {
    if (!this.versions[namespace]) {
      console.warn(`[CacheKeyBuilder] 未找到命名空间 ${namespace} 的版本号，使用 v1`);
      return 'v1';
    }
    return this.versions[namespace];
  }

  /**
   * 更新命名空间的版本号（用于缓存失效）
   * @param {string} namespace 命名空间
   * @param {string} newVersion 新版本号
   */
  updateVersion(namespace, newVersion) {
    if (!CACHE_NAMESPACES[namespace] && !this.versions[namespace]) {
      throw new Error(`未知的缓存命名空间: ${namespace}`);
    }
    const oldVersion = this.versions[namespace];
    this.versions[namespace] = newVersion;
    console.log(`[CacheKeyBuilder] 版本更新: ${namespace} ${oldVersion} -> ${newVersion}`);
    return this;
  }

  /**
   * 批量更新版本号
   * @param {Object} versionMap 版本号映射 { namespace: newVersion }
   */
  updateVersions(versionMap) {
    Object.entries(versionMap).forEach(([namespace, version]) => {
      this.updateVersion(namespace, version);
    });
  }

  /**
   * 重置指定命名空间的版本号为默认值
   * @param {string} namespace 命名空间
   */
  resetVersion(namespace) {
    if (!CACHE_VERSIONS[namespace]) {
      throw new Error(`未找到命名空间 ${namespace} 的默认版本号`);
    }
    this.updateVersion(namespace, CACHE_VERSIONS[namespace]);
  }

  /**
   * 重置所有命名空间的版本号
   */
  resetAllVersions() {
    Object.keys(CACHE_VERSIONS).forEach((namespace) => {
      this.resetVersion(namespace);
    });
  }

  /**
   * 生成用户会话键
   * @param {string} userId 用户 ID
   * @param {string} [sessionId] 会话 ID
   * @returns {string} 缓存键
   */
  userSession(userId, sessionId = null) {
    return this.build(CACHE_NAMESPACES.USER_SESSION, 'session', sessionId || userId);
  }

  /**
   * 生成 Token 黑名单键
   * @param {string} token Token 字符串
   * @returns {string} 缓存键
   */
  tokenBlacklist(token) {
    // Token 键不需要命名空间版本，直接使用 token 的哈希
    const tokenHash = this._hashToken(token);
    return `${this.prefix}:${CACHE_NAMESPACES.TOKEN_BLACKLIST}:${tokenHash}`;
  }

  /**
   * 生成系统配置键
   * @param {string} configKey 配置键名
   * @returns {string} 缓存键
   */
  systemConfig(configKey) {
    return this.build(CACHE_NAMESPACES.SYSTEM_CONFIG, configKey);
  }

  /**
   * 生成 AI 工具配置键
   * @param {string} toolId 工具 ID
   * @returns {string} 缓存键
   */
  aiToolConfig(toolId) {
    return this.build(CACHE_NAMESPACES.AI_TOOL_CONFIG, 'tool', toolId);
  }

  /**
   * 生成订阅计划键
   * @param {string} planId 计划 ID
   * @returns {string} 缓存键
   */
  subscriptionPlan(planId) {
    return this.build(CACHE_NAMESPACES.SUBSCRIPTION_PLAN, 'plan', planId);
  }

  /**
   * 生成用户订阅键
   * @param {string} userId 用户 ID
   * @returns {string} 缓存键
   */
  userSubscription(userId) {
    return this.build(CACHE_NAMESPACES.USER_SUBSCRIPTION, 'subscription', userId);
  }

  /**
   * 生成用户积分键
   * @param {string} userId 用户 ID
   * @returns {string} 缓存键
   */
  userCredit(userId) {
    return this.build(CACHE_NAMESPACES.USER_CREDIT, 'credit', userId);
  }

  /**
   * 生成 AI 模型配置键
   * @param {string} modelId 模型 ID
   * @returns {string} 缓存键
   */
  aiModelConfig(modelId) {
    return this.build(CACHE_NAMESPACES.AI_MODEL_CONFIG, 'model', modelId);
  }

  /**
   * 生成提示词模板键
   * @param {string} templateId 模板 ID
   * @returns {string} 缓存键
   */
  promptTemplate(templateId) {
    return this.build(CACHE_NAMESPACES.PROMPT_TEMPLATE, 'template', templateId);
  }

  /**
   * 生成会话键
   * @param {string} jti JWT ID
   * @returns {string} 缓存键
   */
  session(jti) {
    return this.build(CACHE_NAMESPACES.SESSION, 'session', jti);
  }

  /**
   * 生成速率限制键
   * @param {string} identifier 标识符（用户 IP 或 ID）
   * @param {string} limitType 限制类型
   * @returns {string} 缓存键
   */
  rateLimit(identifier, limitType) {
    return this.buildMulti(CACHE_NAMESPACES.RATE_LIMIT, limitType, identifier);
  }

  /**
   * 生成缓存统计键
   * @param {string} namespace 命名空间
   * @param {string} statType 统计类型（hit/miss）
   * @returns {string} 缓存键
   */
  cacheStats(namespace, statType) {
    return this.buildMulti(CACHE_NAMESPACES.CACHE_STATS, namespace, statType);
  }

  /**
   * Token 的哈希处理（用于黑名单键）
   * @param {string} token Token 字符串
   * @returns {string} 哈希后的键
   */
  _hashToken(token) {
    // 简单的哈希处理，避免存储原始 Token
    let hash = 0;
    for (let i = 0; i < token.length; i++) {
      const char = token.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash; // 转换为 32 位整数
    }
    return Math.abs(hash).toString(16);
  }

  /**
   * 解析缓存键获取各部分
   * @param {string} cacheKey 缓存键
   * @returns {Object} 解析结果 { prefix, namespace, version, keyParts }
   */
  parse(cacheKey) {
    const parts = cacheKey.split(':');
    if (parts.length < 4) {
      throw new Error(`无效的缓存键格式: ${cacheKey}`);
    }
    return {
      prefix: parts[0],
      namespace: parts[1],
      version: parts[2],
      keyParts: parts.slice(3),
    };
  }

  /**
   * 获取所有命名空间
   * @returns {Object} 命名空间常量
   */
  getNamespaces() {
    return { ...CACHE_NAMESPACES };
  }

  /**
   * 获取所有版本号
   * @returns {Object} 版本号映射
   */
  getVersions() {
    return { ...this.versions };
  }
}

// 创建默认实例
const cacheKeyBuilder = new CacheKeyBuilder();

// 便捷函数
const buildKey = (namespace, key, id) => cacheKeyBuilder.build(namespace, key, id);
const buildMultiKey = (namespace, ...parts) => cacheKeyBuilder.buildMulti(namespace, ...parts);
const updateVersion = (namespace, version) => cacheKeyBuilder.updateVersion(namespace, version);

module.exports = {
  CacheKeyBuilder,
  cacheKeyBuilder,
  buildKey,
  buildMultiKey,
  updateVersion,
  CACHE_NAMESPACES,
  CACHE_VERSIONS,
};

