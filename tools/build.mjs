// Erstellt data.js aus dem DIGIWAY GeoJSON Paket (FC2 Wanderrouten, FC1 Sperrungen)
// Aufruf: node tools/build.mjs <Ordner mit FC1_latest.geojson und FC2_latest.geojson> <Ziel data.js> [Datenstand]
import fs from 'node:fs';
import readline from 'node:readline';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createCore, fc1HasClosure } = require('./build-core.js');

const [dir, outFile, stand = ''] = process.argv.slice(2);
if (!dir || !outFile) { console.error('Aufruf: node tools/build.mjs <ordner> <data.js> [stand]'); process.exit(1); }
const core = createCore();

async function eachFeature(file, filter, fn) {
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 20 }), crlfDelay: Infinity });
  let n = 0, used = 0;
  for await (let line of rl) {
    if (!line.startsWith('{ "type": "Feature"')) continue;
    n++;
    if (filter && !filter(line)) continue;
    line = line.trimEnd(); if (line.endsWith(',')) line = line.slice(0, -1);
    fn(JSON.parse(line)); used++;
  }
  return [n, used];
}

const t0 = Date.now();
const a = await eachFeature(`${dir}/FC2_latest.geojson`, null, f => core.addFC2(f));
const b = await eachFeature(`${dir}/FC1_latest.geojson`, fc1HasClosure, f => core.addFC1(f));
const data = core.finish({ stand, erstellt: stand });
const js = 'window.WW=' + JSON.stringify(data) + ';\n';
fs.writeFileSync(outFile, js);
console.log(`FC2 ${a[0]} Abschnitte, FC1 ${b[0]} Abschnitte davon ${b[1]} mit Sperrung`);
console.log(`${data.routes.length} Routen, ${data.closures.length} Sperrungen, ${(js.length / 1e6).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (data.routes.length < 100) { console.error('Zu wenige Routen, data.js wird nicht übernommen'); process.exit(2); }
