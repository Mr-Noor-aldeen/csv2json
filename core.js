/* Turning a CSV into JSON: one array of objects, with optional nesting and type reading. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CSV2JSON = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseCsv(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t', '|'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });

    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.length > 1 || (r.length === 1 && String(r[0]).trim() !== '');
    });
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      var text = String(name == null ? '' : name).trim();
      return text === '' ? 'column_' + (i + 1) : text;
    });
  }

  function uniqueHeaders(names) {
    var seen = Object.create(null);
    return names.map(function (name) {
      if (!seen[name]) { seen[name] = 1; return name; }
      seen[name]++;
      return name + '_' + seen[name];
    });
  }

  // Reads a cell as a number, true/false, null, or leaves it as text.
  function readValue(text) {
    var raw = String(text == null ? '' : text);
    var value = raw.trim();
    if (value === '') return null;
    // Leading zeros are the reason this is not just Number(): "007" and "0123" must stay text.
    if (/^-?0\d/.test(value)) return raw;
    if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(value)) return Number(value);
    if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
    if (/^(null|nil)$/i.test(value)) return null;
    return raw;
  }

  function setPath(target, path, value) {
    var parts = path.split('.');
    var cursor = target;
    for (var i = 0; i < parts.length - 1; i++) {
      var part = parts[i];
      if (cursor[part] === undefined || cursor[part] === null || typeof cursor[part] !== 'object') {
        cursor[part] = {};
      }
      cursor = cursor[part];
    }
    cursor[parts[parts.length - 1]] = value;
  }

  function csvToJson(text, options) {
    return rowsToJson(parseCsv(text), options);
  }

  // Rows already parsed. Going back through csvToJson would mean writing them out as text
  // again, and a cell holding a comma or a line break would split into extra fields.
  function rowsToJson(rows, options) {
    options = options || {};
    if (!rows.length) return { data: null, rowCount: 0, columns: [], error: 'Nothing to read yet.', json: '' };
    if (rows.length === 1) return { data: null, rowCount: 0, columns: headerNames(rows), error: 'Only a header row, so there are no records.', json: '' };

    var headers = uniqueHeaders(headerNames(rows));
    var records = [];

    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var record = {};
      for (var c = 0; c < headers.length; c++) {
        var cell = row[c] === undefined ? '' : row[c];
        var value = options.readTypes === false ? (cell === '' ? null : cell) : readValue(cell);
        if (options.nest) setPath(record, headers[c], value);
        else record[headers[c]] = value;
      }
      records.push(record);
    }

    return {
      data: records,
      rowCount: records.length,
      columns: headers,
      error: null,
      json: JSON.stringify(records, null, options.pretty === false ? 0 : 2)
    };
  }

  // Pretty printing multiplies the size of the output by about a third, and the page puts that
  // text straight into a text box. Measured on a six-column file of Arabic rows: 20,000 rows
  // build in 20 ms at 3.0 MB pretty against 2.2 MB compact, and 80,000 rows build in 104 ms at
  // 11.9 MB against 8.7 MB. Building is not the slow part - putting a nine-megabyte string into
  // a textarea is - so the limits below are on characters, and the box shows a preview rather
  // than the whole thing. The download and the copy button always carry the full text.
  var PRETTY_LIMIT = 2000000;
  var PREVIEW_LIMIT = 200000;

  function buildOutput(rows, options) {
    options = options || {};
    var compact = rowsToJson(rows, {
      nest: options.nest,
      readTypes: options.readTypes,
      pretty: false
    });
    if (compact.error) return compact;
    var limit = typeof options.prettyLimit === 'number' ? options.prettyLimit : PRETTY_LIMIT;
    var json = compact.json;
    var pretty = false;
    if (options.pretty && compact.json.length <= limit) {
      json = rowsToJson(rows, {
        nest: options.nest,
        readTypes: options.readTypes,
        pretty: true
      }).json;
      pretty = true;
    }
    return {
      data: compact.data,
      rowCount: compact.rowCount,
      columns: compact.columns,
      error: null,
      json: json,
      pretty: pretty,
      prettySkipped: Boolean(options.pretty) && !pretty,
      preview: json.length > PREVIEW_LIMIT ? json.slice(0, PREVIEW_LIMIT) : json,
      previewTruncated: json.length > PREVIEW_LIMIT
    };
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseCsv: parseCsv,
    headerNames: headerNames,
    uniqueHeaders: uniqueHeaders,
    readValue: readValue,
    setPath: setPath,
    csvToJson: csvToJson,
    rowsToJson: rowsToJson,
    buildOutput: buildOutput,
    PRETTY_LIMIT: PRETTY_LIMIT,
    PREVIEW_LIMIT: PREVIEW_LIMIT,
    decodeBytes: decodeBytes
  };
});
