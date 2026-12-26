/* Run with: node test.js */
const assert = require('assert');
const C = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

const CSV = [
  'id,name,city,total,paid,note',
  '1,Ana Ruiz,Lisbon,1240.5,true,"said ""hi"", then left"',
  '2,Ben Carter,Berlin,980,false,',
  '3,Cara Diaz,Milan,500,true,plain'
].join('\n');

test('one object per row, keyed by the header', () => {
  const out = C.csvToJson(CSV);
  assert.strictEqual(out.error, null);
  assert.strictEqual(out.rowCount, 3);
  assert.deepStrictEqual(out.data[0], {
    id: 1,
    name: 'Ana Ruiz',
    city: 'Lisbon',
    total: 1240.5,
    paid: true,
    note: 'said "hi", then left'
  });
});

test('empty cells become null, not empty strings', () => {
  const out = C.csvToJson(CSV);
  assert.strictEqual(out.data[1].note, null);
});

test('numbers are read as numbers', () => {
  const out = C.csvToJson(CSV);
  assert.strictEqual(typeof out.data[0].id, 'number');
  assert.strictEqual(typeof out.data[0].total, 'number');
});

test('true and false become booleans', () => {
  const out = C.csvToJson(CSV);
  assert.strictEqual(out.data[0].paid, true);
  assert.strictEqual(out.data[1].paid, false);
});

test('reading types can be turned off, and then everything is text', () => {
  const out = C.csvToJson(CSV, { readTypes: false });
  assert.strictEqual(out.data[0].id, '1');
  assert.strictEqual(out.data[0].paid, 'true');
});

test('leading zeros stay text, because they are part of the value', () => {
  const out = C.csvToJson('code,city\n007,Lisbon\n');
  assert.strictEqual(out.data[0].code, '007');
});

test('a real number with a decimal is still a number', () => {
  const out = C.csvToJson('v\n0.5\n');
  assert.strictEqual(out.data[0].v, 0.5);
});

test('zero is zero, not null', () => {
  const out = C.csvToJson('v\n0\n');
  assert.strictEqual(out.data[0].v, 0);
});

test('dotted headers can become nested objects', () => {
  const out = C.csvToJson('customer.name,customer.city\nAna,Lisbon\n', { nest: true });
  assert.deepStrictEqual(out.data[0], { customer: { name: 'Ana', city: 'Lisbon' } });
});

test('without nesting the dotted header stays a flat key', () => {
  const out = C.csvToJson('customer.name,customer.city\nAna,Lisbon\n');
  assert.deepStrictEqual(out.data[0], { 'customer.name': 'Ana', 'customer.city': 'Lisbon' });
});

test('duplicate headers get a suffix instead of overwriting each other', () => {
  const out = C.csvToJson('name,name,name\nA,B,C\n');
  assert.deepStrictEqual(out.data[0], { name: 'A', name_2: 'B', name_3: 'C' });
});

test('blank headers are named by position', () => {
  const out = C.csvToJson('name,,city\nA,B,C\n');
  assert.deepStrictEqual(Object.keys(out.data[0]), ['name', 'column_2', 'city']);
});

test('semicolon files are detected', () => {
  const out = C.csvToJson('a;b\n1;2\n');
  assert.deepStrictEqual(out.data[0], { a: 1, b: 2 });
});

test('pipe separated files are detected', () => {
  const out = C.csvToJson('a|b\n1|2\n');
  assert.deepStrictEqual(out.data[0], { a: 1, b: 2 });
});

test('a byte order mark at the start does not corrupt the first header', () => {
  const out = C.csvToJson('\uFEFFid,name\n1,Ana\n');
  assert.deepStrictEqual(Object.keys(out.data[0]), ['id', 'name']);
});

test('quoted fields with newlines inside are kept together', () => {
  const out = C.csvToJson('id,note\n1,"line one\nline two"\n');
  assert.strictEqual(out.data[0].note, 'line one\nline two');
});

test('short rows leave the missing fields null', () => {
  const out = C.csvToJson('a,b,c\n1,2\n');
  assert.deepStrictEqual(out.data[0], { a: 1, b: 2, c: null });
});

test('the json text is pretty printed by default and compact on request', () => {
  const pretty = C.csvToJson('a\n1\n');
  assert.ok(pretty.json.indexOf('\n  ') > -1);
  const compact = C.csvToJson('a\n1\n', { pretty: false });
  assert.strictEqual(compact.json, '[{"a":1}]');
});

test('a header-only file is reported rather than producing an empty array', () => {
  const out = C.csvToJson('a,b\n');
  assert.ok(out.error && /header/.test(out.error));
});

test('empty input is reported', () => {
  const out = C.csvToJson('');
  assert.ok(out.error);
});

test('the column list is returned for the page to show', () => {
  const out = C.csvToJson(CSV);
  assert.deepStrictEqual(out.columns, ['id', 'name', 'city', 'total', 'paid', 'note']);
});

test('a cell holding a comma or a line break stays in one field', () => {
  const text = 'name,note,amount\n"Ruiz, Ana","line one\nline two",1240.50\nBen,plain,340\n';
  const out = C.csvToJson(text);
  assert.strictEqual(out.rowCount, 2);
  assert.strictEqual(out.data[0].name, 'Ruiz, Ana');
  assert.strictEqual(out.data[0].note, 'line one\nline two');
  assert.strictEqual(out.data[1].amount, 340);
});

test('parsed rows can be turned into JSON without going back through text', () => {
  const rows = C.parseCsv('name,note\n"Ruiz, Ana","a, b"\n');
  const out = C.rowsToJson(rows, {});
  assert.strictEqual(out.rowCount, 1);
  assert.strictEqual(out.data[0].note, 'a, b');
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = C.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = C.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

test('a small file is pretty-printed', () => {
  const rows = [['a', 'b'], ['1', '2']];
  const out = C.buildOutput(rows, { pretty: true });
  assert.strictEqual(out.pretty, true);
  assert.strictEqual(out.prettySkipped, false);
  assert.ok(out.json.indexOf('\n') > -1);
});

test('a large file falls back to compact and says so', () => {
  const rows = [['a', 'b'], ['1', '2']];
  const out = C.buildOutput(rows, { pretty: true, prettyLimit: 5 });
  assert.strictEqual(out.pretty, false);
  assert.strictEqual(out.prettySkipped, true);
  assert.strictEqual(out.json.indexOf('\n'), -1);
});

test('the box gets a preview on a big file but the download keeps everything', () => {
  const rows = [['a', 'b']];
  for (let i = 0; i < 6000; i++) rows.push([String(i), 'x'.repeat(40)]);
  const out = C.buildOutput(rows, { pretty: false, prettyLimit: 0 });
  assert.strictEqual(out.previewTruncated, true);
  assert.strictEqual(out.preview.length, C.PREVIEW_LIMIT);
  assert.ok(out.json.length > out.preview.length);
  assert.ok(out.json.indexOf('5999') > -1);
});

test('a file under the limit is not marked as skipped', () => {
  const rows = [['a'], ['1']];
  const out = C.buildOutput(rows, { pretty: true });
  assert.strictEqual(out.prettySkipped, false);
  assert.strictEqual(out.previewTruncated, false);
  assert.strictEqual(out.preview, out.json);
});

console.log('\n' + passed + ' checks passed');
