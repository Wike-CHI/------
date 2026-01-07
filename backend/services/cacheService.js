const CacheManager = require('../utils/cacheManager');

class CacheService {
  /**
   * 工具统计缓存
   */
  static async getToolStats(days = 30, fetchFn) {
    const cacheKey = CacheManager.generateKey('cache', 'tool', 'stats', days);
    const ttl = 0; // 禁用缓存
    
    return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
  }

  static async invalidateToolStats() {
    try {
      await CacheManager.delPattern('cache:tool:stats:*');
    } catch (error) {
      console.warn('[Cache] 删除工具统计缓存失败:', error.message);
    }
  }

  /**
   * 用户统计缓存
   */
  static async getUserStats(days = 30, fetchFn) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'stats', days);
    const ttl = 0; // 禁用缓存
    
    return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
  }

  static async invalidateUserStats() {
    try {
      await CacheManager.delPattern('cache:user:stats:*');
    } catch (error) {
      console.warn('[Cache] 删除用户统计缓存失败:', error.message);
    }
  }

  /**
   * 订阅统计缓存
   */
  static async getSubscriptionStats(days = 30, fetchFn) {
    const cacheKey = CacheManager.generateKey('cache', 'subscription', 'stats', days);
    const ttl = 0; // 禁用缓存
    
    return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
  }

  static async invalidateSubscriptionStats() {
    try {
      await CacheManager.delPattern('cache:subscription:stats:*');
    } catch (error) {
      console.warn('[Cache] 删除订阅统计缓存失败:', error.message);
    }
  }

  /**
   * AI工具列表缓存（后端5分钟）
   */
  static async getToolsList(query = {}, fetchFn, forceRefresh = false) {
    // 从query中提取nav_section，用于生成缓存key
    const navSection = query.nav_section || '';
    
    // 强制刷新时，先尝试删除缓存（失败不影响后续流程）
    if (forceRefresh) {
      try {
        // 删除特定nav_section的缓存
        const cacheKey = CacheManager.generateKey('cache', 'public', 'tools', 'list', navSection || 'all');
        await CacheManager.del(cacheKey);
        // 同时删除所有工具列表缓存（兼容旧缓存）
        await this.invalidateToolsList();
      } catch (error) {
        console.warn('[Cache] 删除工具列表缓存失败，继续获取数据:', error.message);
      }
    }
    
    // 使用nav_section作为缓存key的一部分，确保不同分类的工具列表分别缓存
    const cacheKey = CacheManager.generateKey('cache', 'public', 'tools', 'list', navSection || 'all');
    const ttl = 300; // 5分钟
    
    try {
      return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
    } catch (error) {
      // 如果缓存操作失败，直接执行获取函数（优雅降级）
      console.warn('[Cache] 缓存操作失败，直接获取数据:', error.message);
      return await fetchFn();
    }
  }

  static async invalidateToolsList() {
    try {
      // 删除旧的缓存key（兼容旧版本）
      await CacheManager.del('cache:public:tools:list');
      // 删除所有nav_section相关的缓存（使用模式匹配）
      await CacheManager.delPattern('cache:public:tools:list:*');
    } catch (error) {
      console.warn('[Cache] 删除工具列表缓存失败:', error.message);
    }
  }

  /**
   * 工具详情缓存（后端5分钟，按工具ID分键）
   */
  static async getToolDetail(toolId, fetchFn, forceRefresh = false) {
    // 强制刷新时，先尝试删除缓存（失败不影响后续流程）
    if (forceRefresh) {
      try {
        await this.invalidateToolDetail(toolId);
      } catch (error) {
        console.warn('[Cache] 删除工具详情缓存失败，继续获取数据:', error.message);
      }
    }
    
    const cacheKey = CacheManager.generateKey('cache', 'public', 'tools', 'detail', toolId);
    const ttl = 300; // 5分钟
    
    try {
      return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
    } catch (error) {
      // 如果缓存操作失败，直接执行获取函数（优雅降级）
      console.warn('[Cache] 缓存操作失败，直接获取数据:', error.message);
      return await fetchFn();
    }
  }

  static async invalidateToolDetail(toolId) {
    try {
      const cacheKey = CacheManager.generateKey('cache', 'public', 'tools', 'detail', toolId);
      await CacheManager.del(cacheKey);
      // 删除工具列表缓存（失败不影响）
      try {
        await this.invalidateToolsList();
      } catch (error) {
        console.warn('[Cache] 删除工具列表缓存失败:', error.message);
      }
    } catch (error) {
      console.warn('[Cache] 删除工具详情缓存失败:', error.message);
    }
  }

  /**
   * 刷新工具列表缓存（主动刷新，而非仅删除）
   * @param fetchFn 获取数据的函数
   * @param navSection 导航分类（可选），如果提供则只刷新该分类的缓存
   */
  static async refreshToolsList(fetchFn, navSection = null) {
    try {
      // 先删除旧缓存
      await this.invalidateToolsList();
      
      // 如果指定了navSection，只刷新该分类的缓存
      if (navSection) {
        const cacheKey = CacheManager.generateKey('cache', 'public', 'tools', 'list', navSection);
        const ttl = 300; // 5分钟
        const data = await fetchFn();
        if (data !== null && data !== undefined) {
          await CacheManager.set(cacheKey, data, ttl);
        }
        return data;
      } else {
        // 如果没有指定navSection，刷新所有分类的缓存
        // 获取所有可能的nav_section值
        const navSections = ['product', 'material', 'video', 'ecommerce', 'all'];
        const data = await fetchFn();
        
        // 为每个分类设置缓存（使用相同的数据，因为fetchFn可能返回所有数据）
        for (const section of navSections) {
          const cacheKey = CacheManager.generateKey('cache', 'public', 'tools', 'list', section);
          const ttl = 300; // 5分钟
          if (data !== null && data !== undefined) {
            await CacheManager.set(cacheKey, data, ttl);
          }
        }
        
        return data;
      }
    } catch (error) {
      console.warn('[Cache] 刷新工具列表缓存失败，直接获取数据:', error.message);
      return await fetchFn();
    }
  }

  /**
   * 平台/模型配置缓存（后端10分钟）
   */
  static async getPlatformConfig(fetchFn, forceRefresh = false) {
    // 强制刷新时，先尝试删除缓存（失败不影响后续流程）
    if (forceRefresh) {
      try {
        await this.invalidatePlatformConfig();
      } catch (error) {
        console.warn('[Cache] 删除平台配置缓存失败，继续获取数据:', error.message);
      }
    }
    
    const cacheKey = CacheManager.generateKey('cache', 'public', 'platform', 'config');
    const ttl = 600; // 10分钟
    
    try {
      return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
    } catch (error) {
      // 如果缓存操作失败，直接执行获取函数（优雅降级）
      console.warn('[Cache] 缓存操作失败，直接获取数据:', error.message);
      return await fetchFn();
    }
  }

  static async invalidatePlatformConfig() {
    try {
      await CacheManager.del('cache:public:platform:config');
    } catch (error) {
      console.warn('[Cache] 删除平台配置缓存失败:', error.message);
    }
  }

  /**
   * AI模型列表缓存（后端10分钟）
   */
  static async getModelConfig(fetchFn, forceRefresh = false) {
    // 强制刷新时，先尝试删除缓存（失败不影响后续流程）
    if (forceRefresh) {
      try {
        await this.invalidateModelConfig();
      } catch (error) {
        // 删除缓存失败不影响数据获取（优雅降级）
        console.warn('[Cache] 删除模型配置缓存失败，继续获取数据:', error.message);
      }
    }
    
    const cacheKey = CacheManager.generateKey('cache', 'public', 'models', 'config');
    const ttl = 600; // 10分钟
    
    try {
      return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
    } catch (error) {
      // 如果缓存操作失败，直接执行获取函数（优雅降级）
      console.warn('[Cache] 缓存操作失败，直接获取数据:', error.message);
      return await fetchFn();
    }
  }

  static async invalidateModelConfig() {
    try {
      await CacheManager.del('cache:public:models:config');
    } catch (error) {
      // 删除失败不影响系统运行
      console.warn('[Cache] 删除模型配置缓存失败:', error.message);
      // 不抛出异常，让调用方继续执行
    }
  }

  /**
   * 订阅套餐列表缓存
   */
  static async getSubscriptionPlans(activeOnly = false, fetchFn) {
    const cacheKey = CacheManager.generateKey('cache', 'subscription', 'plans', activeOnly ? 'active' : 'all');
    const ttl = 0; // 禁用缓存
    
    return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
  }

  static async invalidateSubscriptionPlans() {
    try {
      await CacheManager.delPattern('cache:subscription:plans:*');
    } catch (error) {
      console.warn('[Cache] 删除订阅套餐缓存失败:', error.message);
    }
  }

  /**
   * 用户信息缓存
   */
  static async getUserInfo(userId, fetchFn) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'info', userId);
    const ttl = 0; // 禁用缓存
    
    return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
  }

  static async invalidateUserInfo(userId) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'info', userId);
    await CacheManager.del(cacheKey);
  }

  /**
   * 用户积分缓存（禁用缓存，实时数据）
   */
  static async getUserCredits(userId, fetchFn) {
    // 用户配额禁用缓存，直接返回数据
    return await fetchFn();
  }

  static async updateUserCredits(userId, credits) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'credits', userId);
    await CacheManager.set(cacheKey, credits, 0);
  }

  static async invalidateUserCredits(userId) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'credits', userId);
    await CacheManager.del(cacheKey);
  }

  /**
   * 实时计数器 - 生成任务数
   */
  static async incrementGenerationCount(toolId = null) {
    const today = new Date().toISOString().split('T')[0];
    
    // 总计数
    await CacheManager.incr(CacheManager.generateKey('counter', 'generations', today));
    
    // 工具计数
    if (toolId) {
      await CacheManager.incr(CacheManager.generateKey('counter', 'tool', toolId, today));
    }
  }

  /**
   * 实时计数器 - 积分消耗
   */
  static async incrementCreditsConsumed(amount) {
    const today = new Date().toISOString().split('T')[0];
    await CacheManager.incrBy(CacheManager.generateKey('counter', 'credits', 'consumed', today), amount);
  }

  /**
   * 获取今日统计
   */
  static async getTodayStats() {
    const today = new Date().toISOString().split('T')[0];
    
    const generations = await CacheManager.getCounter(CacheManager.generateKey('counter', 'generations', today));
    const creditsConsumed = await CacheManager.getCounter(CacheManager.generateKey('counter', 'credits', 'consumed', today));
    
    return {
      generations,
      creditsConsumed,
      date: today
    };
  }

  /**
   * 排行榜 - 增加用户生成数
   */
  static async incrementLeaderboardGenerations(userId) {
    await CacheManager.zIncrBy('leaderboard:generations', 1, userId);
  }

  /**
   * 排行榜 - 增加用户积分消耗
   */
  static async incrementLeaderboardCredits(userId, amount) {
    await CacheManager.zIncrBy('leaderboard:credits:consumed', amount, userId);
  }

  /**
   * 获取生成次数排行榜
   */
  static async getGenerationLeaderboard(limit = 10) {
    return await CacheManager.zRevRange('leaderboard:generations', 0, limit - 1, true);
  }

  /**
   * 获取积分消耗排行榜
   */
  static async getCreditsLeaderboard(limit = 10) {
    return await CacheManager.zRevRange('leaderboard:credits:consumed', 0, limit - 1, true);
  }

  /**
   * 用户生成历史缓存（7天）
   */
  static async getUserGenerationHistory(userId, query = {}, fetchFn) {
    const queryKey = JSON.stringify(query);
    const queryHash = require('crypto').createHash('md5').update(queryKey).digest('hex').substring(0, 8);
    const cacheKey = CacheManager.generateKey('cache', 'user', 'generations', userId, queryHash);
    const ttl = 0; // 禁用缓存
    
    return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
  }

  static async invalidateUserGenerationHistory(userId) {
    await CacheManager.delPattern(`cache:user:generations:${userId}:*`);
  }

  /**
   * 用户任务列表缓存（7天）
   */
  static async getUserTaskList(userId, fetchFn) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'tasks', userId);
    const ttl = 0; // 禁用缓存
    
    return await CacheManager.getOrSet(cacheKey, fetchFn, ttl);
  }

  static async invalidateUserTaskList(userId) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'tasks', userId);
    await CacheManager.del(cacheKey);
  }

  /**
   * 更新用户任务列表缓存（新增任务时）
   */
  static async updateUserTaskList(userId, newTask) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'tasks', userId);
    try {
      const existing = await CacheManager.get(cacheKey);
      if (existing) {
        const tasks = Array.isArray(existing) ? existing : [];
        // 将新任务添加到开头
        tasks.unshift(newTask);
        // 只保留最近200个任务
        const limitedTasks = tasks.slice(0, 200);
        await CacheManager.set(cacheKey, limitedTasks, 0);
      } else {
        // 如果缓存不存在，创建新缓存
        await CacheManager.set(cacheKey, [newTask], 0);
      }
    } catch (error) {
      console.error('更新任务列表缓存失败:', error);
    }
  }

  /**
   * 更新用户任务状态缓存（任务状态变更时）
   * @param {string} userId 用户ID
   * @param {string} taskId 任务ID
   * @param {object} updatedFields 更新的字段（如status, credits_used等）
   */
  static async updateUserTaskStatus(userId, taskId, updatedFields) {
    const cacheKey = CacheManager.generateKey('cache', 'user', 'tasks', userId);
    try {
      const existing = await CacheManager.get(cacheKey);
      if (existing && Array.isArray(existing)) {
        // 查找并更新对应任务
        const taskIndex = existing.findIndex(task => 
          task.id === taskId || task._id === taskId || task.task_id === taskId
        );
        if (taskIndex !== -1) {
          existing[taskIndex] = { ...existing[taskIndex], ...updatedFields };
          await CacheManager.set(cacheKey, existing, 0);
        }
      }
    } catch (error) {
      console.error('更新任务状态缓存失败:', error);
    }
  }

  /**
   * 手动刷新平台配置缓存
   */
  static async refreshPlatformConfig(fetchFn) {
    try {
      await this.invalidatePlatformConfig();
      const cacheKey = CacheManager.generateKey('cache', 'public', 'platform', 'config');
      const ttl = 600; // 10分钟
      const data = await fetchFn();
      if (data !== null && data !== undefined) {
        await CacheManager.set(cacheKey, data, ttl);
      }
      return data;
    } catch (error) {
      console.warn('[Cache] 刷新平台配置缓存失败，直接获取数据:', error.message);
      return await fetchFn();
    }
  }

  /**
   * 手动刷新模型配置缓存
   */
  static async refreshModelConfig(fetchFn) {
    try {
      await this.invalidateModelConfig();
      const cacheKey = CacheManager.generateKey('cache', 'public', 'models', 'config');
      const ttl = 600; // 10分钟
      const data = await fetchFn();
      if (data !== null && data !== undefined) {
        await CacheManager.set(cacheKey, data, ttl);
      }
      return data;
    } catch (error) {
      console.warn('[Cache] 刷新模型配置缓存失败，直接获取数据:', error.message);
      return await fetchFn();
    }
  }

  /**
   * 缓存图片数据（base64格式）
   * 生成后7天自动过期，避免Redis存储膨胀
   */
  static async cacheImage(taskId, imageData, ttl = 604800) {
    const cacheKey = CacheManager.generateKey('cache', 'image', taskId);
    try {
      // 默认7天过期（604800秒）
      await CacheManager.set(cacheKey, imageData, ttl);
      return cacheKey;
    } catch (error) {
      console.error('缓存图片失败:', error);
      throw error;
    }
  }

  /**
   * 获取缓存的图片数据
   */
  static async getCachedImage(taskId) {
    const cacheKey = CacheManager.generateKey('cache', 'image', taskId);
    try {
      return await CacheManager.get(cacheKey);
    } catch (error) {
      console.error('获取缓存图片失败:', error);
      return null;
    }
  }
}

module.exports = CacheService;

