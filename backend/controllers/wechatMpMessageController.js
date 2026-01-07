/**
 * 微信公众号消息接收控制器
 * 用于接收微信服务器推送的关注、取消关注等事件
 */

const crypto = require('crypto');
const xml2js = require('xml2js');
const logger = require('../utils/logger');
const { handleUserSubscribe } = require('./wechatMpLoginController');
const CacheManager = require('../utils/cacheManager');

// Redis key 前缀（与wechatMpLoginController保持一致）
const REDIS_KEY_PREFIX = {
  WECHAT_LOGIN_STATE: 'wechat:login:state'
};

// 微信消息配置
const WECHAT_MP_CONFIG = {
  TOKEN: process.env.WECHAT_MP_TOKEN,
  ENCODING_AES_KEY: process.env.WECHAT_MP_ENCODING_AES_KEY
};

/**
 * 验证微信服务器（用于首次配置）
 */
const verifyWechatServer = (req, res) => {
  try {
    const { signature, timestamp, nonce, echostr } = req.query;

    // 处理服务器验证请求（首次配置）
    if (!WECHAT_MP_CONFIG.TOKEN) {
      logger.error('微信服务号Token未配置');
      return res.status(500).send('Token未配置');
    }

    // 验证签名
    const token = WECHAT_MP_CONFIG.TOKEN;
    const tmpArr = [token, timestamp, nonce].sort();
    const tmpStr = tmpArr.join('');
    const sha1 = crypto.createHash('sha1').update(tmpStr).digest('hex');

    if (sha1 === signature) {
      res.send(echostr);
    } else {
      logger.warn('微信服务器验证失败:', { signature, sha1 });
      res.status(403).send('验证失败');
    }
  } catch (error) {
    logger.error('验证微信服务器失败:', error);
    res.status(500).send('验证失败');
  }
};

/**
 * 处理微信消息（关注、取消关注、扫码等事件）
 */
const handleWechatMessage = async (req, res) => {
  try {
    const { signature, timestamp, nonce } = req.query;
    const xmlData = req.body;

    // 验证签名
    if (!verifySignature(signature, timestamp, nonce)) {
      logger.warn('微信消息签名验证失败');
      return res.status(403).send('签名验证失败');
    }

    // 解析XML
    const parser = new xml2js.Parser({ explicitArray: false, ignoreAttrs: true });
    const result = await parser.parseStringPromise(xmlData);

    const message = result.xml;
    const msgType = message.MsgType;
    const event = message.Event;
    const openid = message.FromUserName;
    // 处理场景值：支持数字类型的sceneId
    // 1. 关注事件：EventKey 格式为 qrscene_123456（带前缀）
    // 2. SCAN事件：EventKey 格式为 123456（直接是数字字符串，不带前缀）
    let sceneId = null;
    if (message.EventKey) {
      if (message.EventKey.startsWith('qrscene_')) {
        // 关注事件的场景值（scene_id），格式：qrscene_123456
        sceneId = parseInt(message.EventKey.replace('qrscene_', ''), 10);
      } else if (/^\d+$/.test(message.EventKey)) {
        // SCAN事件的场景值（已关注用户扫码），直接是数字字符串：123456
        sceneId = parseInt(message.EventKey, 10);
      }
      // 不再支持字符串类型的场景值
    }

    logger.info('收到微信消息:', { msgType, event, openid, sceneId, eventKey: message.EventKey });

    /**
     * 从Redis获取bindToUserId（如果是绑定微信的场景）
     * @param {Number|null} sceneId - 场景值ID
     * @returns {Promise<String|null>} bindToUserId或null
     */
    const getBindToUserId = async (sceneId) => {
      if (!sceneId) return null;
      const stateKey = CacheManager.generateKey(REDIS_KEY_PREFIX.WECHAT_LOGIN_STATE, sceneId.toString());
      const stateData = await CacheManager.get(stateKey);
      return stateData?.bindToUserId || null;
    };

    // 处理关注事件（新关注或重新关注）
    if (msgType === 'event' && event === 'subscribe') {
      // 检查sceneId是否有效
      if (!sceneId) {
        logger.warn('关注事件缺少sceneId', { openid, eventKey: message.EventKey });
        return res.send(generateTextMessage(openid, message.ToUserName, '欢迎关注！但缺少场景值，无法完成登录，请联系客服。'));
      }
      
      const bindToUserId = await getBindToUserId(sceneId);
      const result = await handleUserSubscribe(sceneId, openid, message.EventKey, 'subscribe', bindToUserId);
      
      // 检查处理结果
      if (result && result.success) {
        // 回复欢迎消息
        return res.send(generateTextMessage(openid, message.ToUserName, bindToUserId ? '绑定成功！' : '欢迎关注！登录成功。'));
      } else {
        logger.error('处理关注事件失败', { openid, sceneId, error: result?.message, code: result?.code });
        return res.send(generateTextMessage(openid, message.ToUserName, result?.message || '登录失败，请重试。'));
      }
    }

    // 处理扫码事件（已关注的用户扫码）
    // 注意：需要调用微信API实时校验关注状态（subscribe字段）
    if (msgType === 'event' && event === 'SCAN') {
      // 检查sceneId是否有效
      if (!sceneId) {
        logger.warn('扫码事件缺少sceneId', { openid, eventKey: message.EventKey });
        return res.send(generateTextMessage(openid, message.ToUserName, '扫码失败，缺少场景值，请联系客服。'));
      }
      
      const bindToUserId = await getBindToUserId(sceneId);
      const result = await handleUserSubscribe(sceneId, openid, message.EventKey, 'SCAN', bindToUserId);
      
      // 检查处理结果
      if (result && result.success) {
        // 回复确认消息
        return res.send(generateTextMessage(openid, message.ToUserName, bindToUserId ? '绑定成功！' : '登录成功！'));
      } else {
        // 如果是未关注错误，提示用户先关注
        if (result?.code === 'NOT_SUBSCRIBED' || result?.subscribe === 0) {
          logger.warn('用户未关注公众号，不允许登录', { openid, sceneId });
          return res.send(generateTextMessage(openid, message.ToUserName, '请先关注公众号后再登录。'));
        }
        logger.error('处理扫码事件失败', { openid, sceneId, error: result?.message, code: result?.code });
        return res.send(generateTextMessage(openid, message.ToUserName, result?.message || '登录失败，请重试。'));
      }
    }

    // 处理取消关注事件（可选）
    if (msgType === 'event' && event === 'unsubscribe') {
      logger.info(`用户取消关注: ${openid}`);
      // 可以在这里处理取消关注逻辑
      return res.send('success');
    }

    // 其他消息类型，返回success表示已接收
    res.send('success');
  } catch (error) {
    logger.error('处理微信消息失败:', error);
    res.status(500).send('处理失败');
  }
};

/**
 * 验证微信消息签名
 */
function verifySignature(signature, timestamp, nonce) {
  if (!WECHAT_MP_CONFIG.TOKEN) {
    return false;
  }

  const token = WECHAT_MP_CONFIG.TOKEN;
  const tmpArr = [token, timestamp, nonce].sort();
  const tmpStr = tmpArr.join('');
  const sha1 = crypto.createHash('sha1').update(tmpStr).digest('hex');

  return sha1 === signature;
}

/**
 * 生成文本消息回复
 */
function generateTextMessage(toUser, fromUser, content) {
  const createTime = Math.floor(Date.now() / 1000);
  return `<xml>
    <ToUserName><![CDATA[${toUser}]]></ToUserName>
    <FromUserName><![CDATA[${fromUser}]]></FromUserName>
    <CreateTime>${createTime}</CreateTime>
    <MsgType><![CDATA[text]]></MsgType>
    <Content><![CDATA[${content}]]></Content>
  </xml>`;
}

module.exports = {
  verifyWechatServer,
  handleWechatMessage
};

