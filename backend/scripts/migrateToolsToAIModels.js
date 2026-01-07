/**
 * 工具配置迁移到AI模型管理脚本
 * 
 * 功能：
 * 1. 读取现有工具的配置（参数配置、API配置）
 * 2. 为每个工具创建对应的AI模型
 * 3. 将工具绑定到创建的模型
 * 4. 保持现有配置完全兼容
 */

// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AITool = require('../models/AiTool');
const AiModel = require('../models/AiModel');
const ToolModelBinding = require('../models/ToolModelBinding');
const ApiKey = require('../models/ApiKey');
const AdminUser = require('../models/AdminUser');

// 连接数据库
async function connectDB() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodongai';
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('✅ MongoDB连接成功');
  } catch (error) {
    console.error('❌ MongoDB连接失败:', error);
    process.exit(1);
  }
}

// 获取或创建默认管理员用户
async function getOrCreateAdminUser() {
  let adminUser = await AdminUser.findOne();
  if (!adminUser) {
    // 创建默认管理员
    adminUser = new AdminUser({
      username: 'admin',
      password: 'admin123', // 需要加密
      email: 'admin@example.com',
      role: 'admin'
    });
    // 注意：这里应该使用加密后的密码，但为了简化，我们假设已经有管理员用户
    adminUser = await AdminUser.findOne();
    if (!adminUser) {
      throw new Error('请先创建管理员用户');
    }
  }
  return adminUser;
}

// 获取默认API密钥
async function getDefaultApiKey() {
  const apiKey = await ApiKey.findOne({ service: 'aihubmix', is_default: true, is_active: true });
  return apiKey?._id || null;
}

// 迁移单个工具到AI模型
async function migrateToolToModel(tool, adminUser, defaultApiKeyId) {
  try {
    console.log(`\n📦 开始迁移工具: ${tool.name} (${tool.identifier})`);

    // 检查是否已经存在对应的模型
    const existingModel = await AiModel.findOne({ identifier: `${tool.identifier}-model` });
    if (existingModel) {
      console.log(`⚠️  模型已存在: ${existingModel.name}，跳过创建`);
      return existingModel;
    }

    // 构建模型配置
    // 处理request_struct：如果是对象，转换为JSON字符串；如果是字符串，直接使用
    let requestStruct = tool.config?.request_struct;
    if (requestStruct && typeof requestStruct === 'object') {
      requestStruct = JSON.stringify(requestStruct, null, 2);
    } else if (!requestStruct) {
      // 默认请求体结构
      requestStruct = JSON.stringify({
        model: '{{model}}',
        messages: [
          {
            role: 'user',
            content: '{{prompt}}'
          }
        ],
        modalities: ['image'],
        temperature: '{{temperature}}'
      }, null, 2);
    }

    const modelConfig = {
      name: `${tool.name} - 默认模型`,
      identifier: `${tool.identifier}-model`,
      vendor: 'aihubmix',
      description: `为工具"${tool.name}"创建的默认模型，包含完整的参数配置和API配置`,
      model_type: tool.config?.workflow?.no_main_image ? 'text_to_image' : 'image_to_image',
      enabled: tool.enabled,
      api_config: {
        endpoint: tool.api_endpoint || 'https://aihubmix.com/v1/chat/completions',
        method: 'POST',
        api_key_id: tool.api_key_id || defaultApiKeyId,
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 80000
      },
      request_struct: requestStruct,
      response_mapping: {
        image_path: tool.config?.response_mapping?.image_path || 'data.images[0].url',
        error_path: tool.config?.response_mapping?.error_path || 'error.message',
        video_path: tool.config?.response_mapping?.video_path || null,
        task_id_path: tool.config?.response_mapping?.task_id_path || null
      },
      image_params: {
        supported_sizes: tool.config?.resolutions || [],
        supported_styles: tool.config?.supported_styles || [],
        quality_levels: tool.config?.quality_levels || [],
        defaults: {},
        param_mapping: (tool.config?.extra_params_mapping || []).map(param => ({
          business_param: param.business_param,
          vendor_param: param.vendor_param || param.business_param,
          default_value: param.default_value,
          required: param.required || false,
          validation: param.validation || {},
          transform: param.transform
        }))
      },
      created_by: adminUser._id
    };

    // 创建模型
    const model = new AiModel(modelConfig);
    await model.save();
    console.log(`✅ 模型创建成功: ${model.name} (${model.identifier})`);

    // 创建工具-模型绑定
    const binding = new ToolModelBinding({
      tool_id: tool._id,
      model_id: model._id,
      is_default: true,
      enabled: true,
      param_summary: '使用工具默认配置',
      created_by: adminUser._id
    });
    await binding.save();
    console.log(`✅ 绑定关系创建成功: ${tool.name} -> ${model.name}`);

    return model;
  } catch (error) {
    console.error(`❌ 迁移工具 ${tool.name} 失败:`, error.message);
    throw error;
  }
}

// 主迁移函数
async function migrateToolsToModels() {
  try {
    await connectDB();
    console.log('\n🚀 开始迁移工具配置到AI模型管理...\n');

    // 获取管理员用户
    const adminUser = await getOrCreateAdminUser();
    console.log(`✅ 使用管理员: ${adminUser.username}`);

    // 获取默认API密钥
    const defaultApiKeyId = await getDefaultApiKey();
    if (defaultApiKeyId) {
      console.log(`✅ 使用默认API密钥`);
    } else {
      console.log(`⚠️  未找到默认API密钥，将使用工具自身的密钥配置`);
    }

    // 获取所有工具
    const tools = await AITool.find({}).lean();
    console.log(`\n📋 找到 ${tools.length} 个工具\n`);

    // 选择5个主要工具进行迁移
    const mainTools = [
      'white-background',
      'model-tryon',
      'model-pose-change',
      'comic-illustration',
      'fashion-design'
    ];

    const toolsToMigrate = tools.filter(tool => mainTools.includes(tool.identifier));

    if (toolsToMigrate.length === 0) {
      console.log('⚠️  未找到要迁移的工具');
      return;
    }

    console.log(`📦 将迁移 ${toolsToMigrate.length} 个工具:\n`);
    toolsToMigrate.forEach(tool => {
      console.log(`  - ${tool.name} (${tool.identifier})`);
    });

    // 迁移每个工具
    const migratedModels = [];
    for (const tool of toolsToMigrate) {
      try {
        const model = await migrateToolToModel(tool, adminUser, defaultApiKeyId);
        migratedModels.push({
          tool: tool.name,
          model: model.name,
          identifier: model.identifier
        });
      } catch (error) {
        console.error(`❌ 迁移 ${tool.name} 失败:`, error.message);
      }
    }

    // 输出迁移结果
    console.log('\n\n📊 迁移结果汇总:');
    console.log('='.repeat(60));
    migratedModels.forEach((item, index) => {
      console.log(`${index + 1}. ${item.tool}`);
      console.log(`   模型: ${item.model}`);
      console.log(`   标识: ${item.identifier}`);
      console.log('');
    });
    console.log(`✅ 成功迁移 ${migratedModels.length} 个工具到AI模型管理`);
    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ 迁移过程出错:', error);
    throw error;
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ 数据库连接已关闭');
  }
}

// 运行迁移
if (require.main === module) {
  migrateToolsToModels()
    .then(() => {
      console.log('\n✅ 迁移完成');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n❌ 迁移失败:', error);
      process.exit(1);
    });
}

module.exports = { migrateToolsToModels };

