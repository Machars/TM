const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const { requirePermission } = require('../middleware/permission');
const {
  listUsers, createUser, updateUser, deleteUser, getRolesOptions, getUsersByRole
} = require('../controllers/userController');

// 按角色查用户（仓库出入库选人用，只需要登录即可）
router.get('/by-role/:roleCode', auth, getUsersByRole);

// 以下接口需要登录 + 用户管理权限
router.use(auth);
router.use(requirePermission('user:read'));

router.get('/', listUsers);
router.post('/', requirePermission('user:write'), createUser);
router.put('/:id', requirePermission('user:write'), updateUser);
router.delete('/:id', requirePermission('user:write'), deleteUser);
router.get('/roles/options', getRolesOptions);

module.exports = router;
