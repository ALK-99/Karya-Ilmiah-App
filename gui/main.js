const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { autoUpdater } = require("electron-updater");

// Lokasi folder "engine" beda antara mode development dan aplikasi yang
// sudah di-build jadi .exe:
// - Development: engine ada di sebelah folder gui (../engine)
// - Setelah dibungkus (packaged): engine disalin ke dalam folder resources
//   aplikasi (lewat extraResources di electron-builder.yml / package.json)
// Salah pilih lokasi ini = aplikasi jadi crash begitu dibuka di Windows,
// jadi ini ditangani eksplisit, bukan ditebak.
function lokasiEngine(subPath) {
  const dasar = app.isPackaged
    ? path.join(process.resourcesPath, "engine")
    : path.join(__dirname, "..", "engine");
  return path.join(dasar, subPath);
}

const { muatTemplate, daftarTemplate } = require(lokasiEngine("src/core/templateLoader"));
const { buatKerangka, JENIS_VALID } = require(lokasiEngine("src/core/structureBuilder"));
const { renderDocx } = require(lokasiEngine("src/core/docxRenderer"));
const { renderPdf } = require(lokasiEngine("src/core/pdfRenderer"));
const { renderPptx } = require(lokasiEngine("src/core/pptxRenderer"));
// ollamaClient ada di folder gui sendiri (bukan di engine) karena ini murni
// urusan aplikasi desktop ngobrol ke server lokal - bukan logika
// pembuatan dokumen seperti modul-modul engine di atas. tanyaOllama()
// (kirim prompt, dapat jawaban) belum dipakai di Tahap 4a ini - menyusul
// di Tahap 4b dst begitu ada fitur yang benar-benar memakainya.
const { cekStatusOllama } = require(path.join(__dirname, "ollamaClient"));

// Tahap 2: template Arab (stai-ali-ar) sudah diaktifkan - RTL, font Amiri,
// dan urutan kata sudah diverifikasi lewat tangkapan layar nyata (docx,
// pdf, pptx). Bahasa Inggris (Tahap 3) belum dikerjakan sama sekali.
const TEMPLATE_AKTIF_TAHAP_INI = ["stai-ali-id", "umum-apa-id", "stai-ali-ar"];
const BAHASA_AKTIF = ["id", "ar"]; // "en" menyusul di Tahap 3

let mainWindow;

function buatWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
  // Uncomment baris di bawah kalau mau buka DevTools saat debugging:
  // mainWindow.webContents.openDevTools();
}

app.whenReady().then(() => {
  buatWindow();
  aturAutoUpdate();
});

// ---------- Auto-update lewat GitHub Releases ----------
// PENTING: ini cuma berlaku untuk versi INSTALLER (ToolsKaryaIlmiah-Setup-x.y.z.exe),
// bukan versi Portable. Versi Portable tetap harus di-download manual tiap rilis
// baru, karena aplikasi portable tidak "terpasang" di lokasi tetap yang bisa
// ditimpa otomatis. Ini keterbatasan electron-updater sendiri, bukan pilihan kami.
function kirimStatusUpdateKeWindow(pesan) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("app:status-update", pesan);
  }
}

function aturAutoUpdate() {
  if (!app.isPackaged) return; // jangan cek update waktu development

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    kirimStatusUpdateKeWindow("Memeriksa pembaruan...");
  });
  autoUpdater.on("update-available", (info) => {
    kirimStatusUpdateKeWindow(`Versi baru ${info.version} ditemukan, mengunduh di latar belakang...`);
  });
  autoUpdater.on("update-not-available", () => {
    kirimStatusUpdateKeWindow("Aplikasi sudah versi terbaru.");
  });
  autoUpdater.on("error", (err) => {
    // Gagal cek update (misal tidak ada internet) TIDAK BOLEH mengganggu
    // pemakaian aplikasi - cukup dicatat, jangan sampai bikin aplikasi error.
    kirimStatusUpdateKeWindow("Tidak bisa memeriksa pembaruan (cek koneksi internet).");
    console.error("Auto-update error:", err == null ? "unknown" : (err.stack || err).toString());
  });
  autoUpdater.on("update-downloaded", (info) => {
    kirimStatusUpdateKeWindow(`Versi ${info.version} sudah diunduh - akan terpasang otomatis saat aplikasi ditutup.`);
    dialog
      .showMessageBox(mainWindow, {
        type: "info",
        title: "Pembaruan siap dipasang",
        message: `Tools Karya Ilmiah versi ${info.version} sudah diunduh.`,
        detail: "Pasang sekarang (aplikasi akan restart) atau nanti saat aplikasi ditutup sendiri?",
        buttons: ["Pasang Sekarang", "Nanti"],
        defaultId: 0,
        cancelId: 1,
      })
      .then((hasil) => {
        if (hasil.response === 0) autoUpdater.quitAndInstall();
      });
  });

  autoUpdater.checkForUpdates().catch((err) => {
    console.error("Gagal memulai pengecekan update:", err.message);
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) buatWindow();
});

// ---------- IPC: data awal untuk mengisi dropdown ----------
ipcMain.handle("app:daftar-pilihan", () => {
  const semuaTemplate = daftarTemplate().filter((id) => TEMPLATE_AKTIF_TAHAP_INI.includes(id));
  const template = semuaTemplate.map((id) => {
    const t = muatTemplate(id);
    return { id: t.id, nama: t.nama, status: t.status, jenisDidukung: t.jenisDidukung, bahasa: t.bahasa };
  });
  return { template, jenis: JENIS_VALID, bahasa: BAHASA_AKTIF };
});

// ---------- IPC: ambil kerangka BAB kosong untuk jenis+bahasa tertentu ----------
ipcMain.handle("app:kerangka", (event, { jenis, bahasa }) => {
  try {
    return { ok: true, bab: buatKerangka(jenis, bahasa || "id") };
  } catch (err) {
    return { ok: false, pesan: err.message };
  }
});

// ---------- IPC: pilih file gambar (BAB) ----------
// Dialog file bawaan sistem operasi, dibatasi ke jpg/png saja (lihat
// gambarHelper.js - cuma dua format ini yang didukung konsisten di
// docx/pdf/pptx). Mengembalikan path absolut di komputer user - path ini
// disimpan apa adanya di dataKarya, lalu dibaca ulang dari disk saat ekspor
// (lihat gambarHelper.js: muatGambar()).
ipcMain.handle("app:pilih-gambar", async () => {
  const hasil = await dialog.showOpenDialog(mainWindow, {
    title: "Pilih Gambar",
    properties: ["openFile"],
    filters: [{ name: "Gambar (JPG/PNG)", extensions: ["jpg", "jpeg", "png"] }],
  });
  if (hasil.canceled || hasil.filePaths.length === 0) return { ok: false, batal: true };
  return { ok: true, path: hasil.filePaths[0] };
});

// ---------- IPC: ekspor dokumen ----------
ipcMain.handle("app:ekspor", async (event, payload) => {
  const { format, dataKarya, templateId } = payload;

  try {
    if (!TEMPLATE_AKTIF_TAHAP_INI.includes(templateId)) {
      throw new Error(`Template "${templateId}" belum aktif di tahap ini.`);
    }
    const template = muatTemplate(templateId);

    const ekstensi = { word: "docx", pdf: "pdf", powerpoint: "pptx" }[format];
    if (!ekstensi) throw new Error(`Format "${format}" tidak dikenal.`);

    const namaDefault = `${(dataKarya.judul || "karya-ilmiah").replace(/[^a-z0-9]+/gi, "_")}.${ekstensi}`;

    const hasil = await dialog.showSaveDialog(mainWindow, {
      title: "Simpan Karya Ilmiah",
      defaultPath: namaDefault,
      filters: [{ name: ekstensi.toUpperCase(), extensions: [ekstensi] }],
    });

    if (hasil.canceled || !hasil.filePath) {
      return { ok: false, batal: true };
    }

    if (format === "word") await renderDocx(dataKarya, template, hasil.filePath);
    else if (format === "pdf") await renderPdf(dataKarya, template, hasil.filePath);
    else if (format === "powerpoint") await renderPptx(dataKarya, template, hasil.filePath);

    return { ok: true, path: hasil.filePath };
  } catch (err) {
    return { ok: false, pesan: err.message };
  }
});

// ---------- Autosave draft ----------
// Supaya tulisan tidak hilang kalau aplikasi ditutup paksa / crash / mati
// listrik di tengah proses (salah satu syarat kualitas wajib proyek ini).
// Disimpan di folder data aplikasi (bukan di folder install, yang bisa
// read-only dan beda tiap re-install), satu file per pengguna komputer.
function lokasiDraft() {
  return path.join(app.getPath("userData"), "draft-terakhir.json");
}

ipcMain.handle("app:draft-simpan", (event, dataDraft) => {
  try {
    const isi = { ...dataDraft, disimpanPada: new Date().toISOString() };
    fs.writeFileSync(lokasiDraft(), JSON.stringify(isi, null, 2), "utf-8");
    return { ok: true };
  } catch (err) {
    // Gagal autosave TIDAK BOLEH mengganggu pemakaian aplikasi - cukup
    // dicatat di console, jangan sampai bikin aplikasi error ke user.
    console.error("Gagal autosave draft:", err.message);
    return { ok: false, pesan: err.message };
  }
});

ipcMain.handle("app:draft-ambil", () => {
  try {
    const p = lokasiDraft();
    if (!fs.existsSync(p)) return { ada: false };
    const data = JSON.parse(fs.readFileSync(p, "utf-8"));
    return { ada: true, data };
  } catch (err) {
    console.error("Gagal membaca draft tersimpan:", err.message);
    return { ada: false };
  }
});

ipcMain.handle("app:draft-hapus", () => {
  try {
    const p = lokasiDraft();
    if (fs.existsSync(p)) fs.unlinkSync(p);
    return { ok: true };
  } catch (err) {
    return { ok: false, pesan: err.message };
  }
});

// ---------- Tahap 4a: Integrasi Ollama (AI lokal gratis) ----------
// Pengaturan AI (model yang dipilih user) disimpan terpisah dari draft
// naskah - ini "pengaturan aplikasi", bukan "isi dokumen yang sedang
// dikerjakan", jadi tetap tersimpan walau user mulai dokumen baru.
function lokasiPengaturanAi() {
  return path.join(app.getPath("userData"), "pengaturan-ai.json");
}

ipcMain.handle("app:ollama-status", async () => {
  // cekStatusOllama() sendiri sudah menangani semua jenis kegagalan
  // (Ollama belum terpasang, belum jalan, timeout) tanpa melempar error -
  // jadi di sini tidak perlu try/catch tambahan.
  return cekStatusOllama();
});

ipcMain.handle("app:ai-pengaturan-ambil", () => {
  try {
    const p = lokasiPengaturanAi();
    if (!fs.existsSync(p)) return { model: "" };
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch (err) {
    console.error("Gagal membaca pengaturan AI:", err.message);
    return { model: "" };
  }
});

ipcMain.handle("app:ai-pengaturan-simpan", (event, pengaturan) => {
  try {
    fs.writeFileSync(lokasiPengaturanAi(), JSON.stringify(pengaturan, null, 2), "utf-8");
    return { ok: true };
  } catch (err) {
    console.error("Gagal menyimpan pengaturan AI:", err.message);
    return { ok: false, pesan: err.message };
  }
});

// ---------- IPC khusus UJI OTOMATIS (dipakai test-gui.js, bukan oleh user) ----------
// Menulis file langsung ke path tetap tanpa dialog, supaya bisa diuji tanpa klik manual.
ipcMain.handle("app:ekspor-uji", async (event, payload) => {
  const { format, dataKarya, templateId, outputPath } = payload;
  try {
    const template = muatTemplate(templateId);
    if (format === "word") await renderDocx(dataKarya, template, outputPath);
    else if (format === "pdf") await renderPdf(dataKarya, template, outputPath);
    else if (format === "powerpoint") await renderPptx(dataKarya, template, outputPath);
    else throw new Error(`Format "${format}" tidak dikenal.`);
    return { ok: true, path: outputPath };
  } catch (err) {
    return { ok: false, pesan: err.message };
  }
});
