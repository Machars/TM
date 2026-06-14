# TM 移动端 APP 打包 + 原生扫码方案

## 现状分析

### 为什么浏览器摄像头不能用？

`BarcodeScanner.vue` 使用 `html5-qrcode` 库，底层调用浏览器 `getUserMedia()` API。

`getUserMedia()` 的硬性约束：

| 访问方式 | 安全上下文 | 摄像头 |
|----------|-----------|--------|
| `http://localhost:5173` | ✅ (localhost 特殊豁免) | ✅ 可用 |
| `http://192.168.x.x:5173` | ❌ HTTP = 非安全 | ❌ 被拦截 |
| `https://域名` | ✅ HTTPS = 安全 | ✅ 可用 |
| `file:///android_asset/...` | ✅ 原生 WebView 豁免 | ✅ 可用 |

**用户场景**：手机浏览器通过局域网 IP 访问开发服务器 → HTTP 协议 → `getUserMedia()` 被浏览器拦截。即便部署到 HTTPS 服务器，PWA 扫码体验也不如原生流畅。

### 当前项目已具备的基础

- Vue 3 + Vite（`client/`）
- PWA 已配置（`vite-plugin-pwa`）
- Express 后端（`server/`）
- 已有二维码/条码扫描组件（`BarcodeScanner.vue` + `html5-qrcode`）
- 已有手动输入条码降级方案
- `modules.config.json` 模块配置系统

## 技术选型：Capacitor

选用 **Capacitor 7**（Vite 原生支持），而非 Cordova 或 React Native：
- 现有 Vue 3 代码零修改即可兼容
- 通过插件访问原生摄像头 API，无安全上下文限制
- 一个代码库同时产出 Web + Android APK + iOS IPA
- Vite 构建输出直接作为 Capacitor 的 web 资源

### 扫码插件选型

| 插件 | 扫描类型 | 支持 | 原因 |
|------|---------|------|------|
| **@capacitor-mlkit/barcode-scanning** | 条码/QR | ✅ **首选** | Google 官方 ML Kit，识别快（即使模糊），支持 13 种条码格式 |
| @capacitor/barcode-scanner | QR 为主 | ❌ 不推荐 | 功能弱，主要扫二维码 |
| html5-qrcode | QR/条码 | ⬇️ 降级 | Web 端保留，作为非 APP 环境的 fallback |

## 架构概览

```
┌─────────────────────────────────────────────────────┐
│                    Web (浏览器 PWA)                    │
│   html5-qrcode ←─────────────────────────────────────│
│   (localhost / HTTPS 时可用)                          │
├─────────────────────────────────────────────────────┤
│                 Android APK (Capacitor)               │
│   @capacitor-mlkit/barcode-scanning ←───────────────│
│   (原生 CameraX + ML Kit, 无限制)                     │
├─────────────────────────────────────────────────────┤
│                  iOS IPA (Capacitor)                   │
│   @capacitor-mlkit/barcode-scanning ←───────────────│
│   (原生 AVFoundation + ML Kit)                        │
└─────────────────────────────────────────────────────┘
```

### 扫码流程

```mermaid
flowchart TD
    A[用户点击扫码入库/出库] --> B{检测运行环境}
    B -->|Capacitor 原生 APP| C[@capacitor-mlkit/barcode-scanning]
    B -->|浏览器 Web| D{检查安全上下文}
    D -->|HTTPS / localhost| E[html5-qrcode 摄像头扫码]
    D -->|HTTP 局域网| F[降级: 手动输入条码]
    C --> G[原生 CameraView 打开]
    G --> H[ML Kit 实时识别条码]
    H --> I[返回条码数据]
    I --> J[processBarcode 业务逻辑]
    E --> J
    F --> J
    J --> K[handleScanIn / handleScanOut]
```

### 目录结构变化

```
client/
├── src/
│   ├── composables/
│   │   ├── useChatSocket.js       ← 已有
│   │   └── useScanner.js          ← 新增: 平台自适应扫码
│   ├── components/
│   │   └── BarcodeScanner.vue     ← 重构: 使用 useScanner
│   ├── main.js                    ← 微调: PWA 注册
│   └── ...
├── capacitor.config.ts            ← 新增: Capacitor 配置
├── package.json                   ← 新增依赖
├── vite.config.js                 ← 调整: build.outDir + base
│
android/                           ← 新增: Capacitor 自动生成
├── app/
│   ├── src/main/
│   │   ├── AndroidManifest.xml    ← 修改: 摄像头权限
│   └── ...
│
ios/                               ← 新增: Capacitor 自动生成
└── App/
    └── App/
        └── Info.plist             ← 修改: 摄像头权限描述
```

## 实施步骤

### 阶段 A — Capacitor 基础搭建

#### A1. 安装客户端依赖

在 `client/` 目录：

```bash
npm install @capacitor/core @capacitor/cli
npm install @capacitor/android @capacitor/ios
npm install @capacitor-mlkit/barcode-scanning
```

- `@capacitor/core`: Capacitor 运行库
- `@capacitor/cli`: CLI 工具（init, sync, open 等）
- `@capacitor/android`: Android 平台支持
- `@capacitor/ios`: iOS 平台支持
- `@capacitor-mlkit/barcode-scanning`: Google ML Kit 条码扫描插件

#### A2. 创建 capacitor.config.ts

```ts
// client/capacitor.config.ts
import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tm.family',        // Android: 包名 / iOS: Bundle ID
  appName: 'TM家族',
  webDir: 'dist',                // Vite build 输出目录
  server: {
    // 开发时允许从局域网访问后端 API
    // 生产打包时此配置不影响（APP 内通过 HTTP 请求后端）
    cleartext: true,             // 允许 HTTP（开发需要）
    androidScheme: 'https'
  },
  plugins: {
    // ML Kit Barcode Scanning 配置
    BarcodeScanner: {
      // 可选：Google Play Services 版本
    }
  }
};

export default config;
```

#### A3. Vite 构建适配

`client/vite.config.js` 调整：

```js
build: {
  outDir: 'dist',       // Capacitor webDir 指向这里
  assetsDir: 'assets'
}
```

**关键**：当前的 `outDir` 已经是 `dist`，与 `capacitor.config.ts` 的 `webDir` 一致，无需改动。但需注意 Vite dev server proxy 在生产构建后失效 —— 见阶段 C。

#### A4. 初始化 Capacitor 平台

```bash
npx cap init TM家族 com.tm.family --web-dir=dist
npx cap add android
# npx cap add ios  (需要 macOS + Xcode)
```

### 阶段 B — 原生扫码集成

#### B1. 创建 useScanner.js 组合式函数

```js
// client/src/composables/useScanner.js
// 职责：
// 1. 检测运行环境 (Capacitor Native vs Browser)
// 2. CAP → 调用 @capacitor-mlkit/barcode-scanning
// 3. Browser → 回调原有 html5-qrcode，或降级手动输入
// 4. 统一的扫描结果回调 onBarcode(callback)

import { ref, onBeforeUnmount } from 'vue'
import { Capacitor } from '@capacitor/core'

export function useScanner() {
  const isNative = Capacitor.isNativePlatform()
  const scanning = ref(false)
  // ...
  return { isNative, scanning, startScan, stopScan, onBarcode }
}
```

#### B2. 重构 BarcodeScanner.vue

将现有的 `html5-qrcode` 相关逻辑抽离到 `useScanner.js`，组件本身只负责 UI：

- 按钮根据 `isNative` 显示不同文案（"扫码入库" vs "打开摄像头入库"）
- Native 模式下不显示摄像头选择下拉框（原生用后置摄像头）
- 扫描成功回调统一走现有 `processBarcode` 逻辑
- Web 降级模式（HTTP 局域网）自动提示"当前环境不支持摄像头，请使用手动输入"

#### B3. Android 权限声明

`android/app/src/main/AndroidManifest.xml` 添加：

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-feature android:name="android.hardware.camera" android:required="false" />
```

#### B4. iOS 权限声明

`ios/App/App/Info.plist` 添加：

```xml
<key>NSCameraUsageDescription</key>
<string>需要访问摄像头以扫描物品条码，用于出入库操作</string>
```

### 阶段 C — API 通信适配

这是最关键的一步：Capacitor APP 中 Vite dev proxy 失效，所有 `/api/*` 请求必须指向后端真实地址。

#### C1. axios baseURL 平台适配

当前 `client/src/api/request.js`：

```js
const request = axios.create({
  baseURL: '/api',    // 依赖 Vite proxy
  timeout: 15000
})
```

改造为：

```js
import { Capacitor } from '@capacitor/core'

// 平台自适应 API 地址
const API_BASE = Capacitor.isNativePlatform()
  ? 'http://192.168.1.100:3001/api'  // 此值构建时替换或通过配置文件
  : '/api'                             // Web 开发/部署 走 proxy 或同源

const request = axios.create({
  baseURL: API_BASE,
  timeout: 15000
})
```

**更好的方案**：在 `capacitor.config.ts` 的 `server.url` 配置开发服务器地址，APP 内所有请求都走这个 URL。这样不需要修改 `request.js`。

#### C2. 后端 CORS 适配

当前 `server/index.js` 已有 `app.use(cors())`，允许所有来源。Capacitor APP 发起的跨域请求会被接受。无需额外改动。

### 阶段 D — 构建与打包

#### D1. 构建流程

```bash
# 1. 构建前端
cd client
npm run build

# 2. 同步到 Capacitor 平台
npx cap sync

# 3. 打开 Android Studio 构建 APK
npx cap open android
```

#### D2. Android APK 构建

在 Android Studio 中：Build → Build Bundle(s) / APK(s) → Build APK(s)

产物在 `client/android/app/build/outputs/apk/debug/app-debug.apk`

### 服务端 URL 配置方案

为支持灵活的后端地址，在 `client/public/` 下放置 `config.json`（不被打包 hash），APP 启动时加载：

```json
{
  "apiBaseUrl": "http://192.168.1.100:3001/api"
}
```

`request.js` 启动时读取此文件获取 API 地址。

## 注意事项

1. **Google Play Services**：Android 设备需要安装 Google Play Services（国内部分手机可能没有）。ML Kit 有独立于 Play Services 的 bundled 模式，插件默认支持。
2. **iOS 限制**：需要 Xcode 15+ + macOS。现阶段优先做 Android APK，iOS 准备好配置即可。
3. **PWA 仍然可用**：Capacitor 不替代 PWA，两者共存。手机上也能继续用浏览器访问 PWA（HTTPS 场景下摄像头可用）。
4. **现有代码改动最小化**：仅改动 `BarcodeScanner.vue` 和 `request.js`，新增 `useScanner.js`，其余文件不动。
5. **条码格式支持**：ML Kit 支持 QR_CODE, CODE_128, CODE_39, EAN_8, EAN_13, UPC_A, UPC_E, CODABAR, ITF, DATA_MATRIX, AZTEC 等。
