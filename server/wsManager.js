const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'tm_jwt_secret_key_2024';

// 存储：wsConnections[userId] = Set<WebSocket>
const wsConnections = new Map();

// 存储：convSubscriptions[convId] = Set<WebSocket>
const convSubscriptions = new Map();

let wss = null;

function init(server) {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    let userId = null;

    // 30秒认证超时
    const authTimer = setTimeout(() => {
      if (!userId) {
        ws.send(JSON.stringify({ type: 'error', message: '认证超时' }));
        ws.close();
      }
    }, 30000);

    ws.on('message', (raw) => {
      let data;
      try { data = JSON.parse(raw.toString()); } catch { return; }

      // 认证消息
      if (data.type === 'auth') {
        try {
          const decoded = jwt.verify(data.token, JWT_SECRET);
          userId = decoded.id;
          clearTimeout(authTimer);

          // 注册连接
          if (!wsConnections.has(userId)) {
            wsConnections.set(userId, new Set());
          }
          wsConnections.get(userId).add(ws);
          ws._userId = userId;

          ws.send(JSON.stringify({ type: 'auth_ok', userId }));
        } catch {
          ws.send(JSON.stringify({ type: 'error', message: 'Token 无效' }));
          ws.close();
        }
        return;
      }

      // 未认证的消息忽略
      if (!userId) return;

      // 加入/离开会话
      if (data.type === 'subscribe' && data.convId) {
        if (!convSubscriptions.has(data.convId)) {
          convSubscriptions.set(data.convId, new Set());
        }
        convSubscriptions.get(data.convId).add(ws);
        if (!ws._subs) ws._subs = new Set();
        ws._subs.add(data.convId);
      }

      if (data.type === 'unsubscribe' && data.convId) {
        const subs = convSubscriptions.get(data.convId);
        if (subs) subs.delete(ws);
        if (ws._subs) ws._subs.delete(data.convId);
      }
    });

    ws.on('close', () => {
      if (userId) {
        const conns = wsConnections.get(userId);
        if (conns) {
          conns.delete(ws);
          if (conns.size === 0) wsConnections.delete(userId);
        }
      }
      // 清理订阅
      if (ws._subs) {
        for (const convId of ws._subs) {
          const subs = convSubscriptions.get(convId);
          if (subs) subs.delete(ws);
        }
      }
    });

    ws.on('error', () => {
      // 静默处理
    });
  });

  console.log('🔌 WebSocket 服务已启动 (path: /ws)');
}

// 向会话内所有订阅者广播消息（排除发送者）
function broadcastToConversation(convId, message, excludeUserId = null) {
  const subs = convSubscriptions.get(convId);
  if (!subs || subs.size === 0) return;

  const payload = JSON.stringify({
    type: 'new_message',
    convId: Number(convId),
    message
  });

  for (const ws of subs) {
    if (ws.readyState === 1 && ws._userId !== excludeUserId) {
      ws.send(payload);
    }
  }
}

// 向指定用户的所有连接发送事件（用于未读数更新等）
function sendToUser(userId, data) {
  const conns = wsConnections.get(userId);
  if (!conns || conns.size === 0) return;

  const payload = JSON.stringify(data);
  for (const ws of conns) {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  }
}

// 向会话的所有参与者推送事件（包括已读/未读变化）
function broadcastToParticipants(convId, data) {
  const subs = convSubscriptions.get(convId);
  if (!subs || subs.size === 0) return;

  const payload = JSON.stringify(data);
  for (const ws of subs) {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  }
}

// 获取用户是否在线（有活跃WS连接）
function isUserOnline(userId) {
  const conns = wsConnections.get(userId);
  return conns && conns.size > 0;
}

module.exports = {
  init,
  broadcastToConversation,
  sendToUser,
  broadcastToParticipants,
  isUserOnline
};
