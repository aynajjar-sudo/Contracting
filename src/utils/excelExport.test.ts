import test from 'node:test';
import assert from 'node:assert';
import { exportToExcelFile } from './excelExport.ts';

test('exportToExcelFile formats headers and rows with UTF-8 BOM', () => {
  // Mock window/document if in node environment
  let createdBlob: any = null;
  let clicked = false;
  let downloadedFileName = '';

  (globalThis as any).Blob = class MockBlob {
    content: any[];
    options: any;
    constructor(content: any[], options: any) {
      this.content = content;
      this.options = options;
      createdBlob = this;
    }
  };

  (globalThis as any).URL = {
    createObjectURL: () => 'blob:mock-url',
    revokeObjectURL: () => {}
  };

  (globalThis as any).document = {
    createElement: (tag: string) => ({
      setAttribute: (k: string, v: string) => {
        if (k === 'download') downloadedFileName = v;
      },
      click: () => { clicked = true; }
    }),
    body: {
      appendChild: () => {},
      removeChild: () => {}
    }
  };

  exportToExcelFile(
    'Test_Report',
    ['Contract Name', 'MM Owner', 'Price "VIP"'],
    [
      ['Atlantis The Palm', 'Khaled Farouk', 1200],
      ['Rixos Premium "Special"', 'Tamer Mosaad', null]
    ]
  );

  assert.strictEqual(clicked, true);
  assert.strictEqual(downloadedFileName, 'Test_Report.csv');
  assert.ok(createdBlob.content[0].startsWith('\uFEFF'));
  assert.ok(createdBlob.content[0].includes('"Contract Name","MM Owner","Price ""VIP"""'));
  assert.ok(createdBlob.content[0].includes('"Rixos Premium ""Special"""'));
});
