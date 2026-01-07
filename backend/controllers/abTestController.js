const ABTest = require('../models/ABTest');
const PromptVersion = require('../models/PromptVersion');
const AITool = require('../models/AiTool');

// 获取工具的A/B测试列表
const getTests = async (req, res) => {
  try {
    const { toolId } = req.params;
    const { page = 1, limit = 20, status } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const query = { tool_id: toolId };
    
    if (status) query.status = status;

    const [tests, total] = await Promise.all([
      ABTest.find(query)
        .populate('versions.version_id')
        .populate('created_by', 'username')
        .populate('winning_version.version_id')
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      ABTest.countDocuments(query)
    ]);

    res.json({
      success: true,
      data: {
        tests,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / limit),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Get AB tests error:', error);
    res.status(500).json({
      success: false,
      message: '获取A/B测试列表失败'
    });
  }
};

// 获取测试详情
const getTestById = async (req, res) => {
  try {
    const { testId } = req.params;
    
    const test = await ABTest.findById(testId)
      .populate('tool_id', 'name identifier')
      .populate('versions.version_id')
      .populate('created_by', 'username')
      .populate('winning_version.version_id');
    
    if (!test) {
      return res.status(404).json({
        success: false,
        message: '测试不存在'
      });
    }

    res.json({
      success: true,
      data: test
    });
  } catch (error) {
    console.error('Get AB test error:', error);
    res.status(500).json({
      success: false,
      message: '获取测试详情失败'
    });
  }
};

// 创建A/B测试
const createTest = async (req, res) => {
  try {
    const { toolId } = req.params;
    const { name, description, versions, traffic_split, metadata } = req.body;

    // 验证工具是否存在
    const tool = await AITool.findById(toolId);
    if (!tool) {
      return res.status(404).json({
        success: false,
        message: '工具不存在'
      });
    }

    // 验证版本数量
    if (!versions || versions.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'A/B测试至少需要2个版本'
      });
    }

    // 创建版本（如果需要）
    const versionIds = [];
    for (const versionData of versions) {
      let versionId;
      if (versionData.version_id) {
        // 使用已有版本
        versionId = versionData.version_id;
      } else {
        // 创建新版本
        const newVersion = await PromptVersion.createVersion(toolId, {
          prompt_template: versionData.prompt_template,
          negative_prompt: versionData.negative_prompt,
          created_by: req.user.id,
          change_description: `A/B测试版本：${name}`
        });
        versionId = newVersion._id;
      }

      // 获取版本号
      const versionDoc = await PromptVersion.findById(versionId);
      if (!versionDoc) {
        return res.status(404).json({
          success: false,
          message: '版本不存在'
        });
      }

      versionIds.push({
        version_id: versionId,
        version_number: versionDoc.version,
        traffic_percentage: versionData.traffic_percentage || (100 / versions.length),
        prompt_template: versionDoc.prompt_template,
        negative_prompt: versionDoc.negative_prompt
      });
    }

    // 创建A/B测试
    const test = new ABTest({
      name,
      description,
      tool_id: toolId,
      versions: versionIds,
      traffic_split: traffic_split || 'equal',
      created_by: req.user.id,
      metadata: metadata || {}
    });

    await test.save();

    res.status(201).json({
      success: true,
      message: 'A/B测试创建成功',
      data: test
    });
  } catch (error) {
    console.error('Create AB test error:', error);
    
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    
    res.status(500).json({
      success: false,
      message: '创建A/B测试失败'
    });
  }
};

// 开始测试
const startTest = async (req, res) => {
  try {
    const { testId } = req.params;
    
    const test = await ABTest.findById(testId);
    if (!test) {
      return res.status(404).json({
        success: false,
        message: '测试不存在'
      });
    }

    if (test.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: '只能启动草稿状态的测试'
      });
    }

    await test.start();

    // 更新工具的A/B测试ID
    await AITool.findByIdAndUpdate(test.tool_id, {
      active_ab_test_id: test._id
    });

    res.json({
      success: true,
      message: '测试已开始',
      data: test
    });
  } catch (error) {
    console.error('Start AB test error:', error);
    res.status(500).json({
      success: false,
      message: error.message || '启动测试失败'
    });
  }
};

// 结束测试并确定获胜版本
const completeTest = async (req, res) => {
  try {
    const { testId } = req.params;
    const { winning_version_id, criteria } = req.body;
    
    const test = await ABTest.findById(testId);
    if (!test) {
      return res.status(404).json({
        success: false,
        message: '测试不存在'
      });
    }

    if (test.status !== 'running') {
      return res.status(400).json({
        success: false,
        message: '只能结束运行中的测试'
      });
    }

    await test.complete(winning_version_id, criteria);

    // 应用获胜版本的提示词
    const winningVersion = test.versions.find(
      v => v.version_id.toString() === winning_version_id.toString()
    );
    
    if (winningVersion) {
      const PromptVersion = require('../models/PromptVersion');
      await PromptVersion.createVersion(test.tool_id, {
        prompt_template: winningVersion.prompt_template,
        negative_prompt: winningVersion.negative_prompt,
        created_by: req.user.id,
        change_description: `A/B测试获胜版本应用`
      });

      // 更新工具
      await AITool.findByIdAndUpdate(test.tool_id, {
        active_ab_test_id: null
      });
    }

    res.json({
      success: true,
      message: '测试已结束',
      data: test
    });
  } catch (error) {
    console.error('Complete AB test error:', error);
    res.status(500).json({
      success: false,
      message: error.message || '结束测试失败'
    });
  }
};

// 暂停测试
const pauseTest = async (req, res) => {
  try {
    const { testId } = req.params;
    
    const test = await ABTest.findByIdAndUpdate(
      testId,
      { status: 'paused' },
      { new: true }
    );

    if (!test) {
      return res.status(404).json({
        success: false,
        message: '测试不存在'
      });
    }

    res.json({
      success: true,
      message: '测试已暂停',
      data: test
    });
  } catch (error) {
    console.error('Pause AB test error:', error);
    res.status(500).json({
      success: false,
      message: '暂停测试失败'
    });
  }
};

// 获取测试统计
const getTestStats = async (req, res) => {
  try {
    const { testId } = req.params;
    
    const test = await ABTest.findById(testId)
      .populate('versions.version_id');
    
    if (!test) {
      return res.status(404).json({
        success: false,
        message: '测试不存在'
      });
    }

    // 计算各版本的统计
    const versionStats = [];
    for (const version of test.versions) {
      const versionDoc = await PromptVersion.findById(version.version_id);
      if (versionDoc) {
        versionStats.push({
          version_id: version.version_id,
          version_number: version.version_number,
          traffic_percentage: version.traffic_percentage,
          usage_stats: versionDoc.usage_stats,
          prompt_template: versionDoc.prompt_template
        });
      }
    }

    res.json({
      success: true,
      data: {
        test,
        version_stats: versionStats,
        metrics: test.metrics
      }
    });
  } catch (error) {
    console.error('Get AB test stats error:', error);
    res.status(500).json({
      success: false,
      message: '获取测试统计失败'
    });
  }
};

module.exports = {
  getTests,
  getTestById,
  createTest,
  startTest,
  completeTest,
  pauseTest,
  getTestStats
};

