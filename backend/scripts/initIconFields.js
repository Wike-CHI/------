/**
 * 初始化图标字段脚本
 * 为现有的 SystemConfig 记录添加 siteLogoUrl 和 faviconUrl 字段
 * 
 * 使用方法：
 * node scripts/initIconFields.js
 */

const mongoose = require('mongoose');
const SystemConfig = require('../models/SystemConfig');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
async function initIconFields() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功');

    // 获取当前配置
    const config = await SystemConfig.getConfig();
    console.log('\n📋 当前系统配置:');
    console.log('  - siteName:', config.siteName || '(未设置)');
    console.log('  - siteLogoUrl:', config.siteLogoUrl !== undefined ? (config.siteLogoUrl || '(空)') : '(字段不存在)');
    console.log('  - faviconUrl:', config.faviconUrl !== undefined ? (config.faviconUrl || '(空)') : '(字段不存在)');

    // 检查是否需要初始化
    const needsInit = config.siteLogoUrl === undefined || config.faviconUrl === undefined;
    
    if (needsInit) {
      console.log('\n🔧 初始化图标字段...');
      
      const updates = {};
      if (config.siteLogoUrl === undefined) {
        updates.siteLogoUrl = '';
        console.log('  - 添加 siteLogoUrl 字段（默认值：空字符串）');
      }
      if (config.faviconUrl === undefined) {
        updates.faviconUrl = '';
        console.log('  - 添加 faviconUrl 字段（默认值：空字符串）');
      }
      
      // 更新配置
      await SystemConfig.updateConfig(updates);
      console.log('✅ 字段初始化完成');
      
      // 验证更新结果
      const updatedConfig = await SystemConfig.getConfig();
      console.log('\n✅ 更新后的配置:');
      console.log('  - siteLogoUrl:', updatedConfig.siteLogoUrl !== undefined ? (updatedConfig.siteLogoUrl || '(空)') : '(字段不存在)');
      console.log('  - faviconUrl:', updatedConfig.faviconUrl !== undefined ? (updatedConfig.faviconUrl || '(空)') : '(字段不存在)');
    } else {
      console.log('\n✅ 所有图标字段已存在，无需初始化');
    }

    console.log('\n✅ 初始化完成！');
    console.log('\n📝 下一步:');
    console.log('  1. 在管理后台 -> 系统设置 -> 网站基础配置');
    console.log('  2. 上传 Logo PNG 图片');
    console.log('  3. 上传 Favicon PNG 图片');
    console.log('  4. 保存配置');
    console.log('  5. 刷新前端页面查看效果');

  } catch (error) {
    console.error('❌ 初始化失败:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ 数据库连接已关闭');
  }
}

// 运行初始化
initIconFields();

