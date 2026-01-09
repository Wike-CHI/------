/**
 * OpenAI 响应内容适配器
 * 处理 OpenAI API 的响应格式
 */

module.exports = {
  /**
   * 解析 API 响应
   * @param {Object} response - 原始 API 响应
   * @returns {Object} 解析后的结果
   */
  parseResponse(response) {
    return response;
  },

  /**
   * 提取生成的图片 URL
   * @param {Object} response - 解析后的响应
   * @returns {string|null} 图片 URL
   */
  extractImageUrl(response) {
    return response.url || response.data?.[0]?.url || null;
  },

  /**
   * 提取错误信息
   * @param {Object} error - 错误对象
   * @returns {string} 错误描述
   */
  extractError(error) {
    return error.message || error.error?.message || '未知错误';
  },
};
