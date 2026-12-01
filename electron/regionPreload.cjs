const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("snapshotRegion", {
  onInit: (cb) => ipcRenderer.on("region:init", (_e, payload) => cb(payload)),
  done: (selection) => ipcRenderer.invoke("region:done", selection),
  cancel: () => ipcRenderer.send("region:cancel"),
});
