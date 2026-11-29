const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const { tulisParagrafRtl, teksSatuBarisRtl } = require("./rtlLayout");

const FONT_DIR = path.join(__dirname, "..", "..", "assets", "fonts");
const AMIRI_REGULAR = path.join(FONT_DIR, "Amiri-Regular.ttf");
const AMIRI_BOLD = path.join(FONT_DIR, "Amiri-Bold.ttf");

const LABEL_JENIS = {
  skripsi: "SKRIPSI",
  tesis: "TESIS",
  disertasi: "DISERTASI",
  jurnal: "ARTIKEL JURNAL",
  makalah: "MAKALAH",
};

function cmToPt(cm) {
  return (cm / 2.54) * 72;
}

// ---------- Penomoran halaman "depan" (sampul+daftar isi) ----------
// Konvensi karya ilmiah: halaman depan (sampul, daftar isi) pakai angka
// romawi kecil (i, ii, ...) utk Indonesia, atau huruf abjadiyah (أ ب ج...)
// utk Arab - BUKAN angka biasa, supaya tidak "tabrakan" dgn penomoran isi
// yang mulai dari 1 lagi di BAB I. Cuma perlu sedikit huruf (sampul+daftar
// isi = 2 halaman), jadi daftar pendek ini sudah lebih dari cukup.
function angkaKeRomawiKecil(n) {
  const peta = [
    [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"],
    [100, "c"], [90, "xc"], [50, "l"], [40, "xl"],
    [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
  ];
  let sisa = n;
  let hasil = "";
  for (const [nilai, lambang] of peta) {
    while (sisa >= nilai) {
      hasil += lambang;
      sisa -= nilai;
    }
  }
  return hasil;
}
const ABJAD_ARAB = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح", "ط", "ي", "يا", "يب"];
function angkaKeAbjadArab(n) {
  return ABJAD_ARAB[n - 1] || String(n);
}

/**
 * Render dokumen ke file .pdf sesuai aturan template (dibuat langsung,
 * BUKAN hasil convert dari docx - jadi tidak butuh LibreOffice ter-install).
 */
function renderPdf(dataKarya, template, outputPath) {
  return new Promise((resolve, reject) => {
    const rtl = template.arahTeks === "rtl";

    const margin = {
      top: cmToPt(template.kertas.marginCm.atas),
      bottom: cmToPt(template.kertas.marginCm.bawah),
      left: cmToPt(template.kertas.marginCm.kiri),
      right: cmToPt(template.kertas.marginCm.kanan),
    };

    // bufferPages: true - supaya setelah SELURUH isi selesai ditulis (jadi
    // sudah tahu persis BAB mana jatuh di halaman berapa), kita bisa
    // "balik lagi" ke halaman sampul/daftar isi (doc.switchToPage) dan
    // menuliskan nomor halaman yang SUNGGUHAN, bukan dikira-kira atau
    // dikosongkan. Ini trik resmi pdfkit utk kasus "halaman X dari Y".
    const doc = new PDFDocument({ size: "A4", margins: margin, bufferPages: true });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    // Font Arab (Amiri, open source) didaftarkan dengan nama sendiri supaya
    // tidak bentrok dengan font bawaan pdfkit (Times-Roman dkk).
    if (rtl) {
      doc.registerFont("Amiri", AMIRI_REGULAR);
      doc.registerFont("Amiri-Bold", AMIRI_BOLD);
    }

    const fontIsi = rtl ? "Amiri" : "Times-Roman";
    const fontTebal = rtl ? "Amiri-Bold" : "Times-Bold";
    const lebarHalaman = doc.page.width - margin.left - margin.right;
    const ukuranIsi = template.font.ukuranIsi;
    const tahun = dataKarya.tahun || String(new Date().getFullYear());
    const labelJenis = LABEL_JENIS[dataKarya.jenis] || "";

    function satuBaris(teks) {
      return rtl ? teksSatuBarisRtl(teks) : teks;
    }

    // ---------- Halaman sampul (halaman ke-0) ----------
    if (labelJenis) {
      doc.font(fontTebal).fontSize(ukuranIsi);
      doc.text(satuBaris(labelJenis), { align: "center" });
      doc.moveDown(1.5);
    }
    doc.font(fontTebal).fontSize(template.font.ukuranJudulBab);
    doc.text(satuBaris(dataKarya.judul || "(Judul belum diisi)"), { align: "center" });
    doc.moveDown(2);

    doc.font(fontIsi).fontSize(ukuranIsi);
    doc.text(satuBaris(rtl ? "إعداد:" : "Disusun oleh:"), { align: "center" });
    doc.moveDown(0.3);
    doc.font(fontTebal).fontSize(ukuranIsi);
    doc.text(
      satuBaris(`${dataKarya.penulis || ""}${dataKarya.nim ? " (" + dataKarya.nim + ")" : ""}`),
      { align: "center" }
    );
    doc.moveDown(1.5);
    doc.font(fontIsi).fontSize(ukuranIsi);
    doc.text(satuBaris(dataKarya.institusi || ""), { align: "center" });
    doc.text(satuBaris(tahun), { align: "center" });

    // ---------- Halaman daftar isi (halaman ke-1) ----------
    doc.addPage();
    const indeksHalamanDaftarIsi = doc.bufferedPageRange().count - 1;
    doc.font(fontTebal).fontSize(template.font.ukuranJudulBab);
    doc.text(satuBaris(rtl ? "الفهرس" : "DAFTAR ISI"), { align: "center" });
    doc.moveDown(1.5);
    let yBarisDaftarIsi = doc.y; // posisi vertikal baris pertama - diisi NANTI setelah tahu nomor halaman tiap BAB
    const TINGGI_BARIS_DAFTAR_ISI = ukuranIsi * 1.8;
    const entriDaftarIsi = []; // { judul, indeksHalaman }

    const lineGap = (template.spasiBaris - 1) * ukuranIsi * 0.9;

    for (const bab of dataKarya.bab) {
      // BAB baru = halaman baru (rapi, dan supaya nomor halaman daftar isi
      // menunjuk ke halaman TEPAT tempat judul BAB itu dimulai).
      doc.addPage();
      const indeksHalamanIni = doc.bufferedPageRange().count - 1;
      entriDaftarIsi.push({
        judul: [bab.nomor, bab.judul].filter(Boolean).join(rtl ? " - " : " "),
        indeksHalaman: indeksHalamanIni,
      });

      doc.font(fontTebal).fontSize(template.font.ukuranJudulBab);
      doc.text(satuBaris([bab.nomor, bab.judul].filter(Boolean).join(rtl ? " - " : "\n")), {
        align: "center",
      });
      doc.moveDown(0.5);

      doc.font(fontIsi).fontSize(ukuranIsi);
      const isiParagraf =
        bab.paragraf && bab.paragraf.length > 0 ? bab.paragraf : ["(Isi BAB ini belum ditulis.)"];

      for (const teks of isiParagraf) {
        if (rtl) {
          tulisParagrafRtl(doc, teks, {
            x: margin.left,
            width: lebarHalaman,
            spasiBaris: template.spasiBaris,
          });
          doc.moveDown(0.5);
        } else {
          doc.text(teks, { align: "justify", lineGap });
          doc.moveDown(0.5);
        }
      }
      doc.moveDown(1);
    }

    const jumlahHalamanDepan = 2; // sampul + daftar isi
    function labelHalaman(indeksHalaman) {
      if (indeksHalaman < jumlahHalamanDepan) {
        const urutanDepan = indeksHalaman + 1; // 1-based di antara halaman depan
        return rtl ? angkaKeAbjadArab(urutanDepan) : angkaKeRomawiKecil(urutanDepan);
      }
      return String(indeksHalaman - jumlahHalamanDepan + 1);
    }

    // ---------- Balik ke halaman daftar isi: tulis entri + nomor asli ----------
    doc.switchToPage(indeksHalamanDaftarIsi);
    doc.font(fontIsi).fontSize(ukuranIsi);
    for (const entri of entriDaftarIsi) {
      tulisBarisDaftarIsi(doc, {
        judul: satuBaris(entri.judul),
        labelHalaman: labelHalaman(entri.indeksHalaman),
        x: margin.left,
        width: lebarHalaman,
        y: yBarisDaftarIsi,
        rtl,
      });
      yBarisDaftarIsi += TINGGI_BARIS_DAFTAR_ISI;
    }

    // ---------- Nomor halaman di footer semua halaman (kecuali sampul) ----------
    const totalHalaman = doc.bufferedPageRange().count;
    for (let i = 1; i < totalHalaman; i++) {
      doc.switchToPage(i);
      const label = labelHalaman(i);
      const yFooter = doc.page.height - margin.bottom + 14;
      // Trik wajib: footer ditulis DI DALAM area margin bawah. Kalau tidak
      // di-nolkan dulu, pdfkit mengira halaman "sudah penuh" dan diam-diam
      // menambah halaman kosong baru untuk menampung teks ini - footer jadi
      // nyasar ke halaman lain, bukan di halaman yang dimaksud. Ketahuan
      // lewat tangkapan layar (footer tampak kosong), bukan dugaan di kode.
      const marginBawahAsli = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc
        .font(fontIsi)
        .fontSize(ukuranIsi - 2)
        .text(label, margin.left, yFooter, {
          width: lebarHalaman,
          align: "center",
          lineBreak: false,
        });
      doc.page.margins.bottom = marginBawahAsli;
    }

    doc.flushPages();
    doc.end();
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

/**
 * Satu baris daftar isi: judul di satu sisi, nomor halaman di sisi lain,
 * dihubungkan garis titik-titik (dot leader) - dihitung manual lewat lebar
 * teks sungguhan (doc.widthOfString), bukan karakter tab (pdfkit tidak
 * punya tab stop asli). Untuk Arab (rtl), posisi dibalik: nomor di kiri,
 * judul rata kanan - meniru arah baca kanan-ke-kiri.
 */
function tulisBarisDaftarIsi(doc, { judul, labelHalaman, x, width, y, rtl }) {
  const lebarLabel = doc.widthOfString(labelHalaman);
  const lebarTitik = doc.widthOfString(".");
  const JARAK = 4;

  if (!rtl) {
    doc.text(judul, x, y, { lineBreak: false, width: width - lebarLabel - 20 });
    const lebarJudul = Math.min(doc.widthOfString(judul), width - lebarLabel - 20);
    const xMulaiTitik = x + lebarJudul + JARAK;
    const xAkhirTitik = x + width - lebarLabel - JARAK;
    let titik = "";
    for (let px = xMulaiTitik; px < xAkhirTitik - lebarTitik; px += lebarTitik) titik += ".";
    if (titik) doc.text(titik, xMulaiTitik, y, { lineBreak: false });
    doc.text(labelHalaman, x + width - lebarLabel, y, { lineBreak: false });
  } else {
    // Teks Arab rata kanan dari tepi kanan area konten.
    doc.text(judul, x + lebarLabel + 20, y, {
      lineBreak: false,
      width: width - lebarLabel - 20,
      align: "right",
    });
    const lebarJudul = Math.min(doc.widthOfString(judul), width - lebarLabel - 20);
    const xKananJudul = x + width; // tepi kanan area konten
    const xMulaiJudul = xKananJudul - lebarJudul;
    const xAkhirTitik = x + lebarLabel + JARAK;
    let titik = "";
    for (let px = xMulaiJudul - JARAK; px > xAkhirTitik + lebarTitik; px -= lebarTitik) titik += ".";
    if (titik) doc.text(titik, xAkhirTitik, y, { lineBreak: false, width: xMulaiJudul - JARAK - xAkhirTitik });
    doc.text(labelHalaman, x, y, { lineBreak: false });
  }
}

module.exports = { renderPdf };
