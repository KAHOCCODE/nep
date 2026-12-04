'use strict';
const el=id=>document.getElementById(id);
const limit=30, headers=['Câu hỏi','Câu trả lời'];
let offset=0,pending=null,editing=null,requestNo=0,searchTimer;
function report(message){el('status').textContent=message}
async function api(payload){
  const r=await fetch('/nep/api/admin/faq',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const d=await r.json();if(!r.ok)throw Error(d.error||'Yêu cầu thất bại.');return d;
}
function action(fn){return async ev=>{try{await fn(ev)}catch(e){report(e.message)}}}
function button(text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=action(fn);return b}
function editor(row){editing=row||null;const f=el('edit');f.hidden=false;el('question').value=row?.question||'';el('answer').value=row?.answer||'';f.scrollIntoView();(row?el('answer'):el('question')).focus()}
async function load(){
 const id=++requestNo;const d=await api({action:'list',query:el('query').value,offset,limit});if(id!==requestNo)return;
 if(offset>=d.total&&offset>0){offset=Math.max(0,Math.floor((d.total-1)/limit)*limit);return load()}
 const root=el('results');root.replaceChildren();
 for(const row of d.rows){
  const a=document.createElement('article'),q=document.createElement('strong'),p=document.createElement('p');
  q.textContent=row.question;p.textContent=row.answer;
  a.append(q,p,button('Sửa',()=>editor(row)),document.createTextNode(' '),button('Xóa',async()=>{
   if(!confirm('Xóa câu hỏi “'+row.question+'”?'))return;
   await api({action:'delete',question:row.question});await load();report('Đã xóa câu hỏi.');
  }));root.append(a);
 }
 el('page').textContent=d.total?(offset+1)+'–'+Math.min(offset+limit,d.total)+' / '+d.total+' câu':'Chưa có câu hỏi phù hợp.';
 el('prev').disabled=offset===0;el('next').disabled=offset+limit>=d.total;
}
function workbook(rows,filename){
 const sheet=XLSX.utils.aoa_to_sheet([headers,...rows.map(r=>[r.question,r.answer])]);sheet['!cols']=[{wch:55},{wch:100}];
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'FAQ');XLSX.writeFile(book,filename,{bookType:'xlsx',compression:true});
}
function clearPreview(){pending=null;el('review').hidden=true;el('file').value=''}
el('add').onclick=()=>editor();el('close').onclick=()=>el('edit').hidden=true;
el('edit').onsubmit=action(async ev=>{ev.preventDefault();await api({action:editing?'edit':'upsert',previous:editing,rows:[{question:el('question').value,answer:el('answer').value}]});el('edit').hidden=true;await load();report('Đã lưu câu trả lời.');});
el('query').oninput=()=>{offset=0;clearTimeout(searchTimer);searchTimer=setTimeout(action(load),180)};
el('prev').onclick=action(async()=>{offset-=limit;await load()});el('next').onclick=action(async()=>{offset+=limit;await load()});
el('template').onclick=action(()=>workbook([],'mau-hoi-dap.xlsx'));
el('export').onclick=action(async()=>{let rows=[];for(let start=0;;start+=500){const r=await api({action:'list',limit:500,offset:start});rows.push(...r.rows);if(rows.length>=r.total||!r.rows.length)break}workbook(rows,'kho-hoi-dap.xlsx');report('Đã xuất '+rows.length+' câu hỏi.');});
// Inspect the ZIP central directory before expanding worksheet XML on the device.
function checkWorkbookSize(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let end=bytes.length-22;
 for(;end>=Math.max(0,bytes.length-65557);end--)if(view.getUint32(end,true)===0x06054b50)break;
 if(end<Math.max(0,bytes.length-65557))throw Error('Cấu trúc tệp Excel không hợp lệ.');
 let pos=view.getUint32(end+16,true),total=0;
 const count=view.getUint16(end+10,true);
 if(count>1000)throw Error('Sổ Excel có quá nhiều thành phần.');
 for(let i=0;i<count;i++){
  if(pos+46>end||view.getUint32(pos,true)!==0x02014b50)throw Error('Cấu trúc tệp Excel không hợp lệ.');
  total+=view.getUint32(pos+24,true);
  if(total>48*1024*1024)throw Error('Nội dung giải nén vượt 48 MB. Hãy chia nhỏ tệp.');
  pos+=46+view.getUint16(pos+28,true)+view.getUint16(pos+30,true)+view.getUint16(pos+32,true);
 }
}
el('file').onchange=action(async()=>{
 const file=el('file').files[0];clearPreview();if(!file)return;
 if(!/\.xlsx$/i.test(file.name)||file.size>16*1024*1024)throw Error('Chọn tệp .xlsx tối đa 16 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());if(bytes[0]!==80||bytes[1]!==75)throw Error('Tệp cần là sổ Excel .xlsx thực.');
 checkWorkbookSize(bytes);
 const book=XLSX.read(bytes,{type:'array',sheetRows:5002,cellFormula:true});
 const sheet=book.Sheets[book.SheetNames.includes('FAQ')?'FAQ':book.SheetNames[0]];
 if(!sheet||!sheet['!ref'])throw Error('Trang tính trống.');
 const range=XLSX.utils.decode_range(sheet['!fullref']||sheet['!ref']);
 if(range.e.r>5000||range.e.c>63)throw Error('Mẫu cho phép tối đa 5.000 dòng dữ liệu và 64 cột.');
 const cell=(r,c)=>sheet[XLSX.utils.encode_cell({r,c})];
 const cols=headers.map(h=>{for(let c=0;c<=range.e.c;c++)if(String(cell(0,c)?.v??'').trim()===h)return c;return -1});
 if(cols.includes(-1))throw Error('Cần hai tiêu đề Câu hỏi và Câu trả lời ở hàng đầu.');
 const rows=[];for(let r=1;r<=range.e.r;r++){
  const cells=cols.map(c=>cell(r,c));if(cells.some(c=>c?.f))throw Error('Dòng '+(r+1)+': hãy thay công thức bằng nội dung văn bản.');
  const [question,answer]=cells.map(c=>String(c?.v??'').trim());if(!question&&!answer)continue;
  if(!question||!answer||[...question].length>300||[...answer].length>2000)throw Error('Kiểm tra độ dài và nội dung tại dòng '+(r+1)+'.');
  rows.push({question,answer});
 }
 const stats=await api({action:'preview',rows});pending=rows;el('summary').textContent=stats.created+' câu mới · '+stats.updated+' câu sẽ cập nhật. Xem '+Math.min(10,rows.length)+' dòng đầu.';
 el('sample').replaceChildren(...rows.slice(0,10).map(r=>{const li=document.createElement('li');li.textContent=r.question+' — '+r.answer;return li}));el('review').hidden=false;report('Đã đọc tệp. Kiểm tra trước khi xác nhận.');
});
el('cancel').onclick=clearPreview;el('confirm').onclick=action(async()=>{if(!pending)return;el('confirm').disabled=true;try{const r=await api({action:'upsert',rows:pending});clearPreview();await load();report('Đã thêm '+r.created+' và cập nhật '+r.updated+' câu.')}finally{el('confirm').disabled=false}});
action(load)();
