const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const http = require('http');

const app = express();
const PORT = process.env.PORT || 3001;

// 创建 HTTP Server（WebSocket 需要挂载在 HTTP Server 上）
const server = http.createServer(app);

// 初始化 WebSocket
const wsManager = require('./wsManager');
wsManager.init(server);

// 读取模块配置
const modulesConfig = JSON.parse(fs.readFileSync(
  path.join(__dirname, '../modules.config.json'), 'utf-8'
));
function moduleEnabled(name) {
  return modulesConfig[name] && modulesConfig[name].enabled;
}

// 中间件
app.use(cors());
app.use(express.json());

// 初始化数据库（建表）
require('./db');

// 静态文件（前端构建产物）
app.use(express.static(path.join(__dirname, '../client/dist')));

// API 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/roles', require('./routes/roles'));
app.use('/api/permissions', require('./routes/permissions'));
app.use('/api/families', require('./routes/families'));
if (moduleEnabled('warehouse')) {
  app.use('/api/warehouse', require('./routes/warehouse'));
}
if (moduleEnabled('purchase')) {
  app.use('/api/purchase', require('./routes/purchase'));
}
if (moduleEnabled('warehouse')) {
  app.use('/api/sales', require('./routes/sales'));
}
if (moduleEnabled('shop')) {
  app.use('/api/shop', require('./routes/shop'));
}
if (moduleEnabled('match')) {
  app.use('/api/match', require('./routes/match'));
}
app.use('/api/chat', require('./routes/chat'));

// 健康检查
app.get('/api/health', (_req, res) => {
  res.json({ code: 0, message: 'TM server is running' });
});

// 相亲媒体上传目录（静态服务）
fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// SPA fallback：非 API 请求返回 index.html
app.get(/^\/(?!api\/).*/, (_req, res) => {
  res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

// 全局错误处理
app.use((err, _req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ code: 500, message: '服务器内部错误' });
});

// 挂载 wsManager 到 app 上，方便 controller 访问
app.set('wsManager', wsManager);

server.listen(PORT, () => {
  console.log(`🚀 TM 权限模块后端已启动: http://localhost:${PORT}`);
});
