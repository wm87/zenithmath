const listPages = new WeakMap();

export function getPagination(items, page, pageSize = 10) {
  if (!Array.isArray(items)) throw new TypeError('Die Liste muss ein Array sein.');
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError('Die Seitengröße muss eine positive ganze Zahl sein.');
  }

  const pageCount = Math.ceil(items.length / pageSize);
  const currentPage = pageCount === 0
    ? 0
    : Math.max(0, Math.min(pageCount - 1, Number.isInteger(page) ? page : 0));
  const startIndex = currentPage * pageSize;

  return {
    currentPage,
    pageCount,
    startIndex,
    endIndex: Math.min(startIndex + pageSize, items.length),
    items: items.slice(startIndex, startIndex + pageSize).map((item, index) => ({
      item,
      index: startIndex + index,
    })),
  };
}

export function setPaginatedListPage(container, page) {
  if (!Number.isInteger(page) || page < 0) {
    throw new RangeError('Die Seite muss eine nichtnegative ganze Zahl sein.');
  }
  const pageState = listPages.get(container) ?? { page: 0 };
  pageState.page = page;
  listPages.set(container, pageState);
}

export function renderPaginatedList(container, items, renderItem, {
  pageSize = 10,
  label = 'Einträge',
  emptyMessage = '',
  emptyClassName = '',
} = {}) {
  const pageState = listPages.get(container) ?? { page: 0 };
  const pagination = getPagination(items, pageState.page, pageSize);
  pageState.page = pagination.currentPage;
  listPages.set(container, pageState);
  container.replaceChildren();

  if (items.length === 0) {
    if (emptyMessage) {
      const empty = document.createElement('p');
      empty.className = emptyClassName;
      empty.textContent = emptyMessage;
      container.append(empty);
    }
    return pagination;
  }

  pagination.items.forEach(({ item, index }) => {
    const element = renderItem(item, index);
    if (element) container.append(element);
  });

  if (pagination.pageCount < 2) return pagination;

  const navigation = document.createElement(container.tagName === 'OL' ? 'li' : 'nav');
  navigation.className = 'list-pagination';
  navigation.setAttribute('aria-label', `Seitennavigation: ${label}`);
  if (navigation.tagName === 'LI') navigation.setAttribute('role', 'navigation');

  const addPageButton = (action, text, direction) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'list-pagination-button';
    button.dataset.paginationAction = action;
    button.textContent = text;
    button.disabled = direction < 0
      ? pagination.currentPage === 0
      : pagination.currentPage === pagination.pageCount - 1;
    button.setAttribute(
      'aria-label',
      direction < 0 ? 'Vorherige Seite' : 'Nächste Seite',
    );
    button.addEventListener('click', () => {
      pageState.page = pagination.currentPage + direction;
      renderPaginatedList(container, items, renderItem, { pageSize, label, emptyMessage, emptyClassName });
      container.querySelector(`[data-pagination-action="${action}"]`)?.focus();
    });
    navigation.append(button);
  };

  addPageButton('previous', 'Zurück', -1);
  const status = document.createElement('span');
  status.className = 'list-pagination-status';
  status.setAttribute('aria-live', 'polite');
  status.textContent =
    `Seite ${pagination.currentPage + 1} von ${pagination.pageCount} · ` +
    `Einträge ${pagination.startIndex + 1}–${pagination.endIndex} von ${items.length}`;
  navigation.append(status);
  addPageButton('next', 'Weiter', 1);
  container.append(navigation);
  return pagination;
}
