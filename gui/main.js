const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");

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

// Tahap 1 = bahasa Indonesia saja. Template Arab (stai-ali-ar) sudah ada
// di mesin tapi sengaja DISEMBUNYIKAN dari GUI sampai Tahap 2 selesai
// (RTL, font Arab, dsb belum diuji di lapisan tampilan).
const TEMPLATE_AKTIF_TAHAP_INI = ["stai-ali-id", "umum-apa-id"];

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

app.whenReady().then(buatWindow);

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
    return { id: t.id, nama: t.nama, status: t.status, jenisDidukung: t.jenisDidukung };
  });
  return { template, jenis: JENIS_VALID };
});

// ---------- IPC: ambil kerangka BAB kosong untuk jenis tertentu ----------
ipcMain.handle("app:kerangka", (event, jenis) => {
  try {
    return { ok: true, bab: buatKerangka(jenis) };
  } catch (err) {
    return { ok: false, pesan: err.message };
  }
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
