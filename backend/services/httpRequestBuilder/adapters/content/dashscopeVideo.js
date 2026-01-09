/**
 * DashScope Video 响应内容适配器
 */

module.exports = {
  parseResponse(response) {
    return response;
  },

  extractImageUrl(response) {
    return response.url || response.output?.video_url || null;
  },

  extractError(error) {
    return error.message || error.error?.message || '未知错误';
  },
};
