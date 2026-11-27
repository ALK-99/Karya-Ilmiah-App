const fs = require("fs");
const PDFDocument = require("pdfkit");

function cmToPt(cm) {
  return (cm / 2.54) * 72;
}

/**
 * Render dokumen ke file .pdf sesuai aturan template (dibuat langsung,
 * BUKAN hasil convert dari docx - jadi tidak butuh LibreOffice ter-install).
 */
function renderPdf(dataKarya, template, outputPath) {
  return new Promise((resolve, reject) => {
    const margin = {
      top: cmToPt(template.kertas.marginCm.atas),
      bottom: cmToPt(template.kertas.marginCm.bawah),
      left: cmToPt(template.kertas.marginCm.kiri),
      right: cmToPt(template.kertas.marginCm.kanan),
    };

    const doc = new PDFDocument({ size: "A4", margins: margin });
    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    doc.font("Times-Bold").fontSize(template.font.ukuranJudulBab);
    doc.text(dataKarya.judul || "(Judul belum diisi)", { align: "center" });
    doc.moveDown(0.5);

    doc.font("Times-Roman").fontSize(template.font.ukuranIsi);
    doc.text(
      `${dataKarya.penulis || ""} ${dataKarya.nim ? "(" + dataKarya.nim + ")" : ""}`,
      { align: "center" }
    );
    doc.text(dataKarya.institusi || "", { align: "center" });
    doc.moveDown(2);

    const lineGap = (template.spasiBaris - 1) * template.font.ukuranIsi * 0.9;

    for (const bab of dataKarya.bab) {
      doc.font("Times-Bold").fontSize(template.font.ukuranJudulBab);
      doc.text([bab.nomor, bab.judul].filter(Boolean).join("\n"), { align: "center" });
      doc.moveDown(0.5);

      doc.font("Times-Roman").fontSize(template.font.ukuranIsi);
      const isiParagraf =
        bab.paragraf && bab.paragraf.length > 0 ? bab.paragraf : ["(Isi BAB ini belum ditulis.)"];

      for (const teks of isiParagraf) {
        doc.text(teks, { align: "justify", lineGap });
        doc.moveDown(0.5);
      }
      doc.moveDown(1);
    }

    doc.end();
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

module.exports = { renderPdf };
