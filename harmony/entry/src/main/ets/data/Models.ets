// ============ 认证相关 ============
export interface LoginRequest {
  username: string
  password: string
}

export interface RegisterRequest {
  username: string
  nickname: string
  password: string
  email?: string
}

export interface ChangePasswordRequest {
  oldPassword: string
  newPassword: string
}

export interface UpdateProfileRequest {
  nickname?: string
  email?: string
}

export interface UserInfo {
  id: number
  username: string
  nickname: string
  email: string
  roleCode: string
  permissions: string[]
  avatar?: string
}

export interface LoginData {
  token: string
  user: UserInfo
}

// ============ 家族相关 ============
export interface FamilyInfo {
  id: number
  code: string
  name: string
  surname: string
  region: string
  hall_name: string
  ancestral_home: string
  generation_poem: string
  founding_ancestor: string
  migrated_from: string
  migration_time: string
  branch_name: string
  description: string
  introduction: string
  history: string
  development: string
  family_rules: string
  join_mode: 'approval' | 'free'
  max_members: number
  member_count: number
  balance: number
  status: number
  owner_nickname: string
  include_daughters: number
  include_spouses: number
  created_at: string
  updated_at: string
  announcements?: Announcement[]
  members?: FamilyMember[]
}

export interface CreateFamilyRequest {
  name: string
  code: string
  surname?: string
  region?: string
  hall_name?: string
  ancestral_home?: string
  generation_poem?: string
  founding_ancestor?: string
  migrated_from?: string
  migration_time?: string
  branch_name?: string
  description?: string
}

export interface FamilyMember {
  id: number
  user_id: number | null
  family_id: number
  real_name: string
  nickname: string
  username: string
  gender: 'male' | 'female' | ''
  generation: string
  generation_char: string
  generation_order: number
  parent_id: number | null
  style_name: string
  alias: string
  sibling_rank: number
  lineage_status: 'main' | 'married_out' | 'uxorilocal' | 'adopted'
  position: 'owner' | 'elder' | 'member'
  birth_date: string
  death_date: string
  burial_location: string
  burial_lat: number | null
  burial_lng: number | null
  education: string
  occupation: string
  biography: string
  spouse_name: string
  spouse_info: string
  marriage_info: string
  phone: string
  wechat: string
  qq: string
  address: string
  joined_at: string
  user_avatar?: string
}

export interface AddMemberRequest {
  mode: 'create' | 'link'
  userId?: number
  real_name?: string
  gender: string
  generation?: string
  generation_char?: string
  generation_order?: number
  parent_id?: number | null
  style_name?: string
  alias?: string
  sibling_rank?: number
  lineage_status?: string
  birth_date?: string
  death_date?: string
  education?: string
  occupation?: string
  spouse_name?: string
  phone?: string
  wechat?: string
  qq?: string
  address?: string
}

export interface FinanceRecord {
  id: number
  type: 'income' | 'expense'
  amount: number
  category: string
  description: string
  operator_nickname: string
  balance_before: number
  balance_after: number
  created_at: string
}

export interface AddFinanceRequest {
  type: 'income' | 'expense'
  amount: number
  category: string
  description?: string
}

export interface Announcement {
  id: number
  title: string
  content: string
  is_pinned: boolean
  publisher_nickname: string
  created_by_name: string
  created_at: string
}

export interface AnnouncementRequest {
  title: string
  content: string
  is_pinned?: boolean
}

export interface JoinApplication {
  id: number
  user_id: number
  nickname: string
  username: string
  message: string
  detail: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
}

export interface OperationLog {
  id: number
  action: string
  operator_nickname: string
  target_nickname: string
  detail: string
  created_at: string
}

export interface InviteInfo {
  code: string
  family_id: number
  family_name: string
  family_surname: string
  family_avatar: string
  inviter_nickname: string
  max_uses: number
  remaining: number
  expires_at: string
}

export interface InviteCreateRequest {
  maxUses?: number
  expiresInDays?: number
}

// ============ API 通用响应 ============
export interface ApiResponse<T> {
  code: number
  message?: string
  data: T
}

export interface PaginatedData<T> {
  list: T[]
  total: number
  page?: number
  pageSize?: number
  balance?: number
}

// ============ 字辈推算 ============
export interface GenerationPrediction {
  label: string
  char: string
  order: number
}
