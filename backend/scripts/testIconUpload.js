/**
 * 测试图标上传和替换功能
 * 用于验证 Logo 和 Favicon 上传后是否能正确替换
 * 
 * 使用方法：
 * node scripts/testIconUpload.js
 */

const mongoose = require('mongoose');
const SystemConfig = require('../models/SystemConfig');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
async function testIconUpload() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongAI';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功');

    // 获取当前配置
    const config = await SystemConfig.getConfig();
    console.log('\n📋 当前系统配置:');
    console.log('  - siteName:', config.siteName || '(未设置)');
    // 检查字段是否存在（MongoDB 可能没有显式设置字段）
    const hasSiteLogoUrl = config.siteLogoUrl !== undefined;
    const hasFaviconUrl = config.faviconUrl !== undefined;
    console.log('  - siteLogoUrl:', hasSiteLogoUrl ? (config.siteLogoUrl || '(空)') : '(字段不存在)');
    console.log('  - faviconUrl:', hasFaviconUrl ? (config.faviconUrl || '(空)') : '(字段不存在)');

    // 测试更新配置
    if (process.argv[2] === 'test') {
      console.log('\n🧪 测试更新配置...');
      const testLogoUrl = '/uploads/images/test-logo.png';
      const testFaviconUrl = '/uploads/images/test-favicon.png';
      
      await SystemConfig.updateConfig({
        siteLogoUrl: testLogoUrl,
        faviconUrl: testFaviconUrl
      });
      
      console.log('✅ 测试配置已更新');
      console.log('  - siteLogoUrl:', testLogoUrl);
      console.log('  - faviconUrl:', testFaviconUrl);
    }

    // 验证配置（在初始化之前检查）
    // 如果之前有测试更新，需要重新获取配置
    let currentConfig = config;
    if (process.argv[2] === 'test') {
      currentConfig = await SystemConfig.getConfig();
    }
    
    console.log('\n✅ 配置验证:');
    // 检查字段是否存在（MongoDB 文档可能没有显式设置字段）
    const hasSiteLogoUrlCheck = currentConfig.siteLogoUrl !== undefined;
    const hasFaviconUrlCheck = currentConfig.faviconUrl !== undefined;
    console.log('  - siteLogoUrl 字段存在:', hasSiteLogoUrlCheck);
    console.log('  - faviconUrl 字段存在:', hasFaviconUrlCheck);
    console.log('  - siteLogoUrl 值:', hasSiteLogoUrlCheck ? (currentConfig.siteLogoUrl || '(空)') : '(字段不存在)');
    console.log('  - faviconUrl 值:', hasFaviconUrlCheck ? (currentConfig.faviconUrl || '(空)') : '(字段不存在)');

    // 如果字段不存在，初始化它们（确保 Schema 默认值生效）
    if (!hasSiteLogoUrlCheck || !hasFaviconUrlCheck) {
      console.log('\n🔧 初始化缺失的字段...');
      const initData = {};
      if (!hasSiteLogoUrlCheck) {
        initData.siteLogoUrl = '';
        console.log('  - 初始化 siteLogoUrl 为空字符串');
      }
      if (!hasFaviconUrlCheck) {
        initData.faviconUrl = '';
        console.log('  - 初始化 faviconUrl 为空字符串');
      }
      
      await SystemConfig.updateConfig(initData);
      console.log('✅ 字段初始化完成');
      
      // 重新获取配置验证
      const finalConfig = await SystemConfig.getConfig();
      console.log('\n📋 更新后的配置:');
      console.log('  - siteLogoUrl:', finalConfig.siteLogoUrl !== undefined ? (finalConfig.siteLogoUrl || '(空)') : '(字段不存在)');
      console.log('  - faviconUrl:', finalConfig.faviconUrl !== undefined ? (finalConfig.faviconUrl || '(空)') : '(字段不存在)');
    }

    console.log('\n✅ 测试完成！');
    console.log('\n📝 使用说明:');
    console.log('  1. 在管理后台上传 Logo PNG 图片');
    console.log('  2. 在管理后台上传 Favicon PNG 图片');
    console.log('  3. 前端会自动从 /api/system/site-config 获取配置');
    console.log('  4. Logo 组件会显示上传的 PNG 图片');
    console.log('  5. Favicon 会自动更新到浏览器标签页');

  } catch (error) {
    console.error('❌ 测试失败:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ 数据库连接已关闭');
  }
}

// 运行测试
testIconUpload();

