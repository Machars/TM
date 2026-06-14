const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const { requirePermission } = require('../middleware/permission');
const { listRoles, createRole, updateRole, deleteRole } = require('../controllers/roleController');

router.use(auth);
router.use(requirePermission('role:read'));

router.get('/', listRoles);
router.post('/', requirePermission('role:write'), createRole);
router.put('/:id', requirePermission('role:write'), updateRole);
router.delete('/:id', requirePermission('role:write'), deleteRole);

module.exports = router;
