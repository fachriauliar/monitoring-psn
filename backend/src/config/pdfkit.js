const PDFDocument = require("pdfkit");
const { registerStdFonts } = PDFDocument;

// Memuat font standar secara eksplisit agar tersedia di Vercel.
const Helvetica = require("pdfkit/standard-fonts/Helvetica");
const HelveticaBold = require("pdfkit/standard-fonts/HelveticaBold");

// Registrasi font sebelum dokumen PDF dibuat.
registerStdFonts(Helvetica, HelveticaBold);

module.exports = PDFDocument;
