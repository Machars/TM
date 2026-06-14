const express = require('express');
const router = express.Router();
const { login, register, getMe, changePassword, updateSelfProfile } = require('../controllers/authController');
const { auth } = require('../middleware/auth');

// 公开接口
router.post('/login', login);
router.post('/register', register);

// 需要认证的接口
router.get('/me', auth, getMe);
router.put('/password', auth, changePassword);
router.put('/profile', auth, updateSelfProfile);

module.exports = router;
