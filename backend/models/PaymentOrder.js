const mongoose = require('mongoose');

const paymentOrderSchema = new mongoose.Schema({
  // 订单基本信息
  order_no: {
    type: String,
    required: [true, '订单号是必需的'],
    unique: true,
    index: true
  },
  
  // 用户信息
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, '用户ID是必需的'],
    index: true
  },
  
  // 商品信息
  product_type: {
    type: String,
    enum: ['subscription', 'other'], // 🔒 已删除：credit_package 已废弃，积分只通过订阅获得
    required: [true, '商品类型是必需的']
  },
  product_id: {
    type: String,  // 改为String类型以支持批量购买（逗号分隔的多个ID）
    required: [true, '商品ID是必需的'],
    index: true
  },
  product_name: {
    type: String,
    required: [true, '商品名称是必需的'],
    maxlength: [200, '商品名称不能超过200个字符']
  },
  
  // 金额信息
  amount: {
    type: Number,
    required: [true, '订单金额是必需的'],
    min: [0.01, '订单金额必须大于0']
  },
  currency: {
    type: String,
    default: 'CNY',
    enum: ['CNY', 'USD']
  },
  
  // 支付信息
  payment_method: {
    type: String,
    enum: ['alipay', 'wechat', 'stripe', 'paypal'],
    required: [true, '支付方式是必需的']
  },
  payment_status: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'cancelled', 'refunded'],
    default: 'pending',
    index: true
  },
  
  // 支付宝相关信息
  alipay_trade_no: {
    type: String,
    default: null,
    index: true
  },
  alipay_qr_code: {
    type: String,
    default: null
  },
  alipay_form_html: {
    type: String,
    default: null
  },
  
  // 时间信息
  paid_at: {
    type: Date,
    default: null
  },
  expired_at: {
    type: Date,
    required: [true, '订单过期时间是必需的'],
    index: true
  },
  
  // 回调信息
  notify_data: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  
  // 错误信息
  error_message: {
    type: String,
    default: null,
    maxlength: [500, '错误信息不能超过500个字符']
  },
  
  // 退款信息
  refund_amount: {
    type: Number,
    default: 0,
    min: [0, '退款金额不能为负数']
  },
  refund_reason: {
    type: String,
    default: null,
    maxlength: [200, '退款原因不能超过200个字符']
  },
  refunded_at: {
    type: Date,
    default: null
  },
  
  // 客户端信息
  client_ip: {
    type: String,
    default: null
  },
  user_agent: {
    type: String,
    default: null
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// 索引优化
paymentOrderSchema.index({ user_id: 1, created_at: -1 });
paymentOrderSchema.index({ payment_status: 1, expired_at: 1 });
paymentOrderSchema.index({ product_type: 1, product_id: 1 });

// 静态方法：生成订单号
paymentOrderSchema.statics.generateOrderNo = function() {
  const timestamp = Date.now().toString();
  const random = Math.random().toString(36).substr(2, 6).toUpperCase();
  return `ND${timestamp}${random}`;
};

// 静态方法：获取待支付订单
paymentOrderSchema.statics.getPendingOrders = function(userId) {
  return this.find({
    user_id: userId,
    payment_status: 'pending',
    expired_at: { $gt: new Date() }
  }).sort({ created_at: -1 });
};

// 静态方法：清理过期订单
paymentOrderSchema.statics.cleanupExpiredOrders = function() {
  return this.updateMany(
    {
      payment_status: 'pending',
      expired_at: { $lt: new Date() }
    },
    {
      payment_status: 'cancelled'
    }
  );
};

// 实例方法：检查是否过期
paymentOrderSchema.methods.isExpired = function() {
  return new Date() > this.expired_at;
};

// 实例方法：标记为已支付
paymentOrderSchema.methods.markAsPaid = function(tradeNo, notifyData = null) {
  this.payment_status = 'paid';
  this.paid_at = new Date();
  this.alipay_trade_no = tradeNo;
  if (notifyData) {
    this.notify_data = notifyData;
  }
  return this.save();
};

// 实例方法：标记为失败
paymentOrderSchema.methods.markAsFailed = function(errorMessage) {
  this.payment_status = 'failed';
  this.error_message = errorMessage;
  return this.save();
};

module.exports = mongoose.model('PaymentOrder', paymentOrderSchema);