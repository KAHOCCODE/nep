'use strict';

const $ = selector => document.querySelector(selector);
const iconPaths = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  heart: '<path d="M20.5 4.9a5 5 0 0 0-7 .1L12 6.6 10.5 5a5 5 0 0 0-7.1 7l8.6 8 8.5-8a5 5 0 0 0 0-7.1z"/>',
  bag: '<path d="M4.5 8h15l1 12.5h-17zM8 9V7a4 4 0 0 1 8 0v2"/>',
  box: '<path d="m3 7 9-4.5L21 7v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v9m-4.8-16.2 9 4.8"/>',
  enter: '<path d="M19 5v8H6m4-4-4 4 4 4"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  spark: '<path d="m13 3 2.3 6.7L22 12l-6.7 2.3L13 21l-2.3-6.7L4 12l6.7-2.3zM4 2v5M1.5 4.5h5"/>',
  compare: '<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/>',
  sliders: '<path d="M3 7h6m4 0h8M3 17h10m4 0h4"/><circle cx="11" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
  sort: '<path d="M3 6h18M3 12h13M3 18h7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  send: '<path d="m3 11 18-8-7 18-3.5-7.5zM10.5 13.5 21 3"/>'
};
function ico(key) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (iconPaths[key] || '') + '</svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = ico(el.dataset.icon));
const esc = value => String(value ?? '').normalize('NFC').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[c]);
const fmt = n => new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND'
}).format(n);
const fold = str => String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const modes = {
  stock: 'Có sẵn',
  preorder: 'Đặt trước',
  dropship: 'Nhà cung cấp giao'
};
const statuses = {
  new: 'Chờ xác nhận',
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  processing: 'Đang xử lý',
  shipped: 'Đang giao',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  completed: 'Hoàn tất',
  in_transit: 'Đang vận chuyển',
  delivery_failed: 'Giao chưa thành công',
  returning: 'Đang hoàn hàng',
  returned: 'Đã hoàn hàng',
  partially_returned: 'Đã hoàn một phần',
  cancelled: 'Đã hủy'
};
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('nep.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem('nep.' + key, JSON.stringify(value));
  } catch {}
}
let favorites = new Set(read('favorites', [])),
  cart = read('cart', {}),
  data = {
    settings: {},
    products: [],
    categories: []
  };
let category = '',
  mode = '',
  ceiling = '',
  onlyFavorites = false,
  dialogType = '',
  checkoutAttempt = null,
  chatBusy = false,
  toastTimer;
const messages = [];
const product = id => data.products.find(p => String(p.id) === String(id));
const cat = id => data.categories.find(c => String(c.id) === String(id));
const catName = id => cat(id)?.name || 'Sản phẩm';
const available = p => p.mode !== 'stock' || p.stock > 0;
const supplyBadgesVisible = () => data.settings.showSupplyBadges !== false;
const badge = p => !supplyBadgesVisible() ? '' : '<span class="source ' + (available(p) ? esc(p.mode) : 'sold') + '">' + (available(p) ? esc(modes[p.mode] || p.mode) : 'Hết hàng') + '</span>';
function asset(url) {
  try {
    if (!url) return '';
    const parsed = new URL(url, location.href);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
  } catch {
    return '';
  }
}
function photo(p, klass = '') {
  const src = asset(p.image);
  return src ? '<img class="' + klass + '" src="' + esc(src) + '" alt="' + esc(p.name) + '" loading="lazy">' : '<span class="fallback ' + klass + '">' + ico('bag') + '</span>';
}
document.addEventListener('error', e => {
  if (e.target.matches?.('.media img,.detail-img,.cart-item img,.mini-product img')) {
    const fallback = document.createElement('span');
    fallback.className = 'fallback';
    fallback.innerHTML = ico('bag');
    e.target.replaceWith(fallback);
  }
}, true);
async function api(url, payload) {
  const res = await fetch(url, payload ? {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  } : {});
  let ret;
  try {
    ret = await res.json();
  } catch {
    throw Error('Máy chủ chưa phản hồi. Vui lòng thử lại.');
  }
  if (!res.ok) {
    const error = Error(ret.error || 'Không thể hoàn tất yêu cầu.');
    error.status = res.status;
    throw error;
  }
  return ret;
}
function notify(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.style.display = 'none', 2400);
}
function button(action, label, id = '', klass = '') {
  return '<button type="button" data-action="' + action + '" data-id="' + esc(id) + '" class="' + klass + '">' + esc(label) + '</button>';
}
function roots() {
  return data.categories.filter(c => !c.parentId);
}
function descendants(id, ancestor) {
  const seen = new Set();
  while (id && !seen.has(String(id))) {
    if (String(id) === String(ancestor)) return true;
    seen.add(String(id));
    id = cat(id)?.parentId;
  }
  return false;
}
function tree(parent = null, depth = 0, visited = new Set()) {
  return data.categories.filter(c => parent === null ? !c.parentId : String(c.parentId) === String(parent)).flatMap(c => {
    if (visited.has(c.id)) return [];
    visited.add(c.id);
    return [{
      ...c,
      depth
    }, ...tree(c.id, depth + 1, visited)];
  });
}
const intents = [
  {id:'desk',name:'Cho góc làm việc',description:'Đèn bàn, âm thanh và đồ ghi chép.',
    match:p=>/den ban|so tay|loa |tai nghe|ban phim|chuot |van phong|giay ghi|but /.test(fold(p.name+' '+catName(p.categoryId)))},
  {id:'daily',name:'Mang theo mỗi ngày',description:'Túi, bình nước và phụ kiện cá nhân.',
    match:p=>/tui |balo|binh giu nhiet|binh nuoc|do dung ca nhan|du lich/.test(fold(p.name+' '+catName(p.categoryId)))},
  {id:'gift',name:'Quà dưới 300.000 ₫',description:'Những món vừa túi tiền, sẵn để chọn làm quà.',
    match:p=>p.price<300000 && available(p)},
  {id:'stock',name:'Cần hàng có sẵn',description:'Những sản phẩm hiện còn trong kho.',
    match:p=>p.mode==='stock' && p.stock>0}
];
let activeIntent = '';
function chooseIntent() {
  const choices = intents.map(intent => {
    const matches = data.products.filter(p=>p.active!==false && intent.match(p));
    if (!matches.length) return '';
    return '<button class="intent-choice" data-action="select-intent" data-id="'+esc(intent.id)+'">'+
      photo(matches[0])+'<span><strong>'+esc(intent.name)+'</strong><small>'+esc(intent.description)+
      '</small></span><span class="meta">'+matches.length+' món</span></button>';
  }).join('');
  openDialog('intents','Chọn theo nhu cầu','<div class="intent-list">'+(choices||'<p class="muted">Chưa có sản phẩm phù hợp.</p>')+'</div>');
}

function renderScene() {
  const art = $('.hero-art img');
  const stockPhoto = asset('/nep/images/hero.webp');
  const image = asset(data.settings.heroImage) || stockPhoto;
  art.src = image;
  const original = image === stockPhoto;
  art.alt = original ? 'Cốc gốm men ngà cạnh đèn bàn và túi vải tựa ghế gỗ dưới nắng.' : 'Ảnh bộ sưu tập của cửa hàng';
  $('.hero').style.setProperty('--hero-photo','url('+JSON.stringify(image)+')');
  const places = [
    {id:'mug',left:'25.5%',top:'60%'},
    {id:'bag',left:'58%',top:'69%'}
  ];
  const pins = original ? places.map(({id,left,top})=>{
    const item = product(id);
    if (!item || item.active===false || asset(item.image)!==asset('/nep/images/'+id+'.webp')) return '';
    return '<button class="scene-pin" style="left:'+left+';top:'+top+
      '" data-action="detail" data-id="'+id+'" aria-label="Xem '+esc(item.name)+', '+fmt(item.price)+'">'+
      '<span class="pin-cross" aria-hidden="true">+</span><span class="pin-caption"><strong>'+
      esc(item.name)+'</strong><small>'+fmt(item.price)+'</small></span></button>';
  }).join('') : '';
  $('#scene-pins').innerHTML = pins;
  $('#scene-note').hidden = !pins;
}
function render() {
  const q = fold($('#query').value.trim()),
    selected = String(category);
  const intent = intents.find(i => i.id === activeIntent);
  const rows = data.products.filter(p => p.active !== false && (!intent || intent.match(p)) && (!onlyFavorites || favorites.has(String(p.id))) && (!selected || descendants(p.categoryId, selected)) && (!mode || p.mode === mode) && (!ceiling || p.price <= Number(ceiling)) && q.split(/\s+/).every(t => fold([p.name, p.sku, catName(p.categoryId), p.description, ...Object.values(p.attributes || {})].join(' ')).includes(t)));
  const sort = $('#sort').value;
  if (sort === 'low') rows.sort((a, b) => a.price - b.price);
  if (sort === 'high') rows.sort((a, b) => b.price - a.price);
  if (sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  $('#catalog-title').textContent = onlyFavorites ? 'Đã lưu' : intent?.name || 'Sản phẩm';
  $('#catalog-count').textContent = rows.length + ' món';
  $('.saved').setAttribute('aria-pressed', String(onlyFavorites));
  const chipCats = [{
    id: '',
    name: 'Tất cả'
  }, ...roots()];
  if (selected && !chipCats.some(c => String(c.id) === selected) && cat(selected)) chipCats.push(cat(selected));
  $('#chips').innerHTML = chipCats.map(c => '<button class="chip" aria-pressed="' + (String(c.id) === selected) + '" data-action="category" data-id="' + esc(c.id) + '">' + esc(c.name) + '</button>').join('');
  const filters = [mode, ceiling].filter(Boolean).length;
  $('#filter-count').textContent = filters || '';
  $('#summary').textContent = q || category || filters || onlyFavorites ? rows.length + ' sản phẩm' + (q ? ' cho “' + $('#query').value.trim() + '”' : '') : '';
  if (intent) $('#summary').insertAdjacentHTML('beforeend', button('clear-intent', 'Bỏ lựa chọn theo nhu cầu', '', 'link'));
  $('#products').innerHTML = rows.map(p => {
    const id = esc(p.id);
    const name = esc(p.name);
    return '<article class="card"><button type="button" class="media" data-reference="'+Boolean(p.sourceUrl)+
      '" data-action="detail" data-id="'+id+'" aria-label="Xem '+name+'">'+photo(p)+'</button>'+
      '<button class="heartbtn" data-action="favorite" data-id="'+id+'" aria-label="Yêu thích '+name+
      '" aria-pressed="'+favorites.has(String(p.id))+'">'+ico('heart')+'</button>'+
      '<div class="card-body"><div class="card-meta"><small>'+esc(catName(p.categoryId))+'</small>'+
      badge(p)+'</div><h3>'+button('detail',p.name,p.id,'textlink')+'</h3><div class="product-info">'+
      '<span class="price">'+fmt(p.price)+'</span><button class="card-add" data-action="add" data-id="'+id+
      '" aria-label="Thêm '+name+' vào giỏ" '+(available(p)?'':'disabled')+'>'+ico('plus')+'</button></div></div></article>';
  }).join('') || '<div class="empty">' + (onlyFavorites ? 'Bạn chưa lưu sản phẩm nào phù hợp.' : 'Chưa tìm thấy sản phẩm phù hợp.') + ' ' + button('clear', 'Xem tất cả sản phẩm', '', 'link') + '</div>';
  cartCount();
}
function cartEntries() {
  return Object.entries(cart).map(([id, n]) => ({
    p: product(id),
    n
  })).filter(x => x.p && Number.isInteger(x.n) && x.n > 0);
}
function cartCount() {
  $('#cart-count').textContent = cartEntries().reduce((a, x) => a + x.n, 0);
}
const dialog = $('#dialog'),
  body = $('#dialog-body');
function openDialog(type, title, html) {
  dialogType = type;
  dialog.dataset.view = type;
  $('#dialog-title').textContent = title;
  body.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function closeDialog() {
  if (dialog.open) dialog.close();
}
dialog.addEventListener('click', e => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog();
  }
});
function goCatalog() {
  closeDialog();
  $('#catalog').scrollIntoView({
    block: 'start'
  });
}
function sourceReference(product) {
  let url;
  try {
    url = new URL(product.sourceUrl);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
  } catch { return ''; }
  let dateText = '';
  const rawDate = String(product.priceReferenceDate || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    const date = new Date(rawDate + 'T00:00:00Z');
    if (Number.isFinite(date.getTime())) dateText = ' · Giá tham khảo ngày ' +
      new Intl.DateTimeFormat('vi-VN', {timeZone:'UTC'}).format(date);
  }
  return '<p class="product-source">Nguồn sản phẩm: <a href="' + esc(url.href) +
    '" target="_blank" rel="noopener noreferrer">' + esc(product.sourceLabel || url.hostname) + '</a>' + dateText + '</p>';
}
function demoCustomerNotice() {
  return data.settings.demoMode ? '<div class="demo-notice">Đây là đơn thử, không phát sinh mua bán hay giao hàng. Vui lòng dùng tên, số điện thoại và địa chỉ giả. ' +
    button('demo-buyer', 'Điền thông tin minh họa', '', 'link') + '</div>' : '';
}
function detail(id) {
  const p = product(id);
  if (!p) return;
  const attrs = Object.entries(p.attributes || {}).map(([key,value]) =>
    '<dt>'+esc(key)+'</dt><dd>'+esc(value)+'</dd>').join('');
  const facts = '<dl class="specs"><dt>Danh mục</dt><dd>'+esc(catName(p.categoryId))+
    '</dd><dt>Mã sản phẩm</dt><dd>'+esc(p.sku)+'</dd>'+attrs+'</dl>';
  const delivery = p.leadTime ? '<div class="row"><span>Dự kiến giao</span><strong>'+esc(p.leadTime)+'</strong></div>' : '';
  const stock = supplyBadgesVisible() && p.mode==='stock' ? '<div class="row"><span>Tồn kho</span><strong>'+esc(p.stock)+' sản phẩm</strong></div>' : '';
  const actions = '<div class="section-buttons"><button class="primary" data-action="add-detail" data-id="'+
    esc(id)+'" '+(available(p)?'':'disabled')+'>Thêm vào giỏ</button>'+
    button('ask-product','Hỏi về món này',id,'secondary')+
    '<button class="link" data-compare-product="'+esc(id)+'">So sánh</button>'+
    button('share','Sao chép liên kết',id,'link')+'</div>';
  openDialog('detail', p.name, '<div class="detail-layout">'+productGallery(p)+'<div class="detail-info">'+badge(p)+
    '<div class="detail-price">'+fmt(p.price)+'</div><p class="detail-desc">'+esc(p.description)+'</p>'+
    stock+delivery+actions+'<details open><summary>Thông tin sản phẩm</summary>'+facts+'</details>'+
    sourceReference(p)+(p.demoFulfillment?'<p class="meta">Nguồn hàng, số lượng và thời gian giao là dữ liệu minh họa.</p>':'')+
    '</div></div>');
}
function add(id, inc = 1) {
  const p = product(id);
  if (!p) return false;
  const next = Number(cart[id] || 0) + inc;
  if (inc > 0 && next > Math.min(99, p.mode === 'stock' ? p.stock : 99)) {
    notify('Số lượng vượt mức có thể đặt.');
    return false;
  }
  if (next <= 0) delete cart[id];else cart[id] = next;
  save('cart', cart);
  checkoutAttempt = null;
  cartCount();
  return true;
}
function costs() {
  const sum = cartEntries().reduce((a, {
    p,
    n
  }) => a + p.price * n, 0);
  const threshold = Number(data.settings.freeShippingThreshold);
  const shipping = sum && !(sum >= threshold) ? Number(data.settings.shippingFee || 0) : 0;
  return {
    sum,
    shipping,
    total: sum + shipping
  };
}
function totals() {
  const c = costs();
  return '<div class="money-line"><div class="row"><span>Tạm tính</span><span>' + fmt(c.sum) + '</span></div><div class="row"><span>Phí giao hàng</span><span>' + fmt(c.shipping) + '</span></div><div class="row"><strong>Tổng cộng</strong><strong>' + fmt(c.total) + '</strong></div></div>';
}
function showCart() {
  const entries = cartEntries();
  const rows = entries.map(({
    p,
    n
  }) => '<div class="cart-item">' + photo(p) + '<div><strong>' + esc(p.name) + '</strong><div class="meta">' + (supplyBadgesVisible() ? esc(modes[p.mode])+' · ' : '') + fmt(p.price) + '</div><div class="qtys"><button data-action="minus" aria-label="Giảm số lượng" data-id="' + esc(p.id) + '">−</button><span>' + n + '</span><button data-action="plus" aria-label="Tăng số lượng" data-id="' + esc(p.id) + '">+</button>' + button('remove', 'Xóa', p.id, 'link') + '</div></div><strong>' + fmt(n * p.price) + '</strong></div>').join('');
  openDialog('cart', 'Giỏ hàng', entries.length ? rows + totals() + button('checkout', 'Tiến hành đặt hàng', '', 'primary full') : '<p class="empty">Giỏ hàng của bạn đang trống.</p>' + button('browse', 'Khám phá sản phẩm', '', 'primary full'));
}
function checkout() {
  const entries = cartEntries();
  if (!entries.length) return showCart();
  const review = entries.map(({p,n}) => '<div class="row"><span>' + esc(p.name) +
    ' × ' + esc(n) + '</span><strong>' + fmt(p.price * n) + '</strong></div>').join('');
  openDialog('checkout', 'Giao hàng và thanh toán', demoCustomerNotice() + '<form id="checkout-form" data-total="' + costs().total + '" class="stack"><label>Họ và tên<input name="name" autocomplete="name" required maxlength="120"></label><label>Số điện thoại<input type="tel" inputmode="tel" name="phone" autocomplete="tel" required maxlength="25"></label><label>Địa chỉ giao hàng<textarea name="address" autocomplete="street-address" required maxlength="500" placeholder="Số nhà, đường, phường/xã, tỉnh/thành"></textarea></label><label>Ghi chú cho cửa hàng<textarea name="note" maxlength="500"></textarea></label><strong>Thanh toán khi nhận hàng (COD)</strong><div>' + review + '</div>' + totals() + '<div class="form-error" role="alert"></div><button class="primary">Xác nhận đặt hàng</button></form>');
}
function shipmentList(order) {
  if (!order.shipments?.length) return '';
  const labels = {pending: 'Chờ giao', shipped: 'Đang giao', delivered: 'Đã giao', cancelled: 'Đã hủy', in_transit:'Đang vận chuyển', delivery_failed:'Giao chưa thành công', returning:'Đang hoàn hàng', returned:'Đã hoàn hàng'};
  const packages = order.shipments.map(shipment => {
    const items = (order.items || []).filter(item => shipment.productIds.includes(item.productId));
    const contents = items.map(item => esc(item.name) + ' × ' + esc(item.quantity)).join(', ');
    const delivery = [
      ['Nguồn hàng', modes[shipment.mode]],
      ['Đơn vị vận chuyển', shipment.carrier],
      ['Mã vận đơn', shipment.trackingNumber]
    ].filter(([,value]) => value).map(([label,value]) => '<dt>' + label + '</dt><dd>' + esc(value) + '</dd>').join('');
    return '<section class="shipment"><div class="row"><strong>Kiện ' + esc(shipment.id) +
      '</strong><span>' + esc(labels[shipment.status] || shipment.status) +
      '</span></div><p>' + contents + '</p><dl class="specs">' + delivery + '</dl></section>';
  }).join('');
  return '<h3>Giao hàng theo kiện</h3>' + packages;
}
function orderView(o, success = false) {
  const last = read('lastOrder', {});
  const token = o.token || last.id === o.id && last.token || '';
  const rows = (o.items || []).map(i => '<div class="row"><span>' + esc(i.name || i.productName || product(i.productId)?.name || i.productId) + ' × ' + esc(i.quantity) + '</span>' + (i.price !== undefined ? '<b>' + fmt(i.quantity * i.price) + '</b>' : '') + '</div>').join('');
  openDialog('order', success ? (data.settings.demoMode ? 'Đã ghi nhận đơn thử' : 'Đã tiếp nhận đơn hàng') : 'Thông tin đơn hàng', '<div class="row"><span>Mã đơn hàng</span><strong>' + esc(o.id) + '</strong></div><div class="row"><span>Trạng thái</span><strong>' + esc(statuses[o.status] || o.status) + '</strong></div>' + rows + '<div class="row money-line"><strong>Tổng thanh toán</strong><strong>' + fmt(o.total) + '</strong></div>' + shipmentList(o) + (token ? '<p class="muted">Giữ mã tra cứu này để xem tình trạng đơn trên thiết bị khác.</p><code style="overflow-wrap:anywhere">' + esc(token) + '</code>' : '') + '<div class="section-buttons">' + button('browse', 'Tiếp tục mua sắm', '', 'primary') + '</div>');
}
function track() {
  const last = read('lastOrder', {});
  openDialog('track', 'Tra cứu đơn hàng', '<form id="track-form" class="stack"><label>Mã đơn hàng<input name="id" value="' + esc(last.id) + '" required></label><label>Mã tra cứu riêng<input name="token" value="' + esc(last.token) + '" required></label><div class="form-error" role="alert"></div><button class="primary">Tra cứu</button></form>');
}
function filters() {
  openDialog('filters', 'Bộ lọc sản phẩm', '<form id="filters" class="stack"><label>Danh mục<select name="category"><option value="">Tất cả danh mục</option>' + tree().map(c => '<option value="' + esc(c.id) + '" ' + (String(c.id) === String(category) ? 'selected' : '') + '>' + '　'.repeat(c.depth) + esc(c.name) + '</option>').join('') + '</select></label><label>Nguồn hàng<select name="mode"><option value="">Tất cả nguồn hàng</option>' + Object.entries(modes).map(([k, v]) => '<option value="' + k + '" ' + (mode === k ? 'selected' : '') + '>' + v + '</option>').join('') + '</select></label><label>Giá tối đa (đồng)<input type="number" min="0" step="1" name="ceiling" value="' + esc(ceiling) + '" placeholder="Không giới hạn"></label><div class="section-buttons"><button class="primary">Áp dụng bộ lọc</button>' + button('clear', 'Xóa bộ lọc', '', 'secondary') + '</div></form>');
}
function categories() {
  openDialog('categories', 'Danh mục sản phẩm', button('category', 'Tất cả sản phẩm', '', 'wide-link') + tree().map(c => '<button class="wide-link" style="padding-left:' + c.depth * 16 + 'px" data-action="category" data-id="' + esc(c.id) + '">' + esc(c.name) + '</button>').join(''));
}
function faq() {
  const faqs = data.settings.faq || [];
  openDialog('faq', 'Chính sách cửa hàng', faqs.map(f => '<details><summary>' + esc(f.question) + '</summary><p>' + esc(f.answer) + '</p></details>').join('') || '<p>Cửa hàng chưa công bố chính sách.</p>');
}
const assistantIcons = {
  leaf: '<path d="M4 17c5 0 8-4 10-11"/><path d="M20 3c-7-1-15 2-15 9 0 4 3 6 6 5 6-1 8-8 9-14Z"/>',
  price: '<path d="M3 10 10 3h9l2 2v8l-8 8-10-10z"/><circle cx="15.5" cy="7.5" r="1"/>',
  parcel: '<path d="m3 7 9-4 9 4-9 5zM3 7v10l9 5 9-5V7m-9 5v10"/>',
  compare: '<path d="M4 8h15l-4-4m5 12H5l4 4"/>',
};

function assistantIcon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    assistantIcons[name] + '</svg>';
}

let chatContext = {visible: [], family: [], budget: []};
let chatDraft = '';

function assistantCard(p) {
  const id = esc(p.id);
  const label = esc(p.name);
  const stockBadge = badge(p);
  return '<article class="mini-product assistant-product">' +
    '<button class="assistant-item-photo" data-action="chat-detail" data-id="' + id +
    '" aria-label="Xem ' + label + '">' + photo(p) + '</button>' +
    '<div class="assistant-item-info">' + stockBadge +
    '<button class="assistant-item-name" data-action="chat-detail" data-id="' + id + '">' +
    label + '</button><strong>' + fmt(p.price) + '</strong></div>' +
    '<button class="assistant-item-add" data-action="chat-add" data-id="' + id +
    '" aria-label="Thêm ' + label + ' vào giỏ" title="Thêm vào giỏ" ' +
    (available(p) ? '' : 'disabled') + '>' + ico('plus') + '</button></article>';
}

function promptRow(label, question, symbol) {
  return '<button type="button" class="assistant-prompt" data-action="prompt" data-id="' +
    esc(question) + '">' + assistantIcon(symbol) + '<span>' + esc(label) + '</span></button>';
}

function assistantWelcome() {
  return '<div class="assistant-welcome"><div class="assistant-welcome-mark">' + assistantIcon('leaf') +
    '</div><h3>Bạn đang tìm món gì?</h3><p>Kể mình nghe bạn cần gì và muốn chi bao nhiêu. Mình sẽ tìm trong cửa hàng giúp bạn.</p>' +
    '<div class="assistant-prompts">' +
    promptRow('Tìm món dưới 500.000 ₫', 'Có gì dưới 500.000đ?', 'price') +
    promptRow('Xem hàng có sẵn', 'Gợi ý sản phẩm có sẵn', 'leaf') +
    promptRow('Hỏi về phí giao hàng', 'Phí giao hàng bao nhiêu?', 'parcel') +
    '</div></div>';
}

function assistantMessage(message, index) {
  const recommendations = (message.ids || []).map(product).filter(p => p && p.active !== false);
  let text = message.text || '';
  // Catalog answers often describe each item on its own line. Use the lines as
  // captions, directly beside their corresponding link, with no repeated title.
  const lines = text.split('\n').filter(Boolean);
  const paired = recommendations.length > 1 && lines.length === recommendations.length &&
    recommendations.every((p, i) => lines[i].startsWith(p.name + ' — '));
  if (paired) text = '';
  const cards = recommendations.map((p, i) => {
    const caption = paired ? '<p class="assistant-caption">' +
      esc(lines[i].slice(p.name.length + 3)) + '</p>' : '';
    return '<div class="assistant-recommendation">' + assistantCard(p) + caption + '</div>';
  }).join('');
  const retry = message.error && index === messages.length - 1 ? button('chat-retry', 'Thử gửi lại', String(index), 'assistant-retry') : '';
  return '<div class="assistant-turn ' + (message.user ? 'is-user' : 'is-assistant') +
    '" data-message="' + index + '"><span class="assistant-sr">' +
    (message.user ? 'Bạn' : 'Trợ lý mua sắm') + '</span>' +
    (text ? '<p class="assistant-bubble">' + esc(text) + '</p>' : '') +
    (cards ? '<div class="assistant-recommendations">' + cards + '</div>' : '') + retry + '</div>';
}

function suggestedFollowup() {
  if (chatBusy || !messages.length || messages.at(-1)?.error) return '';
  const ids = chatContext.visible;
  if (ids.length > 1) return promptRow('Món nào rẻ nhất?', 'Trong các món vừa xem, món nào rẻ nhất?', 'compare');
  if (ids.length === 1) return promptRow('Dự kiến giao bao lâu?', 'Món này dự kiến giao bao lâu?', 'parcel');
  if (chatContext.family.length) return promptRow('Xem hàng có sẵn', 'Còn hàng có sẵn thì sao?', 'leaf');
  return '';
}

function paintAssistant() {
  const log = $('.assistant-thread');
  if (!log) return;
  const rendered = Number(log.dataset.count || 0);
  if (!messages.length) {
    log.innerHTML = assistantWelcome();
  } else {
    if (rendered > messages.length || !rendered) log.replaceChildren();
    log.querySelector('.assistant-pending')?.remove();
    log.querySelectorAll('.assistant-retry').forEach(button => {
      if (Number(button.dataset.id) !== messages.length - 1) button.remove();
    });
    const start = rendered <= messages.length ? rendered : 0;
    if (start < messages.length) {
      log.insertAdjacentHTML('beforeend', messages.slice(start).map((m, i) => assistantMessage(m, i + start)).join(''));
    }
    if (chatBusy) log.insertAdjacentHTML('beforeend', '<div class="assistant-pending" role="status"><span></span>Đang tra cứu…</div>');
  }
  log.dataset.count = String(messages.length);
  const followup = $('.assistant-followup');
  followup.innerHTML = suggestedFollowup();
  followup.hidden = !followup.firstElementChild;
  $('#chat-form button[type="submit"]').disabled = chatBusy;
  const latest = log.lastElementChild;
  if (latest && messages.length) {
    const offset = latest.getBoundingClientRect().top - log.getBoundingClientRect().top;
    log.scrollTop += offset - 12;
  }
}

function chat() {
  if (!dialog.open || dialogType !== 'chat') {
    const store = data.settings.name || 'Nếp Market';
    const html = '<section class="assistant-panel" aria-label="Trò chuyện với cửa hàng">' +
      '<div class="assistant-store">' + assistantIcon('leaf') + '<span>' + esc(store) + '</span></div>' +
      '<div class="assistant-thread" role="log" aria-label="Cuộc trò chuyện" aria-live="polite"></div>' +
      '<div class="assistant-footer"><div class="assistant-followup" hidden></div>' +
      '<form class="assistant-composer" id="chat-form"><input name="message" maxlength="1000" ' +
      'aria-label="Nội dung tin nhắn" required autocomplete="off" placeholder="Nhắn cho trợ lý…" value="' +
      esc(chatDraft) + '"><button type="submit" aria-label="Gửi tin nhắn">' + ico('send') + '</button></form>' +
      '<div class="assistant-feedback" role="status"></div></div></section>';
    openDialog('chat', 'Trợ lý mua sắm', html);
    const input = $('#chat-form input');
    input.addEventListener('input', () => {chatDraft = input.value;});
    if (window.matchMedia('(min-width: 701px)').matches) input.focus({preventScroll: true});
  }
  paintAssistant();
}

function rememberChatScope(reply) {
  const hasFamily = Array.isArray(reply.searchProductIds);
  const ids = Array.isArray(reply.productIds) ? reply.productIds : [];
  if (ids.length || hasFamily) chatContext.visible = ids.slice();
  if (hasFamily) {
    chatContext.family = reply.searchProductIds.slice();
    if (!chatContext.family.length) chatContext.budget = [];
  } else if (ids.length && !chatContext.family.length) {
    // The local server also supports replies containing only visible products.
    chatContext.family = ids.slice();
  }
  if (Array.isArray(reply.searchBudget)) chatContext.budget = reply.searchBudget.slice(0, 4);
}

async function ask(question, productContext, retryIndex) {
  const text = String(question || '').trim();
  if (!text || chatBusy) return;
  if (productContext) chatContext = {visible: productContext.slice(), family: productContext.slice(), budget: []};
  if (retryIndex === messages.length - 1 && messages[retryIndex]?.error) {
    messages.pop();
    const stale = $('.assistant-thread [data-message="' + retryIndex + '"]');
    if (stale) {
      stale.remove();
      $('.assistant-thread').dataset.count = String(messages.length);
    }
  } else {
    messages.push({text, user: true});
  }
  const payload = {
    message: text,
    contextProductIds: chatContext.visible.slice(),
    searchProductIds: chatContext.family.slice(),
    searchBudget: chatContext.budget.slice()
  };
  chatDraft = '';
  const input = $('#chat-form input');
  if (input) input.value = '';
  chatBusy = true;
  chat();
  try {
    const reply = await api('/nep/api/chat', payload);
    rememberChatScope(reply);
    messages.push({text: reply.answer, ids: Array.isArray(reply.productIds) ? reply.productIds : []});
  } catch (error) {
    messages.push({
      text: error.message || 'Mình chưa nhận được phản hồi. Bạn thử gửi lại nhé.',
      error: true, question: text
    });
  } finally {
    chatBusy = false;
    if (dialog.open && dialogType === 'chat') paintAssistant();
  }
}

function applySettings(settings) {
  window.dispatchEvent(new CustomEvent('nep:settings', {detail:settings}));
  const edited = settings.appearanceEdited === true;
  const originalScene = !settings.heroImage || asset(settings.heroImage) === asset('/nep/images/hero.webp');
  const stockCopy = !edited && originalScene;
  const previousTitle = 'Đồ hay,\nsống đẹp.';
  const previousIntro = 'Khám phá những món đồ cho ngôi nhà, góc làm việc và những ngày xuống phố.';
  const previousEyebrow = 'BỘ SƯU TẬP ĐỜI SỐNG';
  function copy(value, original, editorial) {
    if (edited) return String(value ?? '').normalize('NFC');
    return String(stockCopy && (!value || value===original) ? editorial : value || original).normalize('NFC');
  }
  const eyebrow = $('#hero-eyebrow'), title = $('#hero-title'), intro = $('.hero-copy p');
  eyebrow.textContent = copy(settings.heroEyebrow, previousEyebrow, 'BỘ SƯU TẬP NHÀ & PHỐ');
  eyebrow.hidden = !eyebrow.textContent;
  const [first,...rest] = copy(settings.heroTitle, previousTitle, 'Cốc gốm\nvà túi vải').split('\n');
  title.textContent = first;
  if (rest.length) {
    const em = document.createElement('em');
    em.textContent = rest.join(' ');
    title.append(document.createElement('br'), em);
  }
  title.hidden = !title.textContent.trim();
  intro.textContent = copy(settings.heroDescription, previousIntro,
    'Chọn cốc men ngà để uống cà phê hoặc túi canvas để đựng sách và đồ cá nhân.');
  intro.hidden = !intro.textContent;
  if (settings.contact) $('#shop-contact').textContent = settings.contact;
}
async function load() {
  data = await api('/nep/api/catalog');
  applySettings(data.settings);
  if (data.settings.name) {
    $('#brand-name').textContent = data.settings.name.normalize('NFC');
    $('#foot-brand').textContent = data.settings.name.normalize('NFC');
    document.title = data.settings.name + ' · Cửa hàng trực tuyến';
  }
  const t = Number(data.settings.freeShippingThreshold);
  $('#ship-note').textContent = t > 0 ? 'Miễn phí giao hàng cho đơn từ ' + fmt(t) : 'Miễn phí giao hàng cho mọi đơn hàng';
  if (data.settings.demoMode) {
    $('#ship-note').textContent = 'Bản demo CV · Đơn hàng lưu trên trình duyệt của bạn';
  }
  renderScene();
  render();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const {
    action,
    id
  } = el.dataset;
  switch (action) {
    case 'demo-buyer': {
      const form = $('#checkout-form');
      if (data.settings.demoMode && form) {
        form.elements.name.value = 'Khách trải nghiệm';
        form.elements.phone.value = '0000000000';
        form.elements.address.value = 'Điểm nhận minh họa, địa chỉ thử nghiệm';
        form.elements.note.value = 'Đơn mô phỏng.';
      }
      break;
    }
    case 'close':
      closeDialog();
      break;
    case 'categories':
      categories();
      break;
    case 'cart':
      showCart();
      break;
    case 'checkout':
      checkout();
      break;
    case 'track':
      track();
      break;
    case 'chat':
      chat();
      break;
    case 'faq':
      faq();
      break;
    case 'intents':
      chooseIntent();
      break;
    case 'select-intent':
      activeIntent = id;
      category = mode = ceiling = '';
      onlyFavorites = false;
      $('#query').value = '';
      render();
      goCatalog();
      break;
    case 'clear-intent':
      activeIntent = '';
      render();
      break;
    case 'filter':
      filters();
      break;
    case 'share':
      {
        const url = new URL('/nep/', location.origin);
        url.searchParams.set('san-pham', id);
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(url.href).then(() => {
            el.textContent = 'Đã sao chép liên kết';
          }).catch(() => window.prompt('Liên kết sản phẩm', url.href));
        } else window.prompt('Liên kết sản phẩm', url.href);
        break;
      }
    case 'chat-detail':
      detail(id);
      if (dialog.open && dialogType === 'detail') {
        body.insertAdjacentHTML('afterbegin', button('chat', 'Trở về cuộc trò chuyện', '', 'assistant-back'));
      }
      break;
    case 'chat-add': {
      const feedback = $('.assistant-feedback');
      if (feedback) feedback.textContent = add(id)
        ? 'Đã thêm ' + product(id).name + ' vào giỏ.'
        : 'Số lượng vượt mức có thể đặt.';
      break;
    }
    case 'chat-retry': {
      const index = Number(id);
      if (messages[index]?.error) ask(messages[index].question, null, index);
      break;
    }
    case 'prompt':
      ask(id);
      break;
    case 'ask-product':
      ask('Giới thiệu sản phẩm ' + product(id).name, [id]);
      break;
    case 'detail':
      detail(id);
      break;
    case 'add':
      if (add(id)) notify('Đã thêm vào giỏ hàng.');
      break;
    case 'add-detail':
      if (add(id)) showCart();
      break;
    case 'minus':
      add(id, -1);
      showCart();
      break;
    case 'plus':
      add(id);
      showCart();
      break;
    case 'remove':
      delete cart[id];
      save('cart', cart);
      checkoutAttempt = null;
      cartCount();
      showCart();
      break;
    case 'favorite':
      if (favorites.has(id)) favorites.delete(id);else favorites.add(id);
      save('favorites', [...favorites]);
      render();
      break;
    case 'favorites':
      activeIntent = '';
      onlyFavorites = !onlyFavorites;
      category = mode = ceiling = '';
      $('#query').value = '';
      render();
      goCatalog();
      break;
    case 'clear':
      activeIntent = '';
      category = mode = ceiling = '';
      onlyFavorites = false;
      $('#query').value = '';
      render();
      goCatalog();
      break;
    case 'category':
      category = id || '';
      onlyFavorites = false;
      render();
      goCatalog();
      break;
    case 'browse':
      goCatalog();
      break;
    case 'retry':
      start();
      break;
  }
});
$('#query').addEventListener('input', render);
$('#sort').addEventListener('change', render);
document.addEventListener('submit', async e => {
  const form = e.target;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  if (form.id === 'search-form') {
    render();
    goCatalog();
    return;
  }
  if (form.id === 'filters') {
    category = f.category;
    mode = f.mode;
    ceiling = f.ceiling;
    render();
    goCatalog();
    return;
  }
  if (form.id === 'chat-form') {
    ask(f.message);
    return;
  }
  const submit = form.querySelector('button:not([type=button])');
  if (!submit || submit.disabled) return;
  submit.disabled = true;
  const error = form.querySelector('.form-error');
  if (error) error.textContent = '';
  try {
    if (form.id === 'track-form') {
      const {
        order
      } = await api('/nep/api/track', {
        id: f.id.trim(),
        token: f.token.trim()
      });
      orderView({
        ...order,
        token: f.token.trim()
      });
    } else if (form.id === 'checkout-form') {
      const payload = {
        ...f,
        expectedTotal: Number(form.dataset.total),
        items: cartEntries().map(({
          p,
          n
        }) => ({
          productId: p.id,
          expectedPrice: p.price,
          quantity: n
        }))
      };
      const sig = JSON.stringify(payload);
      if (checkoutAttempt?.sig !== sig) checkoutAttempt = {
        sig,
        id: crypto.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
      };
      const {
        order
      } = await api('/nep/api/orders', {
        ...payload,
        requestId: checkoutAttempt.id
      });
      cart = {};
      save('cart', cart);
      cartCount();
      save('lastOrder', {
        id: order.id,
        token: order.token
      });
      checkoutAttempt = null;
      orderView(order, true);
      load().catch(() => {});
    }
  } catch (err) {
    if (form.id === 'checkout-form' && err.status === 409 && dialog.open && dialogType === 'checkout') {
      try {
        await load();
        const needsEdit = Object.keys(cart).some(id => !product(id) || (product(id).mode === 'stock' && cart[id] > product(id).stock));
        if (needsEdit) {
          for (const id of Object.keys(cart)) if (!product(id)) delete cart[id];
          save('cart', cart);
          cartCount();
          showCart();
          const notice = document.createElement('p');
          notice.className = 'form-error';
          notice.textContent = err.message + ' Vui lòng kiểm tra lại số lượng trong giỏ.';
          body.prepend(notice);
        } else {
          checkout();
          const renewed = $('#checkout-form');
          for (const key of ['name', 'phone', 'address', 'note']) renewed.elements[key].value = f[key];
          renewed.querySelector('.form-error').textContent = err.message + ' Vui lòng xem lại tổng tiền rồi xác nhận.';
        }
      } catch {
        if (error) error.textContent = err.message + ' Vui lòng tải lại trang để xem giỏ hàng mới nhất.';
      }
    } else if (error) error.textContent = err.message;
  } finally {
    submit.disabled = false;
  }
});
async function start() {
  try {
    await load();
    const id = new URLSearchParams(location.search).get('san-pham');
    if (id && product(id)) detail(id);
  } catch (err) {
    $('#products').innerHTML = '<div class="empty">' + esc(err.message) + ' ' + button('retry', 'Tải lại', '', 'link') + '</div>';
  }
}
start();
