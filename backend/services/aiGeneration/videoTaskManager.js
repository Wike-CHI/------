const axios = require('axios');

/**
 * DashScope 视频任务查询（异步）
 * @param {string} taskId
 * @param {string} apiKey
 * @returns {Promise<Object>}
 */
async function fetchDashScopeTaskStatus(taskId, apiKey) {
  if (!taskId) throw new Error('taskId is required');
  if (!apiKey) throw new Error('apiKey is required');

  const url = `https://dashscope.aliyuncs.com/api/v1/tasks/${taskId}`;
  const resp = await axios.get(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });
  return resp.data;
}

/**
 * Sora-2 视频下载（同步获取内容 URL）
 * @param {string} videoId
 * @param {string} apiKey
 * @returns {Promise<Buffer>} 二进制视频内容
 */
async function downloadSora2Video(videoId, apiKey) {
  if (!videoId) throw new Error('videoId is required');
  if (!apiKey) throw new Error('apiKey is required');

  const url = `https://aihubmix.com/v1/videos/${videoId}/content`;
  const resp = await axios.get(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    responseType: 'arraybuffer',
  });
  return resp.data;
}

module.exports = {
  fetchDashScopeTaskStatus,
  downloadSora2Video,
};

