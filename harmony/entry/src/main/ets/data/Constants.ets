// 应用常量定义

// ============ AppStorage 键名 ============
export class StorageKeys {
  static readonly TOKEN: string = 'auth_token'
  static readonly USER_INFO: string = 'userInfo'
  static readonly API_BASE_URL: string = 'apiBaseUrl'
  static readonly IS_LOGGED_IN: string = 'isLoggedIn'
  static readonly CURRENT_FAMILY_ID: string = 'currentFamilyId'
}

// ============ 家族身份映射 ============
export function positionLabel(pos: string): string {
  const map = {
    owner: '族长',
    elder: '长老',
    member: '成员'
  } as Record<string, string>;
  return map[pos] || '成员'
}

export function positionColor(pos: string): string {
  switch (pos) {
    case 'owner': return '#F56C6C'
    case 'elder': return '#E6A23C'
    default: return '#909399'
  }
}

// ============ 世次序号 -> 中文 ============
export function generationOrderToLabel(order: number): string {
  const map: string[] = [
    '', '一世', '二世', '三世', '四世', '五世',
    '六世', '七世', '八世', '九世', '十世',
    '十一世', '十二世', '十三世', '十四世', '十五世',
    '十六世', '十七世', '十八世', '十九世', '二十世'
  ]
  if (order <= 20) {
    return map[order] || `${order}世`
  }
  return `${order}世`
}

// ============ 世系状态映射 ============
export function lineageStatusLabel(status: string): string {
  const map = {
    main: '本支',
    married_out: '外嫁',
    uxorilocal: '招赘',
    adopted: '过继'
  } as Record<string, string>;
  return map[status] || status
}

// ============ 操作日志标签 ============
export function actionLabel(action: string): string {
  const map = {
    create: '创建家族',
    update: '编辑信息',
    disband: '解散',
    join: '加入',
    leave: '退出',
    kick: '踢出',
    promote: '任命长老',
    demote: '取消长老',
    transfer_owner: '转让族长',
    finance_income: '收入',
    finance_expense: '支出'
  } as Record<string, string>;
  return map[action] || action
}

// ============ 头像颜色池 ============
export const AVATAR_COLORS: string[] = [
  '#409EFF', '#67C23A', '#E6A23C', '#F56C6C', '#909399', '#8E71C7'
]

export function avatarColorById(id: number): string {
  return AVATAR_COLORS[id % AVATAR_COLORS.length]
}

// ============ 数字转中文排行 ============
export function toChineseRank(n: number): string {
  const map: string[] = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
  if (n <= 10) {
    return map[n]
  }
  return String(n)
}

// ============ 主题色 ============
export const ThemeColors: Record<string, string> = {
  primary: '#8B5E3C',
  primaryLight: '#B8945C',
  bgWarm: '#FDFCF8',
  bgWarm2: '#FDF6EC',
  borderWarm: '#D4C5A9',
  borderLight: '#EBEEF5',
  textPrimary: '#303133',
  textSecondary: '#909399',
  textMuted: '#C0C4CC',
  textWarm: '#5C4033',
  textWarmLight: '#8B7355',
  success: '#67C23A',
  danger: '#F56C6C',
  warning: '#E6A23C',
  info: '#909399'
}
