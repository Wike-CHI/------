/**
 * 积分计算模块
 * 计算AI生成的积分成本
 */

/**
 * 计算积分成本
 * @param {Object} params - 参数对象
 * @param {Object} params.binding - 模型绑定配置
 * @param {Object} params.aiToolDoc - 工具文档
 * @param {string} params.resolution - 分辨率
 * @param {string} params.quality - 质量级别
 * @param {number} params.validImageCount - 有效图片数量
 * @returns {Object} { actualCreditCost, singleImageCreditCost }
 */
const calculateCreditCost = ({ binding, aiToolDoc, resolution, quality, validImageCount }) => {
  let actualCreditCost = 0;
  let singleImageCreditCost = 0;

  if (binding && binding.quality_pricing && typeof binding.quality_pricing === 'object') {
    const bindingPricing = binding.quality_pricing;
    
    if (bindingPricing[resolution] && typeof bindingPricing[resolution] === 'object' && bindingPricing[resolution] !== null) {
      const resolutionPricing = bindingPricing[resolution];
      if (typeof resolutionPricing[String(validImageCount)] === 'number') {
        actualCreditCost = resolutionPricing[String(validImageCount)];
        singleImageCreditCost = actualCreditCost / validImageCount;
      } else if (typeof resolutionPricing['1'] === 'number') {
        singleImageCreditCost = resolutionPricing['1'];
        actualCreditCost = singleImageCreditCost * validImageCount;
      } else {
        const firstKey = Object.keys(resolutionPricing).find(key => typeof resolutionPricing[key] === 'number');
        if (firstKey) {
          const firstPrice = resolutionPricing[firstKey];
          const firstCount = parseInt(firstKey) || 1;
          singleImageCreditCost = firstPrice / firstCount;
          actualCreditCost = singleImageCreditCost * validImageCount;
        }
      }
    } else if (typeof bindingPricing[resolution] === 'number') {
      singleImageCreditCost = bindingPricing[resolution];
      actualCreditCost = singleImageCreditCost * validImageCount;
    }
  }
  
  if (actualCreditCost === 0 || singleImageCreditCost === 0) {
    const qualityCredits = aiToolDoc.config?.quality_credits || {};
    if (qualityCredits[quality] !== undefined && qualityCredits[quality] !== null) {
      singleImageCreditCost = qualityCredits[quality];
      actualCreditCost = singleImageCreditCost * validImageCount;
    }
  }
  
  if (actualCreditCost === 0 || singleImageCreditCost === 0) {
    singleImageCreditCost = aiToolDoc.credit_cost || 0;
    actualCreditCost = singleImageCreditCost * validImageCount;
  }
  
  if (typeof singleImageCreditCost === 'undefined' || singleImageCreditCost === null || isNaN(singleImageCreditCost) || singleImageCreditCost === 0) {
    if (actualCreditCost > 0 && validImageCount > 0) {
      singleImageCreditCost = actualCreditCost / validImageCount;
    } else {
      singleImageCreditCost = aiToolDoc.credit_cost || 0;
      actualCreditCost = singleImageCreditCost * validImageCount;
    }
  }

  return { actualCreditCost, singleImageCreditCost };
};

module.exports = {
  calculateCreditCost
};

