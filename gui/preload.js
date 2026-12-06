const { contextBridge, ipcRenderer } = require("electron");

// Jembatan aman: renderer (HTML/JS) TIDAK bisa akses Node.js langsung,
// cuma lewat fungsi-fungsi terbatas ini. Ini standar keamanan Electron.
contextBridge.exposeInMainWorld("api", {
  daftarPilihan: () => ipcRenderer.invoke("app:daftar-pilihan"),
  ambilKerangka: (jenis, bahasa) => ipcRenderer.invoke("app:kerangka", { jenis, bahasa }),
  ekspor: (payload) => ipcRenderer.invoke("app:ekspor", payload),
  pilihGambar: () => ipcRenderer.invoke("app:pilih-gambar"),
  eksporUji: (payload) => ipcRenderer.invoke("app:ekspor-uji", payload),
  onStatusUpdate: (callback) => ipcRenderer.on("app:status-update", (event, pesan) => callback(pesan)),
  draftSimpan: (data) => ipcRenderer.invoke("app:draft-simpan", data),
  draftAmbil: () => ipcRenderer.invoke("app:draft-ambil"),
  draftHapus: () => ipcRenderer.invoke("app:draft-hapus"),
  // Tahap 4a: Integrasi Ollama
  ollamaStatus: () => ipcRenderer.invoke("app:ollama-status"),
  aiPengaturanAmbil: () => ipcRenderer.invoke("app:ai-pengaturan-ambil"),
  aiPengaturanSimpan: (data) => ipcRenderer.invoke("app:ai-pengaturan-simpan", data),
});
