/**
 * 适配器注册表
 * 提供 content/response/requestTweaks 适配器的统一获取接口
 * 目前适配器为“无变化”实现，保证现有行为不变，后续可逐步增强
 */

const contentAdapters = {
  openai: require('./content/openai'),
  gemini: require('./content/gemini'),
  'dashscope-video': require('./content/dashscopeVideo'),
  'sora2-video': require('./content/sora2Video'),
};

const responseAdapters = {
  openai: require('./response/openai'),
  gemini: require('./response/gemini'),
  'dashscope-video': require('./response/dashscopeVideo'),
  'sora2-video': require('./response/sora2Video'),
};

const requestTweaks = {
  gemini: require('./requestTweaks/gemini'),
  'dashscope-video': require('./requestTweaks/dashscopeVideo'),
  'sora2-video': require('./requestTweaks/sora2Video'),
};

function getAllAdapterKeys() {
  const keys = new Set([
    ...Object.keys(contentAdapters),
    ...Object.keys(responseAdapters),
    ...Object.keys(requestTweaks),
  ]);
  return Array.from(keys);
}

function getContentAdapter(adapterKey = 'openai') {
  return contentAdapters[adapterKey] || null;
}

function getResponseAdapter(adapterKey = 'openai') {
  return responseAdapters[adapterKey] || null;
}

function getRequestTweaks(adapterKey = 'openai') {
  return requestTweaks[adapterKey] || null;
}

module.exports = {
  getContentAdapter,
  getResponseAdapter,
  getRequestTweaks,
  getAllAdapterKeys,
};

