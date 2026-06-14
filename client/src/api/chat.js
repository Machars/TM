import request from './request'

export const chatApi = {
  // 会话
  getConversations() { return request.get('/chat/conversations') },
  getConversation(convId) { return request.get(`/chat/conversations/${convId}`) },
  createGroup(data) { return request.post('/chat/conversations/group', data) },
  getOrCreatePrivateChat(data) { return request.post('/chat/conversations/private', data) },
  updateConversation(convId, data) { return request.put(`/chat/conversations/${convId}`, data) },

  // 消息
  getMessages(convId, params) { return request.get(`/chat/conversations/${convId}/messages`, { params }) },
  sendMessage(convId, data) { return request.post(`/chat/conversations/${convId}/messages`, data) },
  markRead(convId) { return request.post(`/chat/conversations/${convId}/read`) },

  // 未读数
  getUnreadCount() { return request.get('/chat/unread') },

  // 成员
  getFamilyMembers(familyId) { return request.get(`/chat/families/${familyId}/members`) },
  addParticipants(convId, data) { return request.post(`/chat/conversations/${convId}/participants`, data) },
  removeParticipant(convId, userId) { return request.delete(`/chat/conversations/${convId}/participants/${userId}`) }
}
