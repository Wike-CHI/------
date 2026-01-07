/**
 * 检查数据库中LOGO配置是否正确保存
 * 用于验证数据库保存是否正常
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const SystemConfig = require('../models/SystemConfig');

async function checkLogoInDB() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功\n');

    // 获取系统配置
    const config = await SystemConfig.getConfig();
    
    console.log('📋 数据库中的系统配置：');
    console.log('='.repeat(60));
    console.log(`siteName: ${config.siteName || '(空)'}`);
    console.log(`siteLogoUrl: ${config.siteLogoUrl || '(空)'}`);
    console.log(`faviconUrl: ${config.faviconUrl || '(空)'}`);
    console.log(`siteNameImageUrl: ${config.siteNameImageUrl || '(空)'}`);
    console.log(`updated_at: ${config.updated_at || '(空)'}`);
    console.log('='.repeat(60));
    
    if (config.siteLogoUrl) {
      console.log('\n✅ 数据库中有LOGO配置');
      console.log(`   URL: ${config.siteLogoUrl}`);
      console.log(`   最后更新时间: ${config.updated_at}`);
    } else {
      console.log('\n⚠️  数据库中LOGO配置为空');
    }
    
    // 检查缓存
    console.log('\n🔍 检查缓存...');
    const CacheService = require('../services/cacheService');
    const CacheManager = require('../utils/cacheManager');
    
    const cacheKey = 'cache:public:platform:config';
    const cached = await CacheManager.get(cacheKey);
    
    if (cached) {
      console.log('⚠️  发现缓存数据：');
      console.log(`   缓存的 siteLogoUrl: ${cached.siteLogoUrl || '(空)'}`);
      console.log('\n💡 如果缓存的LOGO与数据库不一致，说明是缓存问题');
      console.log('   解决方案：更新配置时会自动清除缓存');
    } else {
      console.log('✅ 缓存中没有数据（或已过期）');
    }
    
    // 对比
    if (cached && cached.siteLogoUrl !== config.siteLogoUrl) {
      console.log('\n❌ 发现问题：缓存与数据库不一致！');
      console.log(`   数据库: ${config.siteLogoUrl || '(空)'}`);
      console.log(`   缓存: ${cached.siteLogoUrl || '(空)'}`);
      console.log('\n✅ 这证实了是缓存问题，不是数据库问题');
      console.log('   数据库保存正常，但前端读取时使用了旧的缓存数据');
    } else if (cached && cached.siteLogoUrl === config.siteLogoUrl) {
      console.log('\n✅ 缓存与数据库一致');
    }
    
    await mongoose.disconnect();
    console.log('\n✅ 检查完成');
    
  } catch (error) {
    console.error('❌ 检查失败:', error);
    process.exit(1);
  }
}

checkLogoInDB();

