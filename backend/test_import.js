const test = require('./controllers/wechatMpLoginController');
console.log('导入成功，导出对象:', Object.keys(test));
console.log('generateSubscribeQRCode 是否存在:', typeof test.generateSubscribeQRCode);
console.log('checkSubscribeStatus 是否存在:', typeof test.checkSubscribeStatus);
