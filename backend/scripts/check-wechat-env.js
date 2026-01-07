/**
 * 检查所有 .env 文件中的微信配置
 * 确认实际加载的是哪个文件
 */

const fs = require('fs');
const path = require('path');

// 微信相关环境变量
const WECHAT_VARS = [
  'WECHAT_REDIRECT_URI',
  'WECHAT_MP_APP_ID',
  'WECHAT_MP_APP_SECRET',
  'WECHAT_MP_TOKEN',
  'WECHAT_MP_ENCODING_AES_KEY'
];

// 查找所有 .env 文件
function findAllEnvFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  
  files.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    
    if (stat.isDirectory() && !file.startsWith('.') && file !== 'node_modules') {
      findAllEnvFiles(filePath, fileList);
    } else if (file.startsWith('.env')) {
      fileList.push(filePath);
    }
  });
  
  return fileList;
}

// 读取 .env 文件内容
function parseEnvFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const vars = {};
    
    content.split('\n').forEach(line => {
      line = line.trim();
      if (line && !line.startsWith('#')) {
        const match = line.match(/^([^=]+)=(.*)$/);
        if (match) {
          const key = match[1].trim();
          const value = match[2].trim().replace(/^["']|["']$/g, '');
          vars[key] = value;
        }
      }
    });
    
    return vars;
  } catch (error) {
    return null;
  }
}

// 主函数
function main() {
  console.log('🔍 检查所有 .env 文件中的微信配置...\n');
  console.log('='.repeat(80));
  
  const projectRoot = path.resolve(__dirname, '..');
  const envFiles = findAllEnvFiles(projectRoot);
  
  if (envFiles.length === 0) {
    console.log('❌ 未找到任何 .env 文件');
    return;
  }
  
  console.log(`\n找到 ${envFiles.length} 个 .env 文件\n`);
  
  const results = [];
  
  envFiles.forEach(filePath => {
    const relativePath = path.relative(projectRoot, filePath);
    const stat = fs.statSync(filePath);
    
    console.log(`\n📄 文件: ${relativePath}`);
    console.log(`   完整路径: ${filePath}`);
    console.log(`   修改时间: ${stat.mtime.toLocaleString()}`);
    console.log(`   ${'-'.repeat(76)}`);
    
    const vars = parseEnvFile(filePath);
    if (!vars) {
      console.log('   ❌ 无法读取文件');
      return;
    }
    
    let hasWechatConfig = false;
    const wechatVars = {};
    
    WECHAT_VARS.forEach(key => {
      if (vars[key]) {
        hasWechatConfig = true;
        const value = vars[key];
        // 对于密钥类变量，只显示部分内容
        const displayValue = key.includes('SECRET') || key.includes('TOKEN') || key.includes('KEY')
          ? `${value.substring(0, 10)}...${value.substring(value.length - 5)} (长度: ${value.length})`
          : value;
        wechatVars[key] = displayValue;
        console.log(`   ✅ ${key}: ${displayValue}`);
      }
    });
    
    if (!hasWechatConfig) {
      console.log('   ❌ 未找到微信相关配置');
    }
    
    results.push({
      path: relativePath,
      fullPath: filePath,
      wechatVars: wechatVars,
      allVars: vars
    });
  });
  
  // 检查代码中如何加载
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n🔍 检查代码中的加载逻辑...\n');
  
  // 检查 wechatMpLoginController.js
  const controllerPath = path.join(projectRoot, 'controllers', 'wechatMpLoginController.js');
  if (fs.existsSync(controllerPath)) {
    const content = fs.readFileSync(controllerPath, 'utf8');
    console.log('📄 wechatMpLoginController.js 读取逻辑：');
    const match = content.match(/APP_ID:\s*process\.env\.([^\s|]+)/);
    if (match) {
      console.log(`   ✅ 优先读取: ${match[1]}`);
    }
    const match2 = content.match(/\|\|\s*process\.env\.([^\s)]+)/);
    if (match2) {
      console.log(`   ✅ 备用读取: ${match2[1]}`);
    }
  }
  
  // 检查 routes/wechat.js
  const routePath = path.join(projectRoot, 'routes', 'wechat.js');
  if (fs.existsSync(routePath)) {
    const content = fs.readFileSync(routePath, 'utf8');
    console.log('\n📄 routes/wechat.js 读取逻辑：');
    const lines = content.split('\n').filter(line => line.includes('WECHAT'));
    lines.forEach(line => {
      if (line.trim() && !line.trim().startsWith('//')) {
        console.log(`   ${line.trim()}`);
      }
    });
  }
  
  // 检查 server.js 如何加载 .env
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n🔍 检查 server.js 的加载方式...\n');
  
  const serverPath = path.join(projectRoot, 'server.js');
  if (fs.existsSync(serverPath)) {
    const content = fs.readFileSync(serverPath, 'utf8');
    const firstLine = content.split('\n')[0];
    console.log(`第一行: ${firstLine}`);
    
    if (firstLine.includes('dotenv')) {
      if (firstLine.includes('path')) {
        console.log('⚠️  指定了路径，需要检查具体路径');
      } else {
        console.log('✅ 使用默认配置，会加载: naodong-backend/.env');
      }
    }
  }
  
  // 对比不同文件中的微信配置
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n📊 对比不同文件中的微信配置值...\n');
  
  const mainEnv = results.find(r => r.path === '.env');
  if (mainEnv) {
    console.log('✅ 主配置文件 (.env) 的微信配置：');
    Object.keys(mainEnv.wechatVars).forEach(key => {
      console.log(`   ${key}: ${mainEnv.wechatVars[key]}`);
    });
    
    // 检查其他文件是否有不同的值
    const otherFiles = results.filter(r => r.path !== '.env' && Object.keys(r.wechatVars).length > 0);
    if (otherFiles.length > 0) {
      console.log('\n⚠️  其他文件中的微信配置（可能造成混淆）：');
      otherFiles.forEach(r => {
        console.log(`\n   📄 ${r.path}:`);
        Object.keys(r.wechatVars).forEach(key => {
          const mainValue = mainEnv.wechatVars[key];
          const otherValue = r.wechatVars[key];
          if (mainValue !== otherValue) {
            console.log(`      ⚠️  ${key}: 值不同！`);
            console.log(`         主文件: ${mainValue}`);
            console.log(`         此文件: ${otherValue}`);
          } else {
            console.log(`      ✅ ${key}: 值相同`);
          }
        });
      });
    }
  }
  
  // 总结和建议
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n📋 总结和建议：\n');
  
  if (mainEnv && Object.keys(mainEnv.wechatVars).length > 0) {
    console.log('✅ 主配置文件 (.env) 包含微信配置');
    console.log('\n实际加载的配置（从 .env 文件）：');
    console.log(`   WECHAT_MP_APP_ID: ${mainEnv.allVars['WECHAT_MP_APP_ID'] || '未配置'}`);
    console.log(`   WECHAT_MP_APP_SECRET: ${mainEnv.allVars['WECHAT_MP_APP_SECRET'] ? '已配置' : '未配置'}`);
    console.log(`   WECHAT_REDIRECT_URI: ${mainEnv.allVars['WECHAT_REDIRECT_URI'] || '未配置'}`);
  } else {
    console.log('❌ 主配置文件 (.env) 缺少微信配置');
  }
  
  const otherWechatFiles = results.filter(r => r.path !== '.env' && Object.keys(r.wechatVars).length > 0);
  if (otherWechatFiles.length > 0) {
    console.log(`\n⚠️  发现其他文件也包含微信配置（${otherWechatFiles.length}个）`);
    console.log('   建议：删除这些文件，避免混淆');
    otherWechatFiles.forEach(r => {
      console.log(`   - ${r.path}`);
    });
  }
  
  console.log('\n');
}

main();

