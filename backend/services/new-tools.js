
const newTools = [
  {
    identifier: 'white-background',
    name: '白底图生成',
    description: '智能去除背景，生成纯白底商品图',
    type: 'image_editing',
    category: '图像处理',
    credit_cost: 10,
    enabled: true,
    prompt_template: 'Remove background, generate pure white background product image, high quality, professional, clean edges',
    negative_prompt: 'blurry, low quality, artifacts, distorted',
    config: {
      workflow: {
        main_label: '商品图片',
        main_placeholder: '上传需要去背景的图片',
        require_reference: false,
        requires_prompt: false,
        helper_text: '自动去除背景，生成白底图'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  {
    identifier: 'model-pose-change',
    name: '模特换姿',
    description: '根据参考姿势图改变模特姿态',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 15,
    enabled: true,
    prompt_template: 'Change model pose to match reference pose, maintain model appearance and clothing, natural body movement, professional fashion photography, realistic proportions',
    negative_prompt: 'distorted limbs, unnatural pose, blurry, low quality',
    config: {
      workflow: {
        main_label: '模特图片',
        main_placeholder: '上传模特主图',
        reference_label: '姿势参考图',
        reference_placeholder: '上传参考姿势图',
        require_reference: true,
        requires_prompt: false,
        helper_text: '模特将变换为参考图的姿势'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  {
    identifier: 'model-tryon',
    name: '模特试衣',
    description: '模特智能试穿服装，支持单件或多件上身',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 20,
    enabled: true,
    prompt_template: 'Virtual try-on, model wearing clothes naturally, realistic fit and draping, maintain model pose and appearance, professional fashion photography, high quality garment details',
    negative_prompt: 'distorted clothing, unrealistic fit, blurry, low quality, deformed',
    config: {
      workflow: {
        main_label: '服装图片',
        main_placeholder: '上传服装照片',
        reference_label: '上传模特图片',
        reference_placeholder: '上传模特照片进行试穿',
        require_reference: true,
        requires_prompt: false,
        helper_text: '支持单件或多件服装上身，自动适配模特身形'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png'],
      batch_processing: true,
      max_batch_size: 2
    }
  },
  {
    identifier: 'fashion-design',
    name: '服装设计',
    description: 'AI智能服装设计生成',
    type: 'image_to_image',
    category: '创意生成',
    credit_cost: 25,
    enabled: true,
    prompt_template: 'Fashion design illustration, {style}, professional fashion sketch, detailed garment structure, fabric textures, design annotations',
    negative_prompt: 'blurry, low quality, amateur, distorted proportions',
    config: {
      workflow: {
        main_label: '参考图片',
        main_placeholder: '上传参考图片（可选，支持多张）',
        require_reference: false,
        requires_prompt: true,
        helper_text: '描述您想要的服装设计风格和细节，可上传参考图片'
      },
      supported_styles: ['现代', '复古', '街头', '优雅', '运动', '休闲', '商务', '民族'],
      resolutions: [
        { label: '1:1 方形', value: '1024x1024', credits: 0 },
        { label: '16:9 横版', value: '1024x576', credits: 0 },
        { label: '9:16 竖版', value: '576x1024', credits: 0 }
      ],
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  {
    identifier: 'comic-illustration',
    name: '漫画插画',
    description: 'AI生成漫画风格插画',
    type: 'text_to_image',
    category: '创意生成',
    credit_cost: 18,
    enabled: true,
    prompt_template: 'Comic illustration, {style}, vibrant colors, professional artwork, detailed line work, dynamic composition',
    negative_prompt: 'blurry, low quality, amateur, distorted, ugly',
    config: {
      workflow: {
        requires_prompt: true,
        helper_text: '描述您想要的漫画场景、角色和风格'
      },
      supported_styles: ['日式漫画', '美式漫画', '水彩', '水墨', '油画', '赛博朋克', '蒸汽朋克'],
      resolutions: [
        { label: '1:1 方形', value: '1024x1024', credits: 0 },
        { label: '4:3 横版', value: '1024x768', credits: 0 },
        { label: '3:4 竖版', value: '768x1024', credits: 0 }
      ],
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  {
    identifier: 'style-to-sketch',
    name: '款生线稿',
    description: '将服装款式转换为线稿',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 12,
    enabled: true,
    prompt_template: 'Convert fashion design to line art sketch, clean lines, professional fashion illustration style',
    negative_prompt: 'blurry, low quality, incomplete lines',
    config: {
      workflow: {
        main_label: '款式图',
        main_placeholder: '上传款式图',
        require_reference: false,
        requires_prompt: false,
        helper_text: '将服装款式转换为线稿'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  {
    identifier: 'fabric-tryon',
    name: '线稿生款',
    description: '上传面料图片后，AI自动将原有服饰效果图转变为上传面料的效果图',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 15,
    enabled: true,
    prompt_template: 'Apply fabric texture from reference image to garment, maintain garment structure and shape, realistic fabric draping and details',
    negative_prompt: 'distorted fabric, unrealistic texture, blurry, low quality',
    config: {
      workflow: {
        main_label: '线稿图',
        main_placeholder: '上传线稿图',
        reference_label: '面料图片',
        reference_placeholder: '上传面料图片',
        require_reference: true,
        requires_prompt: false,
        helper_text: '将面料应用到线稿上'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  {
    identifier: 'print-design',
    name: '印花上稿',
    description: '快速模拟把图案印刷在衣服上的实际效果',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 15,
    enabled: true,
    prompt_template: 'Apply print pattern to garment, realistic fabric texture, natural draping, maintain garment structure',
    negative_prompt: 'distorted pattern, unrealistic placement, blurry, low quality',
    config: {
      workflow: {
        main_label: '服饰图片',
        main_placeholder: '上传服饰图片',
        reference_label: '印花图案',
        reference_placeholder: '上传印花图案',
        require_reference: true,
        requires_prompt: false,
        helper_text: '将印花图案应用到服饰上'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  },
  {
    identifier: 'pattern-extract',
    name: '印花提取',
    description: '快速提取商品中的印花图案',
    type: 'image_to_image',
    category: '图像处理',
    credit_cost: 12,
    enabled: true,
    prompt_template: 'Extract print pattern from garment, clean pattern design, isolated on transparent or white background',
    negative_prompt: 'blurry, incomplete pattern, low quality, distorted',
    config: {
      workflow: {
        main_label: '商品图片',
        main_placeholder: '上传商品图片',
        require_reference: false,
        requires_prompt: false,
        helper_text: '提取商品中的印花图案'
      },
      max_file_size: '10MB',
      supported_formats: ['jpg', 'jpeg', 'png']
    }
  }
];

module.exports = { newTools };