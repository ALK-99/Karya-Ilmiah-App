const PptxGenJS = require("pptxgenjs");
const { buatPencatatKutipan, prosesTeksKutipan } = require("./kutipanHelper");

const LABEL_JENIS = {
  skripsi: "SKRIPSI",
  tesis: "TESIS",
  disertasi: "DISERTASI",
  jurnal: "ARTIKEL JURNAL",
  makalah: "MAKALAH",
};

/**
 * Render ringkasan BAB jadi draf slide presentasi sidang (1 slide per BAB).
 * Ini kerangka otomatis - isi slide tetap perlu dirapikan manual oleh user.
 *
 * Catatan RTL (Arab): PowerPoint/Impress sudah otomatis menerapkan algoritma
 * bidirectional text sendiri saat MENAMPILKAN teks apa pun (tidak perlu
 * flag khusus dari pptxgenjs) - ini sudah dibuktikan lewat konversi
 * LibreOffice->PDF->tangkapan layar. Yang kita atur manual di sini cuma
 * font (Amiri) dan perataan (align kanan) supaya tampilannya pas.
 */
async function renderPptx(dataKarya, template, outputPath) {
  const rtl = template.arahTeks === "rtl";
  const fontNama = rtl ? template.font.fontGantiOpenSource || template.font.nama : template.font.nama;
  const alignIsi = rtl ? "right" : "left";

  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "A4ish", width: 10, height: 5.63 });
  pptx.layout = "A4ish";

  const tahun = dataKarya.tahun || String(new Date().getFullYear());
  const labelJenis = LABEL_JENIS[dataKarya.jenis] || "";

  // ---------- Slide 1: sampul ----------
  const slideJudul = pptx.addSlide();
  if (labelJenis) {
    slideJudul.addText(labelJenis, {
      x: 0.5, y: 1.1, w: 9, h: 0.5, align: "center", fontSize: 16, bold: true, fontFace: fontNama,
    });
  }
  slideJudul.addText(dataKarya.judul || "(Judul belum diisi)", {
    x: 0.5, y: 1.7, w: 9, h: 1.5, align: "center", fontSize: 26, bold: true, fontFace: fontNama,
  });
  slideJudul.addText(
    `${dataKarya.penulis || ""}${dataKarya.nim ? " (" + dataKarya.nim + ")" : ""}\n${dataKarya.institusi || ""}\n${tahun}`,
    { x: 0.5, y: 3.4, w: 9, h: 1.3, align: "center", fontSize: 16, fontFace: fontNama }
  );

  // ---------- Slide 2: daftar isi ----------
  // Nomor slide tujuan DIHITUNG, bukan ditaksir - urutannya baku (1 slide
  // sampul, 1 slide daftar isi ini sendiri, lalu 1 slide per BAB berurutan)
  // jadi slide BAB ke-n SELALU ada di slide nomor (n + 2). Tidak butuh trik
  // "render lalu balik lagi" seperti di PDF/DOCX karena PowerPoint tidak
  // punya reflow halaman - 1 BAB = 1 slide, pasti dan selalu.
  const slideDaftarIsi = pptx.addSlide();
  slideDaftarIsi.addText(rtl ? "الفهرس" : "DAFTAR ISI", {
    x: 0.5, y: 0.3, w: 9, h: 0.7, align: "center", fontSize: 22, bold: true, fontFace: fontNama,
  });
  const entriDaftarIsi = dataKarya.bab.map((bab, i) => ({
    text: `${[bab.nomor, bab.judul].filter(Boolean).join(rtl ? " - " : " - ")}  —  ${rtl ? "الشريحة" : "Slide"} ${i + 3}\n`,
  }));
  slideDaftarIsi.addText(entriDaftarIsi, {
    x: 0.7, y: 1.2, w: 8.6, h: 4, fontSize: 16, fontFace: fontNama, align: rtl ? "right" : "left", valign: "top",
  });

  // Satu pencatat kutipan utk SELURUH presentasi - lihat kutipanHelper.js
  // utk sintaks penanda [[kutip:...]] yang diketik di kotak isi BAB.
  const pencatatKutipan = buatPencatatKutipan(template.sistemKutipan);
  const modeCatatanKaki = template.sistemKutipan !== "bodynote-apa";
  const semuaCatatanKaki = []; // dikumpulkan lintas-BAB, ditampilkan 1 slide di akhir

  for (const bab of dataKarya.bab) {
    const slide = pptx.addSlide();
    slide.addText([bab.nomor, bab.judul].filter(Boolean).join(rtl ? " - " : " - "), {
      x: 0.5, y: 0.3, w: 9, h: 0.8, fontSize: 22, bold: true, fontFace: fontNama, align: rtl ? "right" : "left",
    });

    // Penanda kutipan diproses SEBELUM dipotong 160 karakter - supaya
    // penanda [[kutip:...]] tidak pernah terpotong jadi teks rusak.
    const poin = (bab.paragraf && bab.paragraf.length > 0 ? bab.paragraf : ["(Isi BAB ini belum ditulis.)"])
      .map((teksAsli) => {
        const teks = prosesTeksKutipan(teksAsli, pencatatKutipan, template.sistemKutipan, (nomor, teksCatatan) =>
          semuaCatatanKaki.push({ nomor, teksCatatan })
        );
        return { text: teks.length > 160 ? teks.slice(0, 157) + "..." : teks };
      });

    slide.addText(poin, {
      x: 0.5, y: 1.2, w: 9, h: 4, fontSize: 14, fontFace: fontNama, bullet: true, valign: "top", align: alignIsi,
    });
  }

  // ---------- Slide terakhir: catatan kaki ATAU daftar pustaka ----------
  // Satu slide konsolidasi di akhir (bukan per-BAB) - lebih sederhana dan
  // tetap akurat karena nomor catatan ([1], [2], ...) sudah tertulis di
  // slide isi masing-masing, jadi pembaca tinggal mencocokkan ke sini.
  if (modeCatatanKaki && semuaCatatanKaki.length > 0) {
    const slideCatatan = pptx.addSlide();
    slideCatatan.addText(rtl ? "الهوامش" : "CATATAN KAKI", {
      x: 0.5, y: 0.3, w: 9, h: 0.7, align: "center", fontSize: 22, bold: true, fontFace: fontNama,
    });
    slideCatatan.addText(
      // breakLine:true per entri (BUKAN "\n" manual disisipkan ke teks) -
      // supaya tiap catatan jadi PARAGRAF SUNGGUHAN (<a:p> terpisah) di
      // XML, bukan satu paragraf raksasa berisi newline mentah. Sempat
      // dicoba pakai "\n" manual - hasilnya tetap tampil pecah baris di
      // layar, TAPI XML-nya jadi rusak (satu <a:p> memuat beberapa
      // <a:pPr algn="r"> duplikat, tidak valid per skema OOXML), dan
      // akibatnya LibreOffice malah merender rata KIRI walau kode minta
      // rata kanan - terbukti lewat pembongkaran XML + tangkapan layar
      // nyata sebelum perbaikan ini.
      semuaCatatanKaki.map((c) => ({
        text: `${c.nomor}. ${c.teksCatatan}`,
        options: { breakLine: true },
      })),
      { x: 0.7, y: 1.2, w: 8.6, h: 4, fontSize: 13, fontFace: fontNama, align: alignIsi, valign: "top" }
    );
  } else if (!modeCatatanKaki) {
    const pustaka = pencatatKutipan.daftarPustaka();
    const slidePustaka = pptx.addSlide();
    slidePustaka.addText(rtl ? "المراجع" : "DAFTAR PUSTAKA", {
      x: 0.5, y: 0.3, w: 9, h: 0.7, align: "center", fontSize: 22, bold: true, fontFace: fontNama,
    });
    slidePustaka.addText(
      pustaka.length > 0
        ? pustaka.map((e) => ({ text: e, options: { breakLine: true } }))
        : [{ text: rtl ? "(لا توجد مراجع بعد)" : "(Belum ada rujukan yang ditandai di naskah.)" }],
      { x: 0.7, y: 1.2, w: 8.6, h: 4, fontSize: 14, fontFace: fontNama, align: alignIsi, valign: "top" }
    );
  }

  // Nomor slide di tiap slide (dihitung otomatis oleh PowerPoint/Impress
  // sendiri saat ditampilkan - bukan angka yang kita tulis manual, jadi
  // selalu akurat walau urutan slide berubah di kemudian hari).
  for (const slide of pptx.slides) {
    slide.slideNumber = { x: 9.5, y: 5.35, fontSize: 10, fontFace: fontNama, color: "666666" };
  }

  await pptx.writeFile({ fileName: outputPath });
  return outputPath;
}

module.exports = { renderPptx };
