import request from './request'

export const familyApi = {
  // 家族 CRUD
  getList(params) { return request.get('/families', { params }) },
  getDetail(id) { return request.get(`/families/${id}`) },
  getPublicDetail(id) { return request.get(`/families/${id}/public`) },
  create(data) { return request.post('/families', data) },
  update(id, data) { return request.put(`/families/${id}`, data) },
  disband(id) { return request.delete(`/families/${id}`) },
  myFamily() { return request.get('/families/my') },

  // 成员管理
  getMembers(familyId) { return request.get(`/families/${familyId}/members`) },
  applyJoin(familyId, data) { return request.post(`/families/${familyId}/applications`, data) },
  getJoinApplications(familyId, params) { return request.get(`/families/${familyId}/applications`, { params }) },
  approveJoin(familyId, appId, data) { return request.put(`/families/${familyId}/applications/${appId}`, data) },
  updateMemberProfile(familyId, userId, data) { return request.put(`/families/${familyId}/members/${userId}/profile`, data) },
  kickMember(familyId, userId) { return request.delete(`/families/${familyId}/members/${userId}`) },
  setPosition(familyId, userId, data) { return request.put(`/families/${familyId}/members/${userId}`, data) },
  transferOwner(familyId, userId) { return request.put(`/families/${familyId}/transfer/${userId}`) },
  leave(familyId) { return request.post(`/families/${familyId}/leave`) },

  // 添丁 + 邀请
  addMember(familyId, data) { return request.post(`/families/${familyId}/add-member`, data) },
  createInvite(familyId, data) { return request.post(`/families/${familyId}/invites`, data) },
  getInvites(familyId) { return request.get(`/families/${familyId}/invites`) },
  revokeInvite(familyId, inviteId) { return request.delete(`/families/${familyId}/invites/${inviteId}`) },
  getInvite(code) { return request.get(`/families/invite/${code}`) },
  acceptInvite(code) { return request.post(`/families/invite/${code}/accept`) },

  // 基于 memberId 的操作（非账号成员）
  updateMemberById(memberId, data) { return request.put(`/families/members/${memberId}/profile`, data) },
  removeMemberById(memberId) { return request.delete(`/families/members/${memberId}`) },

  // 财务
  getFinance(familyId, params) { return request.get(`/families/${familyId}/finance`, { params }) },
  addFinance(familyId, data) { return request.post(`/families/${familyId}/finance`, data) },
  updateFinance(familyId, financeId, data) { return request.put(`/families/${familyId}/finance/${financeId}`, data) },
  deleteFinance(familyId, financeId) { return request.delete(`/families/${familyId}/finance/${financeId}`) },

  // 公告
  getAnnouncements(familyId, params) { return request.get(`/families/${familyId}/announcements`, { params }) },
  createAnnouncement(familyId, data) { return request.post(`/families/${familyId}/announcements`, data) },
  updateAnnouncement(familyId, annId, data) { return request.put(`/families/${familyId}/announcements/${annId}`, data) },
  deleteAnnouncement(familyId, annId) { return request.delete(`/families/${familyId}/announcements/${annId}`) },

  // 日志
  getLogs(familyId, params) { return request.get(`/families/${familyId}/logs`, { params }) }
}
