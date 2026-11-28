// Semua elemen yang dipakai berulang
const selBahasa = document.getElementById("sel-bahasa");
const selJenis = document.getElementById("sel-jenis");
const selTemplate = document.getElementById("sel-template");
const templateStatus = document.getElementById("template-status");
const inpJudul = document.getElementById("inp-judul");
const inpPenulis = document.getElementById("inp-penulis");
const inpNim = document.getElementById("inp-nim");
const inpInstitusi = document.getElementById("inp-institusi");
const daftarBab = document.getElementById("daftar-bab");
const pesanError = document.getElementById("pesan-error");
const statusText = document.getElementById("status-text");
const btnWord = document.getElementById("btn-word");
const btnPdf = document.getElementById("btn-pdf");
const btnPpt = document.getElementById("btn-ppt");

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
    textarea.addEventListener("input", () => {
      // pisahkan paragraf berdasarkan baris kosong
      kerangkaSekarang[idx].paragraf = textarea.value
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
    });
    kartu.appendChild(textarea);

    daftarBab.appendChild(kartu);
  });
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
    bab: kerangkaSekarang,
  };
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
  });

  selJenis.addEventListener("change", async () => {
    renderPilihanTemplate(selJenis.value);
    await muatKerangkaUntukJenis(selJenis.value);
  });

  selTemplate.addEventListener("change", () => {
    renderTemplateStatus();
    perbaruiStatusTombolEkspor();
  });

  btnWord.addEventListener("click", () => eksporSebagai("word"));
  btnPdf.addEventListener("click", () => eksporSebagai("pdf"));
  btnPpt.addEventListener("click", () => eksporSebagai("powerpoint"));

  // inisialisasi tampilan pertama
  renderPilihanTemplate(selJenis.value);
  await muatKerangkaUntukJenis(selJenis.value);
}

mulai();
