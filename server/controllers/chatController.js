const db = require('../db');
let wsManager = null;

function getWsManager(req) {
  if (!wsManager) {
    // 首次访问时从 express app 获取
    wsManager = require('../wsManager');
  }
  return wsManager;
}

// ==================== 会话管理 ====================

// 获取用户的所有会话列表（未读数排除自己发的消息）
exports.getConversations = (req, res) => {
  try {
    const userId = req.user.id;
    const list = db.prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM chat_messages cm
         WHERE cm.conversation_id = c.id
         AND cm.sender_id != ?
         AND cm.id > COALESCE((SELECT last_read_message_id FROM chat_read_receipts WHERE conversation_id = c.id AND user_id = ?), 0)
        ) as unread_count,
        (SELECT content FROM chat_messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) as last_message_text,
        (SELECT created_at FROM chat_messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) as last_msg_time
      FROM chat_conversations c
      INNER JOIN chat_participants cp ON cp.conversation_id = c.id AND cp.user_id = ?
      ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
    `).all(userId, userId, userId);

    // 为私聊计算对方名称
    const enriched = list.map(conv => {
      if (conv.type === 'private') {
        const other = db.prepare(`
          SELECT u.nickname, u.avatar, u.username
          FROM chat_participants cp
          LEFT JOIN users u ON cp.user_id = u.id
          WHERE cp.conversation_id = ? AND cp.user_id != ?
          LIMIT 1
        `).get(conv.id, userId);
        if (other) {
          conv.display_name = other.nickname || other.username;
          conv.display_avatar = other.avatar || '';
        }
      }
      return conv;
    });

    res.json({ code: 0, data: enriched });
  } catch (err) {
    console.error('获取会话列表失败:', err);
    res.status(500).json({ code: 500, message: '获取会话列表失败' });
  }
};

// 获取单个会话详情（含成员列表）
exports.getConversation = (req, res) => {
  try {
    const { convId } = req.params;
    const userId = req.user.id;

    const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convId);
    if (!conv) {
      return res.status(404).json({ code: 404, message: '会话不存在' });
    }

    const isParticipant = db.prepare(
      'SELECT id FROM chat_participants WHERE conversation_id = ? AND user_id = ?'
    ).get(convId, userId);
    if (!isParticipant) {
      return res.status(403).json({ code: 403, message: '您不在该会话中' });
    }

    const participants = db.prepare(`
      SELECT cp.*, u.username, u.nickname, u.avatar
      FROM chat_participants cp
      LEFT JOIN users u ON cp.user_id = u.id
      WHERE cp.conversation_id = ?
    `).all(convId);

    res.json({ code: 0, data: { ...conv, participants } });
  } catch (err) {
    console.error('获取会话详情失败:', err);
    res.status(500).json({ code: 500, message: '获取会话详情失败' });
  }
};

// 创建群聊
exports.createGroup = (req, res) => {
  try {
    const userId = req.user.id;
    const { family_id, name, description, memberIds } = req.body;

    if (!family_id || !name) {
      return res.status(400).json({ code: 400, message: '家族ID和群名称不能为空' });
    }

    const isMember = db.prepare('SELECT id FROM family_members WHERE family_id = ? AND user_id = ?').get(family_id, userId);
    const isAdmin = req.user.role_code === 'admin';
    if (!isMember && !isAdmin) {
      return res.status(403).json({ code: 403, message: '您不是该家族成员' });
    }

    const result = db.transaction(() => {
      const convResult = db.prepare(`
        INSERT INTO chat_conversations (type, family_id, name, description, created_by)
        VALUES ('group', ?, ?, ?, ?)
      `).run(family_id, name, description || '', userId);
      const convId = convResult.lastInsertRowid;

      db.prepare(`INSERT INTO chat_participants (conversation_id, user_id, role) VALUES (?, ?, 'owner')`)
        .run(convId, userId);

      if (memberIds && memberIds.length > 0) {
        const insertMember = db.prepare(
          'INSERT INTO chat_participants (conversation_id, user_id, role) VALUES (?, ?, ?)'
        );
        for (const memberId of memberIds) {
          if (Number(memberId) !== userId) {
            const valid = db.prepare('SELECT id FROM family_members WHERE family_id = ? AND user_id = ?').get(family_id, memberId);
            if (valid) {
              insertMember.run(convId, memberId, 'member');
            }
          }
        }
      }

      db.prepare(`INSERT INTO chat_messages (conversation_id, sender_id, content, msg_type) VALUES (?, ?, ?, 'system')`)
        .run(convId, userId, '群聊已创建');

      return convId;
    });
    const convId = result();

    const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convId);
    res.json({ code: 0, message: '群聊创建成功', data: conv });
  } catch (err) {
    console.error('创建群聊失败:', err);
    res.status(500).json({ code: 500, message: '创建群聊失败' });
  }
};

// 获取或创建私聊
exports.getOrCreatePrivateChat = (req, res) => {
  try {
    const userId = req.user.id;
    const { family_id, target_user_id } = req.body;

    if (!family_id || !target_user_id) {
      return res.status(400).json({ code: 400, message: '家族ID和目标用户ID不能为空' });
    }

    if (Number(target_user_id) === userId) {
      return res.status(400).json({ code: 400, message: '不能和自己聊天' });
    }

    const selfMember = db.prepare('SELECT id FROM family_members WHERE family_id = ? AND user_id = ?').get(family_id, userId);
    const targetMember = db.prepare('SELECT id FROM family_members WHERE family_id = ? AND user_id = ?').get(family_id, target_user_id);
    const isAdmin = req.user.role_code === 'admin';
    if ((!selfMember && !isAdmin) || !targetMember) {
      return res.status(403).json({ code: 403, message: '双方必须是同一家族成员' });
    }

    const existing = db.prepare(`
      SELECT c.id FROM chat_conversations c
      WHERE c.type = 'private' AND c.family_id = ?
      AND EXISTS (SELECT 1 FROM chat_participants WHERE conversation_id = c.id AND user_id = ?)
      AND EXISTS (SELECT 1 FROM chat_participants WHERE conversation_id = c.id AND user_id = ?)
      LIMIT 1
    `).get(family_id, userId, target_user_id);

    if (existing) {
      const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(existing.id);
      return res.json({ code: 0, data: conv, message: '已有私聊会话' });
    }

    const result = db.transaction(() => {
      const targetUser = db.prepare('SELECT nickname, username FROM users WHERE id = ?').get(target_user_id);
      const selfUser = db.prepare('SELECT nickname, username FROM users WHERE id = ?').get(userId);
      const name = `${selfUser.nickname || selfUser.username} & ${targetUser.nickname || targetUser.username}`;

      const convResult = db.prepare(`
        INSERT INTO chat_conversations (type, family_id, name, created_by)
        VALUES ('private', ?, ?, ?)
      `).run(family_id, name, userId);
      const convId = convResult.lastInsertRowid;

      db.prepare('INSERT INTO chat_participants (conversation_id, user_id) VALUES (?, ?)').run(convId, userId);
      db.prepare('INSERT INTO chat_participants (conversation_id, user_id) VALUES (?, ?)').run(convId, target_user_id);

      return convId;
    });
    const convId = result();

    const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convId);
    res.json({ code: 0, message: '私聊已创建', data: conv });
  } catch (err) {
    console.error('获取/创建私聊失败:', err);
    res.status(500).json({ code: 500, message: '获取/创建私聊失败' });
  }
};

// 更新群聊信息
exports.updateConversation = (req, res) => {
  try {
    const { convId } = req.params;
    const userId = req.user.id;
    const { name, description, avatar } = req.body;

    const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convId);
    if (!conv) {
      return res.status(404).json({ code: 404, message: '会话不存在' });
    }

    const participant = db.prepare('SELECT * FROM chat_participants WHERE conversation_id = ? AND user_id = ?').get(convId, userId);
    const isAdmin = req.user.role_code === 'admin';
    if (!participant || (!isAdmin && participant.role !== 'owner')) {
      return res.status(403).json({ code: 403, message: '仅群主可修改群信息' });
    }

    const updates = [];
    const params = [];
    if (name !== undefined) { updates.push('name = ?'); params.push(name); }
    if (description !== undefined) { updates.push('description = ?'); params.push(description); }
    if (avatar !== undefined) { updates.push('avatar = ?'); params.push(avatar); }
    updates.push("updated_at = CURRENT_TIMESTAMP");
    params.push(convId);

    db.prepare(`UPDATE chat_conversations SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    const updated = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convId);
    res.json({ code: 0, message: '更新成功', data: updated });
  } catch (err) {
    console.error('更新群聊失败:', err);
    res.status(500).json({ code: 500, message: '更新群聊失败' });
  }
};

// ==================== 消息管理 ====================

exports.getMessages = (req, res) => {
  try {
    const { convId } = req.params;
    const userId = req.user.id;
    const { page = 1, pageSize = 30, after } = req.query;

    const participant = db.prepare('SELECT id FROM chat_participants WHERE conversation_id = ? AND user_id = ?').get(convId, userId);
    if (!participant) {
      return res.status(403).json({ code: 403, message: '您不在该会话中' });
    }

    // 增量模式
    if (after) {
      const messages = db.prepare(`
        SELECT cm.*, u.username as sender_username, u.nickname as sender_nickname, u.avatar as sender_avatar,
          (SELECT content FROM chat_messages WHERE id = cm.reply_to) as reply_content,
          (SELECT u2.nickname FROM chat_messages rm LEFT JOIN users u2 ON rm.sender_id = u2.id WHERE rm.id = cm.reply_to) as reply_sender
        FROM chat_messages cm
        LEFT JOIN users u ON cm.sender_id = u.id
        WHERE cm.conversation_id = ? AND cm.id > ?
        ORDER BY cm.id ASC
      `).all(convId, Number(after));

      return res.json({
        code: 0,
        data: { list: messages, total: messages.length, page: 1, pageSize: messages.length }
      });
    }

    // 分页模式
    const offset = (Number(page) - 1) * Number(pageSize);
    const total = db.prepare('SELECT COUNT(*) as total FROM chat_messages WHERE conversation_id = ?').get(convId).total;

    const messages = db.prepare(`
      SELECT cm.*, u.username as sender_username, u.nickname as sender_nickname, u.avatar as sender_avatar,
        (SELECT content FROM chat_messages WHERE id = cm.reply_to) as reply_content,
        (SELECT u2.nickname FROM chat_messages rm LEFT JOIN users u2 ON rm.sender_id = u2.id WHERE rm.id = cm.reply_to) as reply_sender
      FROM chat_messages cm
      LEFT JOIN users u ON cm.sender_id = u.id
      WHERE cm.conversation_id = ?
      ORDER BY cm.id DESC
      LIMIT ? OFFSET ?
    `).all(convId, Number(pageSize), offset);

    res.json({
      code: 0,
      data: {
        list: messages.reverse(),
        total,
        page: Number(page),
        pageSize: Number(pageSize)
      }
    });
  } catch (err) {
    console.error('获取消息列表失败:', err);
    res.status(500).json({ code: 500, message: '获取消息列表失败' });
  }
};

// 发送消息（含 WebSocket 实时广播）
exports.sendMessage = (req, res) => {
  try {
    const { convId } = req.params;
    const userId = req.user.id;
    const { content, msg_type, reply_to, extra } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ code: 400, message: '消息内容不能为空' });
    }

    const participant = db.prepare('SELECT id FROM chat_participants WHERE conversation_id = ? AND user_id = ?').get(convId, userId);
    if (!participant) {
      return res.status(403).json({ code: 403, message: '您不在该会话中' });
    }

    const msgContent = content.trim();

    const result = db.prepare(`
      INSERT INTO chat_messages (conversation_id, sender_id, content, msg_type, reply_to, extra)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(convId, userId, msgContent, msg_type || 'text', reply_to || null, extra || '');

    const msgId = result.lastInsertRowid;

    db.prepare(`UPDATE chat_conversations SET last_message = ?, last_message_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(msgContent.length > 50 ? msgContent.slice(0, 50) + '...' : msgContent, convId);

    const message = db.prepare(`
      SELECT cm.*, u.username as sender_username, u.nickname as sender_nickname, u.avatar as sender_avatar
      FROM chat_messages cm
      LEFT JOIN users u ON cm.sender_id = u.id
      WHERE cm.id = ?
    `).get(msgId);

    // 🔌 WebSocket 实时广播：推送给会话内所有订阅者（排除发送者自己）
    const wsm = getWsManager();
    wsm.broadcastToConversation(convId, message, userId);

    // 🔌 同时获取该会话的所有参与者，推通知"刷新未读数"
    const participants = db.prepare('SELECT user_id FROM chat_participants WHERE conversation_id = ?').all(convId);
    for (const p of participants) {
      wsm.sendToUser(p.user_id, { type: 'unread_update' });
    }

    res.json({ code: 0, message: '发送成功', data: message });
  } catch (err) {
    console.error('发送消息失败:', err);
    res.status(500).json({ code: 500, message: '发送消息失败' });
  }
};

// ==================== 已读回执 ====================

exports.markRead = (req, res) => {
  try {
    const { convId } = req.params;
    const userId = req.user.id;

    const lastMsg = db.prepare('SELECT id FROM chat_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1').get(convId);
    if (!lastMsg) {
      return res.json({ code: 0, message: '无消息' });
    }

    const existing = db.prepare('SELECT id FROM chat_read_receipts WHERE conversation_id = ? AND user_id = ?').get(convId, userId);
    if (existing) {
      db.prepare('UPDATE chat_read_receipts SET last_read_message_id = ?, read_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(lastMsg.id, existing.id);
    } else {
      db.prepare('INSERT INTO chat_read_receipts (conversation_id, user_id, last_read_message_id) VALUES (?, ?, ?)')
        .run(convId, userId, lastMsg.id);
    }

    // 🔌 通知该用户刷新未读数（已读后角标归零）
    const wsm = getWsManager();
    wsm.sendToUser(userId, { type: 'unread_update' });

    res.json({ code: 0, message: '已标记已读' });
  } catch (err) {
    console.error('标记已读失败:', err);
    res.status(500).json({ code: 500, message: '标记已读失败' });
  }
};

exports.getUnreadCount = (req, res) => {
  try {
    const userId = req.user.id;

    const count = db.prepare(`
      SELECT COALESCE(SUM(sub.unread), 0) as total FROM (
        SELECT c.id,
          (SELECT COUNT(*) FROM chat_messages cm
           WHERE cm.conversation_id = c.id
           AND cm.sender_id != ?
           AND cm.id > COALESCE((SELECT last_read_message_id FROM chat_read_receipts WHERE conversation_id = c.id AND user_id = ?), 0)
          ) as unread
        FROM chat_conversations c
        INNER JOIN chat_participants cp ON cp.conversation_id = c.id AND cp.user_id = ?
      ) sub
    `).get(userId, userId, userId);

    res.json({ code: 0, data: { total: count.total } });
  } catch (err) {
    console.error('获取未读消息数失败:', err);
    res.status(500).json({ code: 500, message: '获取未读消息数失败' });
  }
};

// ==================== 成员管理 ====================

exports.addParticipants = (req, res) => {
  try {
    const { convId } = req.params;
    const userId = req.user.id;
    const { user_ids } = req.body;

    if (!user_ids || !user_ids.length) {
      return res.status(400).json({ code: 400, message: '请选择要添加的成员' });
    }

    const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ? AND type = ?').get(convId, 'group');
    if (!conv) {
      return res.status(404).json({ code: 404, message: '群聊不存在' });
    }

    const participant = db.prepare('SELECT * FROM chat_participants WHERE conversation_id = ? AND user_id = ?').get(convId, userId);
    const isAdmin = req.user.role_code === 'admin';
    if (!participant || (!isAdmin && participant.role !== 'owner')) {
      return res.status(403).json({ code: 403, message: '仅群主可添加成员' });
    }

    const insertStmt = db.prepare('INSERT OR IGNORE INTO chat_participants (conversation_id, user_id, role) VALUES (?, ?, ?)');
    let added = 0;
    for (const uid of user_ids) {
      const valid = db.prepare('SELECT id FROM family_members WHERE family_id = ? AND user_id = ?').get(conv.family_id, uid);
      if (valid) {
        const result = insertStmt.run(convId, uid, 'member');
        if (result.changes > 0) added++;
      }
    }

    res.json({ code: 0, message: `已添加 ${added} 名成员`, data: { added } });
  } catch (err) {
    console.error('添加成员失败:', err);
    res.status(500).json({ code: 500, message: '添加成员失败' });
  }
};

exports.removeParticipant = (req, res) => {
  try {
    const { convId, userId: targetUserId } = req.params;
    const operatorId = req.user.id;

    const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ? AND type = ?').get(convId, 'group');
    if (!conv) {
      return res.status(404).json({ code: 404, message: '群聊不存在' });
    }

    const operator = db.prepare('SELECT * FROM chat_participants WHERE conversation_id = ? AND user_id = ?').get(convId, operatorId);
    const isAdmin = req.user.role_code === 'admin';
    const isSelf = Number(targetUserId) === operatorId;

    if (!isSelf && (!operator || (!isAdmin && operator.role !== 'owner'))) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }

    if (!isSelf) {
      const target = db.prepare('SELECT * FROM chat_participants WHERE conversation_id = ? AND user_id = ?').get(convId, targetUserId);
      if (target && target.role === 'owner') {
        return res.status(403).json({ code: 403, message: '不能移除群主' });
      }
    }

    db.prepare('DELETE FROM chat_participants WHERE conversation_id = ? AND user_id = ?').run(convId, targetUserId);

    const targetUser = db.prepare('SELECT nickname, username FROM users WHERE id = ?').get(targetUserId);
    const name = targetUser ? (targetUser.nickname || targetUser.username) : '用户';
    db.prepare(`INSERT INTO chat_messages (conversation_id, sender_id, content, msg_type) VALUES (?, ?, ?, 'system')`)
      .run(convId, operatorId, `${name} ${isSelf ? '退出了群聊' : '被移出了群聊'}`);

    res.json({ code: 0, message: isSelf ? '已退出群聊' : '已移除成员' });
  } catch (err) {
    console.error('移除成员失败:', err);
    res.status(500).json({ code: 500, message: '移除成员失败' });
  }
};

exports.getFamilyMembersForChat = (req, res) => {
  try {
    const { familyId } = req.params;

    const members = db.prepare(`
      SELECT fm.user_id as id, u.nickname, u.username, u.avatar, fm.position
      FROM family_members fm
      LEFT JOIN users u ON fm.user_id = u.id
      WHERE fm.family_id = ? AND fm.user_id IS NOT NULL
      ORDER BY fm.position = 'owner' DESC, fm.joined_at ASC
    `).all(familyId);

    res.json({ code: 0, data: members });
  } catch (err) {
    console.error('获取家族成员列表失败:', err);
    res.status(500).json({ code: 500, message: '获取家族成员列表失败' });
  }
};
