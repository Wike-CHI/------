/**
 * HTTP请求构建器服务
 * 用于将业务参数动态拼接成厂商需要的HTTP请求体
 * 支持可视化配置的参数映射、验证、预处理等功能
 * 
 * 注意：部分方法已拆分到 httpRequestBuilder/ 目录下的模块中
 * 为了保持向后兼容，本文件仍保留这些方法的引用
 */

// 导入拆分的模块
const paramPreprocessor = require('./httpRequestBuilder/paramPreprocessor');
const placeholderReplacer = require('./httpRequestBuilder/placeholderReplacer');
const objectUtils = require('./httpRequestBuilder/objectUtils');
const objectPathUtils = require('./httpRequestBuilder/objectPathUtils');
const responseNormalizer = require('./httpRequestBuilder/responseNormalizer');
const geminiConverter = require('./httpRequestBuilder/geminiConverter');
const {
  getContentAdapter,
  getResponseAdapter,
  getRequestTweaks,
} = require('./httpRequestBuilder/adapters/registry');
const { buildRequestImpl } = require('./httpRequestBuilder/requestBuilder');

class HttpRequestBuilder {
  /**
   * 构建HTTP请求体（入口），委托至 requestBuilder 模块
   */
  buildRequest(toolConfig, businessParams = {}, apiKey = null) {
    const start = Date.now();
    const result = buildRequestImpl.call(this, toolConfig, businessParams, apiKey);
    const duration = Date.now() - start;
    if (duration > 1000) {
      console.warn(`⏱️ [buildRequest] cost=${duration}ms tool=${toolConfig?.identifier || toolConfig?._id || '未知工具'} adapter=${toolConfig?.config?.adapterKey || toolConfig?.adapterKey || 'openai'}`);
    }
    return result;
  }

  /**
   * 构建HTTP请求体（实现）
   * @param {Object} toolConfig - 工具配置（包含request_struct和extra_params_mapping）
   * @param {Object} businessParams - 业务侧传递的参数
   * @param {String} apiKey - API密钥（用于替换{key}占位符）
   * @returns {Object} 构建好的HTTP请求体
   */
  _buildRequestImpl(toolConfig, businessParams = {}, apiKey = null) {
    try {
      // 配置隔离：确保每个工具使用自己的配置，不会相互干扰
      const toolIdentifier = toolConfig?.identifier || toolConfig?._id || '未知工具';
      const adapterKey = toolConfig?.config?.adapterKey || toolConfig?.adapterKey || 'openai';
      const contentAdapter = getContentAdapter(adapterKey);
      const requestTweaks = getRequestTweaks(adapterKey);
      
      // 验证工具配置对象
      if (!toolConfig) {
        throw new Error('工具配置缺失：未提供工具配置对象');
      }
      
      // 确保使用工具自己的配置（完全隔离）
      let requestStruct = toolConfig?.config?.request_struct;
      let paramMappings = toolConfig?.config?.extra_params_mapping;
      
      // 基本配置校验
      if (typeof requestStruct !== 'object' && typeof requestStruct !== 'string') {
        console.warn(`⚠️ 工具 ${toolIdentifier} 的 request_struct 类型异常，期望 object/string，实际 ${typeof requestStruct}`);
      }

      // 确保 paramMappings 是数组
      if (!Array.isArray(paramMappings)) {
        console.warn(`⚠️ 工具 ${toolIdentifier} 的 extra_params_mapping 不是数组，类型: ${typeof paramMappings}, 值: ${paramMappings}`);
        paramMappings = [];
      }
      
      // 如果没有配置request_struct，返回空对象
      if (!requestStruct) {
        console.warn(`⚠️ 工具 ${toolIdentifier} 未配置request_struct，返回空请求体`);
        return {};
      }
      
      // 先替换特殊占位符（{key}, {prompt}, {negative_prompt}, {content}等）
      // 这些占位符在代码中直接替换，不通过参数映射配置
      // 如果request_struct是字符串，先移除注释，再替换特殊占位符
      if (typeof requestStruct === 'string') {
        // 第一步：移除注释（在替换占位符之前）
        let cleanStruct = requestStruct
          .split('\n')
          .filter(line => {
            const trimmed = line.trim();
            // 保留空行（用于格式化），移除纯注释行（以 # 开头的行）
            return !trimmed.startsWith('#');
          })
          .map(line => {
            // 移除行内注释（// 后的内容），但要保留字符串中的 //
            const commentIndex = line.indexOf('//');
            if (commentIndex !== -1) {
              // 检查 // 是否在字符串内（通过计算引号数量）
              const beforeComment = line.substring(0, commentIndex);
              const quoteCount = (beforeComment.match(/"/g) || []).length;
              if (quoteCount % 2 === 0) {
                // // 不在字符串内，可以安全移除
                const trimmed = line.substring(0, commentIndex).trimEnd();
                return trimmed;
              }
            }
            // 移除行尾空白字符
            return line.trimEnd();
          })
          .filter(line => {
            // 移除完全为空的行（只保留有内容的行）
            return line.trim().length > 0;
          })
          .join('\n')
          .trim(); // 移除首尾空白
        
        // 清理末尾可能存在的多余字符（如单引号 '）
        // 移除末尾的所有单引号，确保JSON格式正确
        cleanStruct = cleanStruct.replace(/'+$/, ''); // 移除末尾的单引号
        cleanStruct = cleanStruct.trim(); // 再次清理首尾空白
        
        // 第二步：替换特殊占位符 {key}, {prompt}, {template_prompt}, {user_prompt}, {negative_prompt}
        // 统一的占位符替换函数：根据占位符是否在引号内和值类型，正确替换
        const replaceSpecialPlaceholder = (placeholderPattern, value, valueName) => {
          if (value === null || value === undefined || !cleanStruct.includes(placeholderPattern)) {
            return;
          }
          
          // 匹配两种格式："{placeholder}" 和 {placeholder}
          // 注意：我们需要分别匹配引号内的占位符和引号外的占位符
          // 对于引号内的占位符，只替换占位符本身，保留引号
          // 对于引号外的占位符，替换整个占位符（包括引号，如果有）
          const escapedPattern = placeholderPattern.replace(/[{}]/g, '\\$&');
          // 先匹配引号内的占位符："{placeholder}"，只替换占位符部分
          const quotedRegex = new RegExp(`"${escapedPattern}"`, 'g');
          // 再匹配引号外的占位符：{placeholder}
          const unquotedRegex = new RegExp(escapedPattern, 'g');
          
          // 先处理引号内的占位符（优先级更高）
          if (quotedRegex.test(cleanStruct)) {
            // 占位符在引号内：只替换占位符本身，保留引号
            // 例如：模板 "prompt": "{prompt}" -> "prompt": "转义后的内容"
            let replacement;
            if (typeof value === 'string') {
              const jsonStringified = JSON.stringify(value);
              // 移除外层引号，只保留转义后的内容
              replacement = jsonStringified.slice(1, -1);
            } else if (Array.isArray(value)) {
              // 特殊处理：对于图片字段（image, base_image_url等），如果是数组，取第一个元素
              // 因为豆包等API的 image 字段期望字符串而不是数组
              const imageFields = ['image', 'base_image_url', 'mask_image_url', 'image_url', 'url'];
              const placeholderName = placeholderPattern.replace(/[{}]/g, '');
              if (imageFields.includes(placeholderName) && value.length > 0) {
                const firstValue = value[0];
                if (typeof firstValue === 'string') {
                  // 使用第一个元素作为字符串值
                  const jsonStringified = JSON.stringify(firstValue);
                  replacement = jsonStringified.slice(1, -1);
                } else {
                  // 第一个元素不是字符串，使用 JSON.stringify
                  replacement = JSON.stringify(value).slice(1, -1);
                  console.warn(`⚠️ 占位符 "${placeholderPattern}" 在引号内，是数组但第一个元素不是字符串，已序列化`);
                }
              } else {
                // 非图片字段的数组：使用 JSON.stringify，但移除外层引号（因为模板中已经有引号了）
                replacement = JSON.stringify(value).slice(1, -1);
                console.warn(`⚠️ 占位符 "${placeholderPattern}" 在引号内，但值是数组，已移除外层引号`);
              }
            } else if (typeof value === 'object' && value !== null) {
              // 对象：使用 JSON.stringify，但移除外层引号（因为模板中已经有引号了）
              replacement = JSON.stringify(value).slice(1, -1);
              console.warn(`⚠️ 占位符 "${placeholderPattern}" 在引号内，但值是对象，已移除外层引号`);
            } else {
              // 数字、布尔等：转换为字符串后使用 JSON.stringify
              const jsonStringified = JSON.stringify(String(value));
              replacement = jsonStringified.slice(1, -1);
            }
            // 只替换占位符本身，保留引号
            cleanStruct = cleanStruct.replace(quotedRegex, `"${replacement}"`);
          } else {
            // 处理引号外的占位符
            // 但需要检查是否在双花括号中（如 "{{prompt}}"），如果是，则按在引号内处理
            // 提取占位符名称（去掉花括号）
            const placeholderName = placeholderPattern.replace(/[{}]/g, '');
            const doubleBraceRegex = new RegExp(`"\\{\\{${placeholderName}\\}\\}"`, 'g');
            if (doubleBraceRegex.test(cleanStruct)) {
              // 占位符在双花括号中（如 "{{prompt}}"），按在引号内处理
              let replacement;
              if (typeof value === 'string') {
                const jsonStringified = JSON.stringify(value);
                replacement = jsonStringified.slice(1, -1); // 移除外层引号
              } else if (Array.isArray(value) || (typeof value === 'object' && value !== null)) {
                replacement = JSON.stringify(value).slice(1, -1);
              } else {
                replacement = JSON.stringify(String(value)).slice(1, -1);
              }
              // 替换 "{{placeholder}}" 为 "转义后的内容"
              cleanStruct = cleanStruct.replace(doubleBraceRegex, `"${replacement}"`);
            } else {
              // 真正的引号外占位符
              cleanStruct = cleanStruct.replace(unquotedRegex, (match) => {
                let replacement;
                if (typeof value === 'string') {
                  // 直接使用 JSON.stringify 的结果（包含引号）
                  replacement = JSON.stringify(value);
                } else if (Array.isArray(value) || (typeof value === 'object' && value !== null)) {
                  // 数组或对象：使用 JSON.stringify
                  replacement = JSON.stringify(value);
                } else {
                  // 数字、布尔等：转换为字符串后使用 JSON.stringify
                  replacement = JSON.stringify(String(value));
                }
                return replacement;
              });
            }
          }
        };
        
        // 替换 {key} 占位符
        if (apiKey) {
          replaceSpecialPlaceholder('{key}', apiKey, '{key}');
        }
        
        // 替换 {prompt} 占位符（向后兼容：合并后的提示词，包含模板+用户输入）
        if (businessParams.prompt !== undefined && businessParams.prompt !== null) {
          replaceSpecialPlaceholder('{prompt}', businessParams.prompt, '{prompt}');
        }
        
        // 替换 {template_prompt} 占位符（仅后台配置的模板提示词）
        if (businessParams.template_prompt !== undefined && businessParams.template_prompt !== null) {
          replaceSpecialPlaceholder('{template_prompt}', businessParams.template_prompt, '{template_prompt}');
        }
        
        // 替换 {user_prompt} 占位符（仅用户输入的提示词）
        if (businessParams.user_prompt !== undefined && businessParams.user_prompt !== null) {
          replaceSpecialPlaceholder('{user_prompt}', businessParams.user_prompt, '{user_prompt}');
        }
        
        // 替换 {negative_prompt} 占位符
        if (businessParams.negative_prompt !== undefined && businessParams.negative_prompt !== null) {
          replaceSpecialPlaceholder('{negative_prompt}', businessParams.negative_prompt, '{negative_prompt}');
        }
        
        // 检查是否有 {content} 占位符（无论 businessParams.content 是否存在都要处理）
        const hasContentPlaceholder = cleanStruct.includes('{content}');
        
        // 如果有 {content} 占位符，先将其替换为 null，然后解析为对象，再在对象中设置 content
        // 这样可以避免在字符串层面处理包含大量 base64 图片数据的大对象
        if (hasContentPlaceholder) {
          // 检查是否有引号包裹的 {content}（这种情况是错误的）
          if (cleanStruct.match(/["']\{content\}["']/)) {
            console.warn('⚠️ 检测到 {content} 在引号内，这会导致格式错误。请确保模板中使用 "content": {content}（无引号）而不是 "content": "{content}"');
            // 修复：将引号内的 {content} 替换为 null（移除引号）
            cleanStruct = cleanStruct.replace(/["']\{content\}["']/g, 'null');
          }
          
          // 先将未在引号内的 {content} 替换为 null，然后解析为对象
          let structWithoutContent = cleanStruct.replace(/\{content\}/g, 'null');
          
          // 清理空行，确保JSON格式正确（移除所有完全空白的行）
          structWithoutContent = structWithoutContent.split('\n')
            .filter(line => line.trim().length > 0)
            .join('\n')
            .trim();
          
          // 检查并修复不完整的JSON（如果缺少闭合括号）
          if (structWithoutContent && !structWithoutContent.trim().endsWith('}') && !structWithoutContent.trim().endsWith(']')) {
            const openBraces = (structWithoutContent.match(/{/g) || []).length;
            const closeBraces = (structWithoutContent.match(/}/g) || []).length;
            const openBrackets = (structWithoutContent.match(/\[/g) || []).length;
            const closeBrackets = (structWithoutContent.match(/\]/g) || []).length;
            
            let missingBraces = openBraces - closeBraces;
            let missingBrackets = openBrackets - closeBrackets;
            
            while (missingBrackets > 0) {
              structWithoutContent += '\n]';
              missingBrackets--;
            }
            while (missingBraces > 0) {
              structWithoutContent += '\n}';
              missingBraces--;
            }
            
            console.warn('⚠️ 检测到JSON格式不完整（移除content后），已自动添加缺失的闭合括号');
          }
          
          try {
            const parsedStruct = JSON.parse(structWithoutContent);
            // 在对象中设置 content 字段（仅在模板包含 {content} 占位符时）
            // hasContentPlaceholder 已在此代码块的作用域内，为 true（因为进入了这个 if 分支）
            if (businessParams.content && Array.isArray(businessParams.content) && businessParams.content.length > 0) {
              this.setContentInObject(parsedStruct, businessParams.content, new WeakSet(), '', parsedStruct);
            }
            requestStruct = parsedStruct;
          } catch (error) {
            // 如果解析失败，输出详细错误信息
            console.error('❌ 移除 {content} 后解析失败:', {
              error: error.message,
              templatePreview: structWithoutContent.substring(0, 500)
            });
            // 如果解析失败，可能是模板中还有其他占位符，继续后续处理
            console.warn('⚠️ 将在替换所有占位符后重新解析');
            // 暂时保留 {content}，稍后处理
            requestStruct = cleanStruct;
          }
        } else {
          // 如果没有 {content} 占位符，尝试正常解析
          try {
            // 再次清理：移除所有空白行
            const finalStruct = cleanStruct.split('\n')
              .filter(line => line.trim().length > 0)
              .join('\n');
            
            requestStruct = JSON.parse(finalStruct);
          } catch (error) {
            // 如果解析失败，输出详细的错误信息
            const positionMatch = error.message.match(/position (\d+)/);
            const position = positionMatch ? parseInt(positionMatch[1]) : null;
            
            console.error('❌ 初步解析失败，模板内容:', {
              templateLength: cleanStruct.length,
              errorMessage: error.message,
              errorPosition: position,
              templatePreview: cleanStruct.substring(0, Math.min(500, cleanStruct.length)),
              templateAroundError: position !== null && position < cleanStruct.length
                ? cleanStruct.substring(Math.max(0, position - 100), Math.min(cleanStruct.length, position + 100))
                : null
            });
            
            // 如果解析失败，可能是包含{{}}占位符的模板字符串，稍后处理
            console.warn('⚠️ 请求体结构模板解析失败，将在替换所有占位符后重新解析:', error.message);
            requestStruct = cleanStruct; // 保持为字符串，后续会继续处理
          }
        }
      }
      
      // 如果request_struct已经是对象，也需要替换特殊占位符
      if (typeof requestStruct === 'object' && requestStruct !== null) {
        // 将对象转换为字符串，替换特殊占位符，再转回对象
        let structStr = JSON.stringify(requestStruct);
        let hasSpecialPlaceholders = false;
        
        // 统一替换特殊占位符：{key}, {prompt}, {template_prompt}, {user_prompt}, {negative_prompt}
        // 对象模板中，占位符会被 JSON.stringify 转义，需要匹配转义后的格式
        const replaceSpecialPlaceholderInObject = (placeholderPattern, value, valueName) => {
          if (value === null || value === undefined || !structStr.includes(placeholderPattern)) {
            return false;
          }
          
          // 在对象模板中，JSON.stringify 后的字符串里，占位符会被转义
          // 例如：{key} 在 JSON.stringify 后变成 \"{key}\"
          const escapedPlaceholder = placeholderPattern.replace(/"/g, '\\"').replace(/[{}]/g, '\\$&');
          const regex = new RegExp(`\\\\"${escapedPlaceholder}\\\\"`, 'g');
          
          if (regex.test(structStr)) {
            let replacement;
            
            // 统一处理：使用 JSON.stringify 确保所有特殊字符都被正确转义
            if (typeof value === 'string') {
              // 字符串：使用 JSON.stringify 转义（会自动处理所有特殊字符，包括中文引号）
              replacement = JSON.stringify(value).slice(1, -1); // 移除外层引号，因为后面会添加
            } else if (Array.isArray(value) || (typeof value === 'object' && value !== null)) {
              // 数组或对象：使用 JSON.stringify，然后移除外层引号
              replacement = JSON.stringify(value).slice(1, -1); // 移除外层引号
            } else {
              // 数字、布尔等：转换为字符串后使用 JSON.stringify
              replacement = JSON.stringify(String(value)).slice(1, -1); // 移除外层引号
            }
            
            structStr = structStr.replace(regex, `\\"${replacement}\\"`);
            return true;
          }
          
          return false;
        };
        
        // 替换特殊占位符
        if (apiKey && replaceSpecialPlaceholderInObject('{key}', apiKey, '{key}')) {
          hasSpecialPlaceholders = true;
        }
        
        if (businessParams.prompt !== undefined && businessParams.prompt !== null && 
            replaceSpecialPlaceholderInObject('{prompt}', businessParams.prompt, '{prompt}')) {
          hasSpecialPlaceholders = true;
        }
        
        if (businessParams.template_prompt !== undefined && businessParams.template_prompt !== null &&
            replaceSpecialPlaceholderInObject('{template_prompt}', businessParams.template_prompt, '{template_prompt}')) {
          hasSpecialPlaceholders = true;
        }
        
        if (businessParams.user_prompt !== undefined && businessParams.user_prompt !== null &&
            replaceSpecialPlaceholderInObject('{user_prompt}', businessParams.user_prompt, '{user_prompt}')) {
          hasSpecialPlaceholders = true;
        }
        
        if (businessParams.negative_prompt !== undefined && businessParams.negative_prompt !== null &&
            replaceSpecialPlaceholderInObject('{negative_prompt}', businessParams.negative_prompt, '{negative_prompt}')) {
          hasSpecialPlaceholders = true;
        }
        
        // 替换 {content} 占位符（特殊处理：避免在字符串层面处理大对象）
        if (businessParams.content && structStr.includes('{content}')) {
          // 先处理引号内的 {content}（错误格式）
          if (structStr.match(/["']\{content\}["']/)) {
            console.warn('⚠️ 检测到 {content} 在引号内，自动修复为 null');
            // 将引号内的 {content} 替换为 null（移除引号）
            structStr = structStr.replace(/["']\{content\}["']/g, 'null');
          }
          // 对于 content 数组，先将其替换为 null，解析为对象后再设置
          // 这样可以避免在字符串层面处理包含大量 base64 图片数据的大对象
          structStr = structStr.replace(/\{content\}/g, 'null');
          hasSpecialPlaceholders = true;
        }
        
        // 如果有特殊占位符被替换，重新解析为对象
        if (hasSpecialPlaceholders) {
          try {
            requestStruct = JSON.parse(structStr);
            // 只有在模板中包含 {content} 占位符时，才设置 content 字段
            const originalTemplate = toolConfig?.config?.request_struct;
            const templateStr = typeof originalTemplate === 'string' ? originalTemplate : JSON.stringify(originalTemplate || {});
            const hasContentInTemplate = templateStr.includes('{content}');
            
            if (hasContentInTemplate && businessParams.content && Array.isArray(businessParams.content) && businessParams.content.length > 0) {
              this.setContentInObject(requestStruct, businessParams.content, new WeakSet(), '', requestStruct);
            }
          } catch (error) {
            console.warn('⚠️ 替换特殊占位符后无法解析为对象，保持原对象');
          }
        }
      }

      // 如果仍然是字符串，需要先替换占位符再解析
      if (typeof requestStruct === 'string') {
        // 如果还有遗留的 {content} 占位符（之前没有被处理），先替换为 null
        if (requestStruct.includes('{content}')) {
          // 先处理引号内的 {content}（错误格式）
          // 匹配 "content": "{content}" 或 'content': '{content}' 格式
          if (requestStruct.match(/["']content["']\s*:\s*["']\{content\}["']/)) {
            console.warn('⚠️ 检测到 {content} 在引号内，自动修复为 null');
            // 将 "content": "{content}" 替换为 "content": null（移除引号）
            requestStruct = requestStruct.replace(/["']content["']\s*:\s*["']\{content\}["']/g, '"content":null');
          }
          // 再处理未在引号内的 {content}
          requestStruct = requestStruct.replace(/\{content\}/g, 'null');
        }
        
        // 如果包含{{}}占位符，需要替换后再解析
        if (requestStruct.includes('{{')) {
          // 先预处理参数
          const processedParams = this.preprocessParams(paramMappings, businessParams);
          let templateStr = requestStruct;
        
        // 提取所有占位符（包括不在映射中的）
        const allPlaceholders = templateStr.match(/\{\{(\w+)\}\}/g) || [];
        const placeholderNames = [...new Set(allPlaceholders.map(p => p.replace(/\{\{|\}\}/g, '')))];
        
        // 🔒 修复：对于 {{content}} 占位符，不要替换为字符串 'null'
        // 应该保留占位符，在后续的 setContentInObject 中处理
        const hasContentPlaceholder = placeholderNames.includes('content') && businessParams.content;
        if (hasContentPlaceholder) {
          // 不要替换为字符串，保留占位符，后续在 setContentInObject 中处理
          // templateStr = templateStr.replace(/\{\{content\}\}/g, 'null'); // ❌ 删除：会导致 content 变成字符串 'null'
          placeholderNames.splice(placeholderNames.indexOf('content'), 1); // 从待处理列表中移除，避免在字符串替换中处理
        }
        
        // 修复不完整的占位符（缺少闭合的 }）
        // 例如："{{imageQuality}" -> "{{imageQuality}}"
        templateStr = templateStr.replace(/\{\{(\w+)\}(?!\})/g, (match, key) => {
          const fullPlaceholder = `{{${key}}}`;
          if (placeholderNames.includes(key)) {
            console.warn(`⚠️ 检测到不完整的占位符 "${match}"，已修复为 "${fullPlaceholder}"`);
            return fullPlaceholder;
          }
          return match;
        });
        
        // 替换其他占位符（{{key}}格式），统一处理所有类型
        placeholderNames.forEach(key => {
          // 🔒 修复：参数隔离 - 检查参数是否在当前模型的 paramMapping 中
          // 如果不在，且不在 processedParams 中，则不使用 businessParams 中的值（避免参数污染）
          const isInParamMapping = paramMappings && Array.isArray(paramMappings) && paramMappings.some(m => 
            m.business_param === key || m.vendor_param === key
          );
          
          let value;
          if (processedParams[key] !== undefined) {
            // 优先使用 processedParams（已经过预处理和验证）
            value = processedParams[key];
          } else if (isInParamMapping && businessParams[key] !== undefined) {
            // 只有在参数映射配置中存在时才使用 businessParams 中的值
            value = businessParams[key];
          } else if (!isInParamMapping && businessParams[key] !== undefined) {
            // 🔒 参数污染检测：如果参数不在映射配置中，但在 businessParams 中存在，记录警告
            console.warn(`⚠️ [参数隔离] 占位符 "{{${key}}}" 不在当前模型的参数映射配置中，但 businessParams 中存在该参数，可能是参数污染，将不使用该值`);
            value = undefined;
          } else {
            value = undefined;
          }
          
          // 如果值为 undefined，跳过替换（占位符将在后续的 cleanUnusedPlaceholders 中被清理）
          if (value === undefined || value === null) {
            return; // 跳过，不替换占位符
          }
          
          const placeholder = `{{${key}}}`;
          
          // 特殊处理：对于图片URL字段，如果是数组，自动取第一个元素（因为阿里云等API只支持单个图片）
          // 这个处理在占位符替换之前进行，确保即使参数不在映射配置中也能正确处理
          // 特殊处理：对于图片URL字段，如果是数组，自动取第一个元素（因为阿里云等API只支持单个图片）
          // 注意：image 字段也包含在内，因为豆包等API的 image 字段期望字符串而不是数组
          const imageUrlFields = ['base_image_url', 'mask_image_url', 'image_url', 'url', 'image'];
          if (imageUrlFields.includes(key) && Array.isArray(value) && value.length > 0) {
            const firstValue = value[0];
            if (typeof firstValue === 'string') {
              value = firstValue;
            } else {
              console.warn(`⚠️ [占位符替换前] ${key} 是数组，但第一个元素不是字符串，保持原样`);
            }
          }
          
          // 特殊处理：如果是 images 参数，根据平台配置转换格式
          if (key === 'images' && Array.isArray(value)) {
            // 从 toolConfig 中获取 endpoint（支持多种字段名）
            const endpoint = toolConfig.api_endpoint || toolConfig.apiEndpoint || toolConfig.endpoint;
            if (endpoint) {
              const { transformImagesByPlatform } = require('../config/platformConfig');
              value = transformImagesByPlatform(endpoint, value);
            }
          }
          
          // 如果占位符在模板中且有值
          if (templateStr.includes(placeholder) && value !== undefined && value !== null) {
            // 调试信息：打印值的类型和内容
            const valueType = Array.isArray(value) ? 'array' : typeof value;
            const valuePreview = Array.isArray(value) 
              ? `array[${value.length}]` 
              : (typeof value === 'string' ? value.substring(0, 50) : String(value));
            
            // 使用正则表达式匹配占位符，支持两种格式：
            // 1. "{{key}}" - 在引号内的占位符
            // 2. {{key}} - 不在引号内的占位符
            const regex = new RegExp(`("\\{\\{${key}\\}\\}")|(\\{\\{${key}\\}\\})`, 'g');
            
            templateStr = templateStr.replace(regex, (match, quotedMatch, unquotedMatch) => {
              const isInQuotes = quotedMatch !== undefined;
              let replacement;
              
              // 统一处理逻辑：根据值类型决定替换方式
              if (Array.isArray(value)) {
                // 数组类型处理
                if (isInQuotes) {
                  // 占位符在引号内：如果期望字符串，取数组的第一个元素
                  // 特殊处理：对于 base_image_url、mask_image_url 等图片URL字段，通常期望字符串
                  // 特殊处理：对于图片URL字段，如果是数组，自动取第一个元素（因为阿里云等API只支持单个图片）
                  // 注意：image 字段也包含在内，因为豆包等API的 image 字段期望字符串而不是数组
                  const imageUrlFields = ['base_image_url', 'mask_image_url', 'image_url', 'url', 'image'];
                  const isImageUrlField = imageUrlFields.includes(key);
                  
                  if (isImageUrlField && value.length > 0) {
                    // 取第一个元素作为字符串值
                    const firstValue = value[0];
                    if (typeof firstValue === 'string') {
                      // 使用第一个元素作为字符串值
                      const jsonStringified = JSON.stringify(firstValue);
                      replacement = jsonStringified.slice(1, -1); // 移除外层引号，只保留转义后的内容
                      // 注意：match 是 "{{key}}"，我们需要替换为 "转义后的内容"
                      // 所以 replacement 应该是 "转义后的内容"（包含引号）
                      replacement = `"${replacement}"`;
                    } else {
                      // 如果第一个元素不是字符串，序列化整个数组（向后兼容）
                      replacement = JSON.stringify(value);
                      replacement = `"${replacement}"`;
                      console.warn(`⚠️ 占位符 "{{${key}}}" 在引号内，数组第一个元素不是字符串，已序列化整个数组`);
                    }
                  } else {
                    // 其他字段：序列化整个数组
                    replacement = JSON.stringify(value);
                    replacement = `"${replacement}"`; // 添加引号
                    console.warn(`⚠️ 占位符 "{{${key}}}" 在引号内，但值是数组，已序列化并添加引号 (key=${key}, isImageUrlField=${isImageUrlField}, value.length=${value.length})`);
                  }
                } else {
                  // 占位符不在引号内：直接序列化为JSON数组
                  replacement = JSON.stringify(value);
                }
                
                if (replacement.length > 1024 * 1024) {
                  console.warn(`⚠️ 占位符 {{${key}}} 的值过大 (${(replacement.length / 1024 / 1024).toFixed(2)}MB)`);
                }
              } else if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
                // 对象类型：转换为JSON对象字符串
                replacement = JSON.stringify(value);
                if (isInQuotes) {
                  // 占位符在引号内：match 是 "{{key}}"，需要返回带引号的值
                  replacement = `"${replacement}"`; // 添加引号
                  console.warn(`⚠️ 占位符 "{{${key}}}" 在引号内，但值是对象，已添加引号`);
                }
              } else if (typeof value === 'string') {
                // 字符串类型
                // 使用 JSON.stringify 统一处理所有特殊字符（包括中文引号、控制字符等）
                // JSON.stringify 会自动转义所有需要转义的字符，确保 JSON 格式正确
                const jsonStringified = JSON.stringify(value);
                
                if (isInQuotes) {
                  // 占位符在引号内：JSON.stringify 返回的是 "value"（包含引号）
                  // 但模板中已经有引号了，所以需要移除外层引号，只保留转义后的内容
                  // 注意：match 是 "{{key}}"，所以返回时需要带引号，替换后变成 "转义后的内容"
                  replacement = jsonStringified.slice(1, -1); // 移除外层引号
                  // 返回带引号的值，因为 match 是 "{{key}}"，需要替换为 "转义后的内容"
                  replacement = `"${replacement}"`; // 添加引号，确保替换后保留引号
                } else {
                  // 占位符不在引号内
                  // 特殊处理：如果字符串是纯数字（整数或浮点数），转换为数字类型
                  // 这样可以确保像 n 这样的参数是数字而不是字符串
                  const numValue = Number(value);
                  if (!isNaN(numValue) && isFinite(numValue) && value.trim() === String(numValue)) {
                    // 字符串是有效的数字，转换为数字类型
                    replacement = String(numValue);
                  } else {
                    // 不是纯数字字符串，使用 JSON.stringify
                    replacement = jsonStringified;
                  }
                }
              } else if (typeof value === 'number') {
                // 数字类型：直接使用字符串形式
                replacement = String(value);
                if (isInQuotes) {
                  // 占位符在引号内：match 是 "{{key}}"，需要返回带引号的值
                  replacement = `"${replacement}"`; // 添加引号
                  console.warn(`⚠️ 占位符 "{{${key}}}" 在引号内，但值是数字，已添加引号`);
                }
                if (isNaN(value) || !isFinite(value)) {
                  console.warn(`⚠️ 占位符 {{${key}}} 的值不是有效数字: ${value}`);
                  replacement = isInQuotes ? `"${String(value)}"` : JSON.stringify(String(value));
                }
              } else if (typeof value === 'boolean') {
                // 布尔类型：直接使用字符串形式
                replacement = String(value);
                if (isInQuotes) {
                  // 占位符在引号内：match 是 "{{key}}"，需要返回带引号的值
                  replacement = `"${replacement}"`; // 添加引号
                  console.warn(`⚠️ 占位符 "{{${key}}}" 在引号内，但值是布尔值，已添加引号`);
                }
              } else {
                // 其他类型：转换为字符串
                // 使用 JSON.stringify 统一处理所有特殊字符
                const jsonStringified = JSON.stringify(String(value));
                if (isInQuotes) {
                  // 占位符在引号内：JSON.stringify 返回的是 "value"（包含引号）
                  // 但模板中已经有引号了，所以需要移除外层引号
                  // 注意：match 是 "{{key}}"，所以返回时需要带引号
                  const innerValue = jsonStringified.slice(1, -1); // 移除外层引号
                  replacement = `"${innerValue}"`; // 添加引号，确保替换后保留引号
                } else {
                  // 占位符不在引号内，直接使用 JSON.stringify 的结果（包含引号）
                  replacement = jsonStringified;
                }
              }
              
              return replacement;
            });
          } else if (templateStr.includes(placeholder)) {
              console.warn(`⚠️ 占位符 {{${key}}} 的值为 undefined 或 null，保留原占位符`);
          }
        });
        
        // 解析为JSON对象
        try {
          // 在解析前，先修复 "{null}" 字符串（这是 {content} 在引号内被错误替换的结果）
          // 将 "content":"{null}" 修复为 "content":null
          templateStr = templateStr.replace(/["']content["']\s*:\s*["']\{null\}["']/g, '"content":null');
          templateStr = templateStr.replace(/["']content["']\s*:\s*\{null\}/g, '"content":null');
          
          // 在解析前，清理可能残留的未替换占位符
          // 注意：只替换不在引号内的占位符（即不在字符串值中的占位符）
          // 方法：先找到所有字符串值的位置，然后只替换不在字符串内的占位符
          // 简化方案：由于 JSON 字符串中的引号是转义的（\"），我们可以通过计算引号配对来判断
          // 更简单的方法：替换所有占位符为 null（因为 JSON 字符串中的引号是转义的，不会误匹配）
          templateStr = templateStr.replace(/\{\{(\w+)\}\}/g, 'null');
          
          // 再次清理空白行，确保格式正确（移除所有完全空白的行）
          templateStr = templateStr.split('\n')
            .filter(line => line.trim().length > 0)
            .join('\n')
            .trim();
          
          // 检查并修复不完整的JSON（如果缺少闭合括号）
          if (templateStr && !templateStr.trim().endsWith('}') && !templateStr.trim().endsWith(']')) {
            // 计算未闭合的括号
            const openBraces = (templateStr.match(/{/g) || []).length;
            const closeBraces = (templateStr.match(/}/g) || []).length;
            const openBrackets = (templateStr.match(/\[/g) || []).length;
            const closeBrackets = (templateStr.match(/\]/g) || []).length;
            
            // 如果缺少闭合括号，自动添加
            let missingBraces = openBraces - closeBraces;
            let missingBrackets = openBrackets - closeBrackets;
            
            // 先闭合数组，再闭合对象
            while (missingBrackets > 0) {
              templateStr += '\n]';
              missingBrackets--;
            }
            while (missingBraces > 0) {
              templateStr += '\n}';
              missingBraces--;
            }
            
            console.warn('⚠️ 检测到JSON格式不完整，已自动添加缺失的闭合括号');
          }
          
          // 再次检查并修复 "{null}" 字符串（在添加闭合括号后）
          templateStr = templateStr.replace(/["']content["']\s*:\s*["']\{null\}["']/g, '"content":null');
          templateStr = templateStr.replace(/["']content["']\s*:\s*\{null\}/g, '"content":null');
          
          // 清理末尾可能存在的多余字符（如单引号 '）
          // 移除末尾的所有单引号、双引号（如果它们不在 JSON 结构中）
          templateStr = templateStr.replace(/'+$/, ''); // 移除末尾的单引号
          templateStr = templateStr.trim(); // 再次清理首尾空白
          
          requestStruct = JSON.parse(templateStr);
          
          // 如果之前特殊处理了 content，现在在对象中设置
          // 只有在模板确实包含 {content} 或 {{content}} 占位符时才设置
          // 重新检查原始模板中是否包含 content 占位符（检查单花括号和双花括号两种格式）
          const originalRequestStruct = toolConfig?.config?.request_struct;
          const originalTemplateStr = typeof originalRequestStruct === 'string' 
            ? originalRequestStruct 
            : JSON.stringify(originalRequestStruct || {});
          const hasContentInOriginalTemplate = originalTemplateStr.includes('{content}') || originalTemplateStr.includes('{{content}}');
          
          if (hasContentInOriginalTemplate && businessParams.content && Array.isArray(businessParams.content) && businessParams.content.length > 0) {
            this.setContentInObject(requestStruct, businessParams.content, new WeakSet(), '', requestStruct);
          } else if (!hasContentInOriginalTemplate) {
            // 如果模板不包含 {content} 占位符，但请求体中意外有 content 字段，删除它
            if (requestStruct.content !== undefined) {
              console.warn('⚠️ 检测到请求体中有 content 字段，但模板不包含 {content} 占位符（分开传递模式），删除该字段');
              delete requestStruct.content;
            }
          }
        } catch (error) {
          // 提取错误位置信息
          const positionMatch = error.message.match(/position (\d+)/);
          const position = positionMatch ? parseInt(positionMatch[1]) : null;
          
          // 计算错误所在的行号和列号
          let errorLine = null;
          let errorCol = null;
          if (position !== null) {
            const beforeError = templateStr.substring(0, position);
            const lines = beforeError.split('\n');
            errorLine = lines.length;
            errorCol = lines[lines.length - 1].length + 1;
          }
          
          // 显示错误位置周围的上下文（对于大文件，只显示关键部分）
          let errorContext = '';
          if (position !== null && position < templateStr.length) {
            const start = Math.max(0, position - 100);
            const end = Math.min(templateStr.length, position + 100);
            errorContext = templateStr.substring(start, end);
            const pointer = ' '.repeat(Math.max(0, position - start)) + '^';
            errorContext = `${errorContext}\n${pointer}`;
            
            // 显示错误行及其前后各 2 行
            if (errorLine !== null) {
              const allLines = templateStr.split('\n');
              const contextStart = Math.max(0, errorLine - 3);
              const contextEnd = Math.min(allLines.length, errorLine + 2);
              const contextLines = allLines.slice(contextStart, contextEnd);
              const lineNumbers = Array.from({ length: contextLines.length }, (_, i) => contextStart + i + 1);
              const lineContext = contextLines.map((line, idx) => {
                const lineNum = lineNumbers[idx];
                const marker = lineNum === errorLine ? ' >>> ' : '     ';
                return `${marker}${lineNum}: ${line}`;
              }).join('\n');
              errorContext = `\n行上下文:\n${lineContext}\n\n字符上下文:\n${errorContext}`;
            }
          }
          
          // 对于大文件，只记录前1000字符和错误位置附近的内容
          const templatePreview = templateStr.length > 1000 
            ? templateStr.substring(0, 1000) + '...(文件过大，已截断)'
            : templateStr;
          
          console.error('❌ JSON解析失败:', {
            templateLength: templateStr.length,
            error: error.message,
            errorPosition: position,
            errorLine: errorLine,
            errorCol: errorCol,
            templatePreview: templatePreview.substring(0, 500),
            errorContext: errorContext
          });
          
          // 输出完整的错误上下文到控制台
          console.error('❌ 错误详细信息:');
          console.error('错误消息:', error.message);
          if (errorLine !== null) {
            console.error(`错误位置: 第 ${errorLine} 行，第 ${errorCol} 列，字符位置 ${position}`);
          }
          console.error('错误上下文:', errorContext || templatePreview.substring(0, 1000));
          
          throw new Error(`请求体格式错误：无法解析为JSON对象: ${error.message}${errorLine ? ` (第 ${errorLine} 行，第 ${errorCol} 列)` : ''}${errorContext ? '\n' + errorContext : ''}`);
        }
        } // 闭合 if (requestStruct.includes('{{'))
      } // 闭合 if (typeof requestStruct === 'string')

      // 1. 预处理业务参数（填充默认值、验证、转换）
      const processedParams = this.preprocessParams(paramMappings, businessParams);
      // 适配器：内容预处理（当前为无变更实现，保持行为一致）
      let adaptedContent = processedParams.content;
      if (Array.isArray(processedParams.content) && contentAdapter && typeof contentAdapter.transformContent === 'function') {
        try {
          adaptedContent = contentAdapter.transformContent(processedParams.content, { toolConfig, businessParams: processedParams });
        } catch (error) {
          console.warn(`⚠️ [contentAdapter] transformContent 失败，使用原始内容: ${error.message}`);
          adaptedContent = processedParams.content;
        }
      }
      
      // 调试：记录 size 参数的值
      if (businessParams.size !== undefined || processedParams.size !== undefined) {
        console.log(`🔍 [占位符调试] size 参数值:`, {
          businessParams_size: businessParams.size,
          processedParams_size: processedParams.size,
          final_size: processedParams.size !== undefined ? processedParams.size : businessParams.size
        });
      } else {
        console.warn(`⚠️ [占位符调试] size 参数未传递，{{size}} 占位符将无法替换`);
      }

      // 2. 深度克隆请求体模板
      let requestBody = this.deepClone(requestStruct);

      // 3. 替换占位符（传递apiKey用于替换{key}占位符）
      this.replacePlaceholders(requestBody, processedParams, paramMappings, apiKey);
      
      // 调试：检查替换后的 generation_config
      if (requestBody.generation_config) {
        console.log(`🔍 [占位符调试] 替换后的 generation_config:`, JSON.stringify(requestBody.generation_config));
      }
      
      // 3.5. 确保 content 字段是数组（仅在模板包含 {content} 占位符时）
      // 检查原始模板中是否包含 {content} 占位符
      const originalRequestStruct = toolConfig?.config?.request_struct;
      let hasContentPlaceholderInTemplate = false;
      
      if (originalRequestStruct) {
        // 将模板转换为字符串格式进行检查
        const templateStr = typeof originalRequestStruct === 'string' 
          ? originalRequestStruct 
          : JSON.stringify(originalRequestStruct);
        hasContentPlaceholderInTemplate = templateStr.includes('{content}');
        
        if (hasContentPlaceholderInTemplate) {
        }
      }
      
      // 只有在模板中包含 {content} 占位符时，才设置 content 字段
      if (hasContentPlaceholderInTemplate && adaptedContent && Array.isArray(adaptedContent) && adaptedContent.length > 0) {
        // 先检查 messages[0].content 是否是字符串 "{null}" 或其他错误格式
        if (requestBody.messages?.[0]?.content && typeof requestBody.messages[0].content === 'string') {
          const contentStr = requestBody.messages[0].content;
          if (contentStr === '{null}' || contentStr === 'null' || contentStr === '"{null}"' || contentStr === '{{content}}' || contentStr.trim() === '') {
            console.warn(`⚠️ 检测到 messages[0].content 是错误格式的字符串: "${contentStr}"，将替换为数组`);
            requestBody.messages[0].content = adaptedContent;
          }
        }
        
        // 递归设置所有 content 字段（包括 messages[0].content）
        // 传递整个 requestBody 以便检测是否是 Gemini API 格式
        this.setContentInObject(requestBody, adaptedContent, new WeakSet(), '', requestBody);
        
        // 再次检查 messages[0].content，确保它已经被正确设置
        // 特别处理 messages[0].content，因为这是最关键的字段
        if (requestBody.messages && Array.isArray(requestBody.messages) && requestBody.messages.length > 0) {
          const message = requestBody.messages[0];
          if (message.content) {
            const finalContent = message.content;
            if (!Array.isArray(finalContent)) {
              console.error(`❌ 警告：messages[0].content 仍然是 ${typeof finalContent} 类型: ${JSON.stringify(finalContent).substring(0, 100)}`);
              // 强制设置为数组
              message.content = adaptedContent;
            }
          } else {
            // 如果 messages[0].content 不存在，直接设置
            console.warn('⚠️ messages[0].content 不存在，直接设置');
            message.content = adaptedContent;
          }
        }
      } else {
        // 如果模板不包含 {content} 占位符（分开传递模式），确保不会意外添加 content 字段
        // 检查是否在根对象上意外添加了 content 字段
        if (requestBody.content !== undefined) {
          console.warn('⚠️ 检测到请求体根对象上有 content 字段，但模板是分开传递模式（不包含 {content} 占位符），删除该字段');
          delete requestBody.content;
        }
      }

      // 4. 清理未使用的占位符（可选：保留或删除）
      // 调试：记录清理前的状态
      const beforeClean = JSON.stringify(requestBody);
      this.cleanUnusedPlaceholders(requestBody);
      // 调试：记录清理后的状态，如果 generation_config 被删除，记录警告
      if (beforeClean.includes('generation_config') && !JSON.stringify(requestBody).includes('generation_config')) {
        console.warn(`⚠️ [清理占位符] generation_config 对象在清理后被删除，可能因为所有字段都是未替换的占位符`);
      }
      if (requestBody.generation_config && Object.keys(requestBody.generation_config).length === 0) {
        console.warn(`⚠️ [清理占位符] generation_config 对象为空 {}，可能因为所有字段都被删除`);
      }
      // 4.1 构建后占位符残留审计（仅警告，不中断）
      const hasResidualPlaceholder = (node) => {
        if (node === null || node === undefined) return false;
        if (typeof node === 'string') {
          return node.includes('{{') || node.includes('{content}');
        }
        if (Array.isArray(node)) {
          return node.some(hasResidualPlaceholder);
        }
        if (typeof node === 'object') {
          return Object.values(node).some(hasResidualPlaceholder);
        }
        return false;
      };
      if (hasResidualPlaceholder(requestBody)) {
        console.warn(`⚠️ [占位符残留] 构建后检测到未清理的占位符，请检查模板/映射配置，tool=${toolIdentifier}`);
      }

      // 5. 验证最终请求体格式
      if (typeof requestBody === 'string') {
        // 在解析前，清理所有遗留的占位符（包括 {content} 和 {{}} 格式）
        if (requestBody.includes('{content}')) {
          console.warn('⚠️ 检测到遗留的 {content} 占位符，替换为 null');
          requestBody = requestBody.replace(/\{content\}/g, 'null');
        }
        if (requestBody.includes('{{')) {
          console.warn('⚠️ 检测到遗留的 {{}} 占位符，替换为 null');
          requestBody = requestBody.replace(/\{\{\w+\}\}/g, 'null');
        }
        
        // 清理空白行，确保JSON格式正确
        // 移除所有完全空白的行，只保留有内容的行
        requestBody = requestBody.split('\n')
          .filter(line => line.trim().length > 0)
          .join('\n')
          .trim();
        
        // 检查并修复不完整的JSON（如果缺少闭合括号）
        if (requestBody && !requestBody.trim().endsWith('}') && !requestBody.trim().endsWith(']')) {
          // 计算未闭合的括号
          const openBraces = (requestBody.match(/{/g) || []).length;
          const closeBraces = (requestBody.match(/}/g) || []).length;
          const openBrackets = (requestBody.match(/\[/g) || []).length;
          const closeBrackets = (requestBody.match(/\]/g) || []).length;
          
          // 如果缺少闭合括号，自动添加
          let missingBraces = openBraces - closeBraces;
          let missingBrackets = openBrackets - closeBrackets;
          
          // 先闭合数组，再闭合对象
          while (missingBrackets > 0) {
            requestBody += '\n]';
            missingBrackets--;
          }
          while (missingBraces > 0) {
            requestBody += '\n}';
            missingBraces--;
          }
          
          console.warn('⚠️ 检测到JSON格式不完整，已自动添加缺失的闭合括号');
        }
        
        // 清理末尾可能存在的多余字符（如单引号 '）
        requestBody = requestBody.replace(/'+$/, ''); // 移除末尾的单引号
        requestBody = requestBody.trim(); // 再次清理首尾空白
        
        console.error('❌ 最终请求体是字符串格式，尝试解析:', requestBody.substring(0, 500));
        try {
          requestBody = JSON.parse(requestBody);
          
          // 检查原始模板中是否包含 {content} 占位符
          const originalRequestStruct = toolConfig?.config?.request_struct;
          const templateStr = typeof originalRequestStruct === 'string' 
            ? originalRequestStruct 
            : JSON.stringify(originalRequestStruct || {});
          const hasContentInTemplate = templateStr.includes('{content}');
          
          // 只有在模板包含 {content} 占位符时，才设置 content 字段
          if (hasContentInTemplate && adaptedContent && Array.isArray(adaptedContent) && adaptedContent.length > 0) {
            this.setContentInObject(requestBody, adaptedContent, new WeakSet(), '', requestBody);
          } else if (!hasContentInTemplate && requestBody.content !== undefined) {
            // 如果模板不包含 {content} 占位符，删除意外添加的 content 字段
            console.warn('⚠️ 检测到最终请求体中有 content 字段，但模板不包含 {content} 占位符，删除该字段');
            delete requestBody.content;
          }
        } catch (error) {
          console.error('❌ 无法解析请求体字符串:', error.message);
          throw new Error(`请求体格式错误：无法解析为JSON对象: ${error.message}`);
        }
      }
      
      if (!requestBody || typeof requestBody !== 'object') {
        console.error('❌ 最终请求体格式错误:', typeof requestBody, requestBody);
        throw new Error('请求体格式错误：最终请求体不是有效对象');
      }

      // 适配器请求微调（保持现有日志和行为不变）
      if (requestTweaks && typeof requestTweaks.finalizeRequest === 'function') {
        try {
          requestBody = requestTweaks.finalizeRequest(requestBody, { toolConfig, businessParams: processedParams, adapterKey });
        } catch (error) {
          console.warn(`⚠️ [requestTweaks] finalizeRequest 失败，保持原请求体: ${error.message}`);
        }
      } else {
        // 保底：保持原有 Gemini 清理逻辑，避免行为改变
        if (this.isGeminiApiFormat(requestBody)) {
          if (requestBody.imageSize !== undefined) {
            console.warn('⚠️ [Gemini清理] 检测到根级别的 imageSize 字段，已从根级别删除（应在 generationConfig.imageConfig.imageSize 中）');
            delete requestBody.imageSize;
          }
          if (requestBody.aspectRatio !== undefined) {
            console.warn('⚠️ [Gemini清理] 检测到根级别的 aspectRatio 字段，已从根级别删除（应在 generationConfig.imageConfig.aspectRatio 中）');
            delete requestBody.aspectRatio;
          }
        }
      }

      return requestBody;
    } catch (error) {
      console.error('❌ 构建HTTP请求体失败:', error);
      throw new Error(`构建HTTP请求体失败: ${error.message}`);
    }
  }

  /**
   * 预处理参数：验证、转换、填充默认值
   * @param {Array} paramMappings - 参数映射配置
   * @param {Object} businessParams - 业务参数
   * @returns {Object} 处理后的参数
   * @deprecated 已移动到 httpRequestBuilder/paramPreprocessor.js，保留此方法以保持向后兼容
   */
  preprocessParams(paramMappings, businessParams) {
    return paramPreprocessor.preprocessParams(paramMappings, businessParams);
  }

  /**
   * 验证参数
   * @param {String} paramName - 参数名
   * @param {*} value - 参数值
   * @param {Object} validation - 验证规则
   * @deprecated 已移动到 httpRequestBuilder/paramPreprocessor.js
   */
  validateParam(paramName, value, validation) {
    return paramPreprocessor.validateParam(paramName, value, validation);
  }

  /**
   * 根据类型转换参数值
   * @param {*} value - 原始值
   * @param {String} targetType - 目标类型
   * @returns {*} 转换后的值
   * @deprecated 已移动到 httpRequestBuilder/paramPreprocessor.js
   */
  convertToType(value, targetType) {
    return paramPreprocessor.convertToType(value, targetType);
  }

  /**
   * 转换参数值
   * @param {*} value - 原始值
   * @param {String} transform - 转换函数名
   * @returns {*} 转换后的值
   * @deprecated 已移动到 httpRequestBuilder/paramPreprocessor.js
   */
  transformParam(value, transform) {
    return paramPreprocessor.transformParam(value, transform);
  }

  /**
   * 替换占位符（支持嵌套JSON路径）
   * @param {Object} obj - 要替换的对象
   * @param {Object} params - 业务参数
   * @param {Array} paramMappings - 参数映射配置
   * @param {String} apiKey - API密钥（用于替换{key}占位符）
   * @deprecated 已移动到 httpRequestBuilder/placeholderReplacer.js，保留此方法以保持向后兼容
   */
  replacePlaceholders(obj, params, paramMappings, apiKey = null) {
    return placeholderReplacer.replacePlaceholders(obj, params, paramMappings, apiKey);
  }

  /**
   * @deprecated 已移动到 httpRequestBuilder/placeholderReplacer.js
   */
  _replaceSpecialPlaceholders(obj, params, apiKey) {
    return placeholderReplacer.replaceSpecialPlaceholders(obj, params, apiKey);
  }

  /**
   * @deprecated 已移动到 httpRequestBuilder/placeholderReplacer.js
   */
  _replaceComplexPlaceholders(obj, params) {
    return placeholderReplacer.replaceComplexPlaceholders(obj, params);
  }

  /**
   * @deprecated 已移动到 httpRequestBuilder/placeholderReplacer.js
   */
  _replacePlaceholdersRecursive(obj, params, skipContent = false) {
    return placeholderReplacer.replacePlaceholdersRecursive(obj, params, skipContent);
  }

  /**
   * 设置嵌套对象的值（支持点号和数组索引）
   * @param {Object} obj - 目标对象
   * @param {String} path - 路径，如：'data.images[0].url' 或 'parameters.temperature'
   * @param {*} value - 要设置的值
   * @deprecated 已移动到 httpRequestBuilder/objectPathUtils.js
   */
  setNestedValue(obj, path, value) {
    return objectPathUtils.setNestedValue(obj, path, value);
  }

  /**
   * 解析路径字符串为键数组
   * @param {String} path - 路径字符串，如：'data.images[0].url'
   * @returns {Array} 键数组，如：['data', 'images', '0', 'url']
   * @deprecated 已移动到 httpRequestBuilder/objectPathUtils.js
   */
  parsePath(path) {
    return objectPathUtils.parsePath(path);
  }

  /**
   * 获取嵌套对象的值
   * @param {Object} obj - 源对象
   * @param {String} path - 路径
   * @returns {*} 值
   * @deprecated 已移动到 httpRequestBuilder/objectPathUtils.js
   */
  getNestedValue(obj, path) {
    return objectPathUtils.getNestedValue(obj, path);
  }

  /**
   * 清理未使用的占位符（将 {{param}} 替换为空字符串或删除）
   * @param {Object} obj - 要清理的对象
   * @deprecated 已移动到 httpRequestBuilder/objectUtils.js
   */
  cleanUnusedPlaceholders(obj, visited = new WeakSet()) {
    return objectUtils.cleanUnusedPlaceholders(obj, visited);
  }

  /**
   * 统一化响应格式
   * @param {Object} vendorResponse - 厂商原始响应
   * @param {Object} responseMapping - 响应映射配置
   * @returns {Object} 统一化的响应
   * @deprecated 已移动到 httpRequestBuilder/responseNormalizer.js
   */
  normalizeResponse(vendorResponse, responseMapping) {
    // 先走原有逻辑，保证行为不变
    const adapterKey = responseMapping?.adapterKey || 'openai';
    const result = responseNormalizer.normalizeResponse(vendorResponse, responseMapping);

    // 如果已提取到图片，直接返回
    if (result && result.data && Array.isArray(result.data.images) && result.data.images.length > 0) {
      return result;
    }

    // fallback：使用适配器尝试提取
    const responseAdapter = getResponseAdapter(adapterKey);
    if (responseAdapter && typeof responseAdapter.extractImages === 'function') {
      try {
        const images = responseAdapter.extractImages(vendorResponse);
        if (images && Array.isArray(images) && images.length > 0) {
          if (!result.data) result.data = {};
          result.data.images = images;
          console.log(`✅ [responseAdapter] 适配器(${adapterKey}) 提取到 ${images.length} 张图片`);
        }
      } catch (error) {
        console.warn(`⚠️ [responseAdapter] 适配器(${adapterKey}) fallback 失败: ${error.message}`);
      }
    }

    return result;
  }

  /**
   * 将 OpenAI 格式的 content 数组转换为 Gemini 格式的 parts 数组
   * @param {Array} contentArray - OpenAI 格式的 content 数组
   * @returns {Array} Gemini 格式的 parts 数组
   * @deprecated 已移动到 httpRequestBuilder/geminiConverter.js
   */
  convertContentToGeminiParts(contentArray) {
    return geminiConverter.convertContentToGeminiParts(contentArray);
  }

  /**
   * 检测请求体是否是 Gemini API 格式（通过检查是否有 contents 字段）
   * @param {Object} requestBody - 请求体对象
   * @returns {boolean} 是否是 Gemini API 格式
   * @deprecated 已移动到 httpRequestBuilder/geminiConverter.js
   */
  isGeminiApiFormat(requestBody) {
    return geminiConverter.isGeminiApiFormat(requestBody);
  }

  /**
   * 在对象中设置 content 字段（递归查找）
   * @param {*} obj - 要设置的对象
   * @param {*} contentValue - content 的值（数组）
   * @param {WeakSet} visited - 已访问的对象集合（防止循环引用）
   * @param {string} path - 当前路径（用于调试）
   * @param {Object} rootRequestBody - 根请求体对象（用于检测是否是 Gemini API）
   * @deprecated 已移动到 httpRequestBuilder/geminiConverter.js
   */
  setContentInObject(obj, contentValue, visited = new WeakSet(), path = '', rootRequestBody = null) {
    return geminiConverter.setContentInObject(obj, contentValue, visited, path, rootRequestBody);
  }

  /**
   * 深度克隆对象
   * @param {*} obj - 要克隆的对象
   * @returns {*} 克隆后的对象
   * @deprecated 已移动到 httpRequestBuilder/objectUtils.js
   */
  deepClone(obj) {
    return objectUtils.deepClone(obj);
  }

}

module.exports = new HttpRequestBuilder();

