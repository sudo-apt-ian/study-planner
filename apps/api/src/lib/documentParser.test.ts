import JSZip from 'jszip';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { detectDocument, extractDocumentText } from './documentParser';

function docxBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>PostgreSQL indexes</w:t></w:r></w:p><w:p><w:r><w:t>An index helps the database find rows without scanning the whole table. It can speed up reads but adds write overhead.</w:t></w:r></w:p></w:body></w:document>',
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

function pptxBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>',
  );
  zip.file(
    'ppt/presentation.xml',
    '<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst><p:sldId id="256" r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></p:sldIdLst></p:presentation>',
  );
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>',
  );
  zip.file(
    'ppt/slides/slide1.xml',
    '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Indexes</a:t></a:r></a:p><a:p><a:r><a:t>An index helps the database find rows without scanning the whole table. It can speed up reads but adds write overhead.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('document detection', () => {
  it('supports pdf, docx, and pptx', () => {
    expect(detectDocument('notes.pdf', '')).toEqual({ kind: 'pdf' });
    expect(detectDocument('notes.docx', '')).toEqual({ kind: 'docx' });
    expect(detectDocument('slides.pptx', '')).toEqual({ kind: 'pptx' });
  });

  it('rejects legacy Office files with a helpful message', () => {
    expect(detectDocument('notes.doc', '')).toMatchObject({ kind: 'unsupported' });
    expect(detectDocument('slides.ppt', '')).toMatchObject({ kind: 'unsupported' });
  });
});

describe('document text extraction', () => {
  it('extracts text from DOCX', async () => {
    const extracted = await extractDocumentText(await docxBuffer(), 'notes.docx', '');
    expect(extracted.kind).toBe('docx');
    expect(extracted.text).toContain('PostgreSQL indexes');
    expect(extracted.text).toContain('An index helps');
  });

  it('extracts text from PPTX slide paragraphs', async () => {
    const extracted = await extractDocumentText(await pptxBuffer(), 'slides.pptx', '');
    expect(extracted.kind).toBe('pptx');
    expect(extracted.text).toContain('Indexes');
    expect(extracted.text).toContain('An index helps');
  });

  it('extracts text from a PDF fixture', async () => {
    const buffer = await readFile(
      new URL('./__fixtures__/sample.pdf', import.meta.url),
    );
    const extracted = await extractDocumentText(buffer, 'sample.pdf', '');
    expect(extracted.kind).toBe('pdf');
    expect(extracted.text).toContain('PostgreSQL');
    expect(extracted.text).toContain('An index');
  });

  it('rejects a corrupt PDF with a readable 422 error', async () => {
    await expect(
      extractDocumentText(Buffer.from('this is not a pdf'), 'corrupt.pdf', ''),
    ).rejects.toMatchObject({
      statusCode: 422,
      code: 'UNREADABLE_DOCUMENT',
    });
  });
});