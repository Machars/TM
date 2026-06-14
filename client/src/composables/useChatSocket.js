import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useUserStore } from '../stores/user'

const connectionStatus = ref('disconnected') // disconnected | connecting | connected
let ws = null
let pingTimer = null
const listeners = new Map() // type -> Set<callback>
let reconnectTimer = null
let reconnectDelay = 1000

// 待发送队列：WS 未就绪或未认证时暂存，认证成功后自动 flush
let pendingQueue = []
let authed = false

function getWsUrl() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const host = import.meta.env.PROD
    ? (import.meta.env.VITE_WS_HOST || location.host)
    : (import.meta.env.VITE_WS_HOST || 'localhost:3001')
  return `${protocol}//${host}/ws`
}

function flushPending() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return
  while (pendingQueue.length > 0) {
    ws.send(JSON.stringify(pendingQueue.shift()))
  }
}

function connect() {
  const userStore = useUserStore()
  if (!userStore.token) {
    connectionStatus.value = 'disconnected'
    return
  }

  if (ws && ws.readyState === WebSocket.OPEN) return

  connectionStatus.value = 'connecting'
  authed = false
  ws = new WebSocket(getWsUrl())

  ws.onopen = () => {
    connectionStatus.value = 'connected'
    reconnectDelay = 1000
    ws.send(JSON.stringify({ type: 'auth', token: userStore.token }))
    pingTimer = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }))
      }
    }, 25000)
  }

  ws.onmessage = (event) => {
    let data
    try { data = JSON.parse(event.data) } catch { return }

    // 认证成功：flush 待发送队列（subscribe 等）
    if (data.type === 'auth_ok') {
      authed = true
      flushPending()
    }

    const typeListeners = listeners.get(data.type)
    if (typeListeners) {
      typeListeners.forEach(cb => cb(data))
    }

    const allListeners = listeners.get('*')
    if (allListeners) {
      allListeners.forEach(cb => cb(data))
    }
  }

  ws.onclose = () => {
    connectionStatus.value = 'disconnected'
    authed = false
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null }
    ws = null
    scheduleReconnect()
  }

  ws.onerror = () => {
    // onclose 会随后触发，那里处理重连
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    reconnectDelay = Math.min(reconnectDelay * 1.5, 15000)
    connect()
  }, reconnectDelay)
}

function disconnect() {
  // 手动断开才清空待发送队列
  pendingQueue = []
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (pingTimer) {
    clearInterval(pingTimer)
    pingTimer = null
  }
  if (ws) {
    ws.onclose = null
    ws.close()
    ws = null
  }
  authed = false
  connectionStatus.value = 'disconnected'
}

// 订阅事件
function on(type, callback) {
  if (!listeners.has(type)) {
    listeners.set(type, new Set())
  }
  listeners.get(type).add(callback)
  return () => off(type, callback)
}

function off(type, callback) {
  const typeListeners = listeners.get(type)
  if (typeListeners) typeListeners.delete(callback)
}

// 发送消息（未就绪或未认证时入队，认证成功后自动 flush）
function send(data) {
  if (ws && ws.readyState === WebSocket.OPEN && authed) {
    ws.send(JSON.stringify(data))
  } else {
    // 待发送队列：subscribe / unsubscribe / 其他业务消息
    pendingQueue.push(data)
  }
}

// 订阅会话
function subscribe(convId) {
  send({ type: 'subscribe', convId })
}

// 取消订阅会话
function unsubscribe(convId) {
  send({ type: 'unsubscribe', convId })
}

// Composable 用法：在组件中调用 useChatSocket()
export function useChatSocket() {
  onMounted(() => {
    if (connectionStatus.value === 'disconnected') {
      connect()
    }
  })

  return {
    connectionStatus,
    on,
    off,
    send,
    subscribe,
    unsubscribe,
    connect,
    disconnect
  }
}

// 非组件场景下直接导出函数
export {
  connectionStatus,
  connect as connectSocket,
  disconnect as disconnectSocket,
  on as onSocketEvent,
  send as sendSocketMessage,
  subscribe as subscribeConv,
  unsubscribe as unsubscribeConv
}
