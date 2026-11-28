const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const { tulisParagrafRtl, teksSatuBarisRtl } = require("./rtlLayout");

const FONT_DIR = path.join(__dirname, "..", "..", "assets", "fonts");
const AMIRI_REGULAR = path.join(FONT_DIR, "Amiri-Regular.ttf");
const AMIRI_BOLD = path.join(FONT_DIR, "Amiri-Bold.ttf");

function cmToPt(cm) {
  return (cm / 2.54) * 72;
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

    const doc = new PDFDocument({ size: "A4", margins: margin });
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

    function satuBaris(teks) {
      return rtl ? teksSatuBarisRtl(teks) : teks;
    }

    doc.font(fontTebal).fontSize(template.font.ukuranJudulBab);
    doc.text(satuBaris(dataKarya.judul || "(Judul belum diisi)"), { align: "center" });
    doc.moveDown(0.5);

    doc.font(fontIsi).fontSize(template.font.ukuranIsi);
    doc.text(
      satuBaris(`${dataKarya.penulis || ""} ${dataKarya.nim ? "(" + dataKarya.nim + ")" : ""}`),
      { align: "center" }
    );
    doc.text(satuBaris(dataKarya.institusi || ""), { align: "center" });
    doc.moveDown(2);

    const lineGap = (template.spasiBaris - 1) * template.font.ukuranIsi * 0.9;

    for (const bab of dataKarya.bab) {
      doc.font(fontTebal).fontSize(template.font.ukuranJudulBab);
      doc.text(satuBaris([bab.nomor, bab.judul].filter(Boolean).join(rtl ? " - " : "\n")), {
        align: "center",
      });
      doc.moveDown(0.5);

      doc.font(fontIsi).fontSize(template.font.ukuranIsi);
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

    doc.end();
    stream.on("finish", () => resolve(outputPath));
    stream.on("error", reject);
  });
}

module.exports = { renderPdf };
