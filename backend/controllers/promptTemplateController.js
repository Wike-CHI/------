const PromptTemplate = require('../models/PromptTemplate');
const AITool = require('../models/AiTool');

// 获取模板库列表
const getTemplates = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 20, 
      category, 
      style, 
      tool_key,
      search,
      is_public 
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const query = {};

    if (category) query.category = category;
    if (style) query.style = style;
    if (is_public !== undefined) query.is_public = is_public === 'true';
    
    if (tool_key && tool_key !== 'all') {
      query.$or = [
        { applicable_tools: tool_key },
        { applicable_tools: 'all' }
      ];
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } }
      ];
    }

    const [templates, total] = await Promise.all([
      PromptTemplate.find(query)
        .populate('created_by', 'username')
        .sort({ usage_count: -1, created_at: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      PromptTemplate.countDocuments(query)
    ]);

    res.json({
      success: true,
      data: {
        templates,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Get templates error:', error);
    res.status(500).json({
      success: false,
      message: '获取模板列表失败'
    });
  }
};

// 获取模板详情
const getTemplateById = async (req, res) => {
  try {
    const { id } = req.params;
    
    const template = await PromptTemplate.findById(id)
      .populate('created_by', 'username');
    
    if (!template) {
      return res.status(404).json({
        success: false,
        message: '模板不存在'
      });
    }

    res.json({
      success: true,
      data: template
    });
  } catch (error) {
    console.error('Get template error:', error);
    res.status(500).json({
      success: false,
      message: '获取模板详情失败'
    });
  }
};

// 创建模板
const createTemplate = async (req, res) => {
  try {
    const templateData = {
      ...req.body,
      created_by: req.user.id
    };

    const template = new PromptTemplate(templateData);
    await template.save();

    res.status(201).json({
      success: true,
      message: '模板创建成功',
      data: template
    });
  } catch (error) {
    console.error('Create template error:', error);
    
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        errors
      });
    }
    
    res.status(500).json({
      success: false,
      message: '创建模板失败'
    });
  }
};

// 更新模板
const updateTemplate = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    
    delete updateData.created_by; // 不允许修改创建者
    
    const template = await PromptTemplate.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!template) {
      return res.status(404).json({
        success: false,
        message: '模板不存在'
      });
    }

    res.json({
      success: true,
      message: '模板更新成功',
      data: template
    });
  } catch (error) {
    console.error('Update template error:', error);
    res.status(500).json({
      success: false,
      message: '更新模板失败'
    });
  }
};

// 删除模板
const deleteTemplate = async (req, res) => {
  try {
    const { id } = req.params;
    
    const template = await PromptTemplate.findByIdAndDelete(id);
    
    if (!template) {
      return res.status(404).json({
        success: false,
        message: '模板不存在'
      });
    }

    res.json({
      success: true,
      message: '模板删除成功'
    });
  } catch (error) {
    console.error('Delete template error:', error);
    res.status(500).json({
      success: false,
      message: '删除模板失败'
    });
  }
};

// 应用模板到工具
const applyTemplate = async (req, res) => {
  try {
    const { templateId } = req.params;
    const { toolId } = req.body;

    const [template, tool] = await Promise.all([
      PromptTemplate.findById(templateId),
      AITool.findById(toolId)
    ]);

    if (!template || !tool) {
      return res.status(404).json({
        success: false,
        message: '模板或工具不存在'
      });
    }

    // 检查模板是否适用于该工具
    if (!template.applicable_tools.includes('all') && 
        !template.applicable_tools.includes(tool.identifier)) {
      return res.status(400).json({
        success: false,
        message: '该模板不适用于此工具'
      });
    }

    // 创建新版本并应用模板
    const PromptVersion = require('../models/PromptVersion');
    const newVersion = await PromptVersion.createVersion(toolId, {
      prompt_template: template.prompt_template,
      negative_prompt: template.negative_prompt,
      created_by: req.user.id,
      change_description: `应用模板：${template.name}`
    });

    // 更新工具
    await AITool.findByIdAndUpdate(toolId, {
      prompt_template: template.prompt_template,
      negative_prompt: template.negative_prompt,
      current_prompt_version: newVersion.version
    });

    // 增加模板使用次数
    await template.incrementUsage();

    res.json({
      success: true,
      message: '模板应用成功',
      data: {
        tool,
        version: newVersion
      }
    });
  } catch (error) {
    console.error('Apply template error:', error);
    res.status(500).json({
      success: false,
      message: '应用模板失败'
    });
  }
};

// 获取分类和风格列表
const getCategories = async (req, res) => {
  try {
    const categories = await PromptTemplate.distinct('category');
    const styles = await PromptTemplate.distinct('style');
    
    res.json({
      success: true,
      data: {
        categories,
        styles
      }
    });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({
      success: false,
      message: '获取分类失败'
    });
  }
};

module.exports = {
  getTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  applyTemplate,
  getCategories
};

