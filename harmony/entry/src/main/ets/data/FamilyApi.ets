import { HttpClient } from './HttpClient';
import {
  ApiResponse,
  PaginatedData,
  FamilyInfo,
  CreateFamilyRequest,
  FamilyMember,
  AddMemberRequest,
  FinanceRecord,
  AddFinanceRequest,
  Announcement,
  AnnouncementRequest,
  JoinApplication,
  OperationLog,
  InviteInfo,
  InviteCreateRequest
} from './Models';

type ApplyJoinData = {
  message: string;
  detail?: object;
};

type ApproveJoinData = {
  status: 'approved' | 'rejected';
};

type SetPositionData = {
  position: string;
};

type AcceptInviteResponse = {
  familyId: number;
};

/**
 * 家族接口层 — 与服务端 client/src/api/family.js 契约一致（共 30 个端点）
 */
export class FamilyApi {
  // ========== 家族 CRUD ==========

  /** GET /families */
  static getList(params?: Record<string, string | number | boolean>): Promise<ApiResponse<PaginatedData<FamilyInfo>>> {
    return HttpClient.get('/families', params);
  }

  /** GET /families/:id */
  static getDetail(id: number): Promise<ApiResponse<FamilyInfo>> {
    return HttpClient.get(`/families/${id}`);
  }

  /** GET /families/:id/public */
  static getPublicDetail(id: number): Promise<ApiResponse<FamilyInfo>> {
    return HttpClient.get(`/families/${id}/public`);
  }

  /** POST /families */
  static create(data: CreateFamilyRequest): Promise<ApiResponse<FamilyInfo>> {
    return HttpClient.post('/families', data);
  }

  /** PUT /families/:id */
  static update(id: number, data: Partial<CreateFamilyRequest>): Promise<ApiResponse<FamilyInfo>> {
    return HttpClient.put(`/families/${id}`, data);
  }

  /** DELETE /families/:id */
  static disband(id: number): Promise<ApiResponse<null>> {
    return HttpClient.delete(`/families/${id}`);
  }

  /** GET /families/my */
  static myFamily(): Promise<ApiResponse<FamilyInfo | null>> {
    return HttpClient.get('/families/my');
  }

  // ========== 成员管理 ==========

  /** GET /families/:familyId/members */
  static getMembers(familyId: number): Promise<ApiResponse<FamilyMember[]>> {
    return HttpClient.get(`/families/${familyId}/members`);
  }

  /** POST /families/:familyId/applications */
  static applyJoin(familyId: number, data: ApplyJoinData): Promise<ApiResponse<null>> {
    return HttpClient.post(`/families/${familyId}/applications`, data);
  }

  /** GET /families/:familyId/applications */
  static getJoinApplications(familyId: number,
    params?: Record<string, string | number | boolean>): Promise<ApiResponse<PaginatedData<JoinApplication>>> {
    return HttpClient.get(`/families/${familyId}/applications`, params);
  }

  /** PUT /families/:familyId/applications/:appId */
  static approveJoin(familyId: number, appId: number,
    data: ApproveJoinData): Promise<ApiResponse<null>> {
    return HttpClient.put(`/families/${familyId}/applications/${appId}`, data);
  }

  /** PUT /families/:familyId/members/:userId/profile */
  static updateMemberProfile(familyId: number, userId: number, data: Partial<FamilyMember>): Promise<ApiResponse<null>> {
    return HttpClient.put(`/families/${familyId}/members/${userId}/profile`, data);
  }

  /** DELETE /families/:familyId/members/:userId */
  static kickMember(familyId: number, userId: number): Promise<ApiResponse<null>> {
    return HttpClient.delete(`/families/${familyId}/members/${userId}`);
  }

  /** PUT /families/:familyId/members/:userId */
  static setPosition(familyId: number, userId: number, data: SetPositionData): Promise<ApiResponse<null>> {
    return HttpClient.put(`/families/${familyId}/members/${userId}`, data);
  }

  /** PUT /families/:familyId/transfer/:userId */
  static transferOwner(familyId: number, userId: number): Promise<ApiResponse<null>> {
    return HttpClient.put(`/families/${familyId}/transfer/${userId}`);
  }

  /** POST /families/:familyId/leave */
  static leave(familyId: number): Promise<ApiResponse<null>> {
    return HttpClient.post(`/families/${familyId}/leave`);
  }

  // ========== 添丁 + 邀请 ==========

  /** POST /families/:familyId/add-member */
  static addMember(familyId: number, data: AddMemberRequest): Promise<ApiResponse<FamilyMember>> {
    return HttpClient.post(`/families/${familyId}/add-member`, data);
  }

  /** POST /families/:familyId/invites */
  static createInvite(familyId: number, data: InviteCreateRequest): Promise<ApiResponse<InviteInfo>> {
    return HttpClient.post(`/families/${familyId}/invites`, data);
  }

  /** GET /families/invite/:code */
  static getInvite(code: string): Promise<ApiResponse<InviteInfo>> {
    return HttpClient.get(`/families/invite/${code}`);
  }

  /** POST /families/invite/:code/accept */
  static acceptInvite(code: string): Promise<ApiResponse<AcceptInviteResponse>> {
    return HttpClient.post(`/families/invite/${code}/accept`);
  }

  // ========== 基于 memberId 的操作（非账号成员） ==========

  /** PUT /families/members/:memberId/profile */
  static updateMemberById(memberId: number, data: Partial<FamilyMember>): Promise<ApiResponse<null>> {
    return HttpClient.put(`/families/members/${memberId}/profile`, data);
  }

  /** DELETE /families/members/:memberId */
  static removeMemberById(memberId: number): Promise<ApiResponse<null>> {
    return HttpClient.delete(`/families/members/${memberId}`);
  }

  // ========== 财务 ==========

  /** GET /families/:familyId/finance */
  static getFinance(familyId: number,
    params?: Record<string, string | number | boolean>): Promise<ApiResponse<PaginatedData<FinanceRecord>>> {
    return HttpClient.get(`/families/${familyId}/finance`, params);
  }

  /** POST /families/:familyId/finance */
  static addFinance(familyId: number, data: AddFinanceRequest): Promise<ApiResponse<FinanceRecord>> {
    return HttpClient.post(`/families/${familyId}/finance`, data);
  }

  // ========== 公告 ==========

  /** GET /families/:familyId/announcements */
  static getAnnouncements(familyId: number,
    params?: Record<string, string | number | boolean>): Promise<ApiResponse<PaginatedData<Announcement>>> {
    return HttpClient.get(`/families/${familyId}/announcements`, params);
  }

  /** POST /families/:familyId/announcements */
  static createAnnouncement(familyId: number, data: AnnouncementRequest): Promise<ApiResponse<Announcement>> {
    return HttpClient.post(`/families/${familyId}/announcements`, data);
  }

  /** PUT /families/:familyId/announcements/:annId */
  static updateAnnouncement(familyId: number, annId: number, data: AnnouncementRequest): Promise<ApiResponse<Announcement>> {
    return HttpClient.put(`/families/${familyId}/announcements/${annId}`, data);
  }

  /** DELETE /families/:familyId/announcements/:annId */
  static deleteAnnouncement(familyId: number, annId: number): Promise<ApiResponse<null>> {
    return HttpClient.delete(`/families/${familyId}/announcements/${annId}`);
  }

  // ========== 操作日志 ==========

  /** GET /families/:familyId/logs */
  static getLogs(familyId: number,
    params?: Record<string, string | number | boolean>): Promise<ApiResponse<PaginatedData<OperationLog>>> {
    return HttpClient.get(`/families/${familyId}/logs`, params);
  }
}
