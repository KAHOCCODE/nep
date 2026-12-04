'use strict';

(() => {
  const types = [
    ['wireless-headphones', 'Tai nghe không dây', /\b(wireless headphones?|headphones? wireless|bluetooth headphones?|true wireless|tai nghe khong day|tai nghe bluetooth|tws)\b/],
    ['wired-headphones', 'Tai nghe có dây', /\b(wired headphones?|headphones? wired|tai nghe co day)\b/],
    ['drinking-glass', 'Ly thủy tinh', /\b(drinking glass|tumbler glass|ly thuy tinh|coc thuy tinh)\b/],
    ['mug', 'Cốc có quai', /\b(mug|coffee cup|ceramic cup|ca su|coc (gom|su|co quai)|ly (gom|su|co quai))\b/],
    ['drinking-cup', 'Ly uống nước', /^(?:ly|coc)\b/],
    ['bluetooth-speaker', 'Loa Bluetooth', /\b(bluetooth speaker|speaker bluetooth|loa bluetooth|loa khong day)\b/],
    ['crossbody-bag', 'Túi đeo chéo', /\b(crossbody( bag)?|tui deo cheo)\b/],
    ['tote-bag', 'Túi tote', /\b(tote( bag)?|tui tote)\b/],
    ['desk-lamp', 'Đèn bàn', /\b(desk lamp|table lamp|den ban)\b/],
    ['vacuum-bottle', 'Bình giữ nhiệt', /\b(vacuum bottle|insulated bottle|binh giu nhiet)\b/],
    ['notebook', 'Sổ tay', /\b(notebook|so tay)\b/],
    ['ballpoint', 'Bút bi', /\b(ballpoint( pen)?|but bi)\b/],
    ['vase', 'Bình hoa', /\b(vase|binh hoa|binh gom|lo hoa)\b/],
    ['jeans', 'Quần jeans', /\b(jeans?|quan bo)\b/],
    ['boxer', 'Quần lót boxer', /\b(boxer|boxers)\b/],
    ['polo', 'Áo polo', /\b(polo)\b/],
    ['t-shirt', 'Áo thun', /\b(t shirt|tee|ao thun|ao phong)\b/],
    ['shirt', 'Áo sơ mi', /\b(shirt|ao so mi)\b/],
    ['jacket', 'Áo khoác', /\b(jacket|ao khoac)\b/],
    ['blazer', 'Áo blazer', /\b(blazer)\b/],
    ['backpack', 'Ba lô', /\b(backpack|ba lo|balo)\b/]
  ];
  const norm = text => fold(text).replace(/[^a-z0-9]+/g,' ').trim();
  const classifiers = value => types.find(([, ,pattern])=>pattern.test(value));
  const apparel = new Set(['jeans','boxer','polo','t-shirt','shirt','jacket','blazer']);
  const broad = /^(headphones?|earphones?|earbuds?|tai nghe|speaker|loa|cup|coc|ly|bag|handbag|tui|underwear|quan lot)$/;
  function kind(p) {
    const raw = String(p.compareType || p.subtype || '').trim();
    const explicit = norm(raw);
    const name = norm(p.name);
    const attrs = norm(Object.entries(p.attributes || {}).flat().join(' '));
    let key, label;
    // Only exact aliases are canonicalized for explicit subtypes. Preserve more
    // specific names entered by the merchant rather than merging on one token.
    const exact = types.find(([id,text])=>[norm(id),norm(text)].includes(explicit));
    const alt = {
      'headphone wireless':'wireless-headphones','headphones wireless':'wireless-headphones',
      'wireless headphone':'wireless-headphones','headphone wired':'wired-headphones',
      'headphones wired':'wired-headphones','wired headphone':'wired-headphones',
      'portable bluetooth speaker':'bluetooth-speaker','ceramic mug':'mug',
      'desk light':'desk-lamp', 'ballpoint pen':'ballpoint'
    };
    const canonical = exact || types.find(([id])=>id===alt[explicit]);
    if (canonical) [key,label] = canonical;
    else if (explicit && !broad.test(explicit)) { key=explicit.replaceAll(' ','-');label=raw; }
    else {
      const match = classifiers(name);
      if (match) [key,label]=match;
      else if (/^(loa|speaker)$/.test(explicit) && /bluetooth/.test(attrs)) {key='bluetooth-speaker'; label='Loa Bluetooth';}
      else if (/\b(tai nghe|headphones?|earbuds?|earphones?)\b/.test(explicit+' '+name)) {
        if (/bluetooth|wireless|khong day|tws/.test(attrs)) [key,label]=types[0];
        else if (/co day|wired|jack|3 5 mm/.test(attrs)) [key,label]=types[1];
      }
    }
    if (!key) return null;
    if (apparel.has(key)) {
      const ancestry=[], seen=new Set();let cursor=cat(p.categoryId);
      while(cursor && !seen.has(cursor.id)){seen.add(cursor.id);ancestry.push(cursor.name);cursor=cat(cursor.parentId);}
      const info=norm(raw+' '+p.name+' '+ancestry.join(' '));
      const fit=/\b(unisex)\b/.test(info)?'unisex':/\b(nu|womens?|women|female)\b/.test(info)?'nữ':/\b(nam|mens?|men|male)\b/.test(info)?'nam':'';
      if (fit) {key += '-'+norm(fit); label += ' '+fit;}
    }
    return {key,label};
  }

  let pair=[], groups=[], chosen='', onlyDifferences=false;
  function groupedCatalog() {
    const result=new Map();
    for (const p of data.products) {
      if(p.active===false) continue;
      const type=kind(p);
      if (!type) continue;
      if(!result.has(type.key)) result.set(type.key,{...type,items:[]});
      result.get(type.key).items.push(p);
    }
    return [...result.values()].filter(group=>group.items.length>=2);
  }
  function start(id) {
    groups=groupedCatalog();
    const clicked=product(id);
    const visible=new Set([...document.querySelectorAll('#products .media[data-id]')].map(el=>el.dataset.id));
    const group=clicked ? groups.find(g=>g.items.some(p=>p.id===clicked.id)) :
      groups.find(g=>g.key===chosen&&g.items.some(p=>visible.has(p.id))) || groups.find(g=>g.items.some(p=>visible.has(p.id))) || (!visible.size&&groups[0]);
    if(!group) {
      const text=clicked ? 'Chưa có sản phẩm cùng loại để so sánh với '+clicked.name+'.' : 'Danh sách này chưa có hai sản phẩm cùng loại để so sánh.';
      const alternatives=groups.length ? '<div class="section-buttons">'+button('compare-choose','Xem các loại có thể so sánh','','secondary')+'</div>' : '';
      openDialog('compare','So sánh sản phẩm','<p>'+esc(text)+'</p>'+alternatives);
      return;
    }
    selectGroup(group,clicked || group.items.find(p=>visible.has(p.id)));
  }
  function selectGroup(group,first) {
    const a=first || group.items[0];
    const b=group.items.find(p=>p.id===pair[1]&&p.id!==a.id) || group.items.find(p=>p.id!==a.id);
    chosen=group.key;pair=[a.id,b.id];paint();
  }
  function column(p, index, options) {
    const entries = options.map(item => '<option value="'+esc(item.id)+'"'+(p.id===item.id?' selected':'')+'>'+esc(item.name)+'</option>').join('');
    return '<div class="compare-column"><label><span>Sản phẩm '+(index+1)+'</span><select data-compare-index="'+index+'">'+entries+
      '</select></label><button type="button" class="compare-photo" data-action="detail" data-id="'+esc(p.id)+'" aria-label="Xem '+
      esc(p.name)+'">'+photo(p)+'</button><strong>'+esc(p.name)+'</strong><span class="compare-price">'+fmt(p.price)+'</span></div>';
  }
  function paint(focus) {
    const group=groups.find(g=>g.key===chosen),[a,b]=pair.map(product);
    if (!group || !a || !b || a.id===b.id || ![a,b].every(p=>group.items.some(i=>i.id===p.id))) return;
    const attrs=[...new Set([...Object.keys(a.attributes||{}),...Object.keys(b.attributes||{})])];
    const source=p=>available(p)?modes[p.mode]:'Hết hàng';
    const rows=[
      ...(supplyBadgesVisible()?[['Nguồn hàng',source(a),source(b)]]:[]),['Dự kiến giao',a.leadTime,b.leadTime],
      ...attrs.map(k=>[k,a.attributes?.[k],b.attributes?.[k]])
    ].filter(([,x,y])=>!onlyDifferences || String(x??'').trim()!==String(y??'').trim());
    const delta=Math.abs(a.price-b.price);
    const cost=delta ? esc((a.price<b.price?a:b).name)+' rẻ hơn <strong>'+fmt(delta)+'</strong>.' : 'Hai sản phẩm có cùng mức giá.';
    const table=rows.length ? '<table><caption class="compare-sr">Thông tin của hai sản phẩm đã chọn</caption><thead><tr><th scope="col">Tiêu chí</th><th scope="col">'+esc(a.name)+'</th><th scope="col">'+esc(b.name)+'</th></tr></thead><tbody>'+
      rows.map(([k,x,y])=>'<tr><th scope="row">'+esc(k)+'</th><td>'+esc(x??'Chưa cập nhật')+'</td><td>'+esc(y??'Chưa cập nhật')+'</td></tr>').join('')+
      '</tbody></table>' : '<p>Hai sản phẩm giống nhau ở các thông số đã công bố.</p>';
    const groupPicker='<label class="compare-kind">Loại sản phẩm<select data-compare-kind>'+groups.map(g=>'<option value="'+esc(g.key)+'"'+(g.key===chosen?' selected':'')+'>'+esc(g.label)+' ('+g.items.length+')</option>').join('')+'</select></label>';
    openDialog('compare','So sánh sản phẩm','<section class="compare-view">'+groupPicker+'<div class="compare-pair">'+column(a,0,group.items)+column(b,1,group.items)+
      '</div><p class="compare-note">'+cost+'</p><label class="compare-toggle"><input type="checkbox" data-compare-diff'+(onlyDifferences?' checked':'')+'> Chỉ hiện điểm khác nhau</label>'+table+'</section>');
    if(focus) body.querySelector(focus)?.focus({preventScroll:true});
  }
  document.addEventListener('click',event=>{
    const control=event.target.closest('[data-compare-open],[data-compare-product],[data-action="compare-choose"]');
    if(!control)return;
    if(control.dataset.action==='compare-choose'&&groups[0]) selectGroup(groups[0]); else start(control.dataset.compareProduct);
  });
  document.addEventListener('change',event=>{
    const el=event.target;
    if(el.matches('[data-compare-diff]')) {onlyDifferences=el.checked;paint('[data-compare-diff]');}
    if(el.matches('[data-compare-kind]')) {const group=groups.find(g=>g.key===el.value);if(group)selectGroup(group);body.querySelector('[data-compare-kind]')?.focus();}
    if(el.matches('[data-compare-index]')) {
      const i=Number(el.dataset.compareIndex);
      if(el.value===pair[1-i])pair.reverse();else pair[i]=el.value;
      paint('[data-compare-index="'+i+'"]');
    }
  });
})();
