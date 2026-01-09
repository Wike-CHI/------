/**
 * Gemini 响应内容适配器
 * 处理 Gemini API 的响应格式
 */

module.exports = {
  parseResponse(response) {
    return response;
  },

  extractImageUrl(response) {
    return response.url || response.data?.[0]?.url || null;
  },

  extractError(error) {
    return error.message || error.error?.message || '未知错误';
  },
};
