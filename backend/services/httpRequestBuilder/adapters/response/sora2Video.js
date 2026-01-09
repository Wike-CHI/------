/**
 * Sora2 Video 响应适配器
 */

module.exports = {
  adapt(response) {
    return response;
  },

  isSuccess(response) {
    return response.status === 'success' && !response.error;
  },
};
