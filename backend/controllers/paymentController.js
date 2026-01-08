const { AlipaySdk } = require('alipay-sdk');
const PaymentOrder = require('../models/PaymentOrder');
// 🔒 已删除：CreditPackage 已废弃，积分只通过订阅获得
const SubscriptionPlan = require('../models/SubscriptionPlan');
const Subscription = require('../models/Subscription');
const CreditRecord = require('../models/CreditRecord');
const User = require('../models/User');
const logger = require('../utils/logger');
const crypto = require('crypto');
const { normalizeSubscriptionPlan } = require('../middleware/dataNormalization');

// 初始化支付宝SDK - 添加环境变量检查
const getAlipayConfig = () => {
  // 检查是否使用沙箱环境
  const useSandbox = process.env.ALIPAY_USE_SANDBOX === 'true';
  const sandboxGateway = 'https://openapi-sandbox.dl.alipaydev.com/gateway.do';
  const prodGateway = 'https://openapi.alipay.com/gateway.do';
  
  const config = {
    appId: process.env.ALIPAY_APP_ID,
    privateKey: process.env.ALIPAY_PRIVATE_KEY ? process.env.ALIPAY_PRIVATE_KEY.replace(/\\n/g, '\n') : '',
    alipayPublicKey: process.env.ALIPAY_PUBLIC_KEY ? process.env.ALIPAY_PUBLIC_KEY.replace(/\\n/g, '\n') : '',
    gateway: process.env.ALIPAY_GATEWAY_URL || (useSandbox ? sandboxGateway : prodGateway),
    signType: process.env.ALIPAY_SIGN_TYPE || 'RSA2',
    charset: process.env.ALIPAY_CHARSET || 'utf-8',
    format: process.env.ALIPAY_FORMAT || 'json',
    version: process.env.ALIPAY_VERSION || '1.0',
    timeout: 60000
  };

  // 检查必要的配置
  if (!config.appId || !config.privateKey || !config.alipayPublicKey) {
    console.warn('[支付宝] 配置不完整，支付功能可能无法正常使用');
    console.warn('[支付宝] 请确保在 .env 文件中配置 ALIPAY_APP_ID、ALIPAY_PRIVATE_KEY 和 ALIPAY_PUBLIC_KEY');
  }

  return config;
};

let alipaySdk = null;

// 延迟初始化支付宝SDK，确保配置完整
try {
  const config = getAlipayConfig();
  if (config.appId && config.privateKey && config.alipayPublicKey) {
    alipaySdk = new AlipaySdk(config);
  } else {
    console.warn('[支付宝] SDK未初始化，配置不完整');
  }
} catch (error) {
  console.error('[支付宝] SDK初始化失败:', error.message);
}

/**
 * 创建支付宝支付订单
 */
const createAlipayOrder = async (req, res) => {
  try {
    const { 
      package_id, 
      product_id,
      product_type = 'subscription' // 🔒 修复：默认只支持订阅，不再支持积分套餐
    } = req.body;
    const packageId = package_id || product_id;
    const userId = req.user._id;

    // 验证输入
    if (!packageId) {
      return res.status(400).json({
        success: false,
        message: '订阅套餐ID是必需的'
      });
    }

    // 🔒 修复：只支持订阅套餐，不再支持积分套餐
    if (product_type !== 'subscription') {
      return res.status(400).json({
        success: false,
        message: '只支持订阅套餐，积分只通过订阅获得'
      });
    }

    // 获取订阅套餐信息
    const productPackage = await SubscriptionPlan.findById(packageId);
      if (!productPackage) {
        return res.status(404).json({
          success: false,
          message: '订阅套餐不存在'
        });
      }
    
    const productName = productPackage.name;
    const productPrice = productPackage.price;
      const durationText = productPackage.duration_days >= 365 
        ? `${Math.floor(productPackage.duration_days / 365)}年` 
        : productPackage.duration_days >= 30 
        ? `${Math.floor(productPackage.duration_days / 30)}个月` 
        : `${productPackage.duration_days}天`;
    const productBody = `${productPackage.name} - ${durationText}，每月${productPackage.benefits?.monthly_credits || 0}积分`;

    // 获取用户信息
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    // 移除订阅限制，允许累加订阅时长
    // 如果是订阅套餐，记录现有订阅信息（仅用于日志）
    if (product_type === 'subscription') {
      const activeSubscription = await Subscription.findOne({
        user_id: userId,
        status: 'active',
        end_date: { $gt: new Date() }
      });

      if (activeSubscription) {
        logger.info('用户已有订阅，新订阅将累加到现有订阅之后', {
          userId,
          existingSubscriptionId: activeSubscription._id,
          existingEndDate: activeSubscription.end_date
        });
      }
    }

    // 生成订单号
    const orderNo = PaymentOrder.generateOrderNo();
    
    // 设置订单过期时间（30分钟）
    const expiredAt = new Date(Date.now() + 30 * 60 * 1000);

    // 创建支付订单
    const paymentOrder = new PaymentOrder({
      order_no: orderNo,
      user_id: userId,
      product_type: product_type,
      product_id: packageId,
      product_name: productName,
      amount: productPrice,
      currency: 'CNY',
      payment_method: 'alipay',
      payment_status: 'pending',
      expired_at: expiredAt,
      client_ip: req.ip || req.connection.remoteAddress,
      user_agent: req.get('User-Agent')
    });

    await paymentOrder.save();

    // 创建支付宝订单
    const alipayOrderData = {
      out_trade_no: orderNo,
      total_amount: productPrice.toString(),
      subject: productName,
      body: productBody,
      timeout_express: '30m',
      passback_params: packageId, // 回传参数
      product_code: 'FAST_INSTANT_TRADE_PAY' // 电脑网站支付产品代码
    };

    logger.info('创建支付宝订单', { 
      userId, 
      orderNo, 
      product_type,
      amount: productPrice,
      packageName: productName 
    });

    // 检查支付宝SDK是否初始化
    if (!alipaySdk) {
      return res.status(500).json({
        success: false,
        message: '支付宝支付功能暂不可用，请联系客服'
      });
    }

    // 只使用电脑网站支付
    let paymentResult;
    
    // 电脑网站支付
    // 使用公网地址（支付宝要求 notify_url 必须是公网可访问的）
    const backendUrl = process.env.BACKEND_URL || 'https://www.kairos.xingjuai.icu';
    const frontendUrl = process.env.FRONTEND_URL || 'https://www.kairos.xingjuai.icu';
    
    const pcOrderData = {
      ...alipayOrderData,
      method: 'alipay.trade.page.pay',
      return_url: `${frontendUrl}/payment/success`,
      notify_url: `${backendUrl}/api/payments/alipay/notify`
    };
    
    logger.info('支付宝电脑网站支付参数', { pcOrderData });
    
    try {
      // 使用 pageExec 方法获取支付表单 HTML
      const pcResult = await alipaySdk.pageExec('alipay.trade.page.pay', {
        biz_content: JSON.stringify(alipayOrderData),
        return_url: `${frontendUrl}/payment/success`,
        notify_url: `${backendUrl}/api/payments/alipay/notify`
      });
      
      logger.info('支付宝电脑网站支付结果', { pcResult });
      
      // pageExec 返回的是HTML表单
      if (pcResult && typeof pcResult === 'string') {
        paymentResult = {
          payment_url: pcResult,
          payment_type: 'form'
        };
      } else {
        throw new Error(`支付宝电脑网站支付失败: ${JSON.stringify(pcResult)}`);
      }
    } catch (error) {
      logger.error('支付宝电脑网站支付异常', { error: error.message, stack: error.stack });
      throw new Error(`支付宝电脑网站支付异常: ${error.message}`);
    }

    // 更新订单的支付宝相关信息
    paymentOrder.alipay_form_html = paymentResult.payment_url;
    
    await paymentOrder.save();

    res.json({
      success: true,
      data: {
        order_no: orderNo,
        payment_type: paymentResult.payment_type,
        payment_url: paymentResult.payment_url,
        expired_at: expiredAt,
        amount: productPrice,
        product_name: productName,
        product_type: product_type
      }
    });

  } catch (error) {
    logger.error('创建支付宝订单失败', { error: error.message, stack: error.stack });
    res.status(500).json({
      success: false,
      message: '创建支付订单失败',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * 处理支付宝支付回调
 */
const handleAlipayNotify = async (req, res) => {
  try {
    const notifyData = req.body;
    
    logger.info('收到支付宝回调', { notifyData });

    // 检查支付宝SDK是否初始化
    if (!alipaySdk) {
      logger.error('支付宝SDK未初始化，无法处理回调');
      return res.send('fail');
    }

    // 验证签名
    const verifyResult = alipaySdk.checkNotifySign(notifyData);
    if (!verifyResult) {
      logger.warn('支付宝回调签名验证失败', { notifyData });
      return res.send('fail');
    }

    // 提取关键信息
    const {
      out_trade_no: orderNo,
      trade_no: tradeNo,
      trade_status: tradeStatus,
      total_amount: totalAmount,
      buyer_user_id: buyerUserId,
      gmt_payment: gmtPayment
    } = notifyData;

    // 查找订单
    const paymentOrder = await PaymentOrder.findOne({ order_no: orderNo });
    if (!paymentOrder) {
      logger.error('支付宝回调订单不存在', { orderNo });
      return res.send('fail');
    }

    // 更新订单的回调数据
    paymentOrder.notify_data = notifyData;
    await paymentOrder.save();

    // 根据交易状态处理
    if (tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED') {
      // 订单已支付成功
      if (paymentOrder.payment_status === 'paid') {
        logger.info('订单已支付，重复回调', { orderNo, tradeNo });
        return res.send('success');
      }

      // 验证金额
      const orderAmount = parseFloat(paymentOrder.amount);
      const notifyAmount = parseFloat(totalAmount);
      if (Math.abs(orderAmount - notifyAmount) > 0.01) {
        logger.error('支付宝回调金额不匹配', { 
          orderNo, 
          orderAmount, 
          notifyAmount 
        });
        return res.send('fail');
      }

      // 标记订单为已支付
      await paymentOrder.markAsPaid(tradeNo, notifyData);
      
      logger.info('💰 订单已标记为已支付，开始处理业务逻辑', {
        orderNo,
        tradeNo,
        userId: paymentOrder.user_id,
        productType: paymentOrder.product_type,
        productId: paymentOrder.product_id,
        amount: totalAmount
      });

      // 处理业务逻辑：创建订阅记录和发放积分
      try {
        await processPaymentSuccess(paymentOrder);
        logger.info('✅ 支付宝支付成功处理完成', { 
          orderNo, 
          tradeNo, 
          userId: paymentOrder.user_id,
          productType: paymentOrder.product_type,
          productId: paymentOrder.product_id,
          amount: totalAmount 
        });
      } catch (processError) {
        // 即使业务逻辑处理失败，也返回 success，避免支付宝重复回调
        // 但需要记录错误，以便后续手动处理
        logger.error('❌ 支付成功但业务逻辑处理失败', {
          orderNo,
          tradeNo,
          userId: paymentOrder.user_id,
          productType: paymentOrder.product_type,
          productId: paymentOrder.product_id,
          error: processError.message,
          stack: processError.stack
        });
        // 不抛出错误，返回 success 给支付宝，避免重复回调
      }

    } else if (tradeStatus === 'TRADE_CLOSED') {
      // 订单已关闭
      paymentOrder.payment_status = 'cancelled';
      paymentOrder.error_message = '支付宝订单已关闭';
      await paymentOrder.save();
      
      logger.info('支付宝订单已关闭', { orderNo, tradeNo });
    }

    res.send('success');

  } catch (error) {
    logger.error('处理支付宝回调失败', { error: error.message, stack: error.stack });
    res.send('fail');
  }
};

/**
 * 处理支付成功后的业务逻辑
 */
const processPaymentSuccess = async (paymentOrder) => {
  try {
    logger.info('🔄 开始处理支付成功业务逻辑', {
      orderNo: paymentOrder.order_no,
      userId: paymentOrder.user_id,
      productType: paymentOrder.product_type,
      productId: paymentOrder.product_id,
      amount: paymentOrder.amount
    });

    const user = await User.findById(paymentOrder.user_id);
    if (!user) {
      logger.error('处理支付成功时用户不存在', { 
        userId: paymentOrder.user_id
      });
      return;
    }

    if (paymentOrder.product_type === 'subscription') {
      // 处理订阅套餐购买
      const subscriptionPlan = await SubscriptionPlan.findById(paymentOrder.product_id);
      if (!subscriptionPlan) {
        logger.error('处理支付成功时订阅套餐不存在', { 
          planId: paymentOrder.product_id 
        });
        return;
      }

      // 检查是否已经为该订单创建了订阅（防止重复处理）
      const existingSubscription = await Subscription.findOne({
        user_id: user._id,
        transaction_id: paymentOrder.alipay_trade_no || paymentOrder.order_no
      });

      if (existingSubscription) {
        logger.warn('⚠️ 订阅已存在，可能重复处理', {
          orderNo: paymentOrder.order_no,
          subscriptionId: existingSubscription._id,
          transactionId: paymentOrder.alipay_trade_no || paymentOrder.order_no
        });
        
        // 检查是否已发放积分
        const existingCreditRecord = await CreditRecord.findOne({
          user_id: user._id,
          'metadata.subscription_id': existingSubscription._id,
          type: 'subscription'
        });

        if (!existingCreditRecord) {
          // 订阅存在但积分未发放，补发积分
          logger.info('🔄 订阅存在但积分未发放，补发积分', {
            userId: user._id,
            subscriptionId: existingSubscription._id,
            orderNo: paymentOrder.order_no
          });
          
          // 直接使用天数，不做类型判断（前端显示完全由管理员控制）
          const planDurationDaysForExisting = subscriptionPlan.duration_days;
          const creditsToAdd = subscriptionPlan.benefits?.monthly_credits || 0;
          
          if (creditsToAdd > 0) {
            try {
              const CreditService = require('../services/creditService');
              await CreditService.grantSubscriptionCredits(
                user._id,
                creditsToAdd,
                existingSubscription._id,
                {
                  plan_id: subscriptionPlan._id,
                  plan_name: subscriptionPlan.name,
                  duration_days: planDurationDaysForExisting, // 传递天数给积分服务
                  // 不再传递 credit_expiry_days，积分有效期完全跟随订阅时长（subscription.end_date）
                }
              );
              logger.info('✅ 补发积分成功', {
                userId: user._id,
                subscriptionId: existingSubscription._id,
                creditsGranted: creditsToAdd
              });
            } catch (creditError) {
              logger.error('❌ 补发积分失败', {
                userId: user._id,
                subscriptionId: existingSubscription._id,
                error: creditError.message,
                stack: creditError.stack
              });
            }
          }
        } else {
          logger.info('✅ 订阅和积分都已存在，跳过处理', {
            orderNo: paymentOrder.order_no,
            subscriptionId: existingSubscription._id
          });
        }
        
        return; // 已处理过，直接返回
      }

      // 查找用户现有的所有订阅（包括未过期的和待生效的）
      const existingSubscriptions = await Subscription.find({
        user_id: user._id,
        status: { $in: ['active', 'trial', 'pending'] }  // 包括 pending 状态
      }).sort({ end_date: -1 });

      let startDate, endDate;
      const now = new Date();

      // 用户付费后订阅立即生效，从当前时间开始
      startDate = now;
      endDate = new Date(now);
      endDate.setDate(endDate.getDate() + subscriptionPlan.duration_days);

      // 如果有现有订阅且未过期，累加剩余时长
      if (existingSubscriptions.length > 0) {
        const latestEndDate = new Date(existingSubscriptions[0].end_date);
        
        // 如果最晚的订阅还未过期，累加剩余时长
        if (latestEndDate > now) {
          const remainingDays = Math.ceil((latestEndDate - now) / (1000 * 60 * 60 * 24));
          endDate.setDate(endDate.getDate() + remainingDays);
          
          logger.info('订阅立即生效并累加剩余时长', {
            userId: user._id,
            existingEndDate: latestEndDate,
            newStartDate: startDate,
            newEndDate: endDate,
            newPlanDays: subscriptionPlan.duration_days,
            remainingDays: remainingDays,
            totalDays: subscriptionPlan.duration_days + remainingDays
          });
        } else {
          logger.info('订阅立即生效（现有订阅已过期）', {
            userId: user._id,
            newStartDate: startDate,
            newEndDate: endDate,
            durationDays: subscriptionPlan.duration_days
          });
        }
      } else {
        logger.info('订阅立即生效（无现有订阅）', {
          userId: user._id,
          newStartDate: startDate,
          newEndDate: endDate,
          durationDays: subscriptionPlan.duration_days
        });
      }

      // 直接使用天数，不做类型判断（前端显示完全由管理员控制）
      const planDurationDays = subscriptionPlan.duration_days;

      // 创建新的订阅记录
      const subscriptionData = {
        user_id: user._id,
        plan_id: subscriptionPlan._id,
        start_date: startDate,
        end_date: endDate,
        renewal_date: endDate,
        status: 'active',  // 用户付费后立即生效，状态始终为 active
        // subscription_type 字段已移除，不再使用类型判断
        auto_renewal: true,
        amount_paid: paymentOrder.amount,
        currency: paymentOrder.currency || 'CNY',
        payment_method: 'alipay',
        transaction_id: paymentOrder.alipay_trade_no || paymentOrder.order_no,
        // 注意：credits_granted 仅用于记录，实际发放的积分由 grantSubscriptionCredits 处理
        credits_granted: subscriptionPlan.benefits?.monthly_credits || 0,
        credits_used: 0,
        metadata: {
          order_id: paymentOrder._id, // 关联订单ID
          order_no: paymentOrder.order_no, // 订单号
          is_stacked: existingSubscriptions.length > 0 && existingSubscriptions[0].end_date > now,
          stacked_from_subscription: existingSubscriptions.length > 0 ? existingSubscriptions[0]._id : null
        }
      };

      logger.info('📝 准备创建订阅记录', {
        userId: user._id.toString(),
        planId: subscriptionPlan._id.toString(),
        orderNo: paymentOrder.order_no,
        orderId: paymentOrder._id.toString(),
        durationDays: planDurationDays,
        startDate,
        endDate,
        status: subscriptionData.status,
        amount: paymentOrder.amount
      });

      const subscription = new Subscription(subscriptionData);
      
      // 保存订阅记录，确保数据库插入成功
      try {
        await subscription.save();
        logger.info('✅ 订阅记录创建成功（数据库已保存）', {
          subscriptionId: subscription._id.toString(),
          userId: user._id.toString(),
          planId: subscriptionPlan._id.toString(),
          orderNo: paymentOrder.order_no,
          orderId: paymentOrder._id.toString(),
          status: subscription.status,
          startDate: subscription.start_date,
          endDate: subscription.end_date,
          durationDays: planDurationDays
        });
      } catch (saveError) {
        logger.error('❌ 订阅记录保存失败', {
          error: saveError.message,
          stack: saveError.stack,
          subscriptionData: {
            userId: user._id.toString(),
            planId: subscriptionPlan._id.toString(),
            orderNo: paymentOrder.order_no
          }
        });
        throw saveError; // 重新抛出错误，让上层处理
      }

      // 🔒 已删除：不再手动设置 role，统一基于订阅状态判断
      // 如果订阅有效，解冻所有冻结的订阅积分
      // 这样积分记录的状态会与实际订阅状态保持一致
      // 注意：now 变量已在上面第485行声明
      if (subscription.status === 'active' && subscription.end_date > now) {
        try {
          const CreditService = require('../services/creditService');
          await CreditService.unfreezeCredits(user._id);
          logger.info('✅ 订阅创建后，已解冻所有冻结的订阅积分', {
            userId: user._id,
            subscriptionId: subscription._id
          });
        } catch (unfreezeError) {
          logger.error('❌ 解冻积分失败（不影响订阅创建）', {
            userId: user._id,
            subscriptionId: subscription._id,
            error: unfreezeError.message
          });
          // 不抛出错误，让订阅创建继续
        }
      }

      // 使用 CreditService 发放订阅积分（支持按天计算有效期）
      // 直接使用天数，不做类型判断（前端显示完全由管理员控制）
      const creditsToAdd = subscriptionPlan.benefits?.monthly_credits || 0;
      
      if (creditsToAdd > 0) {
        try {
          const CreditService = require('../services/creditService');
          const userCredit = await CreditService.grantSubscriptionCredits(
            user._id,
            creditsToAdd,
            subscription._id,
            {
              plan_id: subscriptionPlan._id,
              plan_name: subscriptionPlan.name,
              duration_days: planDurationDays, // 传递天数给积分服务
              // 积分有效期完全跟随订阅时长（subscription.end_date），不再单独配置
            }
          );
          
          // 重新获取用户信息以获取最新的积分余额
          const updatedUser = await User.findById(user._id);
          logger.info('✅ 订阅积分发放成功', {
            userId: user._id,
            subscriptionId: subscription._id,
            creditsGranted: creditsToAdd,
            userCreditId: userCredit._id,
            newCreditsBalance: updatedUser?.credits_balance || 0
          });
        } catch (creditError) {
          // 积分发放失败不应该影响订阅创建，但需要记录错误
          logger.error('❌ 订阅积分发放失败（订阅已创建）', {
            userId: user._id,
            subscriptionId: subscription._id,
            creditsToAdd,
            error: creditError.message,
            stack: creditError.stack
          });
          // 不抛出错误，让订阅创建继续，但记录错误以便后续处理
        }
      } else {
        logger.warn('⚠️ 订阅套餐没有配置积分，跳过积分发放', {
          userId: user._id,
          subscriptionId: subscription._id,
          planName: subscriptionPlan.name
        });
      }

      // 重新获取用户信息以获取最新的积分余额
      const finalUser = await User.findById(user._id);
      
      // 验证订阅记录是否成功保存到数据库
      const savedSubscription = await Subscription.findById(subscription._id);
      if (!savedSubscription) {
        logger.error('❌ 订阅记录保存后无法查询，可能保存失败', {
          subscriptionId: subscription._id,
          userId: user._id,
          orderNo: paymentOrder.order_no
        });
        throw new Error('订阅记录保存失败');
      }

      logger.info('✅ 订阅创建成功（已验证数据库）', { 
        subscriptionId: subscription._id.toString(),
        userId: user._id.toString(),
        planId: subscriptionPlan._id.toString(),
        planName: subscriptionPlan.name,
        orderId: paymentOrder._id.toString(),
        orderNo: paymentOrder.order_no,
        subscriptionStatus: subscription.status,
        durationDays: subscriptionPlan.duration_days, // 使用天数而不是类型
        startDate: subscription.start_date,
        endDate: subscription.end_date,
        durationDays: subscriptionPlan.duration_days,
        isStacked: subscription.metadata?.is_stacked || false,
        creditsGranted: creditsToAdd,
        creditsGrantedSuccess: creditsToAdd > 0 ? '是' : '否（积分为0）',
        newCreditsBalance: finalUser?.credits_balance || 0,
        // 关联关系验证
        associations: {
          user_id: subscription.user_id.toString(),
          plan_id: subscription.plan_id.toString(),
          order_id: paymentOrder._id.toString(),
          order_no: paymentOrder.order_no,
          transaction_id: subscription.transaction_id
        }
      });

    } else {
      // 🔒 已删除：积分套餐功能已废弃，积分只通过订阅获得
      // 如果订单类型不是订阅，记录错误并返回
      logger.error('❌ 不支持的订单类型（积分套餐已废弃）', {
        orderNo: paymentOrder.order_no,
        productType: paymentOrder.product_type,
        userId: user._id
        });
        return;
    }

    // 首次购买奖励：给推广者发放奖励（使用系统配置）
    if (user.referred_by) {
      // 检查是否是首次购买（查询已支付的订单数量）
      const paidOrdersCount = await PaymentOrder.countDocuments({
        user_id: user._id,
        payment_status: 'paid'
      });

      // 如果这是第一笔已支付订单
      if (paidOrdersCount === 1) {
        try {
          const { handleFirstPurchaseReward } = require('../services/referralService');
          await handleFirstPurchaseReward(user);
        } catch (rewardError) {
          // 首次购买奖励失败不影响主流程
          logger.error('发放首次购买奖励失败', {
            userId: user._id,
            referrerId: user.referred_by,
            error: rewardError.message
          });
        }
      }
    }

  } catch (error) {
    logger.error('处理支付成功业务逻辑失败', { 
      error: error.message,
      orderNo: paymentOrder.order_no 
    });
    throw error;
  }
};

/**
 * 创建支付宝扫码支付订单（当面付）
 */
const createAlipayQROrder = async (req, res) => {
  try {
    const { 
      package_id, 
      product_id,
      product_type = 'subscription', // 🔒 修复：默认只支持订阅，不再支持积分套餐
      amount,  // 前端传递的总金额（用于验证）
      subject, // 前端传递的订单标题
      body     // 前端传递的订单描述
    } = req.body;
    const packageId = package_id || product_id;
    const userId = req.user._id;

    // 🔒 修复：只支持订阅套餐，不再支持积分套餐
    if (product_type !== 'subscription') {
      return res.status(400).json({
        success: false,
        message: '只支持订阅套餐，积分只通过订阅获得'
      });
    }

    // 验证输入
    if (!packageId) {
      return res.status(400).json({
        success: false,
        message: '订阅套餐ID是必需的'
      });
    }

    // 检查是否是批量购买（多个套餐ID用逗号分隔）
    const packageIds = packageId.includes(',') ? packageId.split(',').map(id => id.trim()) : [packageId];
    const isBatch = packageIds.length > 1;

    logger.info('处理支付请求', { 
      userId, 
      packageIds, 
      isBatch,
      product_type 
    });

    // 根据产品类型获取套餐信息（只支持订阅）
    let productPackages = [];
    let productName, productBody, productPrice;
    let goodsDetail = []; // 支付宝商品明细
    
      // 订阅套餐（通常不会批量购买，但也支持）
      productPackages = await SubscriptionPlan.find({ _id: { $in: packageIds } });
      if (productPackages.length !== packageIds.length) {
        return res.status(404).json({
          success: false,
          message: '部分订阅套餐不存在'
        });
      }

      if (isBatch) {
        productName = subject || `批量订阅套餐(${productPackages.length}个)`;
        productPrice = productPackages.reduce((sum, pkg) => sum + pkg.price, 0);
        const totalDays = productPackages.reduce((sum, pkg) => sum + pkg.duration_days, 0);
        const totalCredits = productPackages.reduce((sum, pkg) => sum + (pkg.benefits?.monthly_credits || 0), 0);
        const totalMonthsText = totalDays >= 365 
          ? `${Math.floor(totalDays / 365)}年` 
          : totalDays >= 30 
          ? `${Math.floor(totalDays / 30)}个月` 
          : `${totalDays}天`;
        productBody = body || `共${productPackages.length}个套餐，${totalMonthsText}，${totalCredits}积分/月`;
        
        // 构建商品明细
        goodsDetail = productPackages.map(pkg => ({
          goods_id: pkg._id.toString(),
          goods_name: pkg.name,
          quantity: 1,
          price: pkg.price.toString()
        }));
      } else {
        const pkg = productPackages[0];
        productName = subject || pkg.name;
        productPrice = pkg.price;
        const durationText = pkg.duration_days >= 365 
          ? `${Math.floor(pkg.duration_days / 365)}年` 
          : pkg.duration_days >= 30 
          ? `${Math.floor(pkg.duration_days / 30)}个月` 
          : `${pkg.duration_days}天`;
        productBody = body || `${pkg.name} - ${durationText}，每月${pkg.benefits?.monthly_credits || 0}积分`;
      }
    // 🔒 已删除：积分套餐功能已废弃，只支持订阅套餐

    // 验证前端传递的金额（如果提供）
    if (amount && Math.abs(amount - productPrice) > 0.01) {
      logger.warn('前端金额与实际金额不符', { 
        frontendAmount: amount, 
        actualAmount: productPrice 
      });
      return res.status(400).json({
        success: false,
        message: '订单金额不匹配，请刷新页面重试'
      });
    }

    // 获取用户信息
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    // 移除订阅限制，允许累加订阅时长
    // 如果是订阅套餐，记录现有订阅信息（仅用于日志）
    if (product_type === 'subscription') {
      const activeSubscription = await Subscription.findOne({
        user_id: userId,
        status: 'active',
        end_date: { $gt: new Date() }
      });

      if (activeSubscription) {
        logger.info('用户已有订阅，新订阅将累加到现有订阅之后', {
          userId,
          existingSubscriptionId: activeSubscription._id,
          existingEndDate: activeSubscription.end_date
        });
      }
    }

    // 生成订单号
    const orderNo = PaymentOrder.generateOrderNo();
    
    // 设置订单过期时间（15分钟，扫码支付时间较短）
    const expiredAt = new Date(Date.now() + 15 * 60 * 1000);

    // 创建支付订单
    const paymentOrder = new PaymentOrder({
      order_no: orderNo,
      user_id: userId,
      product_type: product_type,
      product_id: packageId,
      product_name: productName,
      amount: productPrice,
      currency: 'CNY',
      payment_method: 'alipay',
      payment_status: 'pending',
      expired_at: expiredAt,
      client_ip: req.ip || req.connection.remoteAddress,
      user_agent: req.get('User-Agent')
    });

    await paymentOrder.save();

    // 检查支付宝SDK是否初始化
    if (!alipaySdk) {
      return res.status(500).json({
        success: false,
        message: '支付宝支付功能暂不可用，请联系客服'
      });
    }

    // 使用公网地址
    const backendUrl = process.env.BACKEND_URL || 'https://www.kairos.xingjuai.icu';
    
    // 调用支付宝当面付预创建接口
    const bizContent = {
      out_trade_no: orderNo,
      total_amount: productPrice.toString(),
      subject: productName,
      body: productBody,
      timeout_express: '15m'
    };

    // 如果是批量购买，添加商品明细（直接传递数组对象，SDK会自动序列化）
    if (isBatch && goodsDetail.length > 0) {
      bizContent.goods_detail = goodsDetail;
    }

    logger.info('创建支付宝扫码支付订单', { 
      userId, 
      orderNo, 
      product_type,
      amount: productPrice,
      packageName: productName,
      isBatch,
      goodsCount: isBatch ? goodsDetail.length : 1,
      bizContent
    });

    try {
      // 调用 alipay.trade.precreate 接口
      const result = await alipaySdk.exec('alipay.trade.precreate', {
        notify_url: `${backendUrl}/api/payments/alipay/notify`,
        biz_content: bizContent
      });

      // 支付宝 SDK 返回的是驼峰命名字段
      const qrCode = result.qrCode;  // 注意：是 qrCode，不是 qr_code
      const outTradeNo = result.outTradeNo;
      
      logger.info('支付宝扫码支付接口返回', { 
        code: result.code,
        msg: result.msg,
        sub_code: result.subCode || result.sub_code,
        sub_msg: result.subMsg || result.sub_msg,
        qr_code: qrCode ? '已生成' : '未生成',
        qrCode: qrCode
      });

      // 检查返回结果
      if (result.code !== '10000') {
        const errorMsg = result.subMsg || result.sub_msg || result.msg || '创建二维码失败';
        const errorCode = result.subCode || result.sub_code || result.code;
        logger.error('支付宝返回错误', { 
          code: errorCode,
          message: errorMsg,
          bizContent
        });
        throw new Error(`${errorMsg} (${errorCode})`);
      }

      // 检查二维码是否生成
      if (!qrCode) {
        logger.error('支付宝未返回二维码', { result });
        throw new Error('支付宝未返回二维码，请稍后重试');
      }

      // 更新订单信息
      paymentOrder.alipay_qr_code = qrCode;
      await paymentOrder.save();

      res.json({
        success: true,
        data: {
          order_no: orderNo,
          payment_type: 'qr_code',
          qr_code: qrCode,  // 返回给前端
          expired_at: expiredAt,
          amount: productPrice,
          product_name: productName,
          product_type: product_type
        }
      });

    } catch (error) {
      logger.error('创建支付宝扫码支付订单失败', { 
        error: error.message, 
        stack: error.stack 
      });
      throw new Error(`创建支付宝扫码支付订单失败: ${error.message}`);
    }

  } catch (error) {
    logger.error('创建扫码支付订单失败', { error: error.message, stack: error.stack });
    res.status(500).json({
      success: false,
      message: '创建扫码支付订单失败',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * 查询支付宝交易状态
 */
const queryAlipayTradeStatus = async (req, res) => {
  try {
    const { orderNo } = req.params;
    const userId = req.user._id;

    // 查找订单
    const paymentOrder = await PaymentOrder.findOne({ 
      order_no: orderNo, 
      user_id: userId 
    });

    if (!paymentOrder) {
      return res.status(404).json({
        success: false,
        message: '订单不存在'
      });
    }

    // 如果订单已支付，直接返回状态
    if (paymentOrder.payment_status === 'paid') {
      return res.json({
        success: true,
        data: {
          order_no: paymentOrder.order_no,
          payment_status: 'paid',
          trade_status: 'TRADE_SUCCESS',
          amount: paymentOrder.amount,
          paid_at: paymentOrder.paid_at
        }
      });
    }

    // 检查支付宝SDK是否初始化
    if (!alipaySdk) {
      logger.warn('支付宝SDK未初始化，无法查询交易状态', { orderNo });
      // 如果 SDK 未初始化，返回订单的当前状态（不查询支付宝）
      return res.json({
        success: true,
        data: {
          order_no: orderNo,
          payment_status: paymentOrder.payment_status,
          trade_status: paymentOrder.payment_status === 'paid' ? 'TRADE_SUCCESS' : 'WAIT_BUYER_PAY',
          amount: paymentOrder.amount,
          paid_at: paymentOrder.paid_at,
          alipay_trade_no: paymentOrder.alipay_trade_no,
          message: '支付宝SDK未初始化，返回订单本地状态'
        }
      });
    }

    try {
      // 调用支付宝查询接口
      const result = await alipaySdk.exec('alipay.trade.query', {
        biz_content: {
          out_trade_no: orderNo
        }
      });

      logger.info('查询支付宝交易状态', { orderNo, resultCode: result.code });

      // 检查返回结果
      if (result.code === '10000') {
        // 支付宝 SDK 返回的是驼峰命名
        const tradeStatus = result.tradeStatus || result.trade_status;
        const tradeNo = result.tradeNo || result.trade_no;
        const totalAmount = result.totalAmount || result.total_amount;
        
        // 如果交易成功且订单未标记为已支付，更新订单状态
        if ((tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED') 
            && paymentOrder.payment_status !== 'paid') {
          
          // 标记订单为已支付
          await paymentOrder.markAsPaid(tradeNo, result);
          
          // 处理业务逻辑
          try {
            await processPaymentSuccess(paymentOrder);
            logger.info('支付宝交易查询触发支付成功处理', { 
              orderNo, 
              tradeNo: tradeNo 
            });
          } catch (processError) {
            logger.error('处理支付成功业务逻辑失败', {
              orderNo,
              tradeNo,
              error: processError.message,
              stack: processError.stack
            });
            // 即使业务逻辑处理失败，也返回支付成功状态
          }
        }

        return res.json({
          success: true,
          data: {
            order_no: orderNo,
            payment_status: (tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED') ? 'paid' : 'pending',
            trade_status: tradeStatus,
            amount: totalAmount,
            paid_at: result.sendPayDate || result.send_pay_date || paymentOrder.paid_at,
            alipay_trade_no: tradeNo
          }
        });
      } else if (result.code === '40004') {
        // 交易不存在（订单可能还未创建或已过期）
        logger.info('支付宝交易不存在', { orderNo, resultCode: result.code });
        return res.json({
          success: true,
          data: {
            order_no: orderNo,
            payment_status: 'pending',
            trade_status: 'WAIT_BUYER_PAY',
            amount: paymentOrder.amount,
            message: '交易不存在，可能还未支付或已过期'
          }
        });
      } else {
        // 其他错误码
        const errorMsg = result.msg || result.sub_msg || `支付宝查询失败，错误码: ${result.code}`;
        logger.error('支付宝查询返回错误', { 
          orderNo, 
          code: result.code,
          msg: result.msg,
          sub_msg: result.sub_msg
        });
        throw new Error(errorMsg);
      }

    } catch (error) {
      logger.error('查询支付宝交易状态异常', { 
        orderNo, 
        error: error.message,
        stack: error.stack
      });
      
      // 如果是网络错误或超时，返回订单本地状态而不是抛出错误
      if (error.message?.includes('timeout') || error.message?.includes('ECONNRESET') || error.message?.includes('ENOTFOUND')) {
        logger.warn('支付宝查询网络错误，返回订单本地状态', { orderNo });
        return res.json({
          success: true,
          data: {
            order_no: orderNo,
            payment_status: paymentOrder.payment_status,
            trade_status: paymentOrder.payment_status === 'paid' ? 'TRADE_SUCCESS' : 'WAIT_BUYER_PAY',
            amount: paymentOrder.amount,
            paid_at: paymentOrder.paid_at,
            alipay_trade_no: paymentOrder.alipay_trade_no,
            message: '网络错误，返回订单本地状态'
          }
        });
      }
      
      throw error;
    }

  } catch (error) {
    logger.error('查询支付宝交易状态失败', { 
      error: error.message,
      stack: error.stack,
      orderNo: req.params?.orderNo
    });
    
    // 返回更详细的错误信息
    res.status(500).json({
      success: false,
      message: '查询交易状态失败',
      error: process.env.NODE_ENV === 'development' ? error.message : '服务器内部错误',
      errorCode: 'QUERY_TRADE_STATUS_FAILED'
    });
  }
};

/**
 * 查询支付订单状态
 */
const getPaymentOrderStatus = async (req, res) => {
  try {
    const { orderNo } = req.params;
    const userId = req.user._id;

    const paymentOrder = await PaymentOrder.findOne({ 
      order_no: orderNo, 
      user_id: userId 
    }).populate('product_id');

    if (!paymentOrder) {
      return res.status(404).json({
        success: false,
        message: '订单不存在'
      });
    }

    res.json({
      success: true,
      data: {
        order_no: paymentOrder.order_no,
        payment_status: paymentOrder.payment_status,
        amount: paymentOrder.amount,
        product_name: paymentOrder.product_name,
        expired_at: paymentOrder.expired_at,
        paid_at: paymentOrder.paid_at,
        alipay_trade_no: paymentOrder.alipay_trade_no
      }
    });

  } catch (error) {
    logger.error('查询支付订单状态失败', { error: error.message });
    res.status(500).json({
      success: false,
      message: '查询订单状态失败'
    });
  }
};

/**
 * 查询用户支付订单列表
 */
const getUserPaymentOrders = async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 10, status } = req.query;

    const query = { user_id: userId };
    if (status && status !== 'all') {
      query.payment_status = status;
    }

    const orders = await PaymentOrder.find(query)
      .populate('product_id')
      .sort({ created_at: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await PaymentOrder.countDocuments(query);

    res.json({
      success: true,
      data: {
        orders: orders.map(order => ({
          order_no: order.order_no,
          payment_status: order.payment_status,
          amount: order.amount,
          product_name: order.product_name,
          created_at: order.created_at,
          paid_at: order.paid_at,
          expired_at: order.expired_at
        })),
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });

  } catch (error) {
    logger.error('查询用户支付订单列表失败', { error: error.message });
    res.status(500).json({
      success: false,
      message: '查询订单列表失败'
    });
  }
};

/**
 * 处理支付宝应用网关请求
 * 用于支付宝开放平台的应用网关配置验证
 */
const handleAlipayGateway = async (req, res) => {
  try {
    logger.info('收到支付宝应用网关请求', { 
      method: req.method,
      query: req.query,
      body: req.body 
    });

    // GET 请求：用于支付宝验证网关是否可访问
    if (req.method === 'GET') {
      return res.status(200).send('success');
    }

    // POST 请求：处理支付宝的消息推送
    if (req.method === 'POST') {
      const params = req.body;
      
      // 验证签名
      try {
        const alipaySdk = getAlipaySdk();
        const signValid = alipaySdk.checkNotifySign(params);
        
        if (!signValid) {
          logger.warn('支付宝网关请求签名验证失败', { params });
          return res.status(400).send('fail');
        }

        logger.info('支付宝网关请求签名验证成功', { 
          msg_method: params.msg_method,
          charset: params.charset 
        });

        // 返回成功响应
        return res.status(200).send('success');
        
      } catch (error) {
        logger.error('支付宝网关请求处理失败', { error: error.message });
        return res.status(500).send('fail');
      }
    }

    // 其他请求方法
    return res.status(405).send('Method Not Allowed');
    
  } catch (error) {
    logger.error('处理支付宝应用网关请求失败', { error: error.message });
    res.status(500).send('fail');
  }
};

/**
 * 获取所有用户支付订单（管理员接口）- 支持搜索和筛选
 */
const getAllPaymentOrders = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 20, 
      status = '',           // 支付状态筛选
      payment_method = '',   // 支付方式筛选
      product_type = '',     // 商品类型筛选
      search = '',           // 搜索关键词（订单号、用户名、手机号、微信ID）
      startDate = '',        // 开始日期
      endDate = ''           // 结束日期
    } = req.query;

    const query = {};
    
    // 支付状态筛选
    // 默认只显示支付成功的订单（payment_status === 'paid'）
    // 如果传入了 status 参数：
    //   - 空字符串 '' 表示显示全部订单（不设置筛选条件）
    //   - 其他值（如 'pending', 'failed' 等）表示筛选特定状态
    if (status === '') {
      // 空字符串表示用户想要显示全部订单，不设置 payment_status 条件
      // 不执行任何操作，query 保持为空对象
    } else if (status) {
      // 传入了具体的状态值，使用传入的值
      query.payment_status = status;
    } else {
      // 没有传入 status 参数（undefined 或 null），默认只显示支付成功的订单
      query.payment_status = 'paid';
    }
    
    // 支付方式筛选
    if (payment_method) {
      query.payment_method = payment_method;
    }
    
    // 商品类型筛选
    if (product_type) {
      query.product_type = product_type;
    }
    
    // 日期范围筛选
    if (startDate || endDate) {
      query.created_at = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.created_at.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.created_at.$lte = end;
      }
    }

    // 先查询符合条件的订单，然后populate用户信息，再在内存中过滤搜索关键词
    const skip = (page - 1) * limit;
    
    let orders = await PaymentOrder.find(query)
      .populate('user_id', 'username wechat_nickname wechat_openid phone')
      .sort({ created_at: -1 });

    // 搜索关键词过滤（订单号、用户名、手机号、微信ID）
    if (search && search.trim()) {
      const searchLower = search.toLowerCase().trim();
      orders = orders.filter(order => {
        const user = order.user_id;
        const orderNo = order.order_no?.toLowerCase() || '';
        const username = user?.username?.toLowerCase() || '';
        const phone = user?.phone?.toLowerCase() || '';
        const wechatNickname = user?.wechat_nickname?.toLowerCase() || '';
        return orderNo.includes(searchLower) ||
               username.includes(searchLower) ||
               phone.includes(searchLower) ||
               wechatNickname.includes(searchLower);
      });
    }

    const total = orders.length;
    
    // 分页处理
    const paginatedOrders = orders.slice(skip, skip + parseInt(limit));

    // 关联查询积分记录
    const CreditRecord = require('../models/CreditRecord');
    const mongoose = require('mongoose');
    
    // 批量查询每个订单对应的积分记录
    const orderNos = paginatedOrders.map(order => order.order_no);
    const creditRecords = await CreditRecord.find({
      'metadata.order_no': { $in: orderNos },
      type: 'recharge'
    });

    // 创建订单号到积分记录的映射
    const creditRecordMap = {};
    creditRecords.forEach(record => {
      const orderNo = record.metadata?.order_no;
      if (orderNo) {
        if (!creditRecordMap[orderNo]) {
          creditRecordMap[orderNo] = [];
        }
        creditRecordMap[orderNo].push(record);
      }
    });

    // 格式化数据
    const formattedOrders = paginatedOrders.map(order => {
      const user = order.user_id;
      const creditRecord = creditRecordMap[order.order_no]?.[0]; // 取第一条积分记录
      const credits = creditRecord ? creditRecord.amount : null;

      return {
        _id: order._id,
        id: order._id.toString(),
        order_no: order.order_no,
        user_id: user?._id,
        user: {
          _id: user?._id,
          username: user?.username || '-',
          phone: user?.phone || '-',
          wechat_nickname: user?.wechat_nickname || null,
          wechat_openid: user?.wechat_openid || null,
        },
        product_type: order.product_type,
        product_name: order.product_name,
        amount: order.amount,
        currency: order.currency || 'CNY',
        credits: credits,  // 关联查询的积分
        payment_method: order.payment_method,
        payment_status: order.payment_status,
        alipay_trade_no: order.alipay_trade_no || null,
        created_at: order.created_at,
        paid_at: order.paid_at || null,
        expired_at: order.expired_at
      };
    });

    res.json({
      success: true,
      data: {
        orders: formattedOrders,
        pagination: {
          current_page: parseInt(page),
          total_pages: Math.ceil(total / parseInt(limit)),
          total_items: total,
          items_per_page: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('获取所有支付订单失败', { error: error.message, stack: error.stack });
    res.status(500).json({
      success: false,
      message: '获取支付订单失败'
    });
  }
};

/**
 * 获取支付订单统计（管理员接口）
 */
const getPaymentStats = async (req, res) => {
  try {
    // 计算今日的开始和结束时间
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [
      totalOrders,           // 总订单数
      completedOrders,       // 已完成订单数（paid）
      totalRevenue,          // 总收入（已支付订单的金额总和）
      todayOrders,           // 今日订单数
      todayRevenue           // 今日收入
    ] = await Promise.all([
      // 总订单数
      PaymentOrder.countDocuments({}),
      
      // 已完成订单数
      PaymentOrder.countDocuments({ payment_status: 'paid' }),
      
      // 总收入（已支付订单的金额总和）
      PaymentOrder.aggregate([
        {
          $match: { payment_status: 'paid' }
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$amount' }
          }
        }
      ]),
      
      // 今日订单数
      PaymentOrder.countDocuments({
        created_at: {
          $gte: today,
          $lt: tomorrow
        }
      }),
      
      // 今日收入（今日已支付订单的金额总和）
      PaymentOrder.aggregate([
        {
          $match: {
            payment_status: 'paid',
            created_at: {
              $gte: today,
              $lt: tomorrow
            }
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$amount' }
          }
        }
      ])
    ]);

    res.json({
      success: true,
      data: {
        totalOrders: totalOrders || 0,
        completedOrders: completedOrders || 0,
        totalRevenue: totalRevenue[0]?.total || 0,
        todayOrders: todayOrders || 0,
        todayRevenue: todayRevenue[0]?.total || 0
      }
    });
  } catch (error) {
    logger.error('获取支付订单统计失败', { error: error.message, stack: error.stack });
    res.status(500).json({
      success: false,
      message: '获取支付订单统计失败'
    });
  }
};

module.exports = {
  createAlipayOrder,
  createAlipayQROrder,
  queryAlipayTradeStatus,
  handleAlipayNotify,
  handleAlipayGateway,
  getPaymentOrderStatus,
  getUserPaymentOrders,
  getAllPaymentOrders,
  getPaymentStats,
  processPaymentSuccess
};
