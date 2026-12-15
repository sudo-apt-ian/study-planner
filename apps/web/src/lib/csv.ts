export interface ParsedCsvCard {
  front: string;
  back: string;
  tags: string[];
}

export interface CsvParseResult {
  cards: ParsedCsvCard[];
  errors: string[];
}

/**
 * RFC 4180 compliant CSV parser (supports quoted fields, escaped quotes "",
 * commas and newlines inside quoted cells).
 */
export function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export function parseCardsCsv(csvText: string): CsvParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    return { cards: [], errors: ['CSV is empty'] };
  }

  let startIndex = 0;
  const firstRow = rows[0]!.map((c) => c.trim().toLowerCase());
  if (firstRow[0] === 'front' && firstRow[1] === 'back') {
    startIndex = 1;
  }

  const cards: ParsedCsvCard[] = [];
  const errors: string[] = [];

  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i]!;
    const front = (row[0] ?? '').trim();
    const back = (row[1] ?? '').trim();
    const rawTags = (row[2] ?? '').trim();

    if (!front || !back) {
      errors.push(`Row ${i + 1}: both front and back are required`);
      continue;
    }

    const tags = rawTags
      ? [
          ...new Set(
            rawTags
              .split(/[;|]/)
              .map((t) => t.trim().toLowerCase())
              .filter(Boolean),
          ),
        ]
      : [];

    cards.push({ front, back, tags });
  }

  return { cards, errors };
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportCardsToCsv(
  cards: Array<{ front: string; back: string; tags: string[] }>,
): string {
  const header = 'front,back,tags';
  const lines = cards.map((card) =>
    [
      escapeCsvCell(card.front),
      escapeCsvCell(card.back),
      escapeCsvCell(card.tags.join(';')),
    ].join(','),
  );
  return [header, ...lines].join('\r\n');
}
