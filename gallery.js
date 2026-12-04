'use strict';

function galleryImages(item) {
  const gallery=Array.isArray(item.gallery)?item.gallery:[];
  return [...new Set([item.image,...gallery].filter(url=>typeof url==='string'&&url.trim()).map(asset).filter(Boolean))];
}

function productGallery(item) {
  const urls=galleryImages(item);
  const frame='<div class="detail-frame" data-reference="'+Boolean(item.sourceUrl)+'">'+
    (urls[0]?'<img class="detail-img" data-gallery-main src="'+esc(urls[0])+'" alt="'+esc(item.name)+'">':photo(item,'detail-img'))+'</div>';
  if(urls.length<2)return frame;
  const thumbs=urls.map((url,index)=>'<button type="button" data-gallery-index="'+index+'" aria-label="Xem ảnh '+(index+1)+'" aria-pressed="'+(index===0)+'">'+
    '<img alt="" src="'+esc(url)+'" loading="lazy"></button>').join('');
  return '<section class="product-gallery" data-gallery-id="'+esc(item.id)+'" tabindex="0" aria-label="Ảnh sản phẩm">'+frame+
    '<div class="gallery-nav"><button type="button" data-gallery-step="-1" aria-label="Ảnh trước">‹</button>'+
    '<span data-gallery-status aria-live="polite">Ảnh 1 / '+urls.length+'</span>'+
    '<button type="button" data-gallery-step="1" aria-label="Ảnh sau">›</button></div><div class="gallery-thumbs">'+thumbs+'</div></section>';
}

(() => {
  function show(gallery, index) {
    if (!gallery)return;
    const item=product(gallery.dataset.galleryId);
    if (!item)return;
    const urls=galleryImages(item);
    if (!urls.length)return;
    const next=(index+urls.length)%urls.length;
    gallery.dataset.selected=String(next);
    const frame=gallery.querySelector('.detail-frame');
    let img=frame.querySelector('[data-gallery-main]');
    if(!img){img=document.createElement('img');img.className='detail-img';img.setAttribute('data-gallery-main','');frame.replaceChildren(img);}
    img.alt=item.name+' · ảnh '+(next+1);
    img.src=urls[next];
    gallery.querySelector('[data-gallery-status]').textContent='Ảnh '+(next+1)+' / '+urls.length;
    for(const thumb of gallery.querySelectorAll('[data-gallery-index]')) thumb.setAttribute('aria-pressed',String(Number(thumb.dataset.galleryIndex)===next));
    const tray=gallery.querySelector('.gallery-thumbs'), current=tray.querySelector('[aria-pressed="true"]');
    if (current) {
      const t=tray.getBoundingClientRect(), c=current.getBoundingClientRect();
      if(c.left<t.left)tray.scrollLeft += c.left-t.left;
      else if(c.right>t.right)tray.scrollLeft += c.right-t.right;
    }
  }
  function step(gallery,delta){show(gallery,Number(gallery.dataset.selected||0)+delta);}
  document.addEventListener('click',event=>{
    const control=event.target.closest('[data-gallery-index],[data-gallery-step]');
    if(!control)return;
    const gallery=control.closest('.product-gallery');
    if(control.hasAttribute('data-gallery-index'))show(gallery,Number(control.dataset.galleryIndex));else step(gallery,Number(control.dataset.galleryStep));
  });
  document.addEventListener('keydown',event=>{
    const gallery=event.target.closest('.product-gallery');
    if(!gallery || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    if(event.key==='Home')show(gallery,0);
    else if(event.key==='End')show(gallery,-1);
    else step(gallery,event.key==='ArrowLeft'?-1:1);
  });
  let touch;
  document.addEventListener('touchstart',event=>{
    const frame=event.target.closest('.product-gallery .detail-frame');
    touch=frame && event.touches.length===1 ? {gallery:frame.closest('.product-gallery'),x:event.touches[0].clientX,y:event.touches[0].clientY} : null;
  },{passive:true});
  document.addEventListener('touchend',event=>{
    if(!touch)return;
    const {gallery,x,y}=touch; touch=null;
    const last=event.changedTouches[0];
    const dx=last.clientX-x, dy=last.clientY-y;
    if(Math.abs(dx)>46 && Math.abs(dx)>Math.abs(dy)*1.5) step(gallery,dx>0?-1:1);
  },{passive:true});
  document.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
})();
