const AITool = require('../models/AiTool');
const AdminUser = require('../models/AdminUser');
// TOOL_CATALOG 已移除，所有配置从数据库读取

// 预设工具配置 - 已移除，工具配置现在完全由 syncToolsFromFrontend.js 脚本管理
// 注意：前端硬编码的工具列表是唯一的数据源，不再使用此预设配置
// 如果需要初始化工具，请运行: node scripts/syncToolsFromFrontend.js
const PRESET_TOOLS = [
  // 已清空：所有工具配置现在由 syncToolsFromFrontend.js 脚本管理
  // 这样可以确保工具配置与前端硬编码的工具列表完全一致
];

// 创建默认管理员用户
async function createDefaultAdminUser() {
  try {
    // 创建 admin 管理员用户
    const existingAdmin = await AdminUser.findOne({ username: 'admin' });
    if (!existingAdmin) {
      const adminUser = new AdminUser({
        username: 'admin',
        password_hash: 'aifacainaodong', // 这将在保存时被加密
        role: 'super_admin',
        permissions: ['*'], // 所有权限
        is_active: true
      });
      await adminUser.save();
      console.log('[startup] 默认管理员用户创建成功');
      console.log('[startup] 用户名: admin, 密码: aifacainaodong');
    } else {
      console.log('[startup] 管理员用户 admin 已存在');
    }
  } catch (error) {
    console.error('[startup] 创建默认管理员用户失败:', error.message);
  }
}

async function seedToolPresets() {
  try {
    console.log('[startup] 开始初始化工具预设...');
    
    // 创建默认管理员用户
    await createDefaultAdminUser();
    
    // 验证预设工具配置（KISS原则：简单验证）
    if (!PRESET_TOOLS || PRESET_TOOLS.length === 0) {
      console.warn('[startup] ⚠️ 预设工具配置为空');
      return;
    }
    
    console.log(`[startup] 共有 ${PRESET_TOOLS.length} 个预设工具需要初始化`);
    
    // 查询已存在的工具
    const existedTools = await AITool.find({ 
      identifier: { $in: PRESET_TOOLS.map((tool) => tool.identifier) } 
    });
    const existedIdentifiers = new Set(existedTools.map((tool) => tool.identifier));
    console.log(`[startup] 已存在 ${existedTools.length} 个工具`);

    // 仅创建不存在的工具，不更新已存在的工具（避免覆盖用户修改的配置）
    const tasks = PRESET_TOOLS.map(async (preset) => {
      try {
        // 参数验证
        if (!preset.identifier || !preset.name) {
          throw new Error('工具配置缺少必需字段: identifier或name');
        }
        
        // 检查工具是否已存在
        const existingTool = await AITool.findOne({ identifier: preset.identifier });
        
        if (existingTool) {
          // 工具已存在，跳过更新（避免覆盖用户修改的配置）
          console.log(`[startup] ⏭️  跳过已存在的工具: ${preset.name} (${preset.identifier})`);
          return existingTool;
        }
        
        // 工具不存在，创建新工具
        const payload = {
          identifier: preset.identifier,
          name: preset.name,
          description: preset.description,
          type: preset.type,
          category: preset.category,
          credit_cost: preset.credit_cost,
          config: preset.config,
          tags: preset.tags,
          enabled: true,
          usage_count: 0,
          success_rate: 0
        };

        const result = await AITool.create(payload);
        console.log(`[startup] ✅ 创建新工具: ${preset.name} (${preset.identifier})`);
        
        return result;
      } catch (error) {
        console.error(`[startup] ❌ 处理工具失败: ${preset.identifier}`, error.message);
        throw error;
      }
    });

    await Promise.all(tasks);
    console.log('[startup] ✅ 工具预设初始化完成');
    
  } catch (error) {
    console.error('[startup] ❌ 工具预设初始化失败:', error.message);
    throw error;
  }
}

module.exports = seedToolPresets;