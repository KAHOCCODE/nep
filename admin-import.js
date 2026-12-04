(() => {
  'use strict';
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'csv-title');
  dialog.innerHTML = `
    <div class="dialog-header"><h2 id="csv-title">Nhập và xuất danh mục</h2>
      <button class="icon-btn" type="button" aria-label="Đóng" data-action="close">×</button></div>
    <div class="csv-body">
      <div class="csv-downloads"><button type="button" class="secondary" data-action="template">Tải tệp mẫu</button>
        <button type="button" class="secondary" data-action="export">Xuất toàn bộ sản phẩm</button></div>
      <p>Hệ thống cập nhật sản phẩm theo SKU. SKU mới sẽ tạo sản phẩm mới. Dùng mã danh mục đã có và chọn nguồn hàng stock (có sẵn), preorder (đặt trước) hoặc dropship (nhà cung cấp giao).</p>
      <label>Chọn tệp CSV UTF-8<input type="file" accept=".csv,text/csv" data-file></label>
      <p class="sub">Tối đa 1.000 sản phẩm và 1,5 MB mỗi lượt. Tệp xuất gồm cả sản phẩm đã ẩn và tên nhà cung cấp.</p>
      <div class="csv-downloads"><button type="button" data-action="preview" class="secondary" disabled>Xem trước</button>
      <button type="button" data-action="import" class="primary" disabled>Lưu thay đổi</button></div>
      <p data-message role="status"></p><div data-result></div>
    </div>`;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/nep/admin-import.css';
  document.head.append(css);
  document.body.append(dialog);
  const find = (s) => dialog.querySelector(s);
  const input = find('[data-file]');
  const msg = find('[data-message]');
  const result = find('[data-result]');
  const preview = find('[data-action="preview"]');
  const commit = find('[data-action="import"]');
  let revision = '';
  let source = '';
  let busy = false;
  const names = {new: 'Tạo mới', updated: 'Cập nhật', unchanged: 'Giữ nguyên'};

  function reset() {
    revision = '';
    source = '';
    msg.textContent = '';
    result.replaceChildren();
    updateControls();
  }
  function updateControls() {
    input.disabled = busy;
    dialog.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
    preview.disabled = busy || !input.files.length;
    commit.disabled = busy || !revision;
  }
  function showReport(data) {
    const c = data.counts;
    msg.textContent = `Tạo mới ${c.new} · Cập nhật ${c.updated} · Giữ nguyên ${c.unchanged} · Có lỗi ${data.errors.length}`;
    const lines = [...data.errors.map((r) => `Dòng ${r.line} — ${r.message}`),
      ...data.rows.map((r) => `Dòng ${r.line} — ${r.sku} · ${r.name} · ${names[r.state]}`)];
    const list = document.createElement('ul');
    for (const line of lines) {
      const li = document.createElement('li');
      li.textContent = line;
      list.append(li);
    }
    result.replaceChildren(list);
  }
  async function api(data) {
    const res = await fetch('/nep/api/admin/catalog-csv', {method: 'POST', headers: {'Content-Type':'application/json'}, body:JSON.stringify(data)});
    const value = await res.json();
    if (!res.ok) throw new Error(value.error || 'Không thể xử lý tệp CSV.');
    return value;
  }
  function download(csv, filename) {
    const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-catalog-csv]')) return;
    input.value = '';
    reset();
    dialog.showModal();
  });
  input.addEventListener('change', reset);
  dialog.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
  dialog.addEventListener('click', async (e) => {
    const button = e.target.closest('button[data-action]');
    if (!button || busy) return;
    const action = button.dataset.action;
    if (action === 'close') { dialog.close(); return; }
    busy = true;
    updateControls();
    try {
      if (action === 'export' || action === 'template') {
        const data = await api({action});
        download(data.csv, action === 'template' ? 'mau-san-pham.csv' : 'danh-muc-san-pham.csv');
      } else if (action === 'preview') {
        reset();
        const file = input.files[0];
        if (file.size > 1500000) throw new Error('Tệp vượt quá 1,5 MB.');
        source = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer());
        const data = await api({action, csv:source});
        showReport(data);
        if (!data.errors.length && data.counts.new + data.counts.updated > 0) revision = data.revision;
      } else if (action === 'import') {
        const data = await api({action, csv:source, revision});
        reset();
        input.value = '';
        msg.textContent = `Đã tạo ${data.counts.new} và cập nhật ${data.counts.updated} sản phẩm.`;
        window.dispatchEvent(new Event('catalog-imported'));
      }
    } catch (err) {
      if (action === 'import') revision = '';
      msg.textContent = err.message;
    } finally {
      busy = false;
      updateControls();
    }
  });
})();
