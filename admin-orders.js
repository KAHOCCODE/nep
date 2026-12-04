'use strict';

const statuses = {
  new: 'Mới tiếp nhận',
  confirmed: 'Đã xác nhận',
  processing: 'Đang chuẩn bị',
  shipped: 'Đã bàn giao',
  in_transit: 'Đang vận chuyển',
  delivery_failed: 'Giao thất bại',
  delivered: 'Đã giao',
  returning: 'Đang hoàn',
  returned: 'Đã hoàn',
  partially_returned: 'Hoàn một phần',
  cancelled: 'Đã hủy'
};
const shipmentStates = {pending: 'Chờ bàn giao', ...statuses};
const shipmentNext = {
  pending: ['shipped'],
  shipped: ['in_transit', 'delivered', 'delivery_failed'],
  in_transit: ['delivered', 'delivery_failed'],
  delivery_failed: ['in_transit', 'returning'],
  delivered: ['returning'],
  returning: ['returned']
};
const commandLabels = {
  confirmed: 'Xác nhận đơn', processing: 'Bắt đầu chuẩn bị', cancelled: 'Hủy đơn',
  shipped: 'Bàn giao kiện', in_transit: 'Đang vận chuyển', delivered: 'Xác nhận đã giao',
  delivery_failed: 'Báo giao thất bại', returning: 'Bắt đầu hoàn hàng', returned: 'Nhận lại kiện'
};
const dayMs = 86400000;
const dateKey = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
});
const reportFilter = {period: 'all', from: '', to: '', status: '', measure: 'orders'};
const selectedInlineActions = new Map();

function orderDay(value) {
  const stamp = new Date(value);
  return Number.isFinite(stamp.getTime()) ? dateKey.format(stamp) : '';
}

function shiftDay(key, days) {
  return new Date(Date.parse(key + 'T00:00:00Z') + days * dayMs).toISOString().slice(0, 10);
}

function shortDay(key) {
  const [year, month, day] = key.split('-');
  return day + '/nep/' + month + '/nep/' + year;
}

function statePill(code, label = statuses[code] || code) {
  const known = Object.hasOwn(statuses, code) || code === 'pending';
  return '<span class="order-state state-' + (known ? code : 'unknown') + '">' + e(label) + '</span>';
}

function allowedOrderMoves(order) {
  if (order.status === 'new') return ['confirmed', 'cancelled'];
  if (order.status === 'confirmed') return ['processing', 'cancelled'];
  if (order.status === 'processing' && (order.shipments || []).every(s => s.status === 'pending')) return ['cancelled'];
  return [];
}

function allowedShipmentMoves(order, shipment) {
  if (['new', 'confirmed', 'cancelled'].includes(order.status)) return [];
  return shipmentNext[shipment.status] || [];
}

function shipmentCommands(order) {
  const commands = [];
  for (const shipment of order.shipments || []) {
    for (const target of allowedShipmentMoves(order, shipment)) {
      const retry = shipment.status === 'delivery_failed' && target === 'in_transit';
      commands.push({
        shipment, target,
        label: (retry ? 'Giao lại' : commandLabels[target]) + ' · ' + shipment.id
      });
    }
  }
  return commands;
}

function orderCommands(order) {
  const direct = allowedOrderMoves(order).map(target => ({target, label: commandLabels[target]}));
  return [...direct.filter(cmd => cmd.target !== 'cancelled'), ...shipmentCommands(order),
    ...direct.filter(cmd => cmd.target === 'cancelled')];
}

function commandKey(cmd) {
  return [cmd.shipment?.id || '', cmd.shipment?.revision ?? '', cmd.target].join('|');
}

function inlineAction(order) {
  const commands = orderCommands(order);
  if (!commands.length) return '<span class="sub">—</span>';
  const selected = selectedInlineActions.get(order.id);
  return '<div class="order-inline">' +
    '<select data-order-command="' + e(order.id) + '" aria-label="Thao tác cho đơn ' + e(order.id) + '">' +
    options(commands.map(cmd => [commandKey(cmd), cmd.label]), selected) + '</select>' +
    btn('Áp dụng', 'order-apply', order.id, 'small-btn order-apply') + '</div>';
}

function shipmentSummary(order) {
  return (order.shipments || []).map(s => '<div class="shipment-line"><b>' + e(s.id) +
    '</b> ' + statePill(s.status, shipmentStates[s.status]) + '</div>').join('') || '—';
}

function orderRows(orders, detailed = false) {
  if (!orders.length) return empty('Chưa có đơn phù hợp với bộ lọc này.');
  const columns = detailed
    ? ['Mã đơn / ngày đặt', 'Khách hàng', 'Tổng đơn', 'Trạng thái đơn', 'Kiện hàng', 'Thao tác']
    : ['Mã đơn / ngày đặt', 'Tổng đơn', 'Trạng thái'];
  const rows = orders.map(order => {
    const name = '<button type="button" class="order-id" data-action="order" data-id="' + e(order.id) +
      '">' + e(order.id) + '</button><small>' + e(date(order.createdAt)) + '</small>' +
      (order.isDemo ? '<small>Đơn minh họa</small>' : '');
    const cells = [name];
    if (detailed) cells.push('<strong>' + e(order.name) + '</strong><small>' + e(order.phone) + '</small>');
    cells.push('<span class="order-money">' + amount(order.total) + '</span>', statePill(order.status));
    if (detailed) cells.push(shipmentSummary(order), inlineAction(order));
    return tableRow(cells);
  });
  return '<div class="order-grid">' + table(columns, rows) + '</div>';
}

function orderMatches(order, query) {
  if (!query) return true;
  const terms = [order.id, order.name, order.phone, ...order.items.flatMap(item => [item.name, item.sku]),
    ...(order.shipments || []).flatMap(s => [s.trackingNumber, s.carrier])];
  return norm(terms.join(' ')).includes(norm(query));
}

function orderTabs(rows) {
  const counts = new Map();
  for (const order of rows) counts.set(order.status, (counts.get(order.status) || 0) + 1);
  return '<div class="order-tabs" aria-label="Lọc đơn theo trạng thái">' +
    [['', 'Tất cả'], ...Object.entries(statuses)].map(([code, label]) => {
      const active = filters.orders.status === code;
      return '<button type="button" class="order-tab state-' + (code || 'all') +
        '" data-order-tab="' + code + '" aria-pressed="' + active + '">' + e(label) +
        ' <span>' + (code ? counts.get(code) || 0 : rows.length) + '</span></button>';
    }).join('') + '</div>';
}

function orderResults() {
  const matched = sortedOrders().filter(order => orderMatches(order, filters.orders.q));
  const rows = matched.filter(order => !filters.orders.status || order.status === filters.orders.status);
  return orderTabs(matched) + orderRows(rows, true);
}

function ordersPage() {
  return '<div class="panel orders-workspace"><div class="toolbar">' +
    searchBox('orders', 'Tìm mã đơn, khách, SKU hoặc mã vận đơn') +
    '</div><div id="results">' + orderResults() + '</div></div>';
}

function deliveredValue(order) {
  const delivered = new Set((order.shipments || []).filter(s => s.status === 'delivered')
    .flatMap(s => s.productIds));
  const historical = !order.shipments?.length && order.status === 'delivered';
  return order.items.reduce((sum, item) => sum + (historical || delivered.has(item.productId)
    ? Number(item.price) * Number(item.quantity) : 0), 0);
}

function periodLimits(orders) {
  const today = orderDay(Date.now());
  if (reportFilter.period === 'custom') return {from: reportFilter.from, to: reportFilter.to};
  if (reportFilter.period !== 'all') return {from: shiftDay(today, 1 - Number(reportFilter.period)), to: today};
  const dates = orders.map(order => orderDay(order.createdAt)).filter(Boolean).sort();
  return {from: dates[0] || today, to: dates.at(-1) || today};
}

function reportToolbar() {
  const periods = [['all', 'Toàn thời gian'], ['7', '7 ngày qua'], ['30', '30 ngày qua'], ['custom', 'Tùy chọn']];
  const controls = '<label>Kỳ báo cáo<select data-report-filter="period">' +
    options(periods, reportFilter.period) + '</select></label>' +
    '<label>Trạng thái đơn<select data-report-filter="status">' +
    options(Object.entries(statuses), reportFilter.status, 'Tất cả trạng thái') + '</select></label>';
  const dates = reportFilter.period === 'custom'
    ? ['from', 'to'].map((key, i) => '<label>' + (i ? 'Đến ngày' : 'Từ ngày') +
      '<input type="date" data-report-filter="' + key + '" value="' + e(reportFilter[key]) + '"></label>').join('')
    : '';
  return '<div class="report-controls">' + controls + dates + '</div>';
}

function volumeBuckets(orders, from, to) {
  const span = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / dayMs) + 1);
  const width = Math.ceil(span / 12);
  const bins = Array.from({length: Math.ceil(span / width)}, (_, i) => ({
    start: shiftDay(from, i * width), end: shiftDay(from, Math.min((i + 1) * width - 1, span - 1)),
    count: 0, value: 0
  }));
  for (const order of orders) {
    const index = Math.floor((Date.parse(orderDay(order.createdAt)) - Date.parse(from)) / dayMs / width);
    if (bins[index]) {
      bins[index].count++;
      bins[index].value += deliveredValue(order);
    }
  }
  return bins;
}

function reportChart(orders, from, to) {
  const bins = volumeBuckets(orders, from, to);
  const isValue = reportFilter.measure === 'value';
  const values = bins.map(b => isValue ? b.value : b.count);
  const maxValue = Math.max(...values, 0);
  const peak = Math.max(maxValue, 1);
  const formatter = x => isValue ? amount(x) : String(x) + ' đơn';
  const chart = bins.map((bucket, i) => {
    const fullDate = shortDay(bucket.start) + (bucket.start === bucket.end ? '' : ' – ' + shortDay(bucket.end));
    const label = fullDate + ' · ' + formatter(values[i]);
    return '<div class="chart-column" title="' + e(label) + '" aria-label="' + e(label) + '">' +
      '<div class="chart-track"><i style="height:' + Math.round(values[i] / peak * 100) + '%"></i></div>' +
      '<small>' + shortDay(bucket.start).slice(0, 5) + '</small></div>';
  }).join('');
  const metric = '<select data-report-filter="measure" aria-label="Chỉ số biểu đồ">' +
    options([['orders', 'Số đơn'], ['value', 'Tiền hàng đã giao']], reportFilter.measure) + '</select>';
  const details = '<details class="chart-data"><summary>Xem số liệu từng kỳ</summary>' + table(
    ['Từ ngày', 'Đến ngày', 'Số đơn', 'Tiền hàng đã giao'],
    bins.map(b => tableRow([shortDay(b.start), shortDay(b.end), e(b.count), amount(b.value)]))
  ) + '</details>';
  return panel('Theo ngày đặt hàng', '<div class="chart-caption">' + e(formatter(maxValue)) +
    '</div><div class="chart-area">' + chart + '</div>' + details, metric);
}

function dashboard() {
  const orders = sortedOrders();
  const limits = periodLimits(orders);
  const controls = reportToolbar();
  if (!limits.from || !limits.to || limits.from > limits.to) {
    return controls + empty('Chọn khoảng ngày hợp lệ để xem báo cáo.');
  }
  const cohort = orders.filter(order => {
    const day = orderDay(order.createdAt);
    return day >= limits.from && day <= limits.to;
  });
  const rows = cohort.filter(order => !reportFilter.status || reportFilter.status === order.status);
  const delivered = rows.reduce((sum, order) => sum + deliveredValue(order), 0);
  const returned = rows.filter(order => (order.shipments || []).some(s => s.status === 'returned')).length;
  const kpis = [['Tiền hàng đã giao', amount(delivered)], ['Đơn trong kỳ', rows.length],
    ['Đang chuẩn bị hoặc giao', rows.filter(o => ['processing','shipped','in_transit'].includes(o.status)).length],
    ['Đơn có kiện đã hoàn', returned]];
  const cards = '<div class="stats">' + kpis.map(([label, value]) => '<div class="stat"><span class="sub">' +
    e(label) + '</span><strong>' + e(value) + '</strong></div>').join('') + '</div>';
  const counts = new Map();
  for (const order of rows) counts.set(order.status, 1 + (counts.get(order.status) || 0));
  const split = [...counts].sort((a, b) => b[1] - a[1]).map(([code, count]) =>
    '<div class="summary-row">' + statePill(code) + '<strong>' + count + '</strong></div>').join('');
  const catalog = state.products.filter(p => p.active);
  const sources = Object.entries(modes).map(([code,label]) =>
    '<div class="summary-row"><span>' + e(label) + '</span><strong>' + catalog.filter(p => p.mode === code).length + '</strong></div>').join('');
  return controls + cards + '<p class="report-definition">Tiền hàng đã giao tính theo ngày đặt đơn (giờ Việt Nam), ' +
    'chỉ gồm sản phẩm thuộc kiện hiện đã giao, loại phí vận chuyển và kiện đang hoàn hoặc đã hoàn. ' +
    'Đối soát tiền COD và hoàn tiền được thực hiện riêng.</p><div class="report-panels">' +
    reportChart(rows, limits.from, limits.to) + panel('Phân bổ trạng thái', split || empty('Chưa có đơn trong kỳ.')) + '</div>' +
    '<div class="two-panel">' + panel('Đơn mới nhất trong kỳ', orderRows(rows.slice(0, 6)), '<a class="small-btn" href="#orders">Xem tất cả</a>') +
    panel('Sản phẩm đang bán', sources + '<div class="summary-row"><span>Tồn tại kho từ 3 trở xuống</span><strong>' +
      catalog.filter(p => p.mode === 'stock' && p.stock <= 3).length + '</strong></div>') + '</div>';
}

function stockDecision() {
  return '<fieldset class="restock-decision"><legend>Nhập kho lại số hàng vừa nhận?</legend>' +
    '<label class="check"><input required type="radio" name="restock" value="yes"> Có, đã kiểm hàng</label>' +
    '<label class="check"><input required type="radio" name="restock" value="no"> Không nhập lại kho</label></fieldset>';
}

function shipmentSection(order, shipment) {
  const next = allowedShipmentMoves(order, shipment);
  const names = order.items.filter(item => shipment.productIds.includes(item.productId))
    .map(item => item.name + ' × ' + item.quantity).join(', ');
  const heading = '<div class="shipment-head"><div><strong>' + e(shipment.id) + ' · ' +
    e(modes[shipment.mode]) + (shipment.supplier ? ' · ' + e(shipment.supplier) : '') +
    '</strong><p class="sub">' + e(names) + '</p></div>' + statePill(shipment.status, shipmentStates[shipment.status]) + '</div>';
  if (!next.length) {
    const tracking = [shipment.carrier, shipment.trackingNumber].filter(Boolean).map(e).join(' · ');
    return '<article class="shipment">' + heading + (tracking ? '<p>' + tracking + '</p>' : '') + '</article>';
  }
  const statusOptions = shipment.status === 'delivered'
    ? options(next.map(code => [code, commandLabels[code]]), '', 'Chọn thao tác')
    : options([shipment.status, ...next].map(code => [code, shipmentStates[code]]), shipment.status);
  return '<form class="shipment" data-shipment="' + e(shipment.id) + '">' + heading + '<div class="form-grid">' +
    field('Đơn vị vận chuyển', input('carrier', shipment.carrier, 'text', 'maxlength="120"')) +
    field('Mã vận đơn', input('trackingNumber', shipment.trackingNumber, 'text', 'maxlength="120"')) +
    field('Trạng thái kiện', '<select name="status" required>' + statusOptions + '</select>') +
    '</div><p class="error" data-error role="alert"></p><div class="form-foot">' +
    '<button type="submit" class="secondary">Lưu kiện hàng</button></div></form>';
}

async function submitOrderCommand(order, cmd, trigger, tracking = {}, reopen = false) {
  const shipment = cmd.shipment;
  const payload = shipment ? {id: order.id, shipmentId: shipment.id, revision: shipment.revision,
    status: cmd.target, ...tracking} : {id: order.id, status: cmd.target};
  const execute = async (button, errorElement) => {
    button.disabled = true;
    errorElement.textContent = '';
    try {
      await api(shipment ? 'orders/shipment' : 'orders/status', payload);
      await refresh();
      if (reopen) orderDetail(order.id);
      else if ($('editor').open) $('editor').close();
      toast('Đã cập nhật ' + (shipment ? 'kiện ' + shipment.id : 'đơn ' + order.id) + '.');
    } catch (error) {
      if (error.status === 409) {
        try {
          await refresh();
          if ($('editor').open) orderDetail(order.id);
          toast('Đơn vừa thay đổi. Đã tải lại trạng thái hiện tại.');
        } catch (refreshError) {
          errorElement.textContent = refreshError.message;
        }
      } else {
        errorElement.textContent = error.message;
      }
    } finally {
      button.disabled = false;
    }
  };
  if (['returning', 'returned', 'cancelled'].includes(cmd.target)) {
    const needsChoice = cmd.target === 'returned' && shipment.mode === 'stock';
    const explanation = {
      returning: 'Chuyển kiện này sang quy trình hoàn hàng.',
      returned: 'Xác nhận đã nhận lại toàn bộ hàng trong kiện. Việc hoàn tiền cho khách được xử lý riêng.',
      cancelled: 'Đơn sẽ được hủy. Hàng có sẵn đã giữ cho đơn này sẽ được trả về kho.'
    }[cmd.target];
    openDialog(commandLabels[cmd.target], '<form id="confirm-order-command"><p><strong>' +
      e(order.id) + (shipment ? ' · ' + e(shipment.id) : '') + '</strong></p><p>' + explanation + '</p>' +
      (needsChoice ? stockDecision() : '') + '<p class="error" data-error role="alert"></p><div class="form-foot">' +
      '<button data-close type="button" class="secondary">Đóng</button><button class="primary" type="submit">Xác nhận</button></div></form>');
    const form = $('confirm-order-command');
    form.onsubmit = ev => {
      ev.preventDefault();
      if (cmd.target === 'returned') payload.restock = needsChoice && form.elements.restock.value === 'yes';
      execute(form.querySelector('[type="submit"]'), form.querySelector('[data-error]'));
    };
    return;
  }
  await execute(trigger, trigger.closest('form')?.querySelector('[data-error]') || $('page-error'));
}

document.addEventListener('click', event => {
  const tab = event.target.closest('[data-order-tab]');
  if (tab) {
    filters.orders.status = tab.dataset.orderTab;
    const left = tab.parentElement.scrollLeft;
    $('results').innerHTML = orderResults();
    const selected = $('results').querySelector('[data-order-tab][aria-pressed="true"]');
    selected.parentElement.scrollLeft = left;
    selected.focus({preventScroll: true});
    return;
  }
  const button = event.target.closest('[data-action="order-apply"]');
  if (!button) return;
  const order = state.orders.find(o => String(o.id) === button.dataset.id);
  if (!order) return;
  const value = button.parentElement.querySelector('select').value;
  const cmd = orderCommands(order).find(action => commandKey(action) === value);
  if (cmd) submitOrderCommand(order, cmd, button);
});

document.addEventListener('change', event => {
  const control = event.target;
  if (control.matches('[data-order-command]')) {
    selectedInlineActions.set(control.dataset.orderCommand, control.value);
  }
  const key = control.dataset.reportFilter;
  if (!key || !Object.hasOwn(reportFilter, key)) return;
  reportFilter[key] = control.value;
  if (key === 'period' && control.value === 'custom' && !reportFilter.from) {
    reportFilter.to = orderDay(Date.now());
    reportFilter.from = shiftDay(reportFilter.to, -29);
  }
  render();
  $('content').querySelector('[data-report-filter="' + key + '"]')?.focus({preventScroll:true});
});
