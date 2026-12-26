# CSV to JSON

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

The other direction from [json2csv](https://mr-noor-aldeen.github.io/json2csv/): a spreadsheet export that has to become an array of objects for code.

https://mr-noor-aldeen.github.io/csv2json/

## What it does

- One object per row, keyed by the header row.
- Numbers become numbers, `true`/`false` become booleans, `null` and `nil` become null, an empty cell becomes null.
- `007` and `042` stay text: a leading zero is part of the value, and turning it into 7 is the bug people hit.
- A header row with repeated names gets a suffix (`name`, `name_2`) instead of silently overwriting.
- A blank header is named `column_2` by position.
- Dotted headers (`customer.city`) can be turned into nested objects, or left flat, with a checkbox.
- Comma, semicolon, tab and pipe separators are detected from the header line.
- A byte order mark at the start does not corrupt the first column name.
- Quoted fields with commas, quotes and newlines inside are read correctly.
- Short rows leave the missing fields null rather than shifting values.

## What it refuses to guess

A file with only a header row is reported as having no records. An empty paste is reported as empty. With type reading turned off, every value is a string, which is the right answer for exports of identifiers, phone numbers and account codes.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-nine checks: the basic conversion, empty cells as null, numbers as numbers, booleans, type reading off, leading zeros kept, decimals, zero versus null, nested dotted headers on and off, duplicate headers, blank headers, semicolon and pipe detection, a byte order mark, a quoted newline, short rows, pretty versus compact output, a header-only file, empty input, the column list, a cell holding a comma or a line break staying in one field, rows going straight to JSON without being written back out as text, pretty printing falling back to compact on a large file, and the box showing a preview while the download keeps every byte.
