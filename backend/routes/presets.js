const express = require('express');
const router = express.Router();
const presetController = require('../controllers/presetController');
const Preset = require('../models/Preset');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const Joi = require('joi');

// 验证规则
const presetCreateSchema = Joi.object({
  tool_identifier: Joi.string().valid('scene-change', 'color-change').required(),
  type: Joi.string().valid('scene', 'color').required(),
  value: Joi.string().min(1).max(100).required(),
  label: Joi.string().min(1).max(100).required(),
  prompt: Joi.string().min(1).max(500).required(),
  description: Joi.string().max(500).allow('', null),
  order: Joi.number().integer().min(0),
  enabled: Joi.boolean(),
  thumbnail_url: Joi.string().uri().allow('', null),
  metadata: Joi.object({
    color_code: Joi.string().pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/).allow('', null),
    category: Joi.string().allow('', null),
    tags: Joi.array().items(Joi.string())
  })
});

const presetUpdateSchema = Joi.object({
  value: Joi.string().min(1).max(100),
  label: Joi.string().min(1).max(100),
  prompt: Joi.string().min(1).max(500),
  description: Joi.string().max(500).allow('', null),
  order: Joi.number().integer().min(0),
  enabled: Joi.boolean(),
  thumbnail_url: Joi.string().uri().allow('', null),
  metadata: Joi.object({
    color_code: Joi.string().pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/).allow('', null),
    category: Joi.string().allow('', null),
    tags: Joi.array().items(Joi.string())
  })
});

// 获取预设列表（公开接口，无需认证，只返回启用的预设）
router.get('/', presetController.getPresets);

// 创建管理员路由组（需要认证）
const adminRouter = express.Router();
adminRouter.use(authenticateToken, requireAdmin);

// 获取预设列表（管理员接口，返回所有预设包括禁用的）
adminRouter.get('/admin', async (req, res) => {
  try {
    const { tool_identifier, type } = req.query;
    const query = {};
    if (tool_identifier) {
      query.tool_identifier = tool_identifier;
    }
    if (type) {
      query.type = type;
    }
    // 管理员可以看到所有预设，包括禁用的
    
    const presets = await Preset.find(query)
      .sort({ tool_identifier: 1, type: 1, order: 1, created_at: -1 })
      .populate('created_by', 'username')
      .lean();
    
    res.json({
      success: true,
      data: presets
    });
  } catch (error) {
    console.error('获取预设列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取预设列表失败',
      error: error.message
    });
  }
});

// 管理员路由：获取单个预设
adminRouter.get('/:id', validate({ params: Joi.object({ id: Joi.string().min(1).required() }) }), presetController.getPresetById);

// 管理员路由：创建预设
adminRouter.post('/', validate({ body: presetCreateSchema }), presetController.createPreset);

// 管理员路由：更新预设
adminRouter.put('/:id', validate({ 
  params: Joi.object({ id: Joi.string().min(1).required() }),
  body: presetUpdateSchema 
}), presetController.updatePreset);

// 管理员路由：删除预设
adminRouter.delete('/:id', validate({ params: Joi.object({ id: Joi.string().min(1).required() }) }), presetController.deletePreset);

// 管理员路由：批量更新预设顺序
adminRouter.patch('/order', validate({ 
  body: Joi.object({ 
    presets: Joi.array().items(Joi.object({ 
      id: Joi.string().min(1).required(), 
      order: Joi.number().integer().min(0).required() 
    })).required() 
  }) 
}), presetController.updatePresetOrder);

// 管理员路由：批量删除预设（使用POST方法，因为DELETE通常不支持body）
adminRouter.post('/batch-delete', validate({ 
  body: Joi.object({ 
    ids: Joi.array().items(Joi.string().min(1)).min(1).required() 
  }) 
}), presetController.batchDeletePresets);

// 将管理员路由挂载到主路由
router.use(adminRouter);

module.exports = router;

