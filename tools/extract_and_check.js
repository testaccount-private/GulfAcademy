const fs = require('fs');
const path = require('path');
const htmlPath = path.resolve(__dirname, '..', 'index.html');
const outPath = path.resolve(__dirname, '..', 'debug_index_script.js');
const html = fs.readFileSync(htmlPath, 'utf8');
const start = html.indexOf('<script>');
const end = html.lastIndexOf('</script>');
if(start === -1 || end === -1){
  console.error('Could not find <script> ... </script> in index.html');
  process.exit(2);
}
const script = html.substring(start + '<script>'.length, end);
fs.writeFileSync(outPath, script, 'utf8');
console.log('Wrote extracted script to', outPath);
console.log('Now running: node --check', outPath);
const { spawnSync } = require('child_process');
const res = spawnSync(process.execPath, ['--check', outPath], { stdio: 'inherit' });
process.exit(res.status);
