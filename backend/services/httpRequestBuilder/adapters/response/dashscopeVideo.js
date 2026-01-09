/**
 * DashScope Video 响应适配器
 */

module.exports = {
  adapt(response) {
    return response;
  },

  isSuccess(response) {
    return response.output && !response.error;
  },
};
