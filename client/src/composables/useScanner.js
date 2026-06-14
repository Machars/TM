// ====== useScanner.js — 平台自适应条码扫描 ======
// 职责：
// 1. 检测运行环境 (Capacitor Native vs Browser Web)
// 2. Native → 调用 @capacitor-mlkit/barcode-scanning
// 3. Web → 调用 html5-qrcode（浏览器摄像头），HTTP 非安全环境降级手动输入
// 4. 统一的 startScan / stopScan / onBarcode 接口

import { ref, onBeforeUnmount } from 'vue'
import { Capacitor } from '@capacitor/core'

export function useScanner() {
  const isNative = Capacitor.isNativePlatform()
  const cameraSupported = ref(false)

  if (isNative) {
    // 原生 APP 一定支持摄像头
    cameraSupported.value = true
  } else {
    // Web 环境：检测安全上下文
    cameraSupported.value = window.isSecureContext ||
      window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
  }

  // ========== 状态 ==========
  const scanning = ref(false)
  const cameras = ref([])
  const cameraId = ref('')
  const lastCode = ref('')
  const lastTime = ref(0)

  // ========== Web 模式 ==========
  let html5QrCode = null
  let onBarcodeCallback = null

  function registerCallback(cb) {
    onBarcodeCallback = cb
  }

  async function startScan() {
    if (scanning.value) return

    if (isNative) {
      await startNativeScan()
    } else {
      await startWebScan()
    }
  }

  async function stopScan() {
    if (!scanning.value) return

    if (isNative) {
      await stopNativeScan()
    } else {
      await stopWebScan()
    }
  }

  // ---- Native: ML Kit Barcode Scanning ----
  async function startNativeScan() {
    try {
      const { BarcodeScanner } = await import('@capacitor-mlkit/barcode-scanning')

      // 检查权限
      const { camera } = await BarcodeScanner.checkPermissions()
      if (camera !== 'granted') {
        const { camera: result } = await BarcodeScanner.requestPermissions()
        if (result !== 'granted') {
          throw new Error('摄像头权限被拒绝')
        }
      }

      // 监听扫描结果
      await BarcodeScanner.addListener('barcodeScanned', (event) => {
        const code = event.barcode?.rawValue?.trim()
        if (!code) return

        // 2 秒内去重
        const now = Date.now()
        if (code === lastCode.value && now - lastTime.value < 2000) return
        lastCode.value = code
        lastTime.value = now

        // 停止扫描 → 回调 → 自动恢复
        if (onBarcodeCallback) {
          BarcodeScanner.stop().then(() => {
            onBarcodeCallback(code)
            setTimeout(() => BarcodeScanner.start(), 600)
          })
        }
      })

      await BarcodeScanner.start()
      scanning.value = true
    } catch (err) {
      console.error('[useScanner] native start error:', err)
      scanning.value = false
      throw err
    }
  }

  async function stopNativeScan() {
    try {
      const { BarcodeScanner } = await import('@capacitor-mlkit/barcode-scanning')
      await BarcodeScanner.removeAllListeners()
      await BarcodeScanner.stop()
    } catch { /* ignore */ }
    scanning.value = false
  }

  // ---- Web: html5-qrcode ----
  async function startWebScan() {
    if (!cameraSupported.value) {
      throw new Error('当前环境不支持摄像头（请使用 HTTPS 访问或使用 APP）')
    }

    try {
      const { Html5Qrcode } = await import('html5-qrcode')

      html5QrCode = new Html5Qrcode('qr-reader')

      // 枚举摄像头
      const devices = await Html5Qrcode.getCameras()
      cameras.value = devices
      if (devices.length > 0) {
        const rear = devices.find(d =>
          d.label.toLowerCase().includes('back') ||
          d.label.toLowerCase().includes('rear')
        )
        cameraId.value = rear ? rear.id : devices[devices.length - 1].id
      }

      await html5QrCode.start(
        cameraId.value || { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 },
        (decodedText) => {
          const code = decodedText.trim()
          if (!code) return
          const now = Date.now()
          if (code === lastCode.value && now - lastTime.value < 2000) return
          lastCode.value = code
          lastTime.value = now
          if (onBarcodeCallback) onBarcodeCallback(code)
        },
        () => { /* 忽略扫描失败 */ }
      )

      scanning.value = true
    } catch (err) {
      console.error('[useScanner] web start error:', err)
      scanning.value = false
      throw err
    }
  }

  async function stopWebScan() {
    if (html5QrCode && scanning.value) {
      try { await html5QrCode.stop() } catch { /* ignore */ }
    }
    scanning.value = false
  }

  // ---- 切换摄像头（仅 Web）----
  async function switchCamera(newCameraId) {
    if (isNative || !html5QrCode || !scanning.value) return
    cameraId.value = newCameraId
    try {
      await html5QrCode.stop()
      await html5QrCode.start(
        newCameraId,
        { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 },
        (decodedText) => {
          const code = decodedText.trim()
          if (!code) return
          const now = Date.now()
          if (code === lastCode.value && now - lastTime.value < 2000) return
          lastCode.value = code
          lastTime.value = now
          if (onBarcodeCallback) onBarcodeCallback(code)
        },
        () => {}
      )
    } catch (err) {
      console.error('[useScanner] switch camera error:', err)
    }
  }

  // ---- 清理 ----
  onBeforeUnmount(() => {
    stopScan()
  })

  return {
    isNative,
    cameraSupported,
    scanning,
    cameras,
    cameraId,
    startScan,
    stopScan,
    switchCamera,
    registerCallback
  }
}
