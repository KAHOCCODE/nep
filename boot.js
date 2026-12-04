(async function(){
  const boot=document.currentScript, sources=JSON.parse(boot.dataset.scripts);
  try {
    if (!navigator.serviceWorker) throw Error();
    const control=navigator.serviceWorker.controller?Promise.resolve():new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    await navigator.serviceWorker.register('./worker.js');
    await navigator.serviceWorker.ready;
    await control;
    for(const src of sources) await new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.onload=resolve;script.onerror=reject;script.src=src;document.body.append(script);
    });
    document.dispatchEvent(new Event('nep:pages-ready'));
  } catch {
    const p=document.createElement('p');p.setAttribute('role','alert');p.textContent='Trình duyệt chưa mở được bản demo. Hãy mở lại liên kết bằng trình duyệt thông thường và cho phép dữ liệu trang web.';document.body.prepend(p);
  }
})();
