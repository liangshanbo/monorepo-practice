// 格式化人民币价格，保留两位小数
export function formatPrice(price) {
  return `人民币 ¥${price.toFixed(2)}`;
}

// 根据中国地区格式化日期
export function formatDate(date) {
  return new Intl.DateTimeFormat("zh-CN").format(date);
}

// 通用货币格式化，支持不同货币和地区
export function formatCurrency(amount, currency = "CNY", locale = "zh-CN") {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(amount);
}

// 格式化百分比
export function formatPercent(value, locale = "zh-CN") {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 2,
  }).format(value);
}

// CI affected-build verification

// CI affected-build verification
