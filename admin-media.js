'use strict';

function renderProductPhotos(form) {
  const strip=form.querySelector('[data-product-photos]');
  if (!strip) return;
  const urls=[form.elements.image.value,...form.elements.gallery.value.split(/\r?\n/)].map(s=>s.trim()).filter(s=>/^(https:\/\/|\/(?!\/))/.test(s));
  strip.replaceChildren(...[...new Set(urls)].slice(0,13).map((url,i)=>{
    const img=document.createElement('img');
    img.src=url;img.alt=i?'Ảnh bổ sung '+i:'Ảnh đại diện';img.loading='lazy';return img;
  }));
}
async function uploadPhoto(file, maxEdge) {
  if (!['image/webp','image/jpeg','image/png'].includes(file.type) || file.size>16*1024*1024) throw Error('Chọn ảnh JPEG, PNG hoặc WebP dưới 16 MB.');
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,maxEdge/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  for (const quality of [.83,.68,.5]) {
    const uri=canvas.toDataURL('image/webp',quality);
    if (uri.startsWith('data:image/webp;base64,') && uri.length<990000) return (await api('media',{webp:uri.split(',')[1]})).url;
  }
  throw Error('Ảnh còn quá lớn sau khi nén. Vui lòng chọn ảnh nhỏ hơn.');
}
document.addEventListener('change',async ev=>{
  const input=ev.target, form=input.form;
  if (form?.id==='edit-form' && ['image','gallery'].includes(input.name)) renderProductPhotos(form);
  const cover=input.matches('[data-upload-cover]');
  if (!cover && !input.matches('[data-upload-gallery]')) return;
  const files=Array.from(input.files);
  if (!files.length) return;
  const submit=form.querySelector('[type=submit]'), error=cover?$('page-error'):$('dialog-error');
  submit.disabled=true;input.disabled=true;error.textContent='';
  try {
    const gallery=cover?[]:form.elements.gallery.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if (!cover && gallery.length+files.length>(form.elements.image.value?12:13)) throw Error('Mỗi sản phẩm có một ảnh đại diện và tối đa 12 ảnh bổ sung.');
    for (const file of files) {
      const url=await uploadPhoto(file,cover?1920:1200);
      if (cover) {
        form.elements.heroImage.value=url;form.elements.heroImage.dispatchEvent(new Event('change',{bubbles:true}));
      } else {
        if (!form.elements.image.value) form.elements.image.value=url;
        else if (!gallery.includes(url) && url!==form.elements.image.value) gallery.push(url);
        form.elements.gallery.value=gallery.join('\n');renderProductPhotos(form);
      }
    }
    toast('Ảnh đã tải lên. Chọn Lưu để áp dụng.');
  } catch(err) { error.textContent=err.message; }
  finally { submit.disabled=false;input.disabled=false;input.value=''; }
});
