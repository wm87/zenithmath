import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { getPagination, renderPaginatedList } from './pagination.js';

test('paginates long lists while keeping source indexes for item actions', () => {
  const items = Array.from({ length: 25 }, (_, index) => `item-${index}`);
  const page = getPagination(items, 1, 10);

  assert.equal(page.pageCount, 3);
  assert.equal(page.startIndex, 10);
  assert.equal(page.endIndex, 20);
  assert.deepEqual(page.items[0], { item: 'item-10', index: 10 });
  assert.deepEqual(page.items.at(-1), { item: 'item-19', index: 19 });
});

test('clamps stale pages and handles empty or partial final pages', () => {
  const items = Array.from({ length: 12 }, (_, index) => index);
  const lastPage = getPagination(items, 8, 10);
  const emptyPage = getPagination([], 1, 10);

  assert.equal(lastPage.currentPage, 1);
  assert.deepEqual(lastPage.items.map(({ item }) => item), [10, 11]);
  assert.equal(emptyPage.currentPage, 0);
  assert.equal(emptyPage.pageCount, 0);
  assert.deepEqual(emptyPage.items, []);
});

test('rejects invalid page sizes', () => {
  assert.throws(() => getPagination([], 0, 0), /positive ganze Zahl/);
});

test('renders accessible page controls and keeps item indexes stable across pages', () => {
  const dom = new JSDOM('<!doctype html><div id="items"></div>');
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: dom.window.document,
  });
  try {
    const container = document.querySelector('#items');
    const items = Array.from({ length: 12 }, (_, index) => `Eintrag ${index}`);
    const renderItem = (item, index) => {
      const element = document.createElement('div');
      element.dataset.sourceIndex = String(index);
      element.textContent = item;
      return element;
    };

    renderPaginatedList(container, items, renderItem, { label: 'Testliste' });
    assert.equal(container.querySelectorAll(':scope > div').length, 10);
    assert.equal(container.querySelector('nav').getAttribute('aria-label'), 'Seitennavigation: Testliste');
    container.querySelector('[data-pagination-action="next"]').click();
    assert.deepEqual(
      [...container.querySelectorAll(':scope > div')].map((item) => item.dataset.sourceIndex),
      ['10', '11'],
    );
    assert.match(container.querySelector('.list-pagination-status').textContent, /Seite 2 von 2/);
    assert.equal(container.querySelector('[data-pagination-action="next"]').disabled, true);
  } finally {
    dom.window.close();
    if (previousDocument) {
      Object.defineProperty(globalThis, 'document', previousDocument);
    } else {
      delete globalThis.document;
    }
  }
});
