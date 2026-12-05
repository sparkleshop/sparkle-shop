const FB={url:'https://sparkle-shop-15522-default-rtdb.firebaseio.com',key:'AIzaSyCLiauYNwekAEll7LPNXmfxYt3MnGehRxg'};

const $=s=>document.querySelector(s);
const CATS=['stickers','keyboards','sets'];
let D={cur:'$',wa:'',products:[
{id:'p1',cat:'stickers',name:'Holo Star Pack',emoji:'🌟',price:3,desc:'10 shiny holographic stars'},
{id:'p2',cat:'stickers',name:'Moon Cat',emoji:'🌙',price:2.5,desc:'Waterproof vinyl sticker'},
{id:'p3',cat:'stickers',name:'Galaxy Boba',emoji:'🧋',price:2,desc:'Cute space milk tea'},
{id:'p4',cat:'stickers',name:'Neon Cactus',emoji:'🌵',price:2,desc:'Glows under light'},
{id:'p5',cat:'keyboards',name:'Nebula Keycaps',emoji:'🎹',price:24,desc:'Purple gradient keycap set'},
{id:'p6',cat:'keyboards',name:'Purple Haze Board',emoji:'⌨️',price:79,desc:'75% mechanical keyboard'},
{id:'p7',cat:'keyboards',name:'Cosmic Wrist Rest',emoji:'💜',price:14,desc:'Soft-touch, non-slip'},
{id:'p8',cat:'sets',name:'Starter Sparkle Set',emoji:'✨',price:9,desc:'12 stickers, our best mix'},
{id:'p9',cat:'sets',name:'Desk Glow Bundle',emoji:'🖥️',price:29,desc:'Stickers + keycaps + pad'},
{id:'p10',cat:'sets',name:'Night Sky Collection',emoji:'🌌',price:15,desc:'20 galaxy-themed stickers'}]};
const ls={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const S={tab:'explore',cat:'stickers',cart:ls.get('sp_cart',{}),me:ls.get('sp_me',null),orders:ls.get('sp_orders',[]),tok:null,seeded:false,login:false,inbox:null,done:null};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>D.cur+Number(n).toFixed(2);
const prod=id=>D.products.find(p=>p.id===id);
const items=()=>Object.keys(S.cart).map(id=>({p:prod(id),q:S.cart[id]})).filter(x=>x.p);
const total=()=>items().reduce((a,x)=>a+x.p.price*x.q,0);
const count=()=>items().reduce((a,x)=>a+x.q,0);
const val=id=>($('#'+id)?$('#'+id).value.trim():'');
function toast(t){const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2200)}

/* ---------- database (Firebase Realtime Database over REST) ---------- */
async function db(m,path,body,auth){
  const r=await fetch(FB.url+'/'+path+'.json'+(auth&&S.tok?'?auth='+S.tok:''),{method:m,body:body===undefined?undefined:JSON.stringify(body)});
  if(!r.ok){const e=new Error('db '+r.status);e.status=r.status;throw e}
  return r.json();
}
async function own(fn){try{await fn()}catch(e){if(e&&(e.status===401||e.status===403)){S.tok=null;toast('Session expired - log in again')}else toast('Could not save - check your connection')}}
async function loadShop(){
  if(!FB.url)return;
  try{
    const p=await db('GET','products'),s=await db('GET','settings');
    if(s){D.wa=s.wa||'';D.cur=s.cur||'$';S.seeded=!!s.seeded}
    if(S.seeded)D.products=p?Object.values(p).sort((a,b)=>String(a.id).localeCompare(String(b.id),undefined,{numeric:true})):[];
  }catch(e){}
  render();
}
async function loadInbox(){
  const o=await db('GET','orders',undefined,1);
  S.inbox=Object.entries(o||{}).map(([k,v])=>({k,...v})).sort((a,b)=>b.ts-a.ts);
}
async function signin(){
  if(!FB.url||!FB.key){toast('Add your Firebase details in app.js first');return}
  let j;
  try{
    const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+FB.key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:val('le'),password:$('#lp').value,returnSecureToken:true})});
    j=await r.json();if(!r.ok)throw 0;
  }catch(e){toast('Wrong email or password');return}
  S.tok=j.idToken;S.login=false;
  await own(async()=>{
    if(!S.seeded){const o={};D.products.forEach(p=>o[p.id]=p);await db('PUT','products',o,1);await db('PUT','settings',{wa:D.wa,cur:D.cur,seeded:1},1);S.seeded=true}
    await loadInbox();
  });
}
async function place(){
  const it=items();if(!it.length)return;
  const id=Math.random().toString(36).slice(2,7).toUpperCase(),ts=Date.now();
  const o={id:'#'+id,ts,date:new Date().toLocaleString(),total:total(),t:money(total()),me:S.me,lines:it.map(x=>({n:x.p.name,q:x.q,code:x.p.code||''}))};
  try{if(!FB.url)throw 0;await db('PUT','orders/'+ts+'_'+id,o);o.sent=1}catch(e){o.sent=0}
  S.orders.unshift(o);ls.set('sp_orders',S.orders.slice(0,30));S.cart={};saveCart();S.done=o;
}
function shrink(f){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const i=new Image();i.onload=()=>{const s=Math.min(1,480/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*s);c.height=Math.round(i.height*s);c.getContext('2d').drawImage(i,0,0,c.width,c.height);res(c.toDataURL('image/webp',.8))};i.onerror=rej;i.src=r.result};r.onerror=rej;r.readAsDataURL(f)})}
async function addP(){
  const n=val('an'),pr=parseFloat(val('ap'));
  if(!n||!(pr>=0)){toast('Add a name and price');return}
  await own(async()=>{
    const f=$('#af').files[0];
    const p={id:'p'+Date.now(),cat:val('ac'),name:n,emoji:val('ae')||'✨',price:pr,desc:val('ad'),code:val('acode')||'',img:f?await shrink(f):''};
    await db('PUT','products/'+p.id,p,1);D.products.push(p);S.cat=p.cat;toast('Product added');
  });
}

/* ---------- screens ---------- */
function profileForm(btn){const m=S.me||{};return `<div class="box"><label>Name</label><input id="fn" value="${esc(m.name||'')}" placeholder="Your name"><label>Phone number</label><input id="fp" type="tel" value="${esc(m.phone||'')}" placeholder="Phone number"><label>Location</label><input id="fl" value="${esc(m.loc||'')}" placeholder="Delivery address / city"><button class="btn" data-a="${btn[0]}">${btn[1]}</button></div>`}
function readMe(){const n=val('fn'),p=val('fp'),l=val('fl');if(!n||!p||!l){toast('Please fill name, phone and location');return null}return{name:n,phone:p,loc:l}}
function explore(){const list=D.products.filter(p=>p.cat===S.cat);
return `<div class="chips">${CATS.map(c=>`<button class="chip ${c===S.cat?'on':''}" data-a="cat" data-v="${c}">${c}</button>`).join('')}</div>
<div class="grid">${list.map((p,i)=>`<div class="card"><div class="pic g${i%2}">${p.img?`<img src="${esc(p.img)}" alt="">`:esc(p.emoji)}</div><div class="info"><div class="nm">${esc(p.name)}</div><div class="ds">${esc(p.desc||'')}</div><div class="row"><span class="price">${money(p.price)}</span>${p.outOfStock?'<button class="add" disabled style="opacity:.5">Sold out</button>':`<button class="add" data-a="add" data-v="${p.id}">Add</button>`}</div></div></div>`).join('')||'<div class="empty">Nothing here yet ✨</div>'}</div>`}
function cart(){
if(S.done){const o=S.done;const msg=`Sparkle order ${o.id}\nName: ${o.me.name}\nPhone: ${o.me.phone}\nLocation: ${o.me.loc}\n`+o.lines.map(l=>`${l.q}x ${l.n}`).join('\n')+`\nTotal: ${o.t}`;
return `<div class="empty"><div style="font-size:56px">🎉</div><h2>Order placed!</h2><p>${esc(o.id)} · ${o.t}</p><p style="margin-top:10px">${o.sent?'✅ Sent to Sparkle. We will contact you on '+esc(o.me.phone)+'.':'⚠️ We could not reach the shop. Please send your order on WhatsApp.'}</p></div>${D.wa?`<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${D.wa}?text=${encodeURIComponent(msg)}">Send order on WhatsApp</a>`:''}<button class="btn ghost" data-a="back">Keep shopping</button>`}
const it=items();if(!it.length)return '<div class="empty"><div style="font-size:56px">🛒</div><p>Your cart is empty</p></div>';
return `<h2>Your cart</h2>`+it.map(x=>`<div class="box row"><div><div class="nm">${esc(x.p.emoji)} ${esc(x.p.name)}</div><div class="price">${money(x.p.price*x.q)}</div></div><div class="qty"><button data-a="dec" data-v="${x.p.id}">−</button><b>${x.q}</b><button data-a="inc" data-v="${x.p.id}">+</button></div></div>`).join('')+
`<div class="row" style="margin:12px 4px"><b>Total</b><b class="price" style="font-size:20px">${money(total())}</b></div>`+
(S.me?`<div class="box"><div class="mut">Delivering to</div><b>${esc(S.me.name)}</b> · ${esc(S.me.phone)}<br>${esc(S.me.loc)}<br><button class="add" style="margin-top:8px;background:var(--card2)" data-a="tab" data-v="you">Edit details</button></div><button class="btn" data-a="order">Place order</button>`
:`<h2>Delivery details</h2><p class="mut">Just once - we'll remember them next time.</p>`+profileForm(['orderNew','Save & place order']))}
function you(){
let h=`<h2>Your details</h2>`+profileForm(['saveMe',S.me?'Update details':'Save details']);
h+=`<h2>Your orders</h2>`+(S.orders.length?S.orders.map(o=>`<div class="box"><div class="row"><b>${esc(o.id)}</b><span class="price">${esc(o.t||money(o.total))}</span></div><div class="mut">${esc(o.date)}</div><div style="font-size:13px;margin-top:4px">${o.lines.map(l=>l.q+'× '+esc(l.n)).join(', ')}</div></div>`).join(''):'<p class="mut">No orders yet.</p>');
if(!S.tok){
  h+=`<p style="text-align:center;margin-top:30px"><button class="add" style="background:var(--card2);color:var(--mut)" data-a="login">Owner login</button></p>`;
  if(S.login)h+=`<div class="box"><label>Owner email</label><input id="le" type="email"><label>Password</label><input id="lp" type="password"><button class="btn" data-a="signin">Log in</button></div>`;
  return h}
h+=`<h2>🔐 Owner studio</h2><button class="btn ghost" data-a="logout">Log out</button>`;
h+=`<h2>Incoming orders</h2><button class="add" data-a="refresh">Refresh</button>`+(S.inbox?(S.inbox.length?S.inbox.map(o=>`<div class="box"><div class="row"><b>${esc(o.id)}</b><span class="price">${esc(o.t||'')}</span></div><div class="mut">${esc(o.date||'')}</div><div style="margin-top:4px"><b>${esc(o.me.name)}</b> · <a href="tel:${esc(o.me.phone)}" style="color:var(--pur2)">${esc(o.me.phone)}</a></div><div class="mut">📍 ${esc(o.me.loc)}</div><div style="font-size:13px;margin:6px 0">${(o.lines||[]).map(l=>l.q+'× '+esc(l.n)).join(', ')}</div><button class="del" data-a="doneO" data-v="${esc(o.k)}">Mark done</button></div>`).join(''):'<p class="mut">No new orders.</p>'):'<p class="mut">Loading...</p>');
h+=`<div class="box"><b>Add a product</b><input id="an" placeholder="Product name"><div class="two"><input id="ap" type="number" step="0.01" placeholder="Price"><input id="ae" placeholder="Emoji (if no photo)" maxlength="4"></div><label>Photo (optional)</label><input id="af" type="file" accept="image/*"><select id="ac">${CATS.map(c=>`<option>${c}</option>`).join('')}</select><input id="ad" placeholder="Short description"><input id="acode" placeholder="Stock code (optional, e.g. ST-014)"><button class="btn" data-a="addP">Add product</button></div>
<div class="box"><b>Settings</b><label>Your WhatsApp number (country code, digits only) - optional backup</label><input id="aw" value="${esc(D.wa)}" placeholder="15551234567"><label>Currency symbol</label><input id="ax" value="${esc(D.cur)}" maxlength="4"><button class="btn ghost" data-a="saveS">Save settings</button></div>
<div class="box"><b>Products</b>${D.products.map(p=>`<div class="row" style="margin-top:8px"><span style="font-size:13px">${esc(p.emoji)} ${esc(p.name)} <span class="mut">· ${p.cat}</span></span><span style="display:flex;gap:6px"><button class="del" style="background:var(--pur)" data-a="setCode" data-v="${p.id}">${p.code?'Code: '+esc(p.code):'Set code'}</button><label class="del" style="background:var(--pur);cursor:pointer">Photo<input type="file" accept="image/*" hidden data-pid="${p.id}"></label><button class="del" data-a="delP" data-v="${p.id}">Delete</button></span></div>`).join('')}</div>`;
return h}
function render(){const t=S.tab;
$('#root').innerHTML=`<header><h1>Sparkle ✦</h1></header><main>${t==='explore'?explore():t==='cart'?cart():you()}</main><nav>${[['explore','🔍','Explore'],['cart','🛒','Cart'],['you','👤','You']].map(([k,i,l])=>`<button class="${t===k?'on':''}" data-a="tab" data-v="${k}"><span>${i}</span>${l}${k==='cart'&&count()?`<i class="badge">${count()}</i>`:''}</button>`).join('')}</nav>`}
function saveCart(){ls.set('sp_cart',S.cart)}

/* ---------- events ---------- */
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v;
if(a==='tab'){S.tab=v;S.done=null}
else if(a==='cat')S.cat=v;
else if(a==='add'){S.cart[v]=(S.cart[v]||0)+1;saveCart();toast('Added to cart ✨')}
else if(a==='inc'){S.cart[v]++;saveCart()}
else if(a==='dec'){if(--S.cart[v]<=0)delete S.cart[v];saveCart()}
else if(a==='back'){S.done=null;S.tab='explore'}
else if(a==='saveMe'){const m=readMe();if(!m)return;S.me=m;ls.set('sp_me',m);toast('Details saved')}
else if(a==='orderNew'){const m=readMe();if(!m)return;S.me=m;ls.set('sp_me',m);await place()}
else if(a==='order')await place();
else if(a==='login')S.login=!S.login;
else if(a==='signin')await signin();
else if(a==='logout'){S.tok=null;S.inbox=null}
else if(a==='refresh')await own(loadInbox);
else if(a==='doneO')await own(async()=>{await db('DELETE','orders/'+v,undefined,1);S.inbox=S.inbox.filter(o=>o.k!==v)});
else if(a==='addP')await addP();
else if(a==='delP'){if(!confirm('Delete this product?'))return;await own(async()=>{await db('DELETE','products/'+v,undefined,1);D.products=D.products.filter(p=>p.id!==v)})}
else if(a==='setCode'){const p=prod(v);const c=prompt('Stock code (from Inventory sheet, e.g. ST-014)',p.code||'');if(c===null)return;await own(async()=>{await db('PATCH','products/'+v,{code:c},1);p.code=c;toast('Code updated')})}
else if(a==='saveS')await own(async()=>{D.wa=val('aw').replace(/\D/g,'');D.cur=val('ax')||'$';await db('PUT','settings',{wa:D.wa,cur:D.cur,seeded:1},1);toast('Settings saved')});
render();window.scrollTo(0,0)});
document.addEventListener('change',async e=>{const t=e.target,id=t.dataset&&t.dataset.pid;if(!id||!t.files[0])return;const p=prod(id);if(!p)return;
await own(async()=>{const img=await shrink(t.files[0]);await db('PATCH','products/'+id,{img},1);p.img=img;toast('Photo saved')});render()});
render();loadShop();