// A one-shot module worker. Only the converted catalogs cross back to the page.
import {loadPyodide} from './pyodide.mjs';

async function loadLocal(name) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw new Error('Importer files unavailable');
  return response.arrayBuffer();
}

async function convert({file, basePack}) {
  const [wasm, archive, python, exporter] = await Promise.all([
    loadLocal('catalogs.wasm'), file.arrayBuffer(),
    loadPyodide({indexURL: new URL('./', import.meta.url).href}),
    loadLocal('exporter.zip'),
  ]);
  const {instance} = await WebAssembly.instantiate(wasm);
  const {reserve_input, convert, output_size, memory} = instance.exports;
  const input = reserve_input(archive.byteLength);
  new Uint8Array(memory.buffer, input, archive.byteLength).set(new Uint8Array(archive));
  const start = convert();
  if (!start) throw new Error('Unsupported installation');
  const data = new DataView(memory.buffer, start, output_size());
  const decoder = new TextDecoder();
  const bytes = (offset, size) => new Uint8Array(data.buffer, start + offset, size);
  for (let at = 0; at < data.byteLength;) {
    const length = data.getUint32(at, true);
    const size = data.getUint32(at + 4, true);
    at += 8;
    const path = '/input/' + decoder.decode(bytes(at, length));
    at += length;
    python.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
    python.FS.writeFile(path, bytes(at, size));
    at += size;
  }
  python.unpackArchive(exporter, 'zip', {extractDir: '/converter'});
  python.FS.writeFile('/base.pck', new Uint8Array(basePack));
  python.runPython(`
import sys
from pathlib import Path
sys.path.insert(0, '/converter')
from catalog_pack import assemble
assemble(Path('/base.pck'), Path('/input'), Path('/converter/evils_doom'), Path('/local.pck'))
`);
  return python.FS.readFile('/local.pck').buffer;
}

self.onmessage = async ({data}) => {
  try {
    const pack = await convert(data);
    self.postMessage({pack}, [pack]);
  } catch (error) {
    self.postMessage({error: error.message});
  } finally {
    self.close();
  }
};
