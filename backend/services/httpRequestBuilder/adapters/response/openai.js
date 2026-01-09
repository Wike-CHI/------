/**
 * OpenAI 响应适配器
 */

module.exports = {
  /**
   * 适配响应格式
   * @param {Object} response - 原始响应
   * @returns {Object} 适配后的响应
   */
  adapt(response) {
    return response;
  },

  /**
   * 检查是否成功
   * @param {Object} response - 响应对象
   * @returns {boolean}
   */
  isSuccess(response) {
    return !response.error;
  },
};
