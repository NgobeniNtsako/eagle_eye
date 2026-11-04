const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("eagleEyeDesk", { isDesktop: true, platform: process.platform });
