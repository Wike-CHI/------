/**
 * 检查所有 .env 文件，确认关键环境变量的值
 * 用于排查密码问题
 */

const fs = require('fs');
const path = require('path');

// 关键环境变量列表
const KEY_VARS = [
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'ENCRYPTION_KEY',
  'MONGODB_URI',
  'WECHAT_MP_APP_ID',
  'WECHAT_MP_APP_SECRET'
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
  console.log('🔍 检查所有 .env 文件...\n');
  console.log('='.repeat(80));
  
  const projectRoot = path.resolve(__dirname, '..');
  const envFiles = findAllEnvFiles(projectRoot);
  
  if (envFiles.length === 0) {
    console.log('❌ 未找到任何 .env 文件');
    return;
  }
  
  console.log(`\n找到 ${envFiles.length} 个 .env 文件：\n`);
  
  const results = [];
  
  envFiles.forEach(filePath => {
    const relativePath = path.relative(projectRoot, filePath);
    const stat = fs.statSync(filePath);
    
    console.log(`\n📄 文件: ${relativePath}`);
    console.log(`   完整路径: ${filePath}`);
    console.log(`   大小: ${stat.size} bytes`);
    console.log(`   修改时间: ${stat.mtime.toLocaleString()}`);
    console.log(`   ${'-'.repeat(76)}`);
    
    const vars = parseEnvFile(filePath);
    if (!vars) {
      console.log('   ❌ 无法读取文件');
      return;
    }
    
    const keyVars = {};
    KEY_VARS.forEach(key => {
      if (vars[key]) {
        const value = vars[key];
        const displayValue = key.includes('SECRET') || key.includes('KEY') || key.includes('PASSWORD')
          ? `${value.substring(0, 10)}...${value.substring(value.length - 5)} (长度: ${value.length})`
          : value;
        keyVars[key] = displayValue;
        console.log(`   ✅ ${key}: ${displayValue}`);
      } else {
        console.log(`   ❌ ${key}: 未配置`);
      }
    });
    
    results.push({
      path: relativePath,
      fullPath: filePath,
      vars: keyVars,
      allVars: vars
    });
  });
  
  // 检查 server.js 实际加载的文件
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n🔍 检查 server.js 实际加载的文件...\n');
  
  const serverPath = path.join(projectRoot, 'server.js');
  if (fs.existsSync(serverPath)) {
    const serverContent = fs.readFileSync(serverPath, 'utf8');
    
    // 检查 dotenv.config() 的调用
    const dotenvMatch = serverContent.match(/require\(['"]dotenv['"]\)\.config\(([^)]*)\)/);
    if (dotenvMatch) {
      const config = dotenvMatch[1];
      if (config.includes('path')) {
        console.log('⚠️  server.js 指定了路径加载 .env 文件');
        console.log(`   配置: ${dotenvMatch[0]}`);
      } else {
        console.log('✅ server.js 使用默认配置加载 .env 文件');
        console.log('   默认会加载: naodong-backend/.env');
      }
    }
  }
  
  // 模拟实际加载（跳过，因为可能没有安装dotenv）
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n📝 注意：实际加载需要运行服务器时才能确认');
  console.log('   默认会加载: naodong-backend/.env');
  
  // 总结
  console.log(`\n${'='.repeat(80)}`);
  console.log('\n📋 总结和建议：\n');
  
  const defaultEnv = results.find(r => r.path === '.env');
  if (defaultEnv) {
    console.log('✅ 找到默认的 .env 文件');
    const missing = KEY_VARS.filter(key => !defaultEnv.allVars[key]);
    if (missing.length > 0) {
      console.log(`⚠️  缺少关键变量: ${missing.join(', ')}`);
    } else {
      console.log('✅ 所有关键变量都已配置');
    }
  } else {
    console.log('❌ 未找到默认的 .env 文件');
    console.log('⚠️  这可能导致环境变量加载失败！');
  }
  
  const otherEnvFiles = results.filter(r => r.path !== '.env' && !r.path.includes('.example'));
  if (otherEnvFiles.length > 0) {
    console.log(`\n⚠️  发现其他 .env 文件（可能造成混淆）：`);
    otherEnvFiles.forEach(r => {
      console.log(`   - ${r.path}`);
    });
    console.log('\n建议：删除这些文件，只保留 .env 和 .env.example');
  }
  
  console.log('\n');
}

main();

