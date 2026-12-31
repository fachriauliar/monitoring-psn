const { PDFDocument, registerStdFonts } = require("pdfkit");
const Helvetica = require("pdfkit/standard-fonts/Helvetica");
const HelveticaBold = require("pdfkit/standard-fonts/HelveticaBold");

// Registrasi font standar sebelum dokumen PDF dibuat.
registerStdFonts(Helvetica, HelveticaBold);

module.exports = PDFDocument;
