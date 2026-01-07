const mongoose = require('mongoose');

const notificationConfigSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['subscription_expiry', 'credit_frozen', 'credit_restored', 'credit_expired'],
    required: true,
    unique: true
  },
  template_id: {
    type: String,
    default: ''
  },
  default_message: {
    type: String,
    default: ''
  },
  enabled: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

module.exports = mongoose.model('NotificationConfig', notificationConfigSchema);

