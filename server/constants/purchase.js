/**
 * 采购管理 枚举常量
 */

/** 采购订单状态 */
const ORDER_STATUS = {
  draft: '草稿',
  pending: '待收货',
  partial_received: '部分收货',
  received: '已收货',
  cancelled: '已取消'
}

/** 订单状态选项（给前端下拉用） */
const ORDER_STATUS_OPTIONS = Object.entries(ORDER_STATUS).map(([value, label]) => ({ value, label }))

/** 获取状态标签 */
function getStatusLabel(status) {
  return ORDER_STATUS[status] || status
}

module.exports = {
  ORDER_STATUS,
  ORDER_STATUS_OPTIONS,
  getStatusLabel
}
