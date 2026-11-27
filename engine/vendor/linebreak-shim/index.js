// Lihat package.json di folder ini untuk penjelasan kenapa shim ini ada.
const LineBreaker = require("linebreak-real");

module.exports = LineBreaker;
module.exports.LineBreaker = LineBreaker;
module.exports.default = LineBreaker;
