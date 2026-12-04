importScripts('./vendor/sql-wasm.js','./demo-engine.js');
const scope = new URL(self.registration.scope).pathname;

function openStore() {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('nep-portfolio:'+scope,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('snapshot');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
function readSnapshot(store) {
  return new Promise((resolve,reject)=>{
    const req=store.transaction('snapshot').objectStore('snapshot').get('db');
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
function persist(store,bytes) {
  return new Promise((resolve,reject)=>{
    const tx=store.transaction('snapshot','readwrite');
    tx.objectStore('snapshot').put(bytes,'db');
    tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error);
  });
}
function adapter(sql) {
  const db={dirty:false,prepare(query) {
    let args=[];
    function execute() {
      const statement=sql.prepare(query);
      try {
        statement.bind(args);
        const results=[];
        while(statement.step()) results.push(statement.getAsObject());
        if (!/^SELECT\b/i.test(query)) db.dirty=true;
        return {results,meta:{changes:sql.getRowsModified()}};
      } finally {statement.free();}
    }
    return {bind(...values){args=values.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v);return this;},
      first(){return execute().results[0]||null;},run:execute,all:execute};
  },batch(statements){
    sql.run('BEGIN');
    try {const result=statements.map(s=>s.all());sql.run('COMMIT');return result;}
    catch(err){sql.run('ROLLBACK');throw err;}
  }};
  return db;
}
let runtime,queue=Promise.resolve();
async function run(req,path) {
  runtime ||= Promise.all([initSqlJs({locateFile:file=>scope+'vendor/'+file}),openStore()]).catch(err=>{runtime=null;throw err;});
  const [SQL,store]=await runtime;
  const bytes=await readSnapshot(store);
  const sql=bytes?new SQL.Database(bytes):new SQL.Database();
  try {
    sql.run('CREATE TABLE IF NOT EXISTS hosted_store(id INTEGER PRIMARY KEY, version INTEGER NOT NULL, body TEXT NOT NULL)');
    const db=adapter(sql);
    if(path.startsWith('/media/')) return await module_media.servePhoto(db,path,req.method==='HEAD');
    const headers=new Headers({'content-type':'application/json','oai-authenticated-user-id':'portfolio-visitor','oai-authenticated-user-email':'visitor@example.invalid'});
    const request=new Request(new URL(path,self.location.origin),{method:req.method,headers,body:req.method==='POST'?await req.text():undefined});
    const response=await module_api.handle(request,{DB:db,OWNER_PRIVATE_PREVIEW:'1',PREVIEW_OWNER_EMAIL:'visitor@example.invalid'},seed);
    if (db.dirty) await persist(store,sql.export());
    return response;
  } finally {sql.close();}
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==location.origin || !url.pathname.startsWith(scope)) return;
  const path='/'+url.pathname.slice(scope.length);
  if(!path.startsWith('/api/') && !path.startsWith('/media/')) return;
  const req=event.request;
  const answer=queue.then(()=>run(req,path)).catch(()=>Response.json({error:'Không mở được dữ liệu demo trong trình duyệt. Hãy thử tải lại trang.'},{status:503}));
  queue=answer.then(()=>{});event.respondWith(answer);
});
