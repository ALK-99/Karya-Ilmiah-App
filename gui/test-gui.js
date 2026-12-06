// Uji otomatis GUI Electron memakai Playwright.
// Dijalankan di layar virtual (xvfb) karena lingkungan server tidak punya monitor.
const { _electron: electron } = require("playwright");
const path = require("path");
const os = require("os");
const fs = require("fs");

async function tunggu(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  // --user-data-dir terpisah & kosong per run: supaya draft autosave dari
  // satu uji tidak nyangkut ke uji berikutnya, dan tidak numpuk di profil
  // Electron sungguhan punya developer.
  const userDataSementara = fs.mkdtempSync(path.join(os.tmpdir(), "ki-test-userdata-"));
  const app = await electron.launch({
    args: ["--no-sandbox", "--disable-gpu", `--user-data-dir=${userDataSementara}`, path.join(__dirname, "main.js")],
    timeout: 30000,
  });
  app.on("console", (msg) => console.log("[main-process]", msg.text()));
  console.log("Menunggu window pertama...");
  const win = await app.firstWindow({ timeout: 20000 });
  win.on("console", (msg) => console.log("[renderer]", msg.text()));
  console.log("Window pertama didapat.");
  await win.waitForLoadState("domcontentloaded");
  await tunggu(800); // kasih waktu IPC pertama (daftarPilihan) selesai

  console.log("=== Uji 1: Window terbuka ===");
  const title = await win.title();
  console.log("Judul window:", title);

  console.log("\n=== Uji 2: Dropdown jenis & template terisi ===");
  const opsiJenis = await win.$$eval("#sel-jenis option", (opts) => opts.map((o) => o.value));
  console.log("Pilihan jenis:", opsiJenis);
  if (opsiJenis.length !== 5) throw new Error(`Harusnya 5 jenis, dapat ${opsiJenis.length}`);

  const opsiTemplateAwal = await win.$$eval("#sel-template option", (opts) => opts.map((o) => o.value));
  console.log("Pilihan template (default jenis pertama):", opsiTemplateAwal);

  console.log("\n=== Uji 3: Kartu BAB otomatis muncul sesuai jenis ===");
  await win.selectOption("#sel-jenis", "skripsi");
  await tunggu(400);
  const jumlahKartu = await win.$$eval(".kartu-bab", (els) => els.length);
  console.log("Jumlah kartu BAB untuk skripsi:", jumlahKartu);
  if (jumlahKartu !== 5) throw new Error(`Skripsi harusnya 5 BAB, dapat ${jumlahKartu}`);

  console.log("\n=== Uji 4: Validasi - tombol ekspor nonaktif sebelum template dipilih valid ===");
  const disabledSebelum = await win.$eval("#btn-word", (el) => el.disabled);
  console.log("btn-word disabled saat ini:", disabledSebelum);

  console.log("\n=== Uji 4b: Tahun otomatis terisi tahun berjalan ===");
  const tahunDefault = await win.$eval("#inp-tahun", (el) => el.value);
  const tahunSekarang = String(new Date().getFullYear());
  console.log("Nilai default #inp-tahun:", tahunDefault);
  if (tahunDefault !== tahunSekarang) {
    throw new Error(`Tahun default harusnya "${tahunSekarang}", dapat "${tahunDefault}"`);
  }

  console.log("\n=== Uji 5: Isi form & screenshot tampilan ===");
  await win.fill("#inp-judul", "Efektivitas Metode Pembelajaran Bahasa Arab di Pesantren");
  await win.fill("#inp-nim", "2022112233");
  const textareaPertama = await win.$(".kartu-bab textarea");
  await textareaPertama.fill(
    "Ini paragraf pertama uji coba GUI untuk memastikan tulisan tersimpan dengan benar ke kerangka BAB.\n\nIni paragraf kedua untuk menguji pemisahan paragraf oleh baris kosong."
  );
  await tunggu(200);

  await win.screenshot({ path: path.join(__dirname, "test-output-screenshot-1-terisi.png"), fullPage: true });
  console.log("Screenshot 1 disimpan.");

  console.log("\n=== Uji 5b: Tabel di BAB ini - tambah, isi, tambah baris/kolom, hapus kolom ===");
  const kartuPertama = await win.$(".kartu-bab");
  // "+ Tambah Tabel" & "+ Tambah Gambar" sama-sama pakai class
  // "btn-tambah-gambar" (lihat buatBagianTabel() di renderer.js) - bedakan
  // lewat teksnya.
  const tombolTambahTabel = await kartuPertama.$$eval(
    "button",
    (btns) => btns.findIndex((b) => b.textContent.trim() === "+ Tambah Tabel")
  );
  if (tombolTambahTabel === -1) throw new Error('Tombol "+ Tambah Tabel" tidak ditemukan di kartu BAB pertama');
  const semuaTombolKartu1 = await kartuPertama.$$("button");
  await semuaTombolKartu1[tombolTambahTabel].click();
  await tunggu(200);

  let itemTabel = await win.$(".item-tabel-bab");
  if (!itemTabel) throw new Error("Tabel baru tidak muncul setelah klik + Tambah Tabel");

  await itemTabel.$eval(".input-keterangan-tabel", (el) => (el.value = ""));
  await win.fill(".item-tabel-bab .input-keterangan-tabel", "Hasil uji coba otomatis");

  // Default tabel baru: 2 kolom x 1 baris. Isi header kolom + 1 sel data.
  const selInput = await win.$$(".item-tabel-bab .input-sel-tabel");
  if (selInput.length !== 2 * 2) throw new Error(`Harusnya 4 input sel (2 header + 2 data), dapat ${selInput.length}`);
  await selInput[0].fill("No");
  await selInput[1].fill("Keterangan");
  await selInput[2].fill("1");
  await selInput[3].fill("Baris uji otomatis");

  console.log("+ Baris");
  await win.click(".item-tabel-bab .btn-grid-kecil >> text=+ Baris");
  await tunggu(150);
  let jumlahBarisData = await win.$$eval(".grid-tabel-bab tr", (trs) => trs.length - 1); // -1 utk baris header
  if (jumlahBarisData !== 2) throw new Error(`Harusnya 2 baris data setelah klik +Baris, dapat ${jumlahBarisData}`);

  console.log("+ Kolom");
  await win.click(".item-tabel-bab .btn-grid-kecil >> text=+ Kolom");
  await tunggu(150);
  let jumlahKolomHeader = await win.$$eval(".grid-tabel-bab tr:first-child .sel-header-tabel", (tds) => tds.length);
  if (jumlahKolomHeader !== 3) throw new Error(`Harusnya 3 kolom setelah klik +Kolom, dapat ${jumlahKolomHeader}`);
  let selSetelahTambahKolom = await win.$$eval(".item-tabel-bab .input-sel-tabel", (els) => els.map((e) => e.value));
  console.log("Isi sel setelah +Kolom (kolom baru harus kosong):", selSetelahTambahKolom);
  if (selSetelahTambahKolom[0] !== "No" || selSetelahTambahKolom[3] !== "1") {
    throw new Error("Isi sel lama berubah/hilang setelah tambah kolom - seharusnya tetap");
  }

  console.log("Hapus kolom pertama (×)");
  await win.click(".grid-tabel-bab .sel-header-tabel .btn-hapus-kolom");
  await tunggu(150);
  jumlahKolomHeader = await win.$$eval(".grid-tabel-bab tr:first-child .sel-header-tabel", (tds) => tds.length);
  if (jumlahKolomHeader !== 2) throw new Error(`Harusnya 2 kolom setelah hapus kolom, dapat ${jumlahKolomHeader}`);
  let selSetelahHapusKolom = await win.$$eval(".item-tabel-bab .input-sel-tabel", (els) => els.map((e) => e.value));
  console.log("Isi sel setelah hapus kolom pertama:", selSetelahHapusKolom);
  if (selSetelahHapusKolom[0] !== "Keterangan") {
    throw new Error('Kolom "No" seharusnya sudah terhapus, tapi header pertama bukan "Keterangan"');
  }

  console.log("Hapus Tabel (tombol utama)");
  await win.click(".item-tabel-bab >> text=Hapus Tabel");
  await tunggu(150);
  itemTabel = await win.$(".item-tabel-bab");
  if (itemTabel) throw new Error("Tabel masih ada setelah diklik Hapus Tabel");
  console.log("Uji 5b selesai: tambah/isi/+Baris/+Kolom/hapus kolom/hapus tabel semua berfungsi.");

  console.log("\n=== Uji 5c: Panel Pengaturan AI (Ollama) - harus gagal dengan sopan tanpa Ollama ===");
  // Sandbox uji ini TIDAK punya Ollama terpasang/jalan - jadi ini sekaligus
  // menguji skenario paling penting: aplikasi tidak boleh crash atau
  // nyangkut kalau Ollama tidak ada, dan harus kasih panduan pemasangan.
  await tunggu(500); // beri waktu pengecekan otomatis saat startup (cekOllama() di mulai()) selesai
  let statusTeks = await win.textContent("#status-ollama");
  console.log("Status Ollama (otomatis saat startup):", statusTeks);
  let selDisabled = await win.$eval("#sel-model-ai", (el) => el.disabled);
  if (!selDisabled) throw new Error("Dropdown model AI harusnya disabled waktu Ollama tidak terhubung");
  let panduanHidden = await win.$eval("#panduan-ollama", (el) => el.hidden);
  if (panduanHidden) throw new Error("Panduan pemasangan Ollama harusnya tampil waktu tidak terhubung");
  console.log("Dropdown model AI disabled:", selDisabled, "| Panduan tampil:", !panduanHidden);

  console.log("Klik ulang 'Cek Koneksi Ollama' - harus tetap tidak error");
  await win.click("#btn-cek-ollama");
  await tunggu(500);
  statusTeks = await win.textContent("#status-ollama");
  console.log("Status Ollama setelah klik ulang:", statusTeks);
  const tombolMasihAda = await win.$("#btn-cek-ollama");
  if (!tombolMasihAda) throw new Error("Tombol Cek Koneksi Ollama hilang/crash setelah diklik");
  console.log("Uji 5c selesai: panel AI gagal dengan sopan tanpa Ollama, tidak crash.");

  console.log("\n=== Uji 6: Validasi judul kosong ditolak ===");
  await win.fill("#inp-judul", "");
  // panggil ekspor-uji langsung lewat evaluate ke window.api tidak representasikan tombol asli,
  // jadi kita cek lewat tombol betulan tapi arahkan ke jalur ekspor-uji supaya tidak munculkan dialog native
  await win.click("#btn-word");
  await tunggu(300);
  const errorTampil = await win.$eval("#pesan-error", (el) => ({ hidden: el.hidden, teks: el.textContent }));
  console.log("Pesan error judul kosong:", errorTampil);
  if (errorTampil.hidden) throw new Error("Harusnya muncul pesan error saat judul kosong, tapi tidak muncul");

  await win.fill("#inp-judul", "Efektivitas Metode Pembelajaran Bahasa Arab di Pesantren");

  console.log("\n=== Uji 7: Ekspor sungguhan lewat IPC uji (tanpa dialog, ke path tetap) ===");
  const outDir = path.join(__dirname, "test-output-gui");
  require("fs").mkdirSync(outDir, { recursive: true });

  const dataKarya = await win.evaluate(() => {
    // ambil state yang sama seperti yang dipakai renderer.js
    return {
      judul: document.getElementById("inp-judul").value,
      penulis: document.getElementById("inp-penulis").value,
      nim: document.getElementById("inp-nim").value,
      institusi: document.getElementById("inp-institusi").value,
    };
  });

  for (const format of ["word", "pdf", "powerpoint"]) {
    const ext = { word: "docx", pdf: "pdf", powerpoint: "pptx" }[format];
    const outputPath = path.join(outDir, `uji-gui.${ext}`);
    const hasil = await win.evaluate(
      async ({ format, dataKarya, outputPath }) => {
        // ambil kerangka skripsi dulu lewat api asli
        const k = await window.api.ambilKerangka("skripsi");
        k.bab[0].paragraf = ["Paragraf uji otomatis dari test-gui.js."];
        return window.api.eksporUji({
          format,
          dataKarya: { ...dataKarya, bab: k.bab },
          templateId: "umum-apa-id",
          outputPath,
        });
      },
      { format, dataKarya, outputPath }
    );
    console.log(`Ekspor ${format}:`, hasil);
    if (!hasil.ok) throw new Error(`Ekspor ${format} gagal: ${hasil.pesan}`);
  }

  await win.screenshot({ path: path.join(__dirname, "test-output-screenshot-2-final.png"), fullPage: true });
  console.log("\nScreenshot final disimpan.");

  console.log("\n=== Uji 8: Ganti bahasa ke Arab - jenis & template ikut menyempit ===");
  const opsiBahasa = await win.$$eval("#sel-bahasa option", (opts) => opts.map((o) => o.value));
  console.log("Pilihan bahasa:", opsiBahasa);
  if (!opsiBahasa.includes("ar")) throw new Error("Pilihan bahasa Arab tidak ada di dropdown");

  await win.selectOption("#sel-bahasa", "ar");
  await tunggu(400);

  const opsiJenisArab = await win.$$eval("#sel-jenis option", (opts) => opts.map((o) => o.value));
  console.log("Pilihan jenis (bahasa Arab):", opsiJenisArab);
  if (opsiJenisArab.length !== 1 || opsiJenisArab[0] !== "skripsi") {
    throw new Error(`Jenis utk Arab harusnya cuma ["skripsi"], dapat ${JSON.stringify(opsiJenisArab)}`);
  }

  const opsiTemplateArab = await win.$$eval("#sel-template option", (opts) => opts.map((o) => o.value));
  console.log("Pilihan template (bahasa Arab):", opsiTemplateArab);
  if (!opsiTemplateArab.includes("stai-ali-ar")) {
    throw new Error(`Template Arab tidak muncul, dapat ${JSON.stringify(opsiTemplateArab)}`);
  }

  await tunggu(300);
  const jumlahKartuArab = await win.$$eval(".kartu-bab", (els) => els.length);
  console.log("Jumlah kartu BAB skripsi Arab:", jumlahKartuArab);
  if (jumlahKartuArab !== 5) throw new Error(`Skripsi Arab harusnya 5 fashl, dapat ${jumlahKartuArab}`);

  const dirTextareaArab = await win.$eval(".kartu-bab textarea", (el) => el.dir);
  console.log("dir textarea saat bahasa Arab:", dirTextareaArab);
  if (dirTextareaArab !== "rtl") throw new Error(`Textarea harusnya dir="rtl" utk Arab, dapat "${dirTextareaArab}"`);

  await win.screenshot({ path: path.join(__dirname, "test-output-screenshot-3-arab.png"), fullPage: true });
  console.log("Screenshot bahasa Arab disimpan.");

  console.log("\n=== Uji 9: Mode gelap (prefers-color-scheme) ===");
  await win.emulateMedia({ colorScheme: "dark" });
  await tunggu(300);
  const warnaLatarGelap = await win.$eval("body", (el) => getComputedStyle(el).backgroundColor);
  console.log("Warna latar body saat mode gelap:", warnaLatarGelap);
  // Latar terang kita #f6f3ec = rgb(246, 243, 236). Kalau mode gelap tidak
  // berefek, warnanya akan sama persis dengan itu - jadi itu yang dicek.
  if (warnaLatarGelap === "rgb(246, 243, 236)") {
    throw new Error("Mode gelap tidak berefek - latar body masih warna mode terang");
  }
  const warnaLatarTextarea = await win.$eval(".kartu-bab textarea", (el) => getComputedStyle(el).backgroundColor);
  if (warnaLatarTextarea === "rgb(255, 255, 255)") {
    throw new Error("Mode gelap tidak berefek ke textarea isi BAB - masih putih");
  }
  await win.screenshot({ path: path.join(__dirname, "test-output-screenshot-4-gelap.png"), fullPage: true });
  console.log("Screenshot mode gelap disimpan.");

  await win.emulateMedia({ colorScheme: "light" });
  await tunggu(300);
  const warnaLatarKembaliTerang = await win.$eval("body", (el) => getComputedStyle(el).backgroundColor);
  if (warnaLatarKembaliTerang !== "rgb(246, 243, 236)") {
    throw new Error("Mode terang tidak kembali normal setelah dites gelap - kemungkinan ada CSS yang salah override");
  }

  await app.close();

  console.log("\n=== Uji 10: Autosave draft - tersimpan & dipulihkan setelah 'crash' ===");
  // Pakai --user-data-dir YANG SAMA supaya draft dari sesi pertama kebaca
  // di sesi kedua (mensimulasikan: isi form -> aplikasi ditutup paksa ->
  // dibuka lagi -> banner "Lanjutkan Draft" muncul -> isi balik ke form).
  const app2 = await electron.launch({
    args: ["--no-sandbox", "--disable-gpu", `--user-data-dir=${userDataSementara}`, path.join(__dirname, "main.js")],
    timeout: 30000,
  });
  const win2 = await app2.firstWindow({ timeout: 20000 });
  await win2.waitForLoadState("domcontentloaded");
  await tunggu(800);

  await win2.fill("#inp-judul", "Draft Uji Autosave - Pengaruh Media Terhadap Minat Baca");
  await win2.fill("#inp-nim", "2023445566");
  const textareaDraft = await win2.$(".kartu-bab textarea");
  await textareaDraft.fill("Paragraf isi BAB yang harus selamat lewat autosave.");
  // Autosave di-debounce 1200ms - tunggu sampai lewat, lalu cek teks status autosave muncul.
  await tunggu(1800);
  const teksAutosave = await win2.$eval("#autosave-text", (el) => el.textContent);
  console.log("Status autosave setelah mengetik:", teksAutosave);
  if (!teksAutosave || !teksAutosave.includes("tersimpan")) {
    throw new Error(`Autosave belum menyimpan - teks status: "${teksAutosave}"`);
  }

  // Simulasikan "crash": tutup paksa tanpa alur penyimpanan manual apa pun.
  await app2.close();

  const app3 = await electron.launch({
    args: ["--no-sandbox", "--disable-gpu", `--user-data-dir=${userDataSementara}`, path.join(__dirname, "main.js")],
    timeout: 30000,
  });
  const win3 = await app3.firstWindow({ timeout: 20000 });
  await win3.waitForLoadState("domcontentloaded");
  await tunggu(800);

  const bannerTampil = await win3.$eval("#banner-draft", (el) => !el.hidden);
  console.log("Banner draft muncul setelah restart:", bannerTampil);
  if (!bannerTampil) throw new Error("Banner draft tidak muncul setelah 'restart' aplikasi - autosave gagal dipulihkan");

  const isiBanner = await win3.$eval("#banner-draft-teks", (el) => el.textContent);
  console.log("Isi teks banner:", isiBanner);
  if (!isiBanner.includes("Draft Uji Autosave")) {
    throw new Error(`Banner tidak menyebut judul draft yang benar: "${isiBanner}"`);
  }

  await win3.click("#btn-draft-lanjut");
  await tunggu(400);

  const judulPulih = await win3.$eval("#inp-judul", (el) => el.value);
  const nimPulih = await win3.$eval("#inp-nim", (el) => el.value);
  const isiBabPulih = await win3.$eval(".kartu-bab textarea", (el) => el.value);
  console.log("Judul dipulihkan:", judulPulih);
  console.log("NIM dipulihkan:", nimPulih);
  console.log("Isi BAB dipulihkan:", isiBabPulih);

  if (judulPulih !== "Draft Uji Autosave - Pengaruh Media Terhadap Minat Baca") {
    throw new Error(`Judul tidak dipulihkan dengan benar: "${judulPulih}"`);
  }
  if (nimPulih !== "2023445566") throw new Error(`NIM tidak dipulihkan dengan benar: "${nimPulih}"`);
  if (!isiBabPulih.includes("Paragraf isi BAB yang harus selamat lewat autosave.")) {
    throw new Error(`Isi BAB tidak dipulihkan dengan benar: "${isiBabPulih}"`);
  }

  const bannerTersembunyiSetelahKlik = await win3.$eval("#banner-draft", (el) => el.hidden);
  if (!bannerTersembunyiSetelahKlik) throw new Error("Banner draft harusnya hilang setelah klik 'Lanjutkan Draft'");

  await win3.screenshot({ path: path.join(__dirname, "test-output-screenshot-5-draft-pulih.png"), fullPage: true });
  console.log("Screenshot draft dipulihkan disimpan.");

  console.log("\n=== Uji 11: Tombol 'Mulai Baru' menghapus draft tersimpan ===");
  // Simpan draft baru lagi dulu di sesi yang sama (sudah ada isi dari restore di atas).
  await tunggu(1800); // biar autosave jalan lagi dgn isi yg sama
  await app3.close();

  const app4 = await electron.launch({
    args: ["--no-sandbox", "--disable-gpu", `--user-data-dir=${userDataSementara}`, path.join(__dirname, "main.js")],
    timeout: 30000,
  });
  const win4 = await app4.firstWindow({ timeout: 20000 });
  await win4.waitForLoadState("domcontentloaded");
  await tunggu(800);

  const bannerMasihAda = await win4.$eval("#banner-draft", (el) => !el.hidden);
  if (!bannerMasihAda) throw new Error("Banner draft harusnya masih muncul sebelum 'Mulai Baru' diklik");

  await win4.click("#btn-draft-baru");
  await tunggu(400);
  const bannerHilang = await win4.$eval("#banner-draft", (el) => el.hidden);
  if (!bannerHilang) throw new Error("Banner draft harusnya hilang setelah klik 'Mulai Baru'");

  await app4.close();

  const app5 = await electron.launch({
    args: ["--no-sandbox", "--disable-gpu", `--user-data-dir=${userDataSementara}`, path.join(__dirname, "main.js")],
    timeout: 30000,
  });
  const win5 = await app5.firstWindow({ timeout: 20000 });
  await win5.waitForLoadState("domcontentloaded");
  await tunggu(800);
  const bannerTidakMunculLagi = await win5.$eval("#banner-draft", (el) => el.hidden);
  if (!bannerTidakMunculLagi) throw new Error("Draft seharusnya sudah terhapus permanen setelah 'Mulai Baru', tapi banner muncul lagi");
  console.log("Draft berhasil dihapus permanen - banner tidak muncul lagi di sesi berikutnya.");

  await app5.close();

  console.log("\n=== SEMUA UJI GUI SELESAI TANPA ERROR ===");
}

main().catch((err) => {
  console.error("\n!!! UJI GUI GAGAL !!!");
  console.error(err);
  process.exitCode = 1;
});
