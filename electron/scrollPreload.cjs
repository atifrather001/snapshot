const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("snapshotScroll", {
  onInit: (cb) => ipcRenderer.on("scroll:init", (_e, payload) => cb(payload)),
  cursor: () => ipcRenderer.invoke("scroll:cursor"),
  done: (payload) => ipcRenderer.send("scroll:done", payload),
  cancel: (reason) => ipcRenderer.send("scroll:cancel", reason || null),
});
