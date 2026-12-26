(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'id,name,city,total,paid,code',
    '1,Ana Ruiz,Lisbon,1240.5,true,007',
    '2,Ben Carter,Berlin,980,false,042',
    '3,Cara Diaz,Milan,500,true,113'
  ].join('\n');

  var state = { rows: null, json: null, fileName: 'data', forcePretty: false };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function render() {
    if (!state.rows) return;
    var out = CSV2JSON.buildOutput(state.rows, {
      nest: $('nest').checked,
      readTypes: $('types').checked,
      pretty: $('pretty').checked,
      prettyLimit: state.forcePretty ? Infinity : CSV2JSON.PRETTY_LIMIT
    });

    if (out.error) {
      $('summary').innerHTML = '<span class="warn">' + escapeHtml(out.error) + '</span>';
      $('json').value = '';
      state.json = null;
      $('download').disabled = true;
      return;
    }

    $('summary').innerHTML = '<span class="count">' + out.rowCount + '</span> object' + (out.rowCount === 1 ? '' : 's') +
      ', <span class="count">' + out.columns.length + '</span> column' + (out.columns.length === 1 ? '' : 's') + '.';

    // The box shows a preview on a big file so the page never looks hung, while the download and
    // the copy button always carry the whole thing.
    $('json').value = out.preview;
    state.json = out.json;
    $('download').disabled = false;

    var notes = [];
    if (out.previewTruncated) {
      notes.push('The box shows the first ' + Math.round(CSV2JSON.PREVIEW_LIMIT / 1000) + 'k characters of ' +
        Math.round(out.json.length / 1000) + 'k. The download and Copy take the whole thing.');
    }
    if (out.prettySkipped) {
      notes.push('Written compact because the file is large.');
      $('pretty-force').classList.remove('hidden');
    } else {
      $('pretty-force').classList.add('hidden');
    }
    $('json-note').textContent = notes.join(' ');
  }

  function load(text, name) {
    var rows = CSV2JSON.parseCsv(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    if (name) state.fileName = name.replace(/\.(csv|txt)$/i, '');
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = CSV2JSON.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });
  $('sample').addEventListener('click', function () { load(SAMPLE, 'sample.csv'); });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted');
  });

  ['nest', 'types', 'pretty'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      if (id === 'pretty' && this.checked) state.forcePretty = false;
      render();
    });
  });

  $('pretty-force').addEventListener('click', function () {
    state.forcePretty = true;
    render();
  });

  $('download').addEventListener('click', function () {
    if (!state.json) return;
    var blob = new Blob([state.json], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('copy').addEventListener('click', function () {
    if (!state.json) return;
    var button = this;
    navigator.clipboard.writeText(state.json).then(function () {
      button.textContent = 'Copied';
      setTimeout(function () { button.textContent = 'Copy the JSON'; }, 1500);
    }).catch(function () {
      button.textContent = 'Select it above and copy';
    });
  });

  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.json = null;
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
