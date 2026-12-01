const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("snapshotAbout", {
  info: () => ipcRenderer.invoke("about:info"),
  open: (which) => ipcRenderer.send("about:open", which),
  copy: (text) => ipcRenderer.send("about:copy", text),
  close: () => ipcRenderer.send("about:close"),
});
