const express = require('express');
const router = express.Router();
const cc = require('../controllers/chatController');
const { auth } = require('../middleware/auth');

// 所有聊天路由都需要登录
router.use(auth);

// 会话列表
router.get('/conversations', cc.getConversations);

// 未读消息总数
router.get('/unread', cc.getUnreadCount);

// 获取家族成员列表（用于拉人进群/发起私聊）
router.get('/families/:familyId/members', cc.getFamilyMembersForChat);

// 创建群聊
router.post('/conversations/group', cc.createGroup);

// 获取或创建私聊
router.post('/conversations/private', cc.getOrCreatePrivateChat);

// 会话详情
router.get('/conversations/:convId', cc.getConversation);

// 更新群聊信息
router.put('/conversations/:convId', cc.updateConversation);

// 消息列表
router.get('/conversations/:convId/messages', cc.getMessages);

// 发送消息
router.post('/conversations/:convId/messages', cc.sendMessage);

// 标记已读
router.post('/conversations/:convId/read', cc.markRead);

// 添加群成员
router.post('/conversations/:convId/participants', cc.addParticipants);

// 移除成员 / 退出群聊
router.delete('/conversations/:convId/participants/:userId', cc.removeParticipant);

module.exports = router;
