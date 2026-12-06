let handle;
let writeTail=Promise.resolve();
const DB_NAME=new URLSearchParams(globalThis.location?.search||'').get('preview')==='1'?'study-hub-preview-v2':'study-hub-v2';
export async function openDB(){
 if(handle)return handle;
 handle=await new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('أغلق التبويب الآخر ثم أعد المحاولة.'));});
 return handle;
}
export async function get(key){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction('kv','readonly');const r=tx.objectStore('kv').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function commit(entries){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction('kv','readwrite');for(const [k,v]of entries)tx.objectStore('kv').put(v,k);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('تعذر الحفظ'));});}
function enqueue(entries){const snapshot=structuredClone(entries);const pending=writeTail.catch(()=>{}).then(()=>commit(snapshot));writeTail=pending;return pending;}
export function put(key,value){return enqueue([[key,value]]);}
export function putMany(entries){return enqueue(entries);}
export function flush(){return writeTail;}
export function decode64(text){const s=text.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
export async function decryptBundle(payload,secret){
 const key=await crypto.subtle.importKey('raw',decode64(secret),'AES-GCM',false,['decrypt']);
 let bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode64(payload.iv)},key,decode64(payload.ciphertext));
 if(payload.compression==='gzip')bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return JSON.parse(new TextDecoder().decode(bytes));
}
