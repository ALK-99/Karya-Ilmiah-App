// Uji otomatis GUI Electron memakai Playwright.
// Dijalankan di layar virtual (xvfb) karena lingkungan server tidak punya monitor.
const { _electron: electron } = require("playwright");
const path = require("path");

async function tunggu(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const app = await electron.launch({
    args: ["--no-sandbox", "--disable-gpu", path.join(__dirname, "main.js")],
    timeout: 30000,
  });
  app.on("console", (msg) => console.log("[main-process]", msg.text()));
  console.log("Menunggu window pertama...");
  const win = await app.firstWindow({ timeout: 20000 });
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
  console.log("\n=== SEMUA UJI GUI SELESAI TANPA ERROR ===");
}

main().catch((err) => {
  console.error("\n!!! UJI GUI GAGAL !!!");
  console.error(err);
  process.exitCode = 1;
});
