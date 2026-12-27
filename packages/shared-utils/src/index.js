export function formatPrice(price) {
  return `人民币 ¥${price.toFixed(2)}`;
}

export function formatDate(date) {
  return new Intl.DateTimeFormat("zh-CN").format(date);
}
