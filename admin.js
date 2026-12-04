'use strict';
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? '').replace(
  /[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
);
const e = escapeHTML;
const amount = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(value)
  || 0);
const norm = str => String(str ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi,
  'd').toLowerCase().trim();
const modes = { stock: 'Hàng sẵn có', preorder: 'Hàng đặt trước', dropship: 'Dropship' };
const pages = {
  overview: [
    'Tổng quan',
    'Theo dõi đơn hàng và tình hình kinh doanh.',
    'M3 3h7v7H3z M14 3h7v4h-7z M3 14h7v7H3z M14 11h7v10h-7z'
  ],
  orders: [
    'Đơn hàng',
    'Kiểm tra thông tin khách và cập nhật tiến độ giao hàng.',
    'M6 5h12l2 16H4z M9 7V5a3 3 0 0 1 6 0v2'
  ],
  products: [
    'Sản phẩm',
    'Quản lý giá bán, nguồn hàng và thuộc tính sản phẩm.',
    'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10'
  ],
  categories: [
    'Danh mục',
    'Tổ chức ngành hàng thành các nhánh và đặt thuộc tính cho từng nhóm.',
    'M3 5h7l2 3h9v12H3z'
  ],
  activity: [
    'Nhật ký',
    'Lịch sử thay đổi danh mục, sản phẩm và đơn hàng.',
    'M4 4h16v16H4z M7 8h10 M7 12h10 M7 16h6'
  ],
  appearance: ['Giao diện','Ảnh bìa, thẻ sản phẩm và lịch chương trình.','M3 4h18v16H3z M3 9h18 M9 9v11'],
  settings: [
    'Cài đặt',
    'Tùy chỉnh tên cửa hàng, phí giao hàng và nội dung trả lời khách.',
    'M3 6h9m4 0h5 M3 12h3m4 0h11 M3 18h11m4 0h3 M12 3v6 M7 9v6 M15 15v6'
  ]
};
const roleViews = {
  owner: { title: 'Chủ cửa hàng', views: Object.keys(pages) },
  catalog: { title: 'Nhân viên danh mục', views: ['products', 'categories'] },
  fulfillment: { title: 'Nhân viên xử lý đơn', views: ['orders'] }
};
let state = null, page = 'overview', noticeTimer;
let filters = { products: { q: '', mode: '', category: '' }, orders: { q: '', status: '' } };

function icon(path) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65"><path d="'
    + path + '"/></svg>'
}

function toast(message) {
  clearTimeout(noticeTimer);
  $('notice').textContent = message;
  $('notice').hidden = false;
  noticeTimer = setTimeout(() => $('notice').hidden = true, 3200)
}

function setLogin(show) {
  $('loading-admin').hidden = true;
  $('login').hidden = !show;
  $('shell').hidden = show;
  if (show && $('editor').open) $('editor').close()
}

async function api(path, body) {
  const response = await fetch(
    '/nep/api/admin/' + path,
    {
      method: body === undefined ? 'GET': 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? {}: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined: JSON.stringify(body)
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) setLogin(true);
    const error = new Error(data.error || 'Yêu cầu chưa hoàn tất. Vui lòng thử lại.');
    error.status = response.status;
    throw error;
  }
  return data;
}

async function refresh() {
  state = await api('state');
  setLogin(false);
  render()
}

function options(items, selected, empty) {
  return (empty === undefined ? '': '<option value="">' + e(empty) + '</option>') + items.map(([v, l]) => '<option value="'
    + e(v) + '" ' + (String(v) === String(selected) ? 'selected': '') + '>' + e(l) + '</option>').join('')
}

function catPath(id) {
  let curr = state.categories.find(c => String(c.id) === String(id)), path = [], seen = new Set();
  while (curr && !seen.has(curr.id)) {
    seen.add(curr.id);
    path.unshift(curr.name);
    curr = state.categories.find(c => String(c.id) === String(curr.parentId))
  }
  return path.join(' / ');
}

function categoryOpts() {
  return state.categories.map(c => [c.id, catPath(c.id)]).sort((a, b) => a[1].localeCompare(b[1],
    'vi'))
}

function lineage(id) {
  const result = [];
  let c = state.categories.find(x => String(x.id) === String(id));
  const seen = new Set();
  while (c && !seen.has(c.id)) {
    seen.add(c.id);
    result.unshift(c);
    c = state.categories.find(x => String(x.id) === String(c.parentId))
  }
  return result;
}

function field(label, input, wide = false) {
  return '<label class="' + (wide ? 'wide': '') + '">' + e(label) + input + '</label>'
}

function input(name, value, type = 'text', attrs = '') {
  return '<input type="' + type + '" name="' + name + '" value="' + e(value) + '" ' + attrs + '>'
}

function area(name, value, attrs = '') {
  return '<textarea name="' + name + '" ' + attrs + '>' + e(value) + '</textarea>'
}

function select(name, opts) {
  return '<select name="' + name + '">' + opts + '</select>'
}

function btn(text, action, id = '', style = 'small-btn') {
  return '<button type="button" class="' + style + '" data-action="' + action + '" data-id="' + e(id) + '">'
    + e(text) + '</button>'
}

function empty(text) {
  return '<div class="empty">' + e(text) + '</div>'
}

function pill(text, tone = '') {
  return '<span class="pill ' + tone + '">' + e(text) + '</span>'
}

function table(head, rows) {
  return '<div class="scroll"><table class="table"><thead><tr>' + head.map(h => '<th scope="col">' + e(h) + '</th>').join('')
    + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'
}

function tableRow(cells) {
  return '<tr>' + cells.map(c => '<td>' + c + '</td>').join('') + '</tr>'
}

function panel(title, body, action = '') {
  return '<section class="panel"><div class="panel-head"><h2>' + e(title) + '</h2>' + action + '</div>' + body
    + '</section>'
}

function date(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '': d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
}

function render() {
  if (!state) return;
  const permissions = roleViews[state.role];
  if (!permissions) {
    state = null;
    setLogin(true);
    $('login-error').textContent = 'Tài khoản chưa được cấp quyền vào khu vực này.';
    return;
  }
  const requestedPage = location.hash.slice(1);
  page = permissions.views.includes(requestedPage) ? requestedPage: permissions.views[0];
  $('role-name').textContent = permissions.title;
  $('signout').hidden = state.authMode === 'site';
  $('demo-context').hidden = !state.isDemo;
  $('navigation').innerHTML = Object.entries(pages).filter(([k]) => permissions.views.includes(k)).map(([k,
    [name,, p]]) => '<a href="#' + k + '" class="nav-item ' + (k === page ? 'active': '') + '" ' + (k === page
    ? 'aria-current="page"': '') + '>' + icon(p) + name + '</a>').join('');
  if (state.role==='owner') $('navigation').insertAdjacentHTML('beforeend','<a href="/nep/admin-faq.html" class="nav-item">'+icon('M3 4h18v14H9l-5 3v-3H3z M7 8h10 M7 12h7')+'Kho hỏi đáp</a>');
  const[name, desc] = pages[page];
  $('heading').textContent = name;
  $('description').textContent = desc;
  $('page-error').textContent = '';
  $('actions').innerHTML = page === 'products' ? btn('Thêm sản phẩm', 'product', '', 'primary'): page === 'categories'
    ? btn('Thêm danh mục', 'category', '', 'primary'): btn('Làm mới', 'refresh', '', 'secondary');
  const builders = {
    overview: dashboard,
    orders: ordersPage,
    products: productsPage,
    categories: categoriesPage,
    activity: activityPage,
    appearance: appearancePage,
    settings: settingsPage
  };
  $('content').innerHTML = builders[page]();
}

function sortedOrders() {
  return [...state.orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
}

function searchBox(scope, placeholder) {
  return '<input aria-label="' + placeholder + '" type="search" data-filter="q" placeholder="' + placeholder
    + '" value="' + e(filters[scope].q) + '">'
}

function filterBox(name, label, items, selected) {
  return '<select data-filter="' + name + '" aria-label="' + e(label) + '">' + options(items,
    selected, label) + '</select>'
}

function productsPage() {
  const f = filters.products;
  return [
    '<div class="panel"><div class="toolbar">',
    searchBox('products', 'Tìm tên hoặc mã SKU'),
    filterBox('category', 'Mọi danh mục', categoryOpts(), f.category),
    filterBox('mode', 'Mọi nguồn hàng', Object.entries(modes), f.mode),
    '<button class="secondary" type="button" data-catalog-csv>Nhập / xuất CSV</button>',
    '</div><div id="results">', productResults(), '</div></div>'
  ].join('');
}

function productResults() {
  const f = filters.products, list = state.products.filter(p => (!f.mode || p.mode === f.mode) && (!f.category
    || lineage(p.categoryId).some(c => String(c.id) === f.category)) && norm(p.name + ' ' + p.sku).includes(norm(f.q)));
  if (!list.length) return empty('Chưa có sản phẩm phù hợp.');
  return table(
    ['Sản phẩm', 'Nguồn hàng', 'Giá bán', 'Tồn kho', 'Hiển thị', ''],
    list.map(p => tableRow([
      '<div class="stack-row"><strong>' + e(p.name) + '</strong><small>' + e(p.sku) + ' · ' + e(catPath(p.categoryId))
        + '</small></div>',
      e(modes[p.mode]),
      amount(p.price),
      p.mode === 'stock' ? e(p.stock): '—',
      pill(p.active ? 'Đang bán': 'Đã ẩn', p.active ? '': 'gray'),
      btn('Chỉnh sửa', 'product', p.id)
    ]))
  );
}

function activityPage() {
  const entries = (state.activity || []).slice(0, 100);
  return panel(
    'Hoạt động gần đây',
    entries.length ? table(
      ['Thời điểm', 'Nội dung', 'Mã liên quan'],
      entries.map(a => tableRow([e(date(a.at)), e(a.summary), e(a.recordId) || '—']))
    ): empty('Chưa có hoạt động được ghi nhận.')
  );
}

function categoriesPage() {
  const list = categoryOpts();
  return panel(
    'Cây danh mục',
    list.length ? list.map(([id]) => {
      const c = state.categories.find(x => x.id === id), ancestors = lineage(id), count = state.products.filter(p => String(p.categoryId) === String(id)).length;
      return '<div class="tree-row"><div style="padding-inline-start:' + Math.min((ancestors.length - 1) * 18,
        90) + 'px"><strong>' + e(c.name) + '</strong><div class="sub">' + e(ancestors.length > 1 ? catPath(c.parentId)
        + ' · ': '') + count + ' sản phẩm' + (c.fields?.length ? ' · ' + e(c.fields.join(', ')): '') + '</div></div><div class="row-actions">'
        + btn('Thêm nhánh', 'child', c.id) + btn('Sửa', 'category', c.id) + '</div></div>'
    }).join(''): empty('Chưa có danh mục. Hãy thêm ngành hàng đầu tiên.')
  );
}

function settingsPage() {
  const s = state.settings;
  const storeFields = [
    field('Tên cửa hàng', input('name', s.name, 'text', 'required maxlength="100"'), true),
    field('Liên hệ hỗ trợ khách', input('contact', s.contact, 'text', 'placeholder="Email, số điện thoại hoặc kênh hỗ trợ"'), true),
    field('Phí giao hàng (₫)', input('shippingFee', s.shippingFee, 'number', 'min="0" step="1" required')),
    field('Miễn phí từ (₫)', input('freeShippingThreshold', s.freeShippingThreshold, 'number', 'min="0" step="1" required'))
  ].join('');
  return panel('Thông tin và giao hàng','<form id="settings-form" class="panel-body"><div class="form-grid">'+storeFields+'</div><div class="form-foot"><button class="primary">Lưu cài đặt</button></div></form>')+
    panel('Kiến thức tư vấn','<div class="panel-body"><a class="secondary" href="/nep/admin-faq.html">Quản lý kho hỏi đáp và Excel</a></div>');
}

function openDialog(title, html) {
  $('dialog-title').textContent = title;
  $('dialog-content').innerHTML = html;
  if (!$('editor').open) $('editor').showModal();
}

function editForm(grid, submit = 'Lưu thay đổi') {
  return '<form id="edit-form"><div class="form-grid">' + grid + '</div><p class="error" id="dialog-error" role="alert"></p><div class="form-foot"><button class="secondary" type="button" data-close>Đóng</button><button class="primary" type="submit">'
    + e(submit) + '</button></div></form>';
}

function productEditor(id) {
  if (!state.categories.length) {
    toast('Hãy tạo danh mục trước khi thêm sản phẩm.');
    return
  }
  const p = state.products.find(x => String(x.id) === String(id)) || { mode: 'stock', active: true,
    stock: 0, attributes: {} };
  const categoryId = p.categoryId ?? categoryOpts()[0][0];
  const html = [
    field('Tên sản phẩm', input('name', p.name, 'text', 'required'), true),
    field('Mã SKU', input('sku', p.sku, 'text', 'required')),
    field('Danh mục', select('categoryId', options(categoryOpts(), categoryId))),
    field('Giá bán (₫)', input('price', p.price, 'number', 'required min="0" step="1"')),
    field('Nguồn hàng', select('mode', options(Object.entries(modes), p.mode))),
    field('Số lượng tồn', input('stock', p.stock, 'number', 'required min="0" step="1"')),
    field('Thời gian giao dự kiến', input('leadTime', p.leadTime)),
    field('Nhà cung cấp', input('supplier', p.supplier)),
    field('Ảnh đại diện', input('image', p.image),true),
    field('Ảnh bổ sung (mỗi dòng một đường dẫn)', area('gallery',(p.gallery || []).join('\n'),'rows="3"'),true),
    field('Tải thêm ảnh từ máy (tối đa 12 ảnh bổ sung)', '<input type="file" data-upload-gallery multiple accept="image/jpeg,image/png,image/webp">',true),
    '<div class="wide product-photo-strip" data-product-photos></div>',
    field('Nhóm so sánh',input('compareType',p.compareType,'text','maxlength="100" list="compare-types" placeholder="Chọn nhóm hoặc để tự nhận diện"')+
      '<datalist id="compare-types">'+[...new Set(state.products.map(item=>item.compareType).filter(Boolean))].sort().map(type=>'<option value="'+e(type)+'"></option>').join('')+'</datalist>',true),
    field('Mô tả', area('description', p.description), true),
    '<div id="attr-fields" class="wide form-grid"></div>',
    '<label class="check wide"><input type="checkbox" name="active" ' +
      (p.active ? 'checked' : '') + '>Hiển thị sản phẩm tại cửa hàng</label>'
  ].join('');
  openDialog(id ? 'Chỉnh sửa sản phẩm': 'Thêm sản phẩm', editForm(html));
  const form = $('edit-form'), attrs = { ...p.attributes };
  function attrFields() {
    const names = [
      ...new Set([...lineage(form.elements.categoryId.value).flatMap(c => c.fields || []), ...Object.keys(attrs)])
    ];
    $('attr-fields').innerHTML = names.map(key => field(key, '<input data-attr="' + e(key) + '" value="' + e(attrs[key])
      + '">')).join('');
  }
  attrFields();
  renderProductPhotos(form);
  form.elements.categoryId.onchange = attrFields;
  form.oninput = ev => {
    if (ev.target.hasAttribute('data-attr')) attrs[ev.target.dataset.attr] = ev.target.value
  };
  form.onsubmit = ev => {
    ev.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    Object.assign(
      data,
      {
        categoryId: state.categories.find(c => String(c.id) === data.categoryId)?.id,
        price: Number(data.price),
        stock: Number(data.stock),
        attributes: Object.fromEntries(Object.entries(attrs).filter(([, v]) => String(v).trim())),
        gallery: data.gallery.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),
        active: form.elements.active.checked
      }
    );
    if (id) {
      data.id = p.id;
      data.expectedProduct = p
    }
    save('products', data, form, true);
  }
}

function categoryEditor(id, parentId) {
  const c = state.categories.find(x => String(x.id) === String(id)) || {};
  const allowed = categoryOpts().filter(([x]) => !id || !lineage(x).some(node => String(node.id) === String(id)));
  openDialog(
    id ? 'Chỉnh sửa danh mục': parentId ? 'Thêm danh mục con': 'Thêm danh mục',
    editForm(field('Tên danh mục', input('name', c.name, 'text', 'required'), true) + field('Danh mục cha',
      select('parentId', options(allowed, parentId ?? c.parentId, 'Ngành hàng cấp đầu')), true) + field(
      'Tên thuộc tính (mỗi dòng một mục)',
      area('fields',(c.fields || []).join('\n'), 'placeholder="Chất liệu&#10;Kích thước"'),
      true
    ))
  );
  const form = $('edit-form');
  form.onsubmit = ev => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    d.parentId = state.categories.find(x => String(x.id) === d.parentId)?.id ?? null;
    d.fields = [...new Set(d.fields.split('\n').map(s => s.trim()).filter(Boolean))];
    if (id) d.id = c.id;
    save('categories', d, form, true)
  };
}
function orderDetail(id) {
  const order = state.orders.find(x => String(x.id) === String(id));
  if (!order) return;
  const shipmentList = order.shipments || [];
  const info = [
    ['Khách hàng', order.name],
    ['Điện thoại', order.phone],
    ['Địa chỉ', order.address],
    ['Ngày đặt', date(order.createdAt)],
    ['Ghi chú', order.note || '—'],
    ['Trạng thái', statuses[order.status] || order.status]
  ];
  const items = table(
    ['Sản phẩm', 'SL', 'Thành tiền'],
    order.items.map(item => tableRow([
      '<strong>' + e(item.name) + '</strong><small>' + e(item.sku) + ' · ' + e(modes[item.mode]) + '</small>',
      e(item.quantity),
      amount(item.quantity * item.price)
    ]))
  );
  const next = allowedOrderMoves(order);
  const transition = next.length ? '<form id="order-form"><div class="form-grid">' + field(
    'Chuyển trạng thái đơn',
    select('status', options(next.map(k => [k, statuses[k]]), null, 'Chọn trạng thái mới')),
    true
  ) + '</div><p class="error" id="dialog-error" data-error role="alert"></p><div class="form-foot">' + '<button class="primary">Cập nhật đơn</button></div></form>': '';
  const shipments = shipmentList.length ? '<section class="order-shipments"><h3>Kiện giao hàng</h3>' + shipmentList.map(s => shipmentSection(order,
    s)).join('') + '</section>': '';
  const details = '<dl class="details">' + info.map(([label, value]) => '<dt>' + e(label) + '</dt><dd>' + e(value)
    + '</dd>').join('') + '</dl>';
  const totals = '<div class="row-total"><span class="sub">Tiền hàng ' + amount(order.subtotal) + ' · Phí giao '
    + amount(order.shippingFee) + '</span><br><strong>Tổng cộng ' + amount(order.total) + '</strong></div>';
  openDialog('Đơn ' + order.id, details + items + totals + transition + shipments);
  const form = $('order-form');
  if (form) {
    form.elements.status.required = true;
    form.onsubmit = event => {
      event.preventDefault();
      const status = form.elements.status.value;
      submitOrderCommand(order, {target: status}, form.querySelector('.primary'), {}, true);
    };
  }
  for (const form of $('dialog-content').querySelectorAll('[data-shipment]')) {
    const shipment = shipmentList.find(s => String(s.id) === form.dataset.shipment);
    form.onsubmit = async event => {
      event.preventDefault();
      await submitOrderCommand(order, {shipment, target: form.elements.status.value},
        form.querySelector('[type="submit"]'), {
          carrier: form.elements.carrier.value.trim(),
          trackingNumber: form.elements.trackingNumber.value.trim()
        }, true);
    };
  }
}

async function save(endpoint, body, form, close = false) {
  const error = close ? $('dialog-error'): $('page-error'), submit = form.querySelector('button[type="submit"], .form-foot .primary');
  error.textContent = '';
  if (submit) submit.disabled = true;
  try {
    await api(endpoint, body);
    if (close) $('editor').close();
    await refresh();
    toast('Đã lưu thay đổi.')
  } catch (err) {
    error.textContent = err.message
  } finally {
    if (submit) submit.disabled = false
  }
}
document.addEventListener(
  'click',
  ev => {
    if (ev.target.closest('[data-close]')) {
      $('editor').close();
      return
    }
    const b = ev.target.closest('[data-action]');
    if (!b) return;
    const id = b.dataset.id;
    switch (b.dataset.action) {
      case 'refresh':
      refresh().catch(err => $('page-error').textContent = err.message);
      break;
      case 'category':
      categoryEditor(id);
      break;
      case 'child':
      categoryEditor('', id);
      break;
      case 'product':
      productEditor(id);
      break;
      case 'order':
      orderDetail(id);
      break;

    }
  }
);
$('content').addEventListener(
  'input',
  ev => {
    const k = ev.target.dataset.filter;
    if (k && filters[page]) {
      filters[page][k] = ev.target.value;
      $('results').innerHTML = page === 'orders' ? orderResults(): productResults()
    }
  }
);
$('content').addEventListener(
  'submit',
  ev => {
    if (ev.target.id !== 'settings-form') return;
    ev.preventDefault();
    const form = ev.target, s = form.elements;
    save('settings',{name:s.name.value,contact:s.contact.value,shippingFee:Number(s.shippingFee.value),freeShippingThreshold:Number(s.freeShippingThreshold.value)},
      form
    );
  }
);
$('login-form').onsubmit = async ev => {
  ev.preventDefault();
  const form = ev.target, button = form.querySelector('button');
  button.disabled = true;
  $('login-error').textContent = '';
  try {
    await api('login', { password: form.elements.password.value });
    form.reset();
    await refresh()
  } catch (err) {
    $('login-error').textContent = err.message
  } finally {
    button.disabled = false
  }
};
$('signout').onclick = async() => {
  try {
    await api('logout', {});
    state = null;
    $('content').replaceChildren();
    setLogin(true);
    $('login-form').elements.password.focus()
  } catch (err) {
    $('page-error').textContent = err.message
  }
};
window.addEventListener('hashchange', render);
window.addEventListener('catalog-imported',() => refresh().catch(err => $('page-error').textContent = err.message));
function loadAdmin() {
  refresh().catch(err => {
    setLogin(true);
    if (!/đăng nhập|unauthorized|authentication/i.test(err.message)) $('login-error').textContent = err.message;
  });
}
if (document.readyState !== 'loading') loadAdmin();
else document.addEventListener('DOMContentLoaded', loadAdmin, {once: true});
