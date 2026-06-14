const express = require('express');
const router = express.Router();
const fc = require('../controllers/familyController');
const { auth } = require('../middleware/auth');
const { requirePermission } = require('../middleware/permission');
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

// 家族详情（需登录 + 权限）
router.get('/:id', requirePermission('family:read'), fc.detail);

// 编辑家族（族长/长老可操作）
router.put('/:id', familyRole('owner', 'elder'), fc.update);

// 解散家族（族长可操作）
router.delete('/:id', familyRole('owner'), fc.disband);

// ==================== 成员管理 ====================

// 成员列表（家族成员均可查看）
router.get('/:id/members', familyRole(), fc.getMembers);

// 添丁（族长/长老直接添加成员）
router.post('/:id/add-member', familyRole('owner', 'elder'), fc.addMember);

// 提交加入申请
router.post('/:id/applications', fc.applyJoin);

// 邀请链接
router.get('/:id/invites', familyRole('owner', 'elder'), (req, res) => res.json({ code: 0, data: [] }));
router.post('/:id/invites', familyRole('owner', 'elder'), fc.createInvite);

// 加入申请列表（族长/长老可查看）
router.get('/:id/applications', familyRole('owner', 'elder'), fc.getJoinApplications);

// 审批加入申请（族长/长老可操作）
router.put('/:id/applications/:appId', familyRole('owner', 'elder'), fc.approveJoin);

// 踢出成员（族长/长老可操作）
router.delete('/:id/members/:userId', familyRole('owner', 'elder'), fc.kickMember);

// 更新成员档案信息
router.put('/:id/members/:userId/profile', fc.updateMemberProfile);

// 任命成员（族长/长老可操作）
router.put('/:id/members/:userId', familyRole('owner', 'elder'), fc.setPosition);

// 转让族长（仅族长可操作）
router.put('/:id/transfer/:userId', familyRole('owner'), fc.transferOwner);

// 退出家族
router.post('/:id/leave', fc.leave);

// ==================== 财务管理 ====================

// 财务记录列表（家族成员均可查看）
router.get('/:id/finance', familyRole(), fc.getFinance);

// 添加财务记录（族长/长老可操作）
router.post('/:id/finance', familyRole('owner', 'elder'), fc.addFinance);

// ==================== 公告管理 ====================

// 公告列表（家族成员均可查看）
router.get('/:id/announcements', familyRole(), fc.getAnnouncements);

// 发布公告（族长/长老可操作）
router.post('/:id/announcements', familyRole('owner', 'elder'), fc.createAnnouncement);

// 编辑公告（族长/长老可操作）
router.put('/:id/announcements/:annId', familyRole('owner', 'elder'), fc.updateAnnouncement);

// 删除公告（族长/长老可操作）
router.delete('/:id/announcements/:annId', familyRole('owner', 'elder'), fc.deleteAnnouncement);

// ==================== 操作日志 ====================
router.get('/:id/logs', requirePermission('family:read'), fc.getLogs);

module.exports = router;
