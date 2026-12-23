// Junta src/ en un único index.html que funciona sin servidor.
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
let html = read('page.html');
for (const [tag, file] of [['ENGINE', 'engine.js'], ['HISTORY', 'history.js'], ['APP', 'app.js']]) html = html.replace(`/*${tag}*/`, () => read(file));
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
