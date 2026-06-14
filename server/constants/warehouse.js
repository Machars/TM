/**
 * 仓储出入库来源/去向枚举
 */
const IN_SOURCE_TYPES = {
  purchase: '采购入库',
  transfer: '迁移入库',
  borrow_in: '借调入',
  return_repair: '返厂回库',
  other_in: '其他入库'
}

const OUT_DEST_TYPES = {
  sale: '销售出库',
  borrow_out: '借调出',
  repair: '返厂维修',
  scrap: '报废',
  other_out: '其他出库'
}

/** 入库来源选项列表（给前端下拉用） */
const IN_SOURCE_OPTIONS = Object.entries(IN_SOURCE_TYPES).map(([value, label]) => ({ value, label }))

/** 出库去向选项列表（给前端下拉用） */
const OUT_DEST_OPTIONS = Object.entries(OUT_DEST_TYPES).map(([value, label]) => ({ value, label }))

/** 获取出入库类型标签 */
function getSourceLabel(type) {
  return IN_SOURCE_TYPES[type] || OUT_DEST_TYPES[type] || type
}

module.exports = {
  IN_SOURCE_TYPES,
  OUT_DEST_TYPES,
  IN_SOURCE_OPTIONS,
  OUT_DEST_OPTIONS,
  getSourceLabel
}
