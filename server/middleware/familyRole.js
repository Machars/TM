const db = require('../db');

/**
 * 校验当前用户在指定家族内的身份
 * @param  {...string} positions 允许的身份列表，如 'owner', 'elder'
 * @returns Express middleware
 */
function familyRole(...positions) {
  return (req, res, next) => {
    try {
      const familyId = req.params.id;
      const userId = req.user.id;
      const roleCode = req.user.role_code;

      // 管理员直接放行
      if (roleCode === 'admin') {
        console.log(`[familyRole] admin 放行: userId=${userId}, familyId=${familyId}`);
        return next();
      }

      const member = db.prepare(
        'SELECT * FROM family_members WHERE family_id = ? AND user_id = ?'
      ).get(familyId, userId);

      console.log(`[familyRole] 校验: userId=${userId}, familyId=${familyId}, role_code=${roleCode}, positions=${positions.join(',')}, member=${member ? `found(position=${member.position})` : 'NOT_FOUND'}`);

      if (!member) {
        return res.status(403).json({ code: 403, message: '您不是该家族成员' });
      }

      if (positions.length > 0 && !positions.includes(member.position)) {
        console.log(`[familyRole] 拒绝: 需要 [${positions.join(',')}], 实际 position=${member.position}`);
        return res.status(403).json({
          code: 403,
          message: `需要以下身份之一: ${positions.join(' / ')}（当前身份: ${member.position}）`
        });
      }

      req.familyMember = member;
      next();
    } catch (err) {
      console.error('族内身份校验失败:', err);
      res.status(500).json({ code: 500, message: '身份校验失败' });
    }
  };
}

module.exports = { familyRole };
