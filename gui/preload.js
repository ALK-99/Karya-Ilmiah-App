const { contextBridge, ipcRenderer } = require("electron");

// Jembatan aman: renderer (HTML/JS) TIDAK bisa akses Node.js langsung,
// cuma lewat fungsi-fungsi terbatas ini. Ini standar keamanan Electron.
contextBridge.exposeInMainWorld("api", {
  daftarPilihan: () => ipcRenderer.invoke("app:daftar-pilihan"),
  ambilKerangka: (jenis) => ipcRenderer.invoke("app:kerangka", jenis),
  ekspor: (payload) => ipcRenderer.invoke("app:ekspor", payload),
  eksporUji: (payload) => ipcRenderer.invoke("app:ekspor-uji", payload),
  onStatusUpdate: (callback) => ipcRenderer.on("app:status-update", (event, pesan) => callback(pesan)),
});
