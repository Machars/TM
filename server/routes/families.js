const express = require('express');
const router = express.Router();
const fc = require('../controllers/familyController');
const { auth } = require('../middleware/auth');
const { familyRole } = require('../middleware/familyRole');

// ==================== 公开路由（游客可访问） ====================

// 家族列表（公开）
router.get('/', fc.list);

// 家族公开详情（公开，仅文化信息）
router.get('/:id/public', fc.publicDetail);

// ==================== 需登录路由 ====================
router.use(auth);

// ==================== 固定路径路由（必须在 /:id 之前） ====================

// 我的家族
router.get('/my', fc.myFamily);

// 邀请信息（公开，需登录）
router.get('/invite/:code', fc.getInvite);

// 接受邀请
router.post('/invite/:code/accept', fc.acceptInvite);

// 基于 memberId 更新成员档案
router.put('/members/:memberId/profile', fc.updateMemberProfileById);

// 基于 memberId 移除成员
router.delete('/members/:memberId', fc.removeMemberById);

// 创建家族（即建即生效，创建者自动成为族长）
router.post('/', fc.createFamily);

// ==================== 家族 CRUD ====================

// 家族详情（需登录 + 家族成员，非成员请走 /:id/public）
router.get('/:id', familyRole(), fc.detail);

// 编辑家族（族长可操作；管理员经 familyRole 放行）
router.put('/:id', familyRole('owner'), fc.update);

// 解散家族（族长可操作）
router.delete('/:id', familyRole('owner'), fc.disband);

// ==================== 成员管理 ====================

// 成员列表（家族成员均可查看）
router.get('/:id/members', familyRole(), fc.getMembers);

// 添丁（族长/长老直接添加成员）
router.post('/:id/add-member', familyRole('owner', 'elder'), fc.addMember);

// 提交加入申请
router.post('/:id/applications', fc.applyJoin);

// 邀请链接（族长/长老）
router.get('/:id/invites', familyRole('owner', 'elder'), fc.listInvites);
router.post('/:id/invites', familyRole('owner', 'elder'), fc.createInvite);
// 撤销邀请（族长/长老）
router.delete('/:id/invites/:inviteId', familyRole('owner', 'elder'), fc.revokeInvite);

// 加入申请列表（族长/长老可查看）
router.get('/:id/applications', familyRole('owner', 'elder'), fc.getJoinApplications);

// 审批加入申请（族长/长老可操作）
router.put('/:id/applications/:appId', familyRole('owner', 'elder'), fc.approveJoin);

// 踢出成员（族长/长老可操作）
router.delete('/:id/members/:userId', familyRole('owner', 'elder'), fc.kickMember);

// 更新成员档案信息
router.put('/:id/members/:userId/profile', fc.updateMemberProfile);

// 任命成员（仅族长可操作）
router.put('/:id/members/:userId', familyRole('owner'), fc.setPosition);

// 转让族长（仅族长可操作）
router.put('/:id/transfer/:userId', familyRole('owner'), fc.transferOwner);

// 退出家族
router.post('/:id/leave', fc.leave);

// ==================== 财务管理 ====================

// 财务记录列表（家族成员均可查看）
router.get('/:id/finance', familyRole(), fc.getFinance);

// 添加财务记录（族长/长老可操作）
router.post('/:id/finance', familyRole('owner', 'elder'), fc.addFinance);

// 编辑/删除财务记录（族长/长老可操作），改删后自动重算台账
router.put('/:id/finance/:financeId', familyRole('owner', 'elder'), fc.updateFinance);
router.delete('/:id/finance/:financeId', familyRole('owner', 'elder'), fc.deleteFinance);

// ==================== 公告管理 ====================

// 公告列表（家族成员均可查看）
router.get('/:id/announcements', familyRole(), fc.getAnnouncements);

// 发布公告（族长/长老可操作）
router.post('/:id/announcements', familyRole('owner', 'elder'), fc.createAnnouncement);

// 编辑公告（权限判定在控制器：发布者本人/族长/管理员）
router.put('/:id/announcements/:annId', fc.updateAnnouncement);

// 删除公告（权限判定在控制器：发布者本人/族长/管理员）
router.delete('/:id/announcements/:annId', fc.deleteAnnouncement);

// ==================== 操作日志 ====================
// 日志含成员档案/财务等敏感信息，仅族长/长老可查看（admin 经 familyRole 放行）
router.get('/:id/logs', familyRole('owner', 'elder'), fc.getLogs);

module.exports = router;
