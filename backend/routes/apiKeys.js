const express = require('express');
const router = express.Router();
const apiKeyController = require('../controllers/apiKeyController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const Joi = require('joi');

// 验证规则
const apiKeyCreateSchema = Joi.object({
  name: Joi.string().min(1).max(100).required(),
  service: Joi.string().valid('aihubmix', 'openai', 'other').default('aihubmix'),
  key: Joi.string().min(1).required(),
  description: Joi.string().max(500).allow('', null),
  is_active: Joi.boolean().default(true),
  is_default: Joi.boolean().default(false)
});

const apiKeyUpdateSchema = Joi.object({
  name: Joi.string().min(1).max(100),
  key: Joi.string().min(1),
  description: Joi.string().max(500).allow('', null),
  is_active: Joi.boolean(),
  is_default: Joi.boolean()
});

// 所有路由都需要管理员权限
router.use(authenticateToken, requireAdmin);

// 获取API密钥列表
router.get('/', apiKeyController.getApiKeys);

// 获取单个API密钥详情
router.get('/:id', validate({ params: Joi.object({ id: Joi.string().min(1).required() }) }), apiKeyController.getApiKeyById);

// 创建API密钥
router.post('/', validate({ body: apiKeyCreateSchema }), apiKeyController.createApiKey);

// 更新API密钥
router.put('/:id', validate({ 
  params: Joi.object({ id: Joi.string().min(1).required() }),
  body: apiKeyUpdateSchema 
}), apiKeyController.updateApiKey);

// 删除API密钥
router.delete('/:id', validate({ params: Joi.object({ id: Joi.string().min(1).required() }) }), apiKeyController.deleteApiKey);

// 设置默认密钥
router.post('/:id/set-default', validate({ params: Joi.object({ id: Joi.string().min(1).required() }) }), apiKeyController.setDefaultKey);

// 测试API密钥
router.post('/:id/test', validate({ params: Joi.object({ id: Joi.string().min(1).required() }) }), apiKeyController.testApiKey);

module.exports = router;

