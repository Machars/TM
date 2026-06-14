const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const { requirePermission } = require('../middleware/permission');
const {
  listPermissions, createPermission, updatePermission, deletePermission
} = require('../controllers/permissionController');

router.use(auth);
router.use(requirePermission('permission:read'));

router.get('/', listPermissions);
router.post('/', requirePermission('permission:write'), createPermission);
router.put('/:id', requirePermission('permission:write'), updatePermission);
router.delete('/:id', requirePermission('permission:write'), deletePermission);

module.exports = router;
