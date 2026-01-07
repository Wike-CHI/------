/**
 * 检查工具与模型的绑定关系
 * 用于诊断工具调用时是否正确匹配到模型
 */

const mongoose = require('mongoose');
// 统一加载环境变量：使用绝对路径指向项目根目录的 .env 文件
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const AITool = require('../models/AiTool');
const ToolModelBinding = require('../models/ToolModelBinding');
const AiModel = require('../models/AiModel');

async function checkToolModelBinding() {
  try {
    // 连接数据库
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/naodong';
    await mongoose.connect(mongoUri);
    console.log('✅ 数据库连接成功');

    // 检查 pattern-extract 工具
    const toolIdentifier = 'pattern-extract';
    console.log(`\n🔍 检查工具: ${toolIdentifier}`);
    
    const tool = await AITool.findOne({ identifier: toolIdentifier });
    if (!tool) {
      console.error(`❌ 工具 ${toolIdentifier} 不存在`);
      return;
    }
    
    console.log(`✅ 工具存在: ${tool.name} (${tool._id})`);
    console.log(`   - 启用状态: ${tool.enabled}`);
    console.log(`   - API端点: ${tool.api_endpoint || '未配置'}`);
    console.log(`   - 请求体结构: ${tool.config?.request_struct ? '已配置' : '未配置'}`);
    if (tool.config?.request_struct) {
      const structType = typeof tool.config.request_struct;
      const structLength = structType === 'string' ? tool.config.request_struct.length : 'object';
      console.log(`   - 请求体结构类型: ${structType}, 长度: ${structLength}`);
      if (structType === 'string' && structLength > 0) {
        console.log(`   - 请求体结构预览: ${tool.config.request_struct.substring(0, 200)}...`);
      }
    }
    console.log(`   - 参数映射数量: ${tool.config?.extra_params_mapping?.length || 0}`);
    if (tool.config?.extra_params_mapping?.length > 0) {
      console.log(`   - 参数映射详情:`);
      tool.config.extra_params_mapping.forEach((mapping, index) => {
        console.log(`      ${index + 1}. ${mapping.business_param || mapping.tool_param} -> ${mapping.vendor_param || mapping.standard_param}`);
      });
    }

    // 检查工具与模型的绑定
    console.log(`\n🔗 检查工具与模型的绑定关系:`);
    const bindings = await ToolModelBinding.find({ tool_id: tool._id });
    console.log(`   - 绑定数量: ${bindings.length}`);
    
    if (bindings.length === 0) {
      console.warn(`⚠️  工具 ${toolIdentifier} 未绑定任何模型`);
      console.log(`   - 将使用工具的默认配置（config.request_struct）`);
    } else {
      bindings.forEach((binding, index) => {
        console.log(`\n   绑定 ${index + 1}:`);
        console.log(`   - 绑定ID: ${binding._id}`);
        console.log(`   - 是否默认: ${binding.is_default}`);
        console.log(`   - 启用状态: ${binding.enabled}`);
        console.log(`   - 模型ID: ${binding.model_id}`);
        
        // 检查模型
        if (binding.model_id) {
          AiModel.findById(binding.model_id).then(model => {
            if (model) {
              console.log(`   - 模型名称: ${model.name} (${model.identifier})`);
              console.log(`   - 模型启用: ${model.enabled}`);
              console.log(`   - 模型请求体结构: ${model.request_struct ? '已配置' : '未配置'}`);
              if (model.request_struct) {
                const structType = typeof model.request_struct;
                const structLength = structType === 'string' ? model.request_struct.length : 'object';
                console.log(`   - 模型请求体结构类型: ${structType}, 长度: ${structLength}`);
                if (structType === 'string' && structLength > 0) {
                  console.log(`   - 模型请求体结构预览: ${model.request_struct.substring(0, 200)}...`);
                }
              }
              console.log(`   - 模型API端点: ${model.api_config?.endpoint || '未配置'}`);
              console.log(`   - 模型API密钥: ${model.api_config?.api_key_id ? '已配置' : '未配置'}`);
              console.log(`   - 模型参数映射数量: ${model.image_params?.param_mapping?.length || 0}`);
              if (model.image_params?.param_mapping?.length > 0) {
                console.log(`   - 模型参数映射详情:`);
                model.image_params.param_mapping.forEach((mapping, idx) => {
                  console.log(`      ${idx + 1}. ${mapping.business_param} -> ${mapping.vendor_param}`);
                });
              }
              console.log(`   - 工具到标准参数映射数量: ${binding.tool_to_standard_param_mapping?.length || 0}`);
              if (binding.tool_to_standard_param_mapping?.length > 0) {
                console.log(`   - 工具到标准参数映射详情:`);
                binding.tool_to_standard_param_mapping.forEach((mapping, idx) => {
                  console.log(`      ${idx + 1}. ${mapping.tool_param} -> ${mapping.standard_param}`);
                  if (mapping.value_mapping?.length > 0) {
                    console.log(`         值映射: ${mapping.value_mapping.map(vm => `${vm.tool_value} -> ${vm.standard_value}`).join(', ')}`);
                  }
                });
              }
            } else {
              console.error(`   ❌ 模型 ${binding.model_id} 不存在`);
            }
          });
        }
      });
    }

    // 检查默认绑定
    const defaultBinding = await ToolModelBinding.findOne({
      tool_id: tool._id,
      is_default: true,
      enabled: true
    }).populate('model_id');
    
    if (defaultBinding && defaultBinding.model_id) {
      console.log(`\n✅ 找到默认绑定:`);
      console.log(`   - 绑定ID: ${defaultBinding._id}`);
      console.log(`   - 模型: ${defaultBinding.model_id.name} (${defaultBinding.model_id.identifier})`);
      
      // 检查实际使用的配置
      const requestStruct = defaultBinding.custom_http_config?.request_struct || 
                           defaultBinding.http_config_override?.request_struct_override || 
                           defaultBinding.model_id.request_struct;
      console.log(`   - 实际使用的请求体结构: ${requestStruct ? '已配置' : '未配置'}`);
      if (requestStruct) {
        const structType = typeof requestStruct;
        const structLength = structType === 'string' ? requestStruct.length : 'object';
        console.log(`   - 请求体结构类型: ${structType}, 长度: ${structLength}`);
        if (structType === 'string' && structLength > 0) {
          console.log(`   - 请求体结构预览: ${requestStruct.substring(0, 200)}...`);
        } else if (structType === 'string' && structLength === 0) {
          console.error(`   ❌ 请求体结构为空字符串！`);
        }
      } else {
        console.error(`   ❌ 未找到请求体结构配置！`);
      }
      
      const paramMapping = defaultBinding.custom_params || defaultBinding.model_id.image_params?.param_mapping || [];
      console.log(`   - 实际使用的参数映射数量: ${paramMapping.length}`);
      if (paramMapping.length > 0) {
        console.log(`   - 参数映射详情:`);
        paramMapping.forEach((mapping, index) => {
          console.log(`      ${index + 1}. ${mapping.business_param} -> ${mapping.vendor_param}`);
          if (mapping.vendor_param && /^\d+$/.test(mapping.vendor_param)) {
            console.error(`         ⚠️  警告：厂商参数路径 "${mapping.vendor_param}" 看起来像数组索引，但缺少对象路径前缀！`);
          }
        });
      }
    } else {
      console.warn(`\n⚠️  未找到默认绑定，将使用工具的默认配置`);
    }

    console.log(`\n✅ 检查完成`);
    
  } catch (error) {
    console.error('❌ 检查失败:', error);
  } finally {
    await mongoose.disconnect();
    console.log('✅ 数据库连接已关闭');
  }
}

// 运行检查
checkToolModelBinding();

