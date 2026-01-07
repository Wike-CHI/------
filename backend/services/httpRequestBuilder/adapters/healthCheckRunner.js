/**
 * 适配器健康检查入口（运维/启动前可选调用）
 * 不影响主流程，仅收集各适配器 healthCheck 结果
 *
 * 运行示例：
 *   node services/httpRequestBuilder/adapters/healthCheckRunner.js
 *   node services/httpRequestBuilder/adapters/healthCheckRunner.js openai
 */

const {
  getContentAdapter,
  getResponseAdapter,
  getRequestTweaks,
  getAllAdapterKeys,
} = require('./registry');

function runHealthChecks(targetKey) {
  const keys = targetKey ? [targetKey] : getAllAdapterKeys();
  const results = [];

  const safeCall = (fn, type, adapterKey) => {
    if (typeof fn !== 'function') return { ok: true, details: 'healthCheck not provided' };
    try {
      const r = fn();
      if (r && typeof r === 'object') return { ok: r.ok !== false, details: r.details || `${type} ok` };
      return { ok: true, details: `${type} ok` };
    } catch (error) {
      return { ok: false, details: error.message || String(error) };
    }
  };

  keys.forEach(adapterKey => {
    const content = getContentAdapter(adapterKey);
    const response = getResponseAdapter(adapterKey);
    const tweaks = getRequestTweaks(adapterKey);

    results.push({
      adapterKey,
      type: 'content',
      ...safeCall(content?.healthCheck, 'content', adapterKey),
    });
    results.push({
      adapterKey,
      type: 'response',
      ...safeCall(response?.healthCheck, 'response', adapterKey),
    });
    results.push({
      adapterKey,
      type: 'requestTweaks',
      ...safeCall(tweaks?.healthCheck, 'requestTweaks', adapterKey),
    });
  });

  return results;
}

// CLI 用途
if (require.main === module) {
  const target = process.argv[2]; // 可选指定 adapterKey
  const results = runHealthChecks(target);
  let okCount = 0;
  let failCount = 0;
  results.forEach(r => {
    if (r.ok) okCount += 1;
    else failCount += 1;
    const status = r.ok ? 'OK ' : 'FAIL';
    console.log(`[${status}] adapter=${r.adapterKey} type=${r.type} details=${r.details || ''}`);
  });
  if (failCount > 0) {
    process.exitCode = 1;
  }
}

module.exports = {
  runHealthChecks,
};

