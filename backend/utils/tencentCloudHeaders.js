/**
 * 腾讯云API请求头构建工具
 * 用于生成符合腾讯云API规范的HTTP请求头
 */

const crypto = require('crypto');

/**
 * 构建腾讯云API请求头
 * @param {Object} options - 请求选项
 * @param {string} options.action - API操作名称，如 'SubmitHunyuanTo3DProJob'
 * @param {string} options.version - API版本，默认为 '2023-03-01'
 * @param {string} options.region - 地域，默认为 'ap-guangzhou'
 * @param {string} options.secretId - 腾讯云SecretId（用于签名）
 * @param {string} options.secretKey - 腾讯云SecretKey（用于签名）
 * @param {string} options.service - 服务名称，如 'ai3d'，默认为 'ai3d'
 * @param {string} options.method - HTTP方法，默认为 'POST'
 * @param {string} options.endpoint - API端点，如 'ai3d.tencentcloudapi.com'
 * @param {string} options.path - 请求路径，默认为 '/'
 * @param {Object} options.body - 请求体（用于签名）
 * @returns {Object} 包含所有腾讯云请求头的对象
 */
function buildTencentCloudHeaders(options = {}) {
  const {
    action,
    version = '2023-03-01',
    region = 'ap-guangzhou',
    secretId,
    secretKey,
    service = 'ai3d',
    method = 'POST',
    endpoint = 'ai3d.tencentcloudapi.com',
    path = '/',
    body = {}
  } = options;

  if (!action) {
    throw new Error('腾讯云API请求头构建失败: 缺少 action 参数');
  }

  // 生成时间戳（Unix时间戳，秒）
  const timestamp = Math.floor(Date.now() / 1000);

  // 生成随机字符串（用于签名）
  const random = Math.floor(Math.random() * 1000000000).toString();

  // 构建基础请求头
  const headers = {
    'Content-Type': 'application/json',
    'Host': endpoint,
    'X-TC-Action': action,
    'X-TC-Version': version,
    'X-TC-Region': region,
    'X-TC-Timestamp': timestamp.toString(),
    'X-TC-RequestClient': 'SDK_NODEJS_3.0',
  };

  // 如果有SecretId和SecretKey，生成签名并添加到Authorization头
  if (secretId && secretKey) {
    const authorization = generateTencentCloudSignature({
      secretId,
      secretKey,
      service,
      method,
      endpoint,
      path,
      headers,
      body,
      timestamp,
      random
    });
    headers['Authorization'] = authorization;
  }

  return headers;
}

/**
 * 生成腾讯云API签名
 * @param {Object} params - 签名参数
 * @returns {string} Authorization头值
 */
function generateTencentCloudSignature(params) {
  const {
    secretId,
    secretKey,
    service,
    method,
    endpoint,
    path,
    headers,
    body,
    timestamp,
    random
  } = params;

  // 1. 构建规范请求串（Canonical Request）
  const httpRequestMethod = method.toUpperCase();
  const canonicalUri = path;
  const canonicalQueryString = ''; // POST请求通常没有查询字符串
  
  // 构建规范请求头
  const canonicalHeaders = [
    `content-type:${headers['Content-Type']}`,
    `host:${endpoint}`,
    `x-tc-action:${headers['X-TC-Action']}`,
    `x-tc-version:${headers['X-TC-Version']}`,
    `x-tc-region:${headers['X-TC-Region']}`,
    `x-tc-timestamp:${timestamp}`,
  ].join('\n') + '\n';
  
  // 构建签名请求头（列出需要参与签名的请求头）
  const signedHeaders = 'content-type;host;x-tc-action;x-tc-version;x-tc-region;x-tc-timestamp';
  
  // 构建请求体哈希（SHA256）
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  const hashedRequestPayload = crypto.createHash('sha256').update(payload).digest('hex');
  
  // 构建规范请求串
  const canonicalRequest = [
    httpRequestMethod,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    hashedRequestPayload
  ].join('\n');

  // 2. 构建待签名字符串（String to Sign）
  const algorithm = 'TC3-HMAC-SHA256';
  const requestTimestamp = timestamp;
  const date = new Date(timestamp * 1000).toISOString().substring(0, 10).replace(/-/g, '');
  const credentialScope = `${date}/${service}/tc3_request`;
  const hashedCanonicalRequest = crypto.createHash('sha256').update(canonicalRequest).digest('hex');
  const stringToSign = [
    algorithm,
    requestTimestamp,
    credentialScope,
    hashedCanonicalRequest
  ].join('\n');

  // 3. 计算签名
  const kDate = crypto.createHmac('sha256', `TC3${secretKey}`).update(date).digest();
  const kService = crypto.createHmac('sha256', kDate).update(service).digest();
  const kSigning = crypto.createHmac('sha256', kService).update('tc3_request').digest();
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  // 4. 构建Authorization头
  const authorization = `${algorithm} Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return authorization;
}

/**
 * 简化版：仅构建基础请求头（不包含签名）
 * 适用于不需要签名的场景或签名由其他方式处理
 * @param {Object} options - 请求选项
 * @param {string} options.action - API操作名称
 * @param {string} options.version - API版本
 * @param {string} options.region - 地域
 * @param {string} options.endpoint - API端点
 * @returns {Object} 包含基础腾讯云请求头的对象
 */
function buildTencentCloudHeadersSimple(options = {}) {
  const {
    action,
    version = '2023-03-01',
    region = 'ap-guangzhou',
    endpoint = 'ai3d.tencentcloudapi.com'
  } = options;

  if (!action) {
    throw new Error('腾讯云API请求头构建失败: 缺少 action 参数');
  }

  const timestamp = Math.floor(Date.now() / 1000);

  return {
    'Content-Type': 'application/json',
    'Host': endpoint,
    'X-TC-Action': action,
    'X-TC-Version': version,
    'X-TC-Region': region,
    'X-TC-Timestamp': timestamp.toString(),
    'X-TC-RequestClient': 'SDK_NODEJS_3.0',
  };
}

module.exports = {
  buildTencentCloudHeaders,
  buildTencentCloudHeadersSimple,
  generateTencentCloudSignature
};

