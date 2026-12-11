import { strToU8, zipSync } from 'fflate';

type Cell = string | number | null;

const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const sheetNamespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';

function xmlText(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function downloadExcel(fileName: string, rows: Cell[][], sheetName = 'Данные') {
  const sheetRows = rows.map((row) => '<row>' + row.map((value) => (
    value === null ? '<c/>' : typeof value === 'number' && Number.isFinite(value)
      ? '<c><v>' + value + '</v></c>'
      : '<c t="inlineStr"><is><t xml:space="preserve">' + xmlText(String(value)) + '</t></is></c>'
  )).join('') + '</row>').join('');

  const workbook = zipSync({
    '[Content_Types].xml': strToU8(xmlDeclaration + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '</Types>'),
    '_rels/.rels': strToU8(xmlDeclaration + '<Relationships xmlns="' + packageNamespace + '">' +
      '<Relationship Id="rId1" Type="' + relationshipNamespace + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8(xmlDeclaration + '<workbook xmlns="' + sheetNamespace + '" xmlns:r="' + relationshipNamespace + '">' +
      '<sheets><sheet name="' + xmlText(sheetName).replaceAll('"', '&quot;') + '" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8(xmlDeclaration + '<Relationships xmlns="' + packageNamespace + '">' +
      '<Relationship Id="rId1" Type="' + relationshipNamespace + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(xmlDeclaration + '<worksheet xmlns="' + sheetNamespace + '">' +
      '<sheetData>' + sheetRows + '</sheetData></worksheet>'),
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([Uint8Array.from(workbook)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
