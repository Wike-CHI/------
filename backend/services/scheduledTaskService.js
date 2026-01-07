let cron;
try {
  cron = require('node-cron');
} catch (error) {
  console.warn('⚠️ node-cron 模块未安装，定时任务功能将不可用。请运行: npm install node-cron');
  cron = null;
}
const CreditService = require('./creditService');
const AIGeneration = require('../models/AIGeneration');
const Subscription = require('../models/Subscription');
const SubscriptionPlan = require('../models/SubscriptionPlan');

/**
 * 定时任务管理服务
 */
class ScheduledTaskService {
  constructor() {
    this.tasks = new Map();
    this.isRunning = false;
  }


  /**
   * 启动检查订阅过期并冻结积分的定时任务
   * @param {String} schedule - cron表达式，默认每天凌晨1点检查一次
   */
  startCheckSubscriptionExpiryTask(schedule = '0 1 * * *') {
    if (!cron) {
      throw new Error('node-cron 模块未安装，无法启动定时任务。请运行: npm install node-cron');
    }
    
    if (this.tasks.has('checkSubscriptionExpiry')) {
      this.stopCheckSubscriptionExpiryTask();
    }

    const task = cron.schedule(schedule, async () => {
      console.log('🕐 定时任务：开始检查订阅过期并冻结积分...');
      try {
        const now = new Date();
        // 查找已过期但状态仍为 active 的订阅
        const expiredSubscriptions = await Subscription.find({
          status: 'active',
          end_date: { $lt: now }
        }).populate('plan_id');

        console.log(`📊 找到 ${expiredSubscriptions.length} 个已过期但未更新的订阅`);

        let frozenCount = 0;
        for (const subscription of expiredSubscriptions) {
          try {
            // 更新订阅状态为 expired
            subscription.status = 'expired';
            await subscription.save();

            // 检查用户是否有其他活跃订阅
            const hasActiveSubscription = await Subscription.findOne({
              user_id: subscription.user_id,
              status: 'active',
              end_date: { $gt: now },
              _id: { $ne: subscription._id }
            });

            if (!hasActiveSubscription) {
              // 没有其他活跃订阅，冻结订阅积分
              // 注意：冻结的积分不会自动清理，只能由管理员手动清理
              await CreditService.handleSubscriptionExpiry(subscription.user_id);
              frozenCount++;
              console.log(`✅ 用户 ${subscription.user_id} 的订阅积分已冻结`);
            }
          } catch (error) {
            console.error(`❌ 处理订阅 ${subscription._id} 失败:`, error.message);
          }
        }

        console.log(`✅ 定时任务完成：处理了 ${expiredSubscriptions.length} 个过期订阅，冻结了 ${frozenCount} 个用户的积分`);
      } catch (error) {
        console.error('❌ 定时任务执行失败:', error);
      }
    }, {
      scheduled: false,
      timezone: 'Asia/Shanghai'
    });

    task.start();
    this.tasks.set('checkSubscriptionExpiry', task);
    
    console.log(`✅ 定时任务已启动：检查订阅过期并冻结积分 (${schedule})`);
    return { success: true, schedule };
  }

  /**
   * 停止检查订阅过期的定时任务
   */
  stopCheckSubscriptionExpiryTask() {
    const task = this.tasks.get('checkSubscriptionExpiry');
    if (task) {
      task.stop();
      this.tasks.delete('checkSubscriptionExpiry');
      console.log('⏹️ 定时任务已停止：检查订阅过期并冻结积分');
      return { success: true };
    }
    return { success: false, message: '任务未运行' };
  }

  /**
   * 手动执行检查订阅过期任务
   */
  async executeCheckSubscriptionExpiryTask() {
    console.log('🔧 手动执行：检查订阅过期并冻结积分...');
    try {
      const now = new Date();
      const expiredSubscriptions = await Subscription.find({
        status: 'active',
        end_date: { $lt: now }
      }).populate('plan_id');

      let frozenCount = 0;
      for (const subscription of expiredSubscriptions) {
        try {
          subscription.status = 'expired';
          await subscription.save();

          const hasActiveSubscription = await Subscription.findOne({
            user_id: subscription.user_id,
            status: 'active',
            end_date: { $gt: now },
            _id: { $ne: subscription._id }
          });

          if (!hasActiveSubscription) {
            // 注意：冻结的积分不会自动清理，只能由管理员手动清理
            await CreditService.handleSubscriptionExpiry(subscription.user_id);
            frozenCount++;
          }
        } catch (error) {
          console.error(`❌ 处理订阅 ${subscription._id} 失败:`, error.message);
        }
      }

      return {
        success: true,
        expired_count: expiredSubscriptions.length,
        frozen_count: frozenCount
      };
    } catch (error) {
      console.error('❌ 手动执行失败:', error);
      throw error;
    }
  }

  /**
   * 获取任务状态
   */
  getTaskStatus() {
    const checkTask = this.tasks.get('checkSubscriptionExpiry');
    const cleanOldGenerationsTask = this.tasks.get('cleanOldGenerations');
    return {
      checkSubscriptionExpiry: {
        isRunning: !!checkTask && checkTask.running,
        taskName: 'checkSubscriptionExpiry',
        description: '检查订阅过期并冻结积分'
      },
      cleanOldGenerations: {
        isRunning: !!cleanOldGenerationsTask && cleanOldGenerationsTask.running,
        taskName: 'cleanOldGenerations',
        description: '清理7天前的生成记录和图片文件'
      }
    };
  }

  /**
   * 启动清理7天前生成记录的定时任务（包括数据库记录和图片文件）
   * @param {String} schedule - cron表达式，默认每天凌晨3点
   */
  startCleanOldGenerationsTask(schedule = '0 3 * * *') {
    if (!cron) {
      throw new Error('node-cron 模块未安装，无法启动定时任务。请运行: npm install node-cron');
    }
    
    if (this.tasks.has('cleanOldGenerations')) {
      this.stopCleanOldGenerationsTask();
    }

    const task = cron.schedule(schedule, async () => {
      const startTime = new Date();
      console.log(`🕐 [${startTime.toISOString()}] 定时任务：开始清理7天前的生成记录和图片文件...`);
      try {
        const result = await this.executeCleanOldGenerationsTask();
        const endTime = new Date();
        const duration = ((endTime - startTime) / 1000).toFixed(2);
        console.log(`✅ [${endTime.toISOString()}] 定时任务完成：清理了 ${result.deletedCount} 条记录，${result.deletedFilesCount || 0} 个图片文件，耗时 ${duration} 秒`);
      } catch (error) {
        const errorTime = new Date();
        console.error(`❌ [${errorTime.toISOString()}] 定时任务执行失败:`, error.message);
        console.error('错误详情:', error.stack);
      }
    }, {
      scheduled: false,
      timezone: 'Asia/Shanghai'
    });

    task.start();
    this.tasks.set('cleanOldGenerations', task);
    
    console.log(`✅ 定时任务已启动：清理7天前的生成记录和图片文件 (${schedule})`);
    return { success: true, schedule };
  }

  /**
   * 停止清理7天前生成记录的定时任务
   */
  stopCleanOldGenerationsTask() {
    const task = this.tasks.get('cleanOldGenerations');
    if (task) {
      task.stop();
      this.tasks.delete('cleanOldGenerations');
      console.log('⏹️ 定时任务已停止：清理7天前的生成记录和图片文件');
      return { success: true };
    }
    return { success: false, message: '任务未运行' };
  }

  /**
   * 手动执行清理7天前生成记录的任务（包括数据库记录和图片文件）
   */
  async executeCleanOldGenerationsTask() {
    console.log('🔧 开始清理7天前的生成记录和图片文件...');
    const fs = require('fs').promises;
    const path = require('path');
    
    try {
      // 计算7天前的时间（精确到毫秒）
      const thresholdDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      console.log(`📅 清理时间阈值: ${thresholdDate.toISOString()} (7天前)`);
      
      // 先统计待删除的记录数
      const recordsToDelete = await AIGeneration.find({
        created_at: { $lt: thresholdDate }
      }).select('_id output_data created_at');
      
      const countToDelete = recordsToDelete.length;
      
      if (countToDelete === 0) {
        console.log('ℹ️  没有需要清理的记录（所有记录都在7天内）');
        return {
          success: true,
          deletedCount: 0,
          deletedFilesCount: 0,
          thresholdDate: thresholdDate.toISOString(),
          message: '没有需要清理的记录'
        };
      }
      
      console.log(`📊 找到 ${countToDelete} 条待清理记录（创建时间早于 ${thresholdDate.toISOString()}）`);
      
      // 1. 先删除图片文件
      let deletedFilesCount = 0;
      // 使用环境变量 GENERATED_DIR 配置路径（最灵活），如果没有设置则根据 NODE_ENV 自动判断
      const generatedDir = process.env.GENERATED_DIR || 
        (process.env.NODE_ENV === 'production' 
          ? '/www/wwwroot/naodong-backend/generated'
          : path.join(__dirname, '..', 'generated'));
      
      console.log(`📁 图片存储目录: ${generatedDir}`);
      
      for (const record of recordsToDelete) {
        try {
          const images = record.output_data?.images || [];
          for (const image of images) {
            // 处理不同的图片路径格式
            let filePath = null;
            
            if (image.file_path) {
              // 如果是绝对路径，直接使用
              if (path.isAbsolute(image.file_path)) {
                filePath = image.file_path;
              } else {
                // 如果是相对路径，需要构建完整路径
                filePath = path.join(generatedDir, image.file_path.replace(/^\/generated\//, ''));
              }
            } else if (image.file_name) {
              // 如果只有文件名，从generated目录查找
              filePath = path.join(generatedDir, image.file_name);
            } else if (image.public_url && image.public_url.startsWith('/generated/')) {
              // 如果只有public_url，提取相对路径（包含日期目录，如：20251128/xxx.png）
              const relativePath = image.public_url.replace(/^\/generated\//, '');
              filePath = path.join(generatedDir, relativePath);
            }
            
            if (filePath) {
              try {
                await fs.access(filePath);
                await fs.unlink(filePath);
                deletedFilesCount++;
                console.log(`✅ 已删除图片文件: ${filePath}`);
              } catch (unlinkError) {
                if (unlinkError.code !== 'ENOENT') {
                  console.warn(`⚠️ 删除图片文件失败: ${filePath} - ${unlinkError.message}`);
                }
                // 文件不存在，忽略错误
              }
            }
          }
        } catch (error) {
          console.warn(`⚠️ 处理记录 ${record._id} 的图片时出错:`, error.message);
        }
      }
      
      console.log(`✅ 已删除 ${deletedFilesCount} 个图片文件`);
      
      // 2. 删除数据库记录
      const result = await AIGeneration.deleteMany({
        created_at: { $lt: thresholdDate }
      });
      
      console.log(`✅ 清理完成：成功删除 ${result.deletedCount} 条数据库记录`);
      
      // 验证清理结果
      const remainingCount = await AIGeneration.countDocuments({
        created_at: { $lt: thresholdDate }
      });
      
      if (remainingCount > 0) {
        console.warn(`⚠️  警告：仍有 ${remainingCount} 条记录未被清理（可能存在数据问题）`);
      }
      
      return {
        success: true,
        deletedCount: result.deletedCount,
        deletedFilesCount: deletedFilesCount,
        expectedCount: countToDelete,
        remainingCount: remainingCount,
        thresholdDate: thresholdDate.toISOString()
      };
    } catch (error) {
      console.error('❌ 清理失败:', error);
      throw error;
    }
  }

  /**
   * 停止所有任务
   */
  stopAllTasks() {
    this.tasks.forEach((task, name) => {
      task.stop();
      console.log(`⏹️ 已停止任务: ${name}`);
    });
    this.tasks.clear();
    this.isRunning = false;
    return { success: true };
  }
}

module.exports = new ScheduledTaskService();

