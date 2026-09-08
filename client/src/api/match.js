import request from './request'

// 相亲广场 API
export const matchApi = {
  // 广场列表
  list(params) { return request.get('/match', { params }) },
  // 我的相亲中心
  my() { return request.get('/match/my') },
  // 开通 / 更新档案（upsert）
  save(data) { return request.post('/match', data) },
  // 媒体上传（生活照/音频/视频）
  uploadFile(file) {
    const fd = new FormData()
    fd.append('file', file)
    return request.post('/match/upload', fd)
  },
  // 档案详情
  detail(profileId) { return request.get(`/match/${profileId}`) },
  // 感兴趣 / 取消
  like(profileId) { return request.post(`/match/likes/${profileId}`) },
  unlike(profileId) { return request.delete(`/match/likes/${profileId}`) },
  // 互赞后开启相亲私聊
  startChat(profileId) { return request.post(`/match/chat/${profileId}`) },
  // 拉黑 / 解除
  block(profileId, reason = '') { return request.post(`/match/blocks/${profileId}`, { reason }) },
  unblock(profileId) { return request.delete(`/match/blocks/${profileId}`) },
  // 举报
  report(profileId, data) { return request.post(`/match/reports/${profileId}`, data) },

  // ---- 同族评价 / 系统评分 ----
  familyReviews() { return request.get('/match/family-reviews') },
  redbrides() { return request.get('/match/redbrides') },
  getReviews(profileId) { return request.get(`/match/${profileId}/reviews`) },
  addReview(profileId, data) { return request.post(`/match/${profileId}/review`, data) },
  deleteReview(reviewId) { return request.delete(`/match/reviews/${reviewId}`) },
  endorseReview(reviewId) { return request.post(`/match/reviews/${reviewId}/endorse`) },
  appealReview(reviewId) { return request.post(`/match/reviews/${reviewId}/appeal`) },

  // ---- 跨族联谊活动 ----
  events(params) { return request.get('/match/events', { params }) },
  createEvent(data) { return request.post('/match/events', data) },
  deleteEvent(eventId) { return request.delete(`/match/events/${eventId}`) },
  signupEvent(eventId) { return request.post(`/match/events/${eventId}/signup`) },
  cancelSignup(eventId) { return request.delete(`/match/events/${eventId}/signup`) },

  // ---- 喜事闭环 ----
  myUnions() { return request.get('/match/unions') },
  createUnion(profileId) { return request.post(`/match/unions/${profileId}`) },
  confirmUnion(unionId) { return request.post(`/match/unions/${unionId}/confirm`) },
  cancelUnion(unionId) { return request.delete(`/match/unions/${unionId}`) }
}
