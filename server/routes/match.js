const express = require('express');
const router = express.Router();
const mc = require('../controllers/matchController');
const { auth } = require('../middleware/auth');

// 相亲广场全部接口需登录
router.use(auth);

// 相亲媒体上传（生活照/音频/视频）
router.post('/upload', express.raw({ type: ['multipart/form-data'], limit: '150mb' }), mc.uploadFile);

// 广场列表（浏览他人开放档案）
router.get('/', mc.list);

// 我的相亲中心（档案 + 谁喜欢我 + 我喜欢 + 匹配）
router.get('/my', mc.my);

// 族内可评价的相亲档案列表（须在 /:profileId 之前注册）
router.get('/family-reviews', mc.familyReviewTargets);

// 红娘榜（热心介绍人）
router.get('/redbrides', mc.redBrides);

// 跨族联谊活动
router.get('/events', mc.listEvents);
router.post('/events', mc.createEvent);
router.delete('/events/:eventId', mc.deleteEvent);
router.post('/events/:eventId/signup', mc.signupEvent);
router.delete('/events/:eventId/signup', mc.cancelSignup);

// 喜事闭环（订婚登记）
router.get('/unions', mc.myUnions);
router.post('/unions/:profileId', mc.createUnion);
router.post('/unions/:unionId/confirm', mc.confirmUnion);
router.delete('/unions/:unionId', mc.cancelUnion);

// 开通 / 更新我的档案（POST 即 upsert）
router.post('/', mc.upsertProfile);

// 评价
router.get('/:profileId/reviews', mc.getReviews);
router.post('/:profileId/review', mc.addReview);

// 档案详情
router.get('/:profileId', mc.detail);

// 感兴趣 / 取消
router.post('/likes/:profileId', mc.like);
router.delete('/likes/:profileId', mc.unlike);

// 互赞后开启相亲私聊
router.post('/chat/:profileId', mc.startChat);

// 拉黑 / 解除
router.post('/blocks/:profileId', mc.block);
router.delete('/blocks/:profileId', mc.unblock);

// 举报
router.post('/reports/:profileId', mc.report);

// 评价管理（删除 / 核实背书 / 申诉）
router.delete('/reviews/:reviewId', mc.deleteReview);
router.post('/reviews/:reviewId/endorse', mc.endorseReview);
router.post('/reviews/:reviewId/appeal', mc.appealReview);

module.exports = router;
