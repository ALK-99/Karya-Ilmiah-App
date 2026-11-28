const PptxGenJS = require("pptxgenjs");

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

  const slideJudul = pptx.addSlide();
  slideJudul.addText(dataKarya.judul || "(Judul belum diisi)", {
    x: 0.5, y: 1.8, w: 9, h: 1.5, align: "center", fontSize: 28, bold: true, fontFace: fontNama,
  });
  slideJudul.addText(
    `${dataKarya.penulis || ""}${dataKarya.nim ? " (" + dataKarya.nim + ")" : ""}\n${dataKarya.institusi || ""}`,
    { x: 0.5, y: 3.4, w: 9, h: 1, align: "center", fontSize: 16, fontFace: fontNama }
  );

  for (const bab of dataKarya.bab) {
    const slide = pptx.addSlide();
    slide.addText([bab.nomor, bab.judul].filter(Boolean).join(rtl ? " - " : " - "), {
      x: 0.5, y: 0.3, w: 9, h: 0.8, fontSize: 22, bold: true, fontFace: fontNama, align: rtl ? "right" : "left",
    });

    const poin = (bab.paragraf && bab.paragraf.length > 0 ? bab.paragraf : ["(Isi BAB ini belum ditulis.)"])
      .map((teks) => ({ text: teks.length > 160 ? teks.slice(0, 157) + "..." : teks }));

    slide.addText(poin, {
      x: 0.5, y: 1.2, w: 9, h: 4, fontSize: 14, fontFace: fontNama, bullet: true, valign: "top", align: alignIsi,
    });
  }

  await pptx.writeFile({ fileName: outputPath });
  return outputPath;
}

module.exports = { renderPptx };
