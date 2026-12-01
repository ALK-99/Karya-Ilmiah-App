const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const { tulisParagrafRtl, teksSatuBarisRtl } = require("./rtlLayout");
const { buatPencatatKutipan, prosesTeksKutipan } = require("./kutipanHelper");
const { muatGambar, hitungUkuranTampil, kumpulkanGambar } = require("./gambarHelper");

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

    // ---------- Daftar Gambar (halaman direservasi DI DEPAN, sebelum BAB
    // ditulis) ----------
    // Sama prinsipnya dengan Daftar Isi (nomor halaman asli, bukan kosong),
    // tapi beda tantangan: jumlah gambar bisa banyak dan perlu LEBIH dari 1
    // halaman, sedangkan pdfkit tidak bisa "menyisipkan" halaman di tengah
    // dokumen yang sudah ditulis (addPage() SELALU menambah di paling akhir
    // buffer). Jadi jumlah halaman Daftar Gambar harus DITAKSIR DULU dari
    // jumlah entri (sebelum tahu isi/panjang tiap BAB) dan dipesan lewat
    // doc.addPage() sejumlah taksiran itu SEBELUM BAB mulai ditulis.
    // Taksiran sengaja longgar (anggap tiap entri makan ~2 baris) supaya
    // risiko kurang halaman kecil; kalau tetap meleset (captionnya sangat
    // panjang), entri lanjut menumpuk rapat di halaman reservasi TERAKHIR
    // tanpa pindah halaman baru - keterbatasan yang disadari, bukan crash.
    const semuaGambar = kumpulkanGambar(dataKarya.bab);
    const TINGGI_BARIS_GAMBAR = ukuranIsi * 1.8 * 2;
    const halamanDaftarGambar = [];
    let yBarisDaftarGambar = 0;
    if (semuaGambar.length > 0) {
      const areaTinggi = doc.page.height - margin.top - margin.bottom;
      const ruangJudul = template.font.ukuranJudulBab * 1.8 + ukuranIsi * 2.5;
      const barisHalamanPertama = Math.max(1, Math.floor((areaTinggi - ruangJudul) / TINGGI_BARIS_GAMBAR));
      const barisHalamanLanjutan = Math.max(1, Math.floor(areaTinggi / TINGGI_BARIS_GAMBAR));
      let sisa = semuaGambar.length - barisHalamanPertama;
      let jumlahHalaman = 1;
      while (sisa > 0) {
        jumlahHalaman++;
        sisa -= barisHalamanLanjutan;
      }
      for (let h = 0; h < jumlahHalaman; h++) {
        doc.addPage();
        halamanDaftarGambar.push(doc.bufferedPageRange().count - 1);
      }
      doc.switchToPage(halamanDaftarGambar[0]);
      doc.font(fontTebal).fontSize(template.font.ukuranJudulBab);
      doc.text(satuBaris(rtl ? "قائمة الأشكال" : "DAFTAR GAMBAR"), { align: "center" });
      doc.moveDown(1.5);
      yBarisDaftarGambar = doc.y;
    }
    const entriDaftarGambar = []; // { label, keterangan, indeksHalaman }

    // Satu pencatat kutipan utk SELURUH dokumen (bukan per-BAB) - supaya
    // nomor catatan kaki terus berurut dari BAB I sampai BAB terakhir, dan
    // supaya Ibid./Op.Cit. bisa mendeteksi rujukan yang sama walau beda BAB,
    // persis cara kerja catatan kaki akademik asli. Lihat kutipanHelper.js
    // utk sintaks penanda [[kutip:...]] yang diketik user di kotak isi BAB.
    const pencatatKutipan = buatPencatatKutipan(template.sistemKutipan);
    const modeCatatanKaki = template.sistemKutipan !== "bodynote-apa";

    for (const [babIdx, bab] of dataKarya.bab.entries()) {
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

      // Catatan kaki BAB ini dikumpulkan dulu, baru ditulis di AKHIR BAB
      // (gaya "catatan akhir bab", bukan persis dasar tiap halaman Word -
      // keterbatasan yang disadari & dicatat jujur di kutipanHelper.js).
      const catatanBabIni = [];

      for (const teksAsli of isiParagraf) {
        const teks = modeCatatanKaki
          ? prosesTeksKutipan(teksAsli, pencatatKutipan, template.sistemKutipan, (nomor, teksCatatan) =>
              catatanBabIni.push({ nomor, teksCatatan })
            )
          : prosesTeksKutipan(teksAsli, pencatatKutipan, template.sistemKutipan);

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

      if (catatanBabIni.length > 0) {
        const lebarGaris = lebarHalaman * 0.3;
        doc
          .moveTo(rtl ? margin.left + lebarHalaman - lebarGaris : margin.left, doc.y)
          .lineTo(rtl ? margin.left + lebarHalaman : margin.left + lebarGaris, doc.y)
          .lineWidth(0.5)
          .stroke();
        doc.moveDown(0.4);
        doc.font(fontIsi).fontSize(ukuranIsi - 3);
        for (const c of catatanBabIni) {
          if (rtl) {
            // Nomor catatan TIDAK digabung jadi satu string dengan teks
            // sitasi sebelum dilempar ke tulisParagrafRtl: fungsi itu
            // dibangun & dibuktikan benar utk PROSA (mayoritas huruf Arab
            // dengan sisipan Latin pendek), bukan utk baris "daftar
            // bernomor" (angka penomoran Latin menempel di pinggir teks
            // mayoritas-Latin seperti nama penulis). Dicoba digabung dulu -
            // hasil screenshot urutannya kacau. Jadi nomor digambar
            // terpisah di kolom tetap sebelah kanan, teks sitasi di
            // sisanya - aman utk kombinasi bahasa apa pun.
            const lebarKolomNomor = 22;
            // Cadangkan dulu ruang minimal (2 baris) SEBELUM menggambar apa
            // pun. Kalau tidak dicek di sini, doc.text() nomor di bawah bisa
            // diam-diam memicu pindah halaman sendiri (karena posisinya pas
            // mepet margin bawah) - lalu baris berikutnya yang memaksa
            // doc.y balik ke nilai LAMA jadi salah halaman, dan badan teks
            // sitasi hilang karena tertulis mepet dasar halaman baru.
            // Terbukti lewat tangkapan layar nyata (pdf-ar-05.jpg) sebelum
            // perbaikan ini.
            const tinggiMinimal = doc.currentLineHeight(true) * 2;
            if (doc.y + tinggiMinimal > doc.page.height - doc.page.margins.bottom) {
              doc.addPage();
            }
            const yBarisIni = doc.y;
            doc.text(`${c.nomor}.`, margin.left + lebarHalaman - lebarKolomNomor, yBarisIni, {
              width: lebarKolomNomor,
              align: "left",
              lineBreak: false,
            });
            doc.y = yBarisIni;
            tulisParagrafRtl(doc, c.teksCatatan, {
              x: margin.left,
              width: lebarHalaman - lebarKolomNomor - 4,
              spasiBaris: 1,
            });
          } else {
            doc.text(`${c.nomor}. ${c.teksCatatan}`, { align: "left" });
          }
          doc.moveDown(0.2);
        }
      }

      // ---------- Gambar BAB ini ----------
      // Diletakkan setelah teks+catatan kaki BAB (bukan disisipkan di
      // tengah paragraf - data gambar dari GUI memang bukan penanda inline
      // seperti kutipan, tapi daftar terpisah per BAB) - urutan tampil:
      // gambar, lalu keterangan "Gambar x.y: ..." tebal di bawahnya rata
      // tengah, konvensi baku karya ilmiah.
      if (bab.gambar && bab.gambar.length > 0) {
        bab.gambar.forEach((g, i) => {
          const labelG = `${babIdx + 1}.${i + 1}`;
          let dataGbr;
          try {
            dataGbr = muatGambar(g.file);
          } catch (e) {
            // Gagal baca SATU gambar tidak boleh menggagalkan SELURUH
            // ekspor - tampilkan sebagai teks peringatan di posisi gambar
            // itu, lanjutkan sisanya, supaya user tetap dapat file utuh dan
            // tahu persis gambar mana yang perlu dipilih ulang.
            doc.font(fontIsi).fontSize(ukuranIsi - 2);
            doc.fillColor("#b00000");
            // "[PERINGATAN]" biasa, BUKAN simbol "⚠" - glyph itu tidak ada
            // di encoding font standar pdfkit (Times-Roman WinAnsi / Amiri),
            // hasilnya tampil sebagai karakter nyasar ("&") kalau dipaksakan
            // - ketahuan lewat tangkapan layar nyata, bukan dugaan.
            doc.text(satuBaris(`[PERINGATAN] ${e.message}`), { align: "center" });
            doc.fillColor("#000000");
            doc.moveDown(0.8);
            return;
          }
          const { lebar, tinggi } = hitungUkuranTampil(
            dataGbr.lebarAsli,
            dataGbr.tinggiAsli,
            lebarHalaman * 0.85,
            320
          );
          if (doc.y + tinggi > doc.page.height - margin.bottom) doc.addPage();
          const xTengah = margin.left + (lebarHalaman - lebar) / 2;
          doc.image(dataGbr.buffer, xTengah, doc.y, { width: lebar, height: tinggi });
          doc.y += tinggi;
          doc.moveDown(0.3);
          doc.font(fontTebal).fontSize(ukuranIsi - 1);
          doc.text(satuBaris(`${rtl ? "الشكل" : "Gambar"} ${labelG}: ${g.keterangan || ""}`), {
            align: "center",
          });
          doc.moveDown(0.8);
          entriDaftarGambar.push({
            label: labelG,
            keterangan: g.keterangan || "",
            indeksHalaman: doc.bufferedPageRange().count - 1,
          });
        });
      }
    }

    // ---------- Daftar Pustaka (khusus mode bodynote-apa) ----------
    if (!modeCatatanKaki) {
      const pustaka = pencatatKutipan.daftarPustaka();
      doc.addPage();
      const indeksHalamanPustaka = doc.bufferedPageRange().count - 1;
      entriDaftarIsi.push({ judul: rtl ? "المراجع" : "DAFTAR PUSTAKA", indeksHalaman: indeksHalamanPustaka });
      doc.font(fontTebal).fontSize(template.font.ukuranJudulBab);
      doc.text(satuBaris(rtl ? "المراجع" : "DAFTAR PUSTAKA"), { align: "center" });
      doc.moveDown(1.5);
      doc.font(fontIsi).fontSize(ukuranIsi);
      if (pustaka.length === 0) {
        doc.text(satuBaris(rtl ? "(لا توجد مراجع بعد)" : "(Belum ada rujukan yang ditandai di naskah.)"), {
          align: rtl ? "right" : "left",
        });
      } else {
        for (const entri of pustaka) {
          doc.text(satuBaris(entri), { align: rtl ? "right" : "left" });
          doc.moveDown(0.5);
        }
      }
    }

    const jumlahHalamanDepan = 2 + halamanDaftarGambar.length; // sampul + daftar isi + daftar gambar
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

    // ---------- Balik ke halaman Daftar Gambar: tulis entri + nomor asli ----------
    // Jalan terus ke halaman reservasi BERIKUTNYA (sudah disiapkan di atas)
    // begitu baris sekarang sudah mepet margin bawah, BUKAN menambah
    // halaman baru (sudah dipesan duluan, lihat catatan taksiran di atas).
    if (halamanDaftarGambar.length > 0) {
      let indeksHalamanAktif = 0;
      doc.switchToPage(halamanDaftarGambar[0]);
      doc.font(fontIsi).fontSize(ukuranIsi);
      let yGbr = yBarisDaftarGambar;
      for (const entri of entriDaftarGambar) {
        if (yGbr + TINGGI_BARIS_GAMBAR > doc.page.height - margin.bottom) {
          indeksHalamanAktif = Math.min(indeksHalamanAktif + 1, halamanDaftarGambar.length - 1);
          doc.switchToPage(halamanDaftarGambar[indeksHalamanAktif]);
          yGbr = margin.top;
        }
        tulisBarisDaftarIsi(doc, {
          judul: satuBaris(`${rtl ? "الشكل" : "Gambar"} ${entri.label}: ${entri.keterangan}`),
          labelHalaman: labelHalaman(entri.indeksHalaman),
          x: margin.left,
          width: lebarHalaman,
          y: yGbr,
          rtl,
        });
        yGbr += TINGGI_BARIS_GAMBAR;
      }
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
