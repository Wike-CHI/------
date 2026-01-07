/**
 * 请求构建入口的委托模块
 * 通过 call 绑定 HttpRequestBuilder 实例，调用其 _buildRequestImpl 实现
 */
function buildRequestImpl(toolConfig, businessParams = {}, apiKey = null) {
  if (!this || typeof this._buildRequestImpl !== 'function') {
    throw new Error('HttpRequestBuilder 实例缺失或未实现 _buildRequestImpl');
  }
  return this._buildRequestImpl(toolConfig, businessParams, apiKey);
}

module.exports = {
  buildRequestImpl,
};

