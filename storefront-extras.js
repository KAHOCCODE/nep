'use strict';

(() => {
  function instant(raw, end = false) {
    const text = String(raw || '').trim();
    if (!text) return end ? Infinity : -Infinity;
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(text);
    const minute = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})?$/i.test(text);
    const explicitZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(text);
    const stamp = Date.parse(dateOnly ? text+'T00:00:00+07:00' : text+(explicitZone?'':'+07:00'));
    return stamp + (end && dateOnly ? 86400000 : end && minute ? 60000 : 0);
  }

  const bar = document.getElementById('campaign-bar');
  const announcements = document.getElementById('campaign-messages');
  const snow = document.getElementById('campaign-snow');
  const toggle = document.getElementById('campaign-motion');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let campaigns=[], nextUpdate, paused=false;
  try { paused=sessionStorage.getItem('nep.campaignMotion')==='off'; } catch {}
  const flakes=Array.from({length:14},(_,i)=>{
    const flake=document.createElement('i');
    flake.style.setProperty('--x', ((i*41+7)%100)+'%');
    flake.style.setProperty('--s',(3+i%4)+'px');
    flake.style.setProperty('--delay',(-i*1.31)+'s');
    flake.style.setProperty('--duration',(11+i%5)+'s');
    return flake;
  });

  function paint() {
    clearTimeout(nextUpdate);
    const now=Date.now();
    const active=campaigns.filter(c=>c.start<=now && now<c.end);
    announcements.replaceChildren(...active.filter(c=>c.banner).map(c=>{
      const p=document.createElement('p');
      p.textContent=c.banner;
      return p;
    }));
    const snowy=active.some(c=>c.effect==='snow');
    toggle.hidden=!snowy || reduced.matches;
    bar.hidden=!announcements.childElementCount && toggle.hidden;
    toggle.textContent=paused?'Bật hiệu ứng tuyết':'Tắt hiệu ứng tuyết';
    snow.hidden=!snowy || paused || reduced.matches || document.hidden;
    if(!snow.hidden && !snow.childElementCount) snow.append(...flakes);
    if(snow.hidden) snow.replaceChildren();
    const upcoming=campaigns.flatMap(c=>[c.start,c.end]).filter(t=>t>now && Number.isFinite(t));
    if(upcoming.length && !document.hidden) nextUpdate=setTimeout(paint,Math.min(2147483647,Math.max(1,Math.min(...upcoming)-now)));
  }

  window.addEventListener('nep:settings',event=>{
    const list=event.detail?.campaigns;
    campaigns=(Array.isArray(list)?list:[]).filter(c=>c && c.enabled===true).map(c=>({
      start:instant(c.start),end:instant(c.end,true),banner:String(c.banner||'').trim(),effect:c.effect
    })).filter(c=>(c.banner || c.effect==='snow') && c.start<c.end);
    paint();
  });
  toggle.addEventListener('click',()=>{
    paused=!paused;
    try {sessionStorage.setItem('nep.campaignMotion',paused?'off':'on');} catch {}
    paint();
  });
  document.addEventListener('visibilitychange',paint);
  reduced.addEventListener('change',paint);
})();
