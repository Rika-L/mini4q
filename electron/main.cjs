"use strict";

const path = require("node:path");
const { app, BrowserWindow, Menu } = require("electron");
const { createStore } = require("./store.cjs");
const { SCHEME, HOST, registerSchemes, installProtocol } = require("./protocol.cjs");

// 必须在 app.ready 之前注册，否则协议不会被当作安全、标准的源
registerSchemes();

const store = createStore(path.join(app.getPath("userData"), "window-state.json"));
const outDir = app.isPackaged
  ? path.join(process.resourcesPath, "out")
  : path.join(__dirname, "..", "out");
const startUrl = `${SCHEME}://${HOST}/`;

let mainWindow = null;

function buildMenu() {
  const template = [
    {
      label: "文件",
      submenu: [{ label: "退出", role: "quit" }],
    },
    {
      label: "视图",
      submenu: [
        { label: "重新加载", role: "reload" },
        { label: "强制重新加载", role: "forceReload" },
        { type: "separator" },
        { label: "实际大小", role: "resetZoom" },
        { label: "放大", role: "zoomIn" },
        { label: "缩小", role: "zoomOut" },
        { type: "separator" },
        { label: "开发者工具", role: "toggleDevTools", visible: !app.isPackaged },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const bounds = store.get("bounds", { width: 1440, height: 900 });

  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 960,
    minHeight: 640,
    title: "迷你四驱赛道编辑器",
    backgroundColor: "#101b2b",
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // 只允许应用内导航，避免渲染层被跳转到外部页面
  const isAppUrl = (url) => url.startsWith(`${SCHEME}://${HOST}/`);
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => ({ action: isAppUrl(url) ? "allow" : "deny" }));

  mainWindow.on("close", () => {
    if (!mainWindow) return;
    store.set("bounds", mainWindow.getBounds());
    store.save();
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.loadURL(startUrl);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    installProtocol(outDir);
    buildMenu();
    createWindow();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}
