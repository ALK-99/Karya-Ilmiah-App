// Semua elemen yang dipakai berulang
const selBahasa = document.getElementById("sel-bahasa");
const selJenis = document.getElementById("sel-jenis");
const selTemplate = document.getElementById("sel-template");
const templateStatus = document.getElementById("template-status");
const inpJudul = document.getElementById("inp-judul");
const inpPenulis = document.getElementById("inp-penulis");
const inpNim = document.getElementById("inp-nim");
const inpInstitusi = document.getElementById("inp-institusi");
const inpTahun = document.getElementById("inp-tahun");
const daftarBab = document.getElementById("daftar-bab");
const pesanError = document.getElementById("pesan-error");
const statusText = document.getElementById("status-text");
const btnWord = document.getElementById("btn-word");
const btnPdf = document.getElementById("btn-pdf");
const btnPpt = document.getElementById("btn-ppt");
const autosaveText = document.getElementById("autosave-text");
const bannerDraft = document.getElementById("banner-draft");
const bannerDraftTeks = document.getElementById("banner-draft-teks");
const btnDraftLanjut = document.getElementById("btn-draft-lanjut");
const btnDraftBaru = document.getElementById("btn-draft-baru");

let daftarTemplateInfo = [];
let kerangkaSekarang = []; // array {nomor, judul, paragraf}
let bahasaSekarang = "id";

const NAMA_BAHASA = { id: "Indonesia", ar: "Arab (العربية)", en: "Inggris (belum tersedia)" };

function jenisUntukBahasa(bahasa) {
  const set = new Set();
  for (const t of daftarTemplateInfo) {
    if (t.bahasa === bahasa) for (const j of t.jenisDidukung) set.add(j);
  }
  return [...set];
}

function tampilkanError(pesan) {
  if (!pesan) {
    pesanError.hidden = true;
    pesanError.textContent = "";
    return;
  }
  pesanError.hidden = false;
  pesanError.textContent = pesan;
}

function setStatus(teks) {
  statusText.textContent = teks;
}

function perbaruiStatusTombolEkspor() {
  const siap = kerangkaSekarang.length > 0 && selTemplate.value;
  btnWord.disabled = !siap;
  btnPdf.disabled = !siap;
  btnPpt.disabled = !siap;
}

function renderTemplateStatus() {
  const t = daftarTemplateInfo.find((x) => x.id === selTemplate.value);
  if (!t) {
    templateStatus.textContent = "";
    return;
  }
  if (t.status && t.status.startsWith("DRAFT")) {
    templateStatus.textContent =
      "⚠ Status: DRAFT - belum diverifikasi dari buku pedoman resmi kampus. Jangan dipakai untuk penyerahan final sebelum dicek.";
    templateStatus.className = "status-note draft";
  } else {
    templateStatus.textContent = "✓ Status: sudah diverifikasi dari dokumen resmi.";
    templateStatus.className = "status-note verified";
  }
}

function renderPilihanTemplate(jenisTerpilih) {
  const cocok = daftarTemplateInfo.filter(
    (t) => t.bahasa === bahasaSekarang && t.jenisDidukung.includes(jenisTerpilih)
  );
  const pilihanSebelumnya = selTemplate.value;
  selTemplate.innerHTML = "";

  if (cocok.length === 0) {
    const opt = document.createElement("option");
    opt.textContent = "(Tidak ada template untuk jenis ini di Tahap 1)";
    opt.disabled = true;
    selTemplate.appendChild(opt);
    renderTemplateStatus();
    return;
  }

  for (const t of cocok) {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.nama;
    selTemplate.appendChild(opt);
  }

  // pertahankan pilihan user kalau masih valid, kalau tidak pilih yang pertama
  if (cocok.some((t) => t.id === pilihanSebelumnya)) {
    selTemplate.value = pilihanSebelumnya;
  }
  renderTemplateStatus();
}

function renderKartuBab() {
  daftarBab.innerHTML = "";
  kerangkaSekarang.forEach((bab, idx) => {
    const kartu = document.createElement("div");
    kartu.className = "kartu-bab";

    const judul = document.createElement("div");
    judul.className = "kartu-bab-judul";
    judul.textContent = [bab.nomor, bab.judul].filter(Boolean).join(" — ");
    kartu.appendChild(judul);

    const textarea = document.createElement("textarea");
    textarea.placeholder = "Tulis isi BAB ini di sini...";
    textarea.dataset.index = String(idx);
    if (bahasaSekarang === "ar") {
      textarea.dir = "rtl";
      textarea.style.textAlign = "right";
      textarea.style.fontFamily = "'Amiri', 'Traditional Arabic', serif";
    } else {
      textarea.dir = "ltr";
      textarea.style.textAlign = "";
      textarea.style.fontFamily = "";
    }
    textarea.value = (bab.paragraf || []).join("\n\n");
    textarea.addEventListener("input", () => {
      // pisahkan paragraf berdasarkan baris kosong
      kerangkaSekarang[idx].paragraf = textarea.value
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      jadwalkanAutosave();
    });
    kartu.appendChild(textarea);

    kartu.appendChild(buatBagianGambar(bab, idx));

    daftarBab.appendChild(kartu);
  });
}

// ---------- Bagian "Gambar di BAB ini" ----------
// Dipisah dari renderKartuBab() supaya tidak terlalu panjang. Daftar gambar
// disimpan di kerangkaSekarang[idx].gambar = [{file, keterangan}, ...] -
// field ini ikut terbawa otomatis saat ekspor karena kumpulkanDataKarya()
// memakai kerangkaSekarang apa adanya (lihat gambarHelper.js di engine utk
// cara field ini dibaca saat render docx/pdf/pptx).
function buatBagianGambar(bab, idx) {
  const rtl = bahasaSekarang === "ar";
  const bagian = document.createElement("div");
  bagian.className = "bagian-gambar";

  const label = document.createElement("div");
  label.className = "bagian-gambar-judul";
  label.textContent = rtl ? "الصور في هذا الفصل" : "Gambar di BAB ini";
  bagian.appendChild(label);

  const daftarEl = document.createElement("div");
  daftarEl.className = "daftar-gambar-bab";
  (bab.gambar || []).forEach((g, gIdx) => {
    const item = document.createElement("div");
    item.className = "item-gambar-bab";

    const thumb = document.createElement("img");
    thumb.className = "thumb-gambar-bab";
    thumb.alt = "";
    thumb.src = "file://" + g.file;
    thumb.onerror = () => {
      // File sudah dipindah/dihapus sejak dipilih - jangan tampilkan ikon
      // gambar rusak bawaan browser, ganti jadi kotak peringatan kecil.
      thumb.replaceWith(Object.assign(document.createElement("div"), {
        className: "thumb-gambar-bab thumb-gambar-hilang",
        textContent: "File tidak ditemukan",
      }));
    };
    item.appendChild(thumb);

    const kananItem = document.createElement("div");
    kananItem.className = "item-gambar-bab-kanan";

    const namaFile = document.createElement("div");
    namaFile.className = "item-gambar-bab-nama";
    namaFile.textContent = g.file.split(/[\\/]/).pop();
    namaFile.title = g.file;
    kananItem.appendChild(namaFile);

    const inputKeterangan = document.createElement("input");
    inputKeterangan.className = "input input-keterangan-gambar";
    inputKeterangan.type = "text";
    inputKeterangan.placeholder = rtl ? "وصف توضيحي للصورة..." : "Keterangan gambar (jadi caption)...";
    inputKeterangan.value = g.keterangan || "";
    inputKeterangan.dir = rtl ? "rtl" : "ltr";
    inputKeterangan.addEventListener("input", () => {
      kerangkaSekarang[idx].gambar[gIdx].keterangan = inputKeterangan.value;
      jadwalkanAutosave();
    });
    kananItem.appendChild(inputKeterangan);
    item.appendChild(kananItem);

    const btnHapus = document.createElement("button");
    btnHapus.type = "button";
    btnHapus.className = "btn btn-hapus-gambar";
    btnHapus.textContent = "Hapus";
    btnHapus.addEventListener("click", () => {
      kerangkaSekarang[idx].gambar.splice(gIdx, 1);
      renderKartuBab();
      jadwalkanAutosave();
    });
    item.appendChild(btnHapus);

    daftarEl.appendChild(item);
  });
  bagian.appendChild(daftarEl);

  const btnTambah = document.createElement("button");
  btnTambah.type = "button";
  btnTambah.className = "btn btn-ghost btn-tambah-gambar";
  btnTambah.textContent = rtl ? "+ أضف صورة" : "+ Tambah Gambar";
  btnTambah.addEventListener("click", async () => {
    const hasil = await window.api.pilihGambar();
    if (!hasil.ok) return; // dibatalkan user, bukan error - tidak perlu pesan apa pun
    if (!kerangkaSekarang[idx].gambar) kerangkaSekarang[idx].gambar = [];
    kerangkaSekarang[idx].gambar.push({ file: hasil.path, keterangan: "" });
    renderKartuBab();
    jadwalkanAutosave();
  });
  bagian.appendChild(btnTambah);

  return bagian;
}

async function muatKerangkaUntukJenis(jenis) {
  tampilkanError(null);
  const hasil = await window.api.ambilKerangka(jenis, bahasaSekarang);
  if (!hasil.ok) {
    tampilkanError(hasil.pesan);
    kerangkaSekarang = [];
    daftarBab.innerHTML = "";
    perbaruiStatusTombolEkspor();
    return;
  }
  kerangkaSekarang = hasil.bab;
  renderKartuBab();
  perbaruiStatusTombolEkspor();
  setStatus(`Kerangka "${jenis}" (${NAMA_BAHASA[bahasaSekarang] || bahasaSekarang}) dimuat: ${kerangkaSekarang.length} BAB.`);
}

function renderPilihanJenis() {
  const jenisTersedia = jenisUntukBahasa(bahasaSekarang);
  const pilihanSebelumnya = selJenis.value;
  selJenis.innerHTML = "";
  for (const j of jenisTersedia) {
    const opt = document.createElement("option");
    opt.value = j;
    opt.textContent = j.charAt(0).toUpperCase() + j.slice(1);
    selJenis.appendChild(opt);
  }
  if (jenisTersedia.includes(pilihanSebelumnya)) selJenis.value = pilihanSebelumnya;
}

async function gantiBahasa(bahasaBaru) {
  bahasaSekarang = bahasaBaru;
  const rtl = bahasaSekarang === "ar";
  document.body.classList.toggle("mode-rtl", rtl);
  inpJudul.dir = rtl ? "rtl" : "ltr";
  inpJudul.style.textAlign = rtl ? "right" : "";
  renderPilihanJenis();
  renderPilihanTemplate(selJenis.value);
  await muatKerangkaUntukJenis(selJenis.value);
}

function kumpulkanDataKarya() {
  return {
    judul: inpJudul.value.trim(),
    penulis: inpPenulis.value.trim(),
    nim: inpNim.value.trim(),
    institusi: inpInstitusi.value.trim(),
    tahun: inpTahun.value.trim(),
    jenis: selJenis.value,
    bab: kerangkaSekarang,
  };
}

// ---------- Autosave draft ----------
// Supaya tulisan tidak hilang kalau aplikasi ditutup paksa/crash/mati
// listrik di tengah proses. Di-debounce (tunggu jeda ketikan) supaya
// tidak menulis ke disk di setiap ketukan tombol.
let timerAutosave = null;
function jadwalkanAutosave() {
  clearTimeout(timerAutosave);
  timerAutosave = setTimeout(simpanDraftSekarang, 1200);
}

async function simpanDraftSekarang() {
  const draft = {
    bahasa: bahasaSekarang,
    templateId: selTemplate.value,
    ...kumpulkanDataKarya(),
  };
  const hasil = await window.api.draftSimpan(draft);
  if (hasil && hasil.ok) {
    const jam = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    autosaveText.textContent = `Draft tersimpan otomatis ${jam}`;
  }
}

function formatWaktuDraft(iso) {
  try {
    return new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso || "";
  }
}

/** Terapkan draft yang dipulihkan ke seluruh form (dipanggil saat klik "Lanjutkan Draft"). */
async function terapkanDraft(data) {
  bahasaSekarang = data.bahasa || "id";
  selBahasa.value = bahasaSekarang;
  const rtl = bahasaSekarang === "ar";
  document.body.classList.toggle("mode-rtl", rtl);
  inpJudul.dir = rtl ? "rtl" : "ltr";
  inpJudul.style.textAlign = rtl ? "right" : "";

  renderPilihanJenis();
  if (data.jenis && [...selJenis.options].some((o) => o.value === data.jenis)) {
    selJenis.value = data.jenis;
  }
  renderPilihanTemplate(selJenis.value);
  if (data.templateId && [...selTemplate.options].some((o) => o.value === data.templateId)) {
    selTemplate.value = data.templateId;
  }

  inpJudul.value = data.judul || "";
  inpPenulis.value = data.penulis || "";
  inpNim.value = data.nim || "";
  inpInstitusi.value = data.institusi || "";
  inpTahun.value = data.tahun || String(new Date().getFullYear());

  if (Array.isArray(data.bab) && data.bab.length > 0) {
    kerangkaSekarang = data.bab;
  } else {
    // Draft tidak punya isi BAB (aneh, tapi jangan sampai bikin kosong
    // total) - muat kerangka kosong normal sesuai jenis yang dipulihkan.
    await muatKerangkaUntukJenis(selJenis.value);
    return;
  }
  renderKartuBab();
  renderTemplateStatus();
  perbaruiStatusTombolEkspor();
  setStatus(`Draft "${data.judul || "(tanpa judul)"}" berhasil dipulihkan.`);
}

async function cekDraftTersimpan() {
  const hasil = await window.api.draftAmbil();
  if (!hasil || !hasil.ada) return;
  const data = hasil.data || {};

  bannerDraftTeks.textContent =
    `Ditemukan draft tersimpan: "${data.judul || "(tanpa judul)"}" ` +
    `- terakhir diubah ${formatWaktuDraft(data.disimpanPada)}.`;
  bannerDraft.hidden = false;

  btnDraftLanjut.addEventListener(
    "click",
    async () => {
      bannerDraft.hidden = true;
      await terapkanDraft(data);
    },
    { once: true }
  );
  btnDraftBaru.addEventListener(
    "click",
    async () => {
      bannerDraft.hidden = true;
      await window.api.draftHapus();
      setStatus("Draft lama dihapus. Mulai dokumen baru.");
    },
    { once: true }
  );
}

async function eksporSebagai(format) {
  tampilkanError(null);
  const dataKarya = kumpulkanDataKarya();

  if (!dataKarya.judul) {
    tampilkanError("Judul belum diisi. Isi judul dulu sebelum ekspor.");
    return;
  }

  setStatus("Menyimpan...");
  const hasil = await window.api.ekspor({
    format,
    dataKarya,
    templateId: selTemplate.value,
  });

  if (hasil.batal) {
    setStatus("Ekspor dibatalkan.");
    return;
  }
  if (!hasil.ok) {
    tampilkanError(`Gagal ekspor: ${hasil.pesan}`);
    setStatus("Gagal ekspor.");
    return;
  }
  setStatus(`Tersimpan: ${hasil.path}`);
}

async function mulai() {
  // status pembaruan aplikasi (auto-update) - tidak aktif waktu development,
  // cuma muncul di aplikasi yang sudah di-install dari .exe
  if (window.api.onStatusUpdate) {
    window.api.onStatusUpdate((pesan) => setStatus(pesan));
  }

  const { template, bahasa } = await window.api.daftarPilihan();
  daftarTemplateInfo = template;

  // --- pilihan bahasa (Tahap 1 = Indonesia, Tahap 2 = Arab, Tahap 3 = Inggris belum ada) ---
  selBahasa.innerHTML = "";
  for (const b of bahasa) {
    const opt = document.createElement("option");
    opt.value = b;
    opt.textContent = NAMA_BAHASA[b] || b;
    selBahasa.appendChild(opt);
  }
  bahasaSekarang = bahasa[0] || "id";
  selBahasa.value = bahasaSekarang;

  renderPilihanJenis();

  selBahasa.addEventListener("change", async () => {
    await gantiBahasa(selBahasa.value);
    jadwalkanAutosave();
  });

  selJenis.addEventListener("change", async () => {
    renderPilihanTemplate(selJenis.value);
    await muatKerangkaUntukJenis(selJenis.value);
    jadwalkanAutosave();
  });

  selTemplate.addEventListener("change", () => {
    renderTemplateStatus();
    perbaruiStatusTombolEkspor();
    jadwalkanAutosave();
  });

  // Field judul/penulis/NIM/institusi/tahun juga ikut di-autosave setiap
  // diketik, sama seperti isi BAB.
  for (const el of [inpJudul, inpPenulis, inpNim, inpInstitusi, inpTahun]) {
    el.addEventListener("input", () => jadwalkanAutosave());
  }

  btnWord.addEventListener("click", () => eksporSebagai("word"));
  btnPdf.addEventListener("click", () => eksporSebagai("pdf"));
  btnPpt.addEventListener("click", () => eksporSebagai("powerpoint"));

  // isi tahun otomatis dgn tahun berjalan kalau belum diisi (cek draft di
  // bawah bisa menimpanya lagi kalau ada draft tersimpan dgn tahun lain)
  if (!inpTahun.value) inpTahun.value = String(new Date().getFullYear());

  // inisialisasi tampilan pertama
  renderPilihanTemplate(selJenis.value);
  await muatKerangkaUntukJenis(selJenis.value);

  // Baru setelah tampilan awal (baseline aman) siap, cek apakah ada draft
  // tersimpan dari sesi sebelumnya - tawarkan lewat banner, jangan
  // ditimpa otomatis diam-diam.
  await cekDraftTersimpan();
}

mulai();
