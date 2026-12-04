'use strict';

function campaignEditor(c = {}) {
  const enabled=c.enabled!==false;
  return '<fieldset data-campaign class="campaign-card"><legend>'+e(c.name || 'Chương trình mới')+'</legend><div class="form-grid">'+
    field('Tên chương trình',input('eventName',c.name,'text','required maxlength="100" placeholder="Giáng sinh"'))+
    field('Hiệu ứng',select('effect',options([['none','Không dùng'],['snow','Tuyết rơi']],c.effect||'none')))+
    field('Thông báo trên đầu trang',input('banner',c.banner,'text','maxlength="240" placeholder="Ví dụ: Miễn phí giao hàng ngày 11.11"'),true)+
    field('Bắt đầu',input('start',c.start,'datetime-local','required'))+field('Kết thúc',input('end',c.end,'datetime-local','required'))+
    '<label class="check"><input type="checkbox" name="enabled" '+(enabled?'checked':'')+'>Bật theo lịch</label>'+
    '<div><button type="button" class="secondary" data-remove-campaign>Xóa chương trình</button></div></div></fieldset>';
}

function appearancePage() {
  const s=state.settings;
  const original=!s.appearanceEdited && (!s.heroImage||s.heroImage==='/nep/images/hero.webp');
  const title=original && s.heroTitle==='Đồ hay,\nsống đẹp.' ? 'Cốc gốm\nvà túi vải' : s.heroTitle;
  const intro=original && s.heroDescription==='Khám phá những món đồ cho ngôi nhà, góc làm việc và những ngày xuống phố.' ? 'Chọn cốc men ngà để uống cà phê hoặc túi canvas để đựng sách và đồ cá nhân.' : s.heroDescription;
  return '<form id="appearance-form">'+panel('Ảnh bìa và nội dung trang chủ','<div class="appearance-layout panel-body"><div><img data-cover-preview src="'+e(s.heroImage||'/nep/images/hero.webp')+'" alt="Xem trước ảnh bìa"><p data-cover-size class="sub" role="status"></p><p class="sub">Gợi ý ảnh ngang 1.920 × 1.080 px, định dạng WebP hoặc JPEG. Giữ sản phẩm chính gần tâm ảnh để khi cắt trên điện thoại vẫn thấy rõ.</p></div><div class="form-grid">'+
    field('Đường dẫn ảnh bìa',input('heroImage',s.heroImage,'text','placeholder="https://… hoặc /images/hero.webp"'),true)+
    field('Hoặc tải ảnh từ máy', '<input type="file" data-upload-cover accept="image/jpeg,image/png,image/webp">',true)+
    field('Tên bộ sưu tập',input('heroEyebrow',original && s.heroEyebrow==='BỘ SƯU TẬP ĐỜI SỐNG'?'BỘ SƯU TẬP NHÀ & PHỐ':s.heroEyebrow,'text','maxlength="100"'),true)+
    field('Tiêu đề',area('heroTitle',title,'maxlength="160"'),true)+field('Mô tả',area('heroDescription',intro,'maxlength="500"'),true)+'</div></div>')+
    panel('Thẻ sản phẩm','<div class="panel-body"><label class="check"><input type="checkbox" name="showSupplyBadges" '+(s.showSupplyBadges!==false?'checked':'')+'>Hiển thị nhãn Có sẵn, Đặt trước và Dropship trên cửa hàng</label></div>')+
    panel('Lịch hiển thị','<div class="panel-body"><p class="sub">Theo giờ Việt Nam (UTC+7). Các chương trình trùng lịch sẽ cùng xuất hiện.</p><div data-campaigns>'+(s.campaigns||[]).map(campaignEditor).join('')+'</div><button type="button" data-add-campaign class="secondary">Thêm chương trình</button></div>')+
    '<div class="form-foot"><button type="submit" class="primary">Lưu giao diện</button></div></form>';
}
document.addEventListener('click',ev=>{
  if(ev.target.closest('[data-add-campaign]')) document.querySelector('[data-campaigns]').insertAdjacentHTML('beforeend',campaignEditor());
  ev.target.closest('[data-remove-campaign]')?.closest('[data-campaign]')?.remove();
});
document.addEventListener('load',ev=>{
  if(ev.target.matches?.('[data-cover-preview]')) document.querySelector('[data-cover-size]').textContent='Ảnh hiện tại: '+ev.target.naturalWidth+' × '+ev.target.naturalHeight+' px.';
},true);
document.addEventListener('error',ev=>{
  if(ev.target.matches?.('[data-cover-preview]')) document.querySelector('[data-cover-size]').textContent='Không tải được ảnh. Hãy kiểm tra lại đường dẫn.';
},true);
document.addEventListener('change',ev=>{
  if(ev.target.matches('#appearance-form [name="heroImage"]')){
    const url=ev.target.value.trim();
    document.querySelector('[data-cover-preview]').src=/^(https:\/\/|\/(?!\/))/.test(url)?url:'/nep/images/hero.webp';
  }
});
document.addEventListener('submit',ev=>{
  if(ev.target.id!=='appearance-form') return;
  ev.preventDefault();
  const form=ev.target, fields=form.elements;
  const campaigns=[...form.querySelectorAll('[data-campaign]')].map(row=>{
    const value=name=>row.querySelector('[name="'+name+'"]').value.trim();
    return {name:value('eventName'), banner:value('banner'), effect:value('effect'), start:value('start'), end:value('end'), enabled:row.querySelector('[name=enabled]').checked};
  });
  save('appearance',{heroTitle:fields.heroTitle.value,heroEyebrow:fields.heroEyebrow.value,heroDescription:fields.heroDescription.value,heroImage:fields.heroImage.value.trim(),showSupplyBadges:fields.showSupplyBadges.checked,campaigns},form);
});
