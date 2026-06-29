/**
 * Language Tour 阳光夏威夷 — Electron 壳
 * ─────────────────────────────────────────
 * 双击启动 → 自动拉起 AI server → 加载游戏界面
 *
 * 开发: npm run electron:dev   (需要先单独开 player 和 server 的 dev)
 * 生产: npm run electron:build  → 打包成 .exe
 */

const { app, BrowserWindow, dialog } = require('electron');
const path = require('path');
const { fork } = require('child_process');
const http = require('http');

// ─── 路径解析 ────────────────────────────────────────────────
const isDev = process.env.NODE_ENV !== 'production' && !app.isPackaged;

// 开发模式：从项目目录加载 server
// 打包模式：从 extraResources 加载（和 asar 平级）
const ROOT = isDev
  ? path.resolve(__dirname, '../..')
  : path.resolve(process.resourcesPath, '..');  // extraResources 在 resources/ 下

const SERVER_DIR = isDev
  ? path.join(ROOT, 'server')
  : path.join(process.resourcesPath, 'server');

const SERVER_ENTRY = path.join(SERVER_DIR, 'index.js');
const PLAYER_DIST = path.join(__dirname, '../dist/index.html');
const PLAYER_DEV_URL = 'http://localhost:5175';
const SERVER_PORT = 3000;

// ─── Server 生命周期 ──────────────────────────────────────────
let serverProcess = null;

function startServer() {
  return new Promise((resolve, reject) => {
    const fs = require('fs');

    // 先检查是否已有 server 在运行（避免端口冲突）
    const preCheck = http.get(`http://localhost:${SERVER_PORT}/api/health`, (res) => {
      if (res.statusCode === 200) {
        console.log('[electron] ✅ AI server 已在运行，复用');
        resolve(true);
      }
    });
    preCheck.on('error', () => doFork());
    preCheck.setTimeout(1500, () => { preCheck.destroy(); doFork(); });

    function doFork() {
      // 检查 .env 是否存在
      const envPath = path.join(SERVER_DIR, '.env');
      if (!fs.existsSync(envPath)) {
        console.warn('[electron] ⚠️  未找到 server/.env，AI 对话将不可用');
        console.warn('[electron]    请在 server/.env 中设置 DEEPSEEK_API_KEY=你的key');
      }

      serverProcess = fork(SERVER_ENTRY, [], {
        cwd: SERVER_DIR,         // 让 dotenv 能找到 server/.env
        env: { ...process.env }, // 继承环境变量
        stdio: 'pipe',
      });

      serverProcess.stdout?.on('data', (data) => {
        const msg = data.toString().trim();
        if (msg) console.log('[server]', msg);
      });

      serverProcess.stderr?.on('data', (data) => {
        const msg = data.toString().trim();
        if (msg) console.error('[server]', msg);
      });

      serverProcess.on('error', (err) => {
        console.error('[electron] 无法启动 AI server:', err.message);
        reject(err);
      });

      serverProcess.on('exit', (code) => {
        console.log('[electron] AI server 已退出 (code:', code, ')');
        serverProcess = null;
      });

      // 轮询等待 server 就绪
      let attempts = 0;
      const maxAttempts = 30;
      const check = () => {
        attempts++;
        http.get(`http://localhost:${SERVER_PORT}/api/health`, (res) => {
          if (res.statusCode === 200) {
            console.log('[electron] ✅ AI server 已就绪');
            resolve(true);
          } else {
            retry();
          }
        }).on('error', () => retry());
      };

      function retry() {
        if (attempts >= maxAttempts) {
          console.warn('[electron] ⚠️  AI server 启动超时，游戏将无 AI 对话');
          resolve(false);
        } else {
          setTimeout(check, 500);
        }
      }
      setTimeout(check, 800);
    }
  });
}

function stopServer() {
  if (serverProcess) {
    console.log('[electron] 正在关闭 AI server...');
    serverProcess.kill('SIGTERM');
    // 给 2 秒优雅退出，否则强杀
    setTimeout(() => {
      if (serverProcess) {
        serverProcess.kill('SIGKILL');
        serverProcess = null;
      }
    }, 2000);
  }
}

// ─── 窗口创建 ────────────────────────────────────────────────
let mainWindow = null;

async function createWindow() {
  // 先拉 server
  const serverReady = await startServer();
  if (!serverReady && !isDev) {
    // 生产模式下 server 启动失败，弹个提示但继续
    console.warn('[electron] 继续启动，但 AI 对话功能不可用');
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: '🌺 Language Tour 阳光夏威夷',
    icon: path.join(__dirname, '../public/favicon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    // 无边框+圆角（Windows 11 风格）
    ...(process.platform === 'win32' ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: '#0D0015',
        symbolColor: '#EC4899',
        height: 36,
      },
    } : {}),
  });

  // 加载页面
  if (isDev) {
    console.log('[electron] 🛠  开发模式 →', PLAYER_DEV_URL);
    mainWindow.loadURL(PLAYER_DEV_URL);
    // 可选：自动打开 DevTools
    // mainWindow.webContents.openDevTools();
  } else {
    console.log('[electron] 📦 生产模式 →', PLAYER_DIST);
    mainWindow.loadFile(PLAYER_DIST);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 阻止 title 被页面 <title> 覆盖
  mainWindow.on('page-title-updated', (e) => e.preventDefault());
}

// ─── App 生命周期 ────────────────────────────────────────────
app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  stopServer();
  app.quit();
});

app.on('before-quit', () => {
  stopServer();
});

app.on('activate', () => {
  // macOS: 点击 dock 图标重新创建窗口
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// 防止多开
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}
