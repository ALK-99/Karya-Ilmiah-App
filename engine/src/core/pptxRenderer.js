const PptxGenJS = require("pptxgenjs");
const { buatPencatatKutipan, prosesTeksKutipan } = require("./kutipanHelper");
const { muatGambar, hitungUkuranTampil, kumpulkanGambar } = require("./gambarHelper");
const { kumpulkanTabel } = require("./tabelHelper");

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
  // Kumpulan semua gambar (lintas BAB) + nomor slide tujuan tiap BAB/gambar -
  // SEMUA DIHITUNG dulu di sini (bukan ditaksir) sebelum satupun slide BAB
  // dibuat, karena kalau ada gambar, tiap BAB bisa makan LEBIH dari 1 slide
  // (1 slide isi + 1 slide per gambar di BAB itu) - jadi nomor slide BAB ke-n
  // tidak lagi selalu "n+2" begitu saja seperti sebelum fitur gambar ada.
  const semuaGambar = kumpulkanGambar(dataKarya.bab);
  const adaGambar = semuaGambar.length > 0;
  const semuaTabel = kumpulkanTabel(dataKarya.bab);
  const adaTabel = semuaTabel.length > 0;
  // 1=sampul, 2=daftar isi, (+1 kalau ada slide daftar gambar), (+1 kalau
  // ada slide daftar tabel - ditaruh TEPAT SETELAH daftar gambar, sama
  // urutannya dgn docx/pdf).
  let nomorSlideBerjalan = 2 + (adaGambar ? 1 : 0) + (adaTabel ? 1 : 0);
  const nomorSlideBab = [];
  const nomorSlideGambar = []; // urutan SAMA dgn semuaGambar (babIdx lalu urutan dalam bab - lihat gambarHelper.js)
  const nomorSlideTabel = []; // urutan SAMA dgn semuaTabel (babIdx lalu urutan dalam bab - lihat tabelHelper.js)
  dataKarya.bab.forEach((bab) => {
    nomorSlideBerjalan += 1;
    nomorSlideBab.push(nomorSlideBerjalan);
    // Urutan di dalam 1 BAB: slide isi BAB -> slide per Gambar -> slide per
    // Tabel - HARUS PERSIS SAMA dgn urutan slide yg benar-benar dibuat di
    // forEach bab loop di bawah, kalau tidak nomor di Daftar Gambar/Tabel
    // jadi salah tunjuk.
    (bab.gambar || []).forEach(() => {
      nomorSlideBerjalan += 1;
      nomorSlideGambar.push(nomorSlideBerjalan);
    });
    (bab.tabel || []).forEach(() => {
      nomorSlideBerjalan += 1;
      nomorSlideTabel.push(nomorSlideBerjalan);
    });
  });

  const slideDaftarIsi = pptx.addSlide();
  slideDaftarIsi.addText(rtl ? "الفهرس" : "DAFTAR ISI", {
    x: 0.5, y: 0.3, w: 9, h: 0.7, align: "center", fontSize: 22, bold: true, fontFace: fontNama,
  });
  const entriDaftarIsi = dataKarya.bab.map((bab, i) => ({
    text: `${[bab.nomor, bab.judul].filter(Boolean).join(rtl ? " - " : " - ")}  —  ${rtl ? "الشريحة" : "Slide"} ${nomorSlideBab[i]}\n`,
  }));
  slideDaftarIsi.addText(entriDaftarIsi, {
    x: 0.7, y: 1.2, w: 8.6, h: 4, fontSize: 16, fontFace: fontNama, align: rtl ? "right" : "left", valign: "top",
  });

  // ---------- Slide Daftar Gambar (kalau ada gambar) ----------
  // Ditaruh tepat setelah Daftar Isi, sama seperti posisi di docx/pdf.
  if (adaGambar) {
    const slideDaftarGambar = pptx.addSlide();
    slideDaftarGambar.addText(rtl ? "قائمة الأشكال" : "DAFTAR GAMBAR", {
      x: 0.5, y: 0.3, w: 9, h: 0.7, align: "center", fontSize: 22, bold: true, fontFace: fontNama,
    });
    const entriDaftarGambar = semuaGambar.map((g, i) => ({
      text: `${rtl ? "الشكل" : "Gambar"} ${g.label}: ${g.keterangan}  —  ${rtl ? "الشريحة" : "Slide"} ${nomorSlideGambar[i]}\n`,
    }));
    slideDaftarGambar.addText(entriDaftarGambar, {
      x: 0.7, y: 1.2, w: 8.6, h: 4, fontSize: 16, fontFace: fontNama, align: rtl ? "right" : "left", valign: "top",
    });
  }

  // ---------- Slide Daftar Tabel (kalau ada tabel) ----------
  if (adaTabel) {
    const slideDaftarTabel = pptx.addSlide();
    slideDaftarTabel.addText(rtl ? "قائمة الجداول" : "DAFTAR TABEL", {
      x: 0.5, y: 0.3, w: 9, h: 0.7, align: "center", fontSize: 22, bold: true, fontFace: fontNama,
    });
    const entriDaftarTabel = semuaTabel.map((t, i) => ({
      text: `${rtl ? "الجدول" : "Tabel"} ${t.label}: ${t.keterangan}  —  ${rtl ? "الشريحة" : "Slide"} ${nomorSlideTabel[i]}\n`,
    }));
    slideDaftarTabel.addText(entriDaftarTabel, {
      x: 0.7, y: 1.2, w: 8.6, h: 4, fontSize: 16, fontFace: fontNama, align: rtl ? "right" : "left", valign: "top",
    });
  }

  // Satu pencatat kutipan utk SELURUH presentasi - lihat kutipanHelper.js
  // utk sintaks penanda [[kutip:...]] yang diketik di kotak isi BAB.
  const pencatatKutipan = buatPencatatKutipan(template.sistemKutipan);
  const modeCatatanKaki = template.sistemKutipan !== "bodynote-apa";
  const semuaCatatanKaki = []; // dikumpulkan lintas-BAB, ditampilkan 1 slide di akhir

  dataKarya.bab.forEach((bab, babIdx) => {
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

    // ---------- Slide gambar (1 slide TERSENDIRI per gambar) ----------
    // Beda dari docx/pdf (gambar disisipkan DI DALAM alur teks BAB) - di
    // presentasi gambar perlu ruang sendiri supaya kelihatan jelas dari
    // jarak jauh saat sidang, jadi tiap gambar dikasih slide penuh langsung
    // setelah slide isi BAB-nya.
    (bab.gambar || []).forEach((g, i) => {
      const labelG = `${babIdx + 1}.${i + 1}`;
      const slideGbr = pptx.addSlide();
      let dataGbr;
      try {
        dataGbr = muatGambar(g.file);
      } catch (e) {
        // Sama seperti docx/pdf: 1 gambar gagal TIDAK BOLEH menggagalkan
        // seluruh ekspor - tampilkan slide peringatan, lanjut ke gambar
        // berikutnya. Nomor slide yg sudah dihitung di pre-pass di atas
        // tetap akurat krn slide ini tetap dibuat (cuma isinya beda).
        slideGbr.addText(`[PERINGATAN] ${e.message}`, {
          x: 0.7, y: 2, w: 8.6, h: 1.5, align: "center", valign: "top", fontSize: 14, fontFace: fontNama, color: "B00000",
        });
        return;
      }
      // Satuan hitungUkuranTampil() di sini INCH (lebar layout "A4ish" 10in,
      // tinggi 5.63in) - lihat gambarHelper.js: fungsinya cuma menjaga
      // proporsi, satuannya ikut nilai maks yang kita kasih.
      const { lebar, tinggi } = hitungUkuranTampil(dataGbr.lebarAsli, dataGbr.tinggiAsli, 8, 3.7);
      const mimeGbr = dataGbr.tipe === "jpg" ? "jpeg" : dataGbr.tipe; // "image/jpg" bukan MIME baku
      slideGbr.addImage({
        data: `data:image/${mimeGbr};base64,${dataGbr.buffer.toString("base64")}`,
        x: (10 - lebar) / 2,
        y: 0.5,
        w: lebar,
        h: tinggi,
      });
      slideGbr.addText(`${rtl ? "الشكل" : "Gambar"} ${labelG}: ${g.keterangan || ""}`, {
        x: 0.5, y: 0.5 + tinggi + 0.15, w: 9, h: 0.6, align: "center", bold: true, fontSize: 14, fontFace: fontNama,
      });
    });

    // ---------- Slide tabel (1 slide TERSENDIRI per tabel) ----------
    // Sama alasan dgn gambar: butuh ruang sendiri biar kebaca jelas dari
    // jarak jauh saat sidang. Dibuat PERSIS SETELAH slide-slide gambar BAB
    // ini (urutan harus sama dgn pre-pass nomorSlideTabel di atas).
    (bab.tabel || []).forEach((t, i) => {
      const labelT = `${babIdx + 1}.${i + 1}`;
      const kolom = t.kolom || [];
      const barisData = t.baris || [];
      const slideTbl = pptx.addSlide();
      if (kolom.length === 0) {
        // Tabel tanpa kolom (data cacat dari GUI) - slide TETAP dibuat
        // (supaya nomor slide hasil pre-pass di atas tetap akurat), tapi
        // badan tabel dilewati & diganti pesan peringatan, bukan crash.
        slideTbl.addText(`[PERINGATAN] Tabel "${t.keterangan || labelT}" tidak punya kolom - dilewati.`, {
          x: 0.7, y: 2, w: 8.6, h: 1.5, align: "center", valign: "top", fontSize: 14, fontFace: fontNama, color: "B00000",
        });
        return;
      }

      // Urutan kolom DIBALIK utk Arab - sama pola dgn pdfRenderer.js
      // (urutanKolom) dan docxRenderer.js (visuallyRightToLeft), supaya
      // kolom logis pertama tampil di sisi KANAN pada versi Arab.
      const urutanKolom = rtl ? [...kolom.keys()].reverse() : [...kolom.keys()];
      const warnaHeader = "E8E3D8";
      const opsiSelHeader = {
        bold: true,
        fill: { color: warnaHeader },
        align: "center",
        valign: "middle",
        fontFace: fontNama,
        fontSize: 13,
        color: "1a1a1a",
      };
      const opsiSelData = {
        align: "center",
        valign: "middle",
        fontFace: fontNama,
        fontSize: 12,
        color: "1a1a1a",
      };
      const barisHeader = urutanKolom.map((kIdx) => ({ text: String(kolom[kIdx] ?? ""), options: opsiSelHeader }));
      const barisTabelPptx = [
        barisHeader,
        ...barisData.map((r) => urutanKolom.map((kIdx) => ({ text: String(r[kIdx] ?? ""), options: opsiSelData }))),
      ];
      const lebarKolomIn = 8.6 / kolom.length;
      slideTbl.addTable(barisTabelPptx, {
        x: (10 - 8.6) / 2,
        y: 1.0,
        w: 8.6,
        colW: new Array(kolom.length).fill(lebarKolomIn),
        border: { type: "solid", color: "999999", pt: 0.75 },
        autoPage: false, // tabel di slide selalu 1 badan utuh, TIDAK dibelah pptxgenjs ke slide tambahan (beda dari badan teks BAB yg bisa overflow) - supaya nomor slide hasil pre-pass tetap akurat
      });
      slideTbl.addText(`${rtl ? "الجدول" : "Tabel"} ${labelT}: ${t.keterangan || ""}`, {
        x: 0.5, y: 0.3, w: 9, h: 0.6, align: "center", bold: true, fontSize: 16, fontFace: fontNama,
      });
    });
  });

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
