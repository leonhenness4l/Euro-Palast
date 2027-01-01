const VERSION="2.0.0";
const $=id=>document.getElementById(id);
const STORE="euroPalastSecureV2", LEGACY="euroPalastDataV1";
let data=null, cryptoKey=null, envelope=null, failed=0;
const ITERATIONS=310000;
const money=n=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(n||0);
const today=()=>new Date().toISOString().slice(0,10);
const enc=new TextEncoder(), dec=new TextDecoder();
function b64(bytes){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s)}
function unb64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
function rand(n){return crypto.getRandomValues(new Uint8Array(n))}
async function derive(pin,salt){const material=await crypto.subtle.importKey("raw",enc.encode(pin),"PBKDF2",false,["deriveKey"]);return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:ITERATIONS,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])}
async function encryptData(obj,key){const iv=rand(12),plain=enc.encode(JSON.stringify(obj)),cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,plain);return {format:"euro-palast-encrypted",version:2,kdf:"PBKDF2-SHA-256",iterations:ITERATIONS,salt:envelope.salt,iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))}}
async function persist(){if(!data||!cryptoKey)return;envelope=await encryptData(data,cryptoKey);localStorage.setItem(STORE,JSON.stringify(envelope))}
async function decryptEnvelope(env,pin){if(!env||env.format!=="euro-palast-encrypted"||env.version!==2)throw Error("Ungültiges Backup");const key=await derive(pin,unb64(env.salt));const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(env.iv)},key,unb64(env.ciphertext));return {data:JSON.parse(dec.decode(plain)),key}}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function avatar(){let s=data?.profile?.skin||"🏻",face=data?.profile?.style||"🧑";return face+s+"‍💼"}
function render(){
 if(!data)return;
 const name=data.profile.name||"Chef";$("greeting").textContent=`Guten Tag, ${name}!`; $("welcomeName").textContent="Schön, dass du wieder da bist. Dein Palast wächst!";$("avatarFace").textContent=avatar();$("avatarPreview").textContent=avatar();
 const tx=data.transactions||[],balance=data.opening+tx.reduce((a,t)=>a+(t.kind==="income"?t.amount:-t.amount),0);
 const month=today().slice(0,7),m=tx.filter(t=>t.date.startsWith(month)),inc=m.filter(t=>t.kind==="income").reduce((a,t)=>a+t.amount,0),exp=m.filter(t=>t.kind==="expense").reduce((a,t)=>a+t.amount,0);
 $("balance").textContent=money(balance);$("income").textContent=money(inc);$("expense").textContent=money(exp);$("saved").textContent=money(inc-exp);$("rate").textContent=(inc?Math.round((inc-exp)/inc*100):0)+" %";
 const rank=balance>=25000?"Palast-Legende":balance>=10000?"Goldene Etage":balance>=2500?"Aufsteiger":"Der Grundstein";$("rank").textContent=rank+" · Dein Vermögensweg";
 $("count").textContent=tx.length+" Einträge";$("transactions").innerHTML=tx.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).slice(0,30).map(t=>`<div class="tx"><div><div class="txname">${esc(t.category)}${t.note?" · "+esc(t.note):""}</div><div class="txmeta">${new Date(t.date+"T12:00:00").toLocaleDateString("de-DE")}</div></div><strong class="${t.kind==="income"?"plus":"minus"}">${t.kind==="income"?"+":"−"}${money(t.amount)}</strong></div>`).join("")||'<p class="muted">Noch keine Buchungen vorhanden.</p>';
 $("nameInput").value=name;$("skin").value=data.profile.skin||"🏻";$("style").value=data.profile.style||"🧑";
}
function show(id){$(id).classList.remove("hidden")}function hide(id){$(id).classList.add("hidden")}
function lockScreen(){data=null;cryptoKey=null;show("pinScreen");$("pinTitle").textContent="Palast entsperren";$("pinInfo").textContent="Gib deine vierstellige PIN ein."; $("pinAction").textContent="Entsperren";$("pinInput").value="";$("pinError").textContent="";$("pinAction").onclick=unlock}
async function unlock(){
 const pin=$("pinInput").value;if(!/^\d{4}$/.test(pin)){$("pinError").textContent="Bitte genau vier Ziffern eingeben.";return}
 try{const env=JSON.parse(localStorage.getItem(STORE));const result=await decryptEnvelope(env,pin);data=result.data;cryptoKey=result.key;envelope=env;hide("pinScreen");$("pinInput").value="";failed=0;render()}
 catch(e){failed++;$("pinError").textContent="PIN falsch oder Daten/Backup beschädigt. Bitte erneut versuchen.";$("pinInput").value=""}
}
async function initialize(){
 const pin=$("setupPin").value,pin2=$("setupPin2").value;
 if(!/^\d{4}$/.test(pin))return alert("Bitte eine vierstellige PIN festlegen.");
 if(pin!==pin2)return alert("Die beiden PIN-Eingaben stimmen nicht überein.");
 let old=null;try{old=JSON.parse(localStorage.getItem(LEGACY))}catch{}
 let salt=rand(16);envelope={salt:b64(salt)};cryptoKey=await derive(pin,salt);
 if(old&&Array.isArray(old.transactions)){data={schema:2,profile:old.profile||{name:"Chef",skin:"🏻",style:"🧑"},opening:Number(old.opening)||0,transactions:old.transactions,created:old.created||new Date().toISOString()};alert("Vorhandene Daten aus dem bisherigen Prototyp werden übernommen und jetzt verschlüsselt.");}
 else{let opening=Number($("opening").value);data={schema:2,profile:{name:$("setupName").value.trim()||"Chef",skin:"🏻",style:"🧑"},opening:Number.isFinite(opening)?opening:0,transactions:[],created:new Date().toISOString()}}
 await persist();localStorage.removeItem(LEGACY);hide("setup");render();$("setupPin").value="";$("setupPin2").value="";
}
$("startBtn").onclick=initialize;
$("entryForm").onsubmit=async e=>{e.preventDefault();let amount=Number($("amount").value);if(!(amount>0))return;data.transactions.push({id:Date.now(),kind:document.querySelector('input[name="kind"]:checked').value,amount,category:$("category").value,date:$("date").value,note:$("note").value.trim()});await persist();$("amount").value="";$("note").value="";render()};
$("saveProfile").onclick=async()=>{data.profile={name:$("nameInput").value.trim()||"Chef",skin:$("skin").value,style:$("style").value};await persist();render()};
$("exportBtn").onclick=()=>{const blob=new Blob([JSON.stringify(envelope,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="euro-palast-verschluesseltes-backup-"+today()+".epbackup";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$("importFile").onchange=async e=>{let f=e.target.files[0];if(!f)return;try{let env=JSON.parse(await f.text());if(env.format!=="euro-palast-encrypted")throw Error();let pin=prompt("Gib die vierstellige PIN dieses Backups ein:");if(pin===null)return;const result=await decryptEnvelope(env,pin);if(!result.data||!Array.isArray(result.data.transactions))throw Error();if(confirm("Backup entschlüsselt. Aktuelle Daten durch dieses Backup ersetzen? Exportiere vorher eine Sicherung.")){data=result.data;cryptoKey=result.key;envelope=env;await persist();render();alert("Backup sicher wiederhergestellt.")}}catch(err){alert("Wiederherstellung fehlgeschlagen. PIN prüfen oder eine gültige Backup-Datei wählen.")}e.target.value=""};
$("changePinBtn").onclick=async()=>{let oldPin=prompt("Aktuelle PIN eingeben:");if(oldPin===null)return;try{const env=JSON.parse(localStorage.getItem(STORE));const result=await decryptEnvelope(env,oldPin);let p1=prompt("Neue vierstellige PIN eingeben:");if(p1===null)return;let p2=prompt("Neue PIN wiederholen:");if(p1!==p2||!/^\d{4}$/.test(p1))return alert("Neue PIN ungültig oder Eingaben stimmen nicht überein.");let salt=rand(16);envelope={salt:b64(salt)};cryptoKey=await derive(p1,salt);data=result.data;await persist();alert("PIN wurde geändert. Erstelle ein neues Backup.")}catch{alert("Die bisherige PIN ist nicht korrekt.")}};
$("resetBtn").onclick=()=>{if(confirm("Wirklich alle Daten auf diesem Gerät löschen? Diese Aktion kann nicht rückgängig gemacht werden.")){localStorage.removeItem(STORE);localStorage.removeItem(LEGACY);location.reload()}};
$("lockBtn").onclick=()=>lockScreen();
$("date").value=today();$("version").textContent="v"+VERSION;
const stored=localStorage.getItem(STORE);
if(stored){lockScreen()}else if(localStorage.getItem(LEGACY)){alert("Daten aus dem bisherigen Prototyp gefunden. Lege eine PIN fest, um sie zu übernehmen.");show("setup")}else{show("setup")}
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));