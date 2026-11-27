const PptxGenJS = require("pptxgenjs");

/**
 * Render ringkasan BAB jadi draf slide presentasi sidang (1 slide per BAB).
 * Ini kerangka otomatis - isi slide tetap perlu dirapikan manual oleh user.
 */
async function renderPptx(dataKarya, template, outputPath) {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "A4ish", width: 10, height: 5.63 });
  pptx.layout = "A4ish";

  const slideJudul = pptx.addSlide();
  slideJudul.addText(dataKarya.judul || "(Judul belum diisi)", {
    x: 0.5, y: 1.8, w: 9, h: 1.5, align: "center", fontSize: 28, bold: true, fontFace: template.font.nama,
  });
  slideJudul.addText(
    `${dataKarya.penulis || ""}${dataKarya.nim ? " (" + dataKarya.nim + ")" : ""}\n${dataKarya.institusi || ""}`,
    { x: 0.5, y: 3.4, w: 9, h: 1, align: "center", fontSize: 16, fontFace: template.font.nama }
  );

  for (const bab of dataKarya.bab) {
    const slide = pptx.addSlide();
    slide.addText([bab.nomor, bab.judul].filter(Boolean).join(" - "), {
      x: 0.5, y: 0.3, w: 9, h: 0.8, fontSize: 22, bold: true, fontFace: template.font.nama,
    });

    const poin = (bab.paragraf && bab.paragraf.length > 0 ? bab.paragraf : ["(Isi BAB ini belum ditulis.)"])
      .map((teks) => ({ text: teks.length > 160 ? teks.slice(0, 157) + "..." : teks }));

    slide.addText(poin, {
      x: 0.5, y: 1.2, w: 9, h: 4, fontSize: 14, fontFace: template.font.nama, bullet: true, valign: "top",
    });
  }

  await pptx.writeFile({ fileName: outputPath });
  return outputPath;
}

module.exports = { renderPptx };
