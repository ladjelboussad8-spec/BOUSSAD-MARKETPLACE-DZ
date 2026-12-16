import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, serverTimestamp, doc, deleteDoc, setDoc, updateDoc, runTransaction } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig, ADMIN_UID } from "./firebase-config.js";

const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),provider=new GoogleAuthProvider();
const $=id=>document.getElementById(id);
const CATEGORIES=['الألبسة والأحذية','المنزل والمطبخ','الأطفال والرضع','الألعاب والترفيه','الإلكترونيات','الجمال والعناية','الرياضة','البقالة','أخرى'];
const ICONS=['👗','🏠','🧸','🪁','📱','💄','⚽','🛒','📦'];
const WILAYAS=['01 - أدرار','02 - الشلف','03 - الأغواط','04 - أم البواقي','05 - باتنة','06 - بجاية','07 - بسكرة','08 - بشار','09 - البليدة','10 - البويرة','11 - تمنراست','12 - تبسة','13 - تلمسان','14 - تيارت','15 - تيزي وزو','16 - الجزائر','17 - الجلفة','18 - جيجل','19 - سطيف','20 - سعيدة','21 - سكيكدة','22 - سيدي بلعباس','23 - عنابة','24 - قالمة','25 - قسنطينة','26 - المدية','27 - مستغانم','28 - المسيلة','29 - معسكر','30 - ورقلة','31 - وهران','32 - البيض','33 - إليزي','34 - برج بوعريريج','35 - بومرداس','36 - الطارف','37 - تندوف','38 - تيسمسيلت','39 - الوادي','40 - خنشلة','41 - سوق أهراس','42 - تيبازة','43 - ميلة','44 - عين الدفلى','45 - النعامة','46 - عين تموشنت','47 - غرداية','48 - غليزان','49 - تيميمون','50 - برج باجي مختار','51 - أولاد جلال','52 - بني عباس','53 - عين صالح','54 - عين قزام','55 - تقرت','56 - جانت','57 - المغير','58 - المنيعة'];
let currentUser=null,productsCache=[],ordersCache=[],activeCategory='الكل',cart=[],shippingCompanies=[],editingProductId=null;const placeholder='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="350"><rect width="100%" height="100%" fill="#f0f0ec"/><text x="50%" y="50%" fill="#07543f" text-anchor="middle" font-size="24">BOUSSAD MARKETPLACE</text></svg>');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>(Number(n)||0).toLocaleString('fr-DZ')+' دج';
const isAdmin=()=>!!currentUser&&currentUser.uid===ADMIN_UID;
const splitList=s=>String(s||'').split(/[،,]/).map(x=>x.trim()).filter(Boolean);
function showAdmin(){$('adminPanel').classList.toggle('hidden',!isAdmin());$('loginBtn').classList.toggle('hidden',!!currentUser);$('logoutBtn').classList.toggle('hidden',!currentUser)}
function notice(s){$('adminMessage').textContent=s;$('adminMessage').classList.remove('hidden')}
let communesByWilaya={};

async function loadAlgerianCommunes(){
 const select=$('customerCommune');

 try{
  const response=await fetch(
   'https://raw.githubusercontent.com/open-admin-data/algeria-administrative-divisions/master/data/all-commune.json'
  );

  if(!response.ok)throw Error('تعذر تحميل البلديات');

  const data=await response.json();

  data.forEach(item=>{
   if(item.level!==3)return;

   const wilaya=item.ancestors?.find(x=>x.level===1);
   if(!wilaya)return;

   const code=String(
 Number(wilaya.id.replace('DZ',''))
).padStart(2,'0');

   if(!communesByWilaya[code])
    communesByWilaya[code]=[];

   communesByWilaya[code].push(item.name.local);
  });

  Object.values(communesByWilaya).forEach(list=>{
   list.sort((a,b)=>a.localeCompare(b,'ar'));
  });

 }catch(error){
  console.error(error);
  select.innerHTML='<option value="">تعذر تحميل البلديات</option>';
  select.disabled=true;
 }
}
let communesReady=loadAlgerianCommunes();
function initLists(){
 $('categoryGrid').innerHTML=CATEGORIES.slice(0,8).map((c,i)=>`<button class="category-card" data-category="${esc(c)}"><span>${ICONS[i]}</span><b>${esc(c)}</b></button>`).join('');
 $('filterRow').innerHTML=['الكل',...CATEGORIES].map(c=>`<button class="filter-chip ${c==='الكل'?'active':''}" data-filter="${esc(c)}">${esc(c==='الكل'?'كل المنتجات':c)}</button>`).join('');
 $('pCategory').innerHTML=CATEGORIES.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
 $('customerWilaya').innerHTML='<option value="">اختر الولاية</option>'+WILAYAS.map(w=>`<option>${esc(w)}</option>`).join('');
 document.querySelectorAll('[data-category],[data-filter]').forEach(b=>b.addEventListener('click',()=>setCategory(b.dataset.category||b.dataset.filter)));
}
function setCategory(c){activeCategory=c;$('productsHeading').textContent=c==='الكل'?'كل المنتجات':c;document.querySelectorAll('.filter-chip').forEach(b=>b.classList.toggle('active',b.dataset.filter===c));renderProducts();$('productsSection').scrollIntoView({behavior:'smooth'})}
function stockEntries(p){return p.variantStock&&typeof p.variantStock==='object'?p.variantStock:null}
function variantKey(color='',size='',custom=''){return [color,size,custom].map(x=>String(x||'').trim()).join('|||')}
function getStock(p,color='',size='',custom=''){const vs=stockEntries(p);return vs?Number(vs[variantKey(color,size,custom)]||0):Number(p.stock||0)}
function priceForQuantity(p,quantity){
 const q=Number(quantity)||1;

 if(q>=3)return Number(p.price3??p.price)||0;
 if(q===2)return Number(p.price2??p.price)||0;

 return Number(p.price)||0;
}
function productOptionControls(p){
 const mode=p.optionMode||'none';
 const colors=p.colors||[];
 const sizes=p.sizes||[];
 const customs=p.customValues||[];
 let html='';

 function buttons(values,field){
  return `<div class="variant-choice-buttons">${values.map(v=>
   `<button type="button" class="variant-choice" data-field="${field}" data-value="${esc(v)}">${esc(v)}</button>`
  ).join('')}</div>`;
 }

 if(mode==='color'||mode==='color_size')
  html+=`<div class="variant-choice-group"><label>اختر اللون</label>${buttons(colors,'color')}</div>`;

 if(mode==='size'||mode==='color_size')
  html+=`<div class="variant-choice-group"><label>اختر القياس</label>${buttons(sizes,'size')}</div>`;

 if(mode==='custom')
  html+=`<div class="variant-choice-group"><label>${esc(p.customLabel||'الخيار')}</label>${buttons(customs,'custom')}</div>`;

 return html;
}

function renderProducts(){
 const el=$('products');
 el.replaceChildren();

 const query=$('searchBox').value.trim().toLowerCase();
 const sort=$('sortProducts').value;

 let list=productsCache.filter(p=>{
  const matchesCategory=
   activeCategory==='الكل'||p.category===activeCategory;

  const matchesSearch=
   !query||
   String(p.name||'').toLowerCase().includes(query)||
   String(p.description||'').toLowerCase().includes(query);

  return matchesCategory&&matchesSearch;
 });

 if(sort==='price-low')list.sort((a,b)=>Number(a.price)-Number(b.price));
 else if(sort==='price-high')list.sort((a,b)=>Number(b.price)-Number(a.price));
 else list.sort((a,b)=>dateOf(b)-dateOf(a));

 if(!list.length){
  el.innerHTML='<p class="muted">لا توجد منتجات في هذا القسم حالياً.</p>';
 }else{
  list.forEach(p=>el.append(cardFor(p)));
 }

 renderSponsored();
}
function cardFor(p,isSponsored=false){
 const card=document.createElement('article');
 card.className=isSponsored?'card sponsored-card':'card';

 const imgs=Array.isArray(p.images)&&p.images.length
   ?p.images
   :(p.imageUrl?[p.imageUrl]:[]);

 
const imageArea=document.createElement('div');
imageArea.className=isSponsored
 ?'sponsored-gallery'
 :'product-gallery';

const img=document.createElement('img');
img.className='product-img';
img.src=imgs[0]||placeholder;
img.alt=p.name||'منتج';

let imageIndex=0;

const thumbnails=document.createElement('div');
thumbnails.className='product-thumbnails';

function showGalleryImage(){
 img.src=imgs[imageIndex]||placeholder;

 thumbnails.querySelectorAll('img').forEach((thumb,i)=>{
  thumb.classList.toggle('active',i===imageIndex);
 });
}

if(imgs.length>1){
 if(isSponsored){
  imgs.forEach((src,i)=>{
   const thumb=document.createElement('img');
   thumb.src=src;
   thumb.alt='صورة '+(i+1);
   thumb.onclick=()=>{
    imageIndex=i;
    showGalleryImage();
   };
   thumbnails.append(thumb);
  });
 }else{
  const prev=document.createElement('button');
  prev.type='button';
  prev.className='gallery-prev';
  prev.textContent='❮';

  const next=document.createElement('button');
  next.type='button';
  next.className='gallery-next';
  next.textContent='❯';

  prev.onclick=()=>{
   imageIndex=(imageIndex-1+imgs.length)%imgs.length;
   showGalleryImage();
  };

  next.onclick=()=>{
   imageIndex=(imageIndex+1)%imgs.length;
   showGalleryImage();
  };

  imageArea.append(prev,next);
 }
}

let touchStartX=0;

img.addEventListener('touchstart',e=>{
 touchStartX=e.changedTouches[0].screenX;
},{passive:true});

img.addEventListener('touchend',e=>{
 const delta=e.changedTouches[0].screenX-touchStartX;

 if(Math.abs(delta)<40||imgs.length<2)return;

 imageIndex=(imageIndex+(delta<0?1:-1)+imgs.length)%imgs.length;
 showGalleryImage();
},{passive:true});

imageArea.append(img);

if(isSponsored&&imgs.length>1){
 imageArea.append(thumbnails);
}

showGalleryImage();
 const h=document.createElement('h3');
 h.textContent=p.name||'منتج';

 const cat=document.createElement('small');
 cat.className='product-category';
 cat.textContent=p.category||'أخرى';

 const desc=document.createElement('p');
 desc.className='muted';
 desc.textContent=p.description||'';

 const price=document.createElement('p');
 price.className='price';
 price.textContent=money(p.price); 
const makeLine=()=>({
   id:p.id,
   name:p.name,
   price:Number(p.price)||0,
   quantity:1,
   color:'',
   size:'',
   custom:'',
   optionMode:p.optionMode||'none',
   variantKey:variantKey('','',''),
   units:[{
     color:'',
     size:'',
     custom:''
   }]
 });


 const add=document.createElement('button');
 add.className='secondary';
 add.textContent='أضف للسلة';
 add.onclick=()=>{
   addLineToCart(makeLine());
   $('cartPanel').classList.remove('hidden');
   renderCart();
   $('cartPanel').scrollIntoView({behavior:'smooth'});
 };

 const order=document.createElement('button');
 order.textContent='اطلب المنتج';
 order.onclick=()=>{
   cart=[makeLine()];
   renderCart();
   openCheckout();
 };

 if(isSponsored){
 order.textContent='أطلب الآن';
 card.append(h,price,imageArea,order);
}else{
 card.append(imageArea,h,cat,desc,price,add,order);
 }

 if(isAdmin()){
   const admin=document.createElement('div');
   admin.className='admin-product-actions';
   const edit=document.createElement('button');
edit.className='secondary';
edit.textContent='تعديل المنتج';
edit.onclick=()=>{
 editingProductId=p.id;

 $('pName').value=p.name||'';
 $('pPrice').value=p.price||0;
 $('pPrice2').value=p.price2??p.price??0;
 $('pPrice3').value=p.price3??p.price??0;
 $('pMaxQty').value=p.maxQty||3;
 $('pCategory').value=p.category||'أخرى';
 $('pOptionMode').value=p.optionMode||'none';
 $('pColors').value=(p.colors||[]).join('، ');
 $('pSizes').value=(p.sizes||[]).join('، ');
 $('pCustomLabel').value=p.customLabel||'';
 $('pCustomValues').value=(p.customValues||[]).join('، ');
 $('pDesc').value=p.description||'';

 updateVariantEditor();

 document.querySelectorAll('[data-stock-key]').forEach(inp=>{
  const key=decodeURIComponent(inp.dataset.stockKey);
  inp.value=Number(p.variantStock?.[key]||0);
 });

 $('pStock').value=p.stock||0;
 $('addProductBtn').textContent='حفظ التعديلات';
$('cancelEditBtn').classList.remove('hidden');
 document.querySelector('[data-admin-tab="productTab"]').click();
 $('productTab').scrollIntoView({behavior:'smooth'});
};
   const promo=document.createElement('button');
   promo.className='secondary';
   promo.textContent=p.sponsored?'إلغاء التمويل':'تمييز كمنتج ممول';
   promo.onclick=async()=>{
     await updateDoc(doc(db,'products',p.id),{sponsored:!p.sponsored});
     await loadProducts();
   };

   const del=document.createElement('button');
   del.className='danger';
   del.textContent='حذف';
   del.onclick=async()=>{
     if(confirm('حذف المنتج؟')){
       await deleteDoc(doc(db,'products',p.id));
       await loadProducts();
     }
   };

   admin.append(edit,promo,del);
   card.append(admin);
 }

 return card;
}

function renderSponsored(){
 const list=productsCache.filter(p=>p.sponsored);$('sponsoredProducts').replaceChildren();
 if(!list.length){$('sponsoredSection').classList.add('empty-sponsored');$('sponsoredProducts').innerHTML='<p class="muted">لا توجد منتجات ممولة حالياً.</p>';return}
 $('sponsoredSection').classList.remove('empty-sponsored');list.forEach(p=>$('sponsoredProducts').append(cardFor(p,true)));
}
async function loadProducts(){ $('products').innerHTML='<p class="muted">جار تحميل المنتجات...</p>';try{const snap=await getDocs(collection(db,'products'));productsCache=snap.docs.map(d=>({id:d.id,...d.data()}));productsCache.sort((a,b)=>dateOf(b)-dateOf(a));renderProducts()}catch(e){$('products').textContent='تعذر تحميل المنتجات: '+e.message}}
function dateOf(o){return o?.createdAt?.toDate?o.createdAt.toDate():o?.createdAt?new Date(o.createdAt):new Date(0)}

function addLineToCart(line){
 const p=productsCache.find(z=>z.id===line.id);
 if(!p)return alert('المنتج غير موجود.');

 const units=Array.isArray(line.units)&&line.units.length
  ?line.units.map(u=>({...u}))
  :[{color:line.color||'',size:line.size||'',custom:line.custom||''}];

 const quantity=units.length;
 const maxQty=Math.min(Number(p.maxQty)||3,99);

 if(quantity>maxQty){
  return alert(`الحد الأقصى لهذا المنتج هو ${maxQty} قطع.`);
 }

 const mode=p.optionMode||'none';

 for(const unit of units){
  if(mode==='color'&&!unit.color)
   return alert('اختر لون كل قطعة أولاً.');

  if(mode==='size'&&!unit.size)
   return alert('اختر قياس كل قطعة أولاً.');

  if(mode==='color_size'&&(!unit.color||!unit.size))
   return alert('اختر اللون والقياس لكل قطعة.');

  if(mode==='custom'&&!unit.custom)
   return alert('اختر الخيار لكل قطعة.');

  if(getStock(p,unit.color,unit.size,unit.custom)<1)
   return alert('أحد اختيارات القطع غير متوفر في المخزون.');
 }
const existing=cart.find(x=>x.id===line.id);

if(existing){
 const combined=[...existing.units,...units];

 if(combined.length>maxQty){
  return alert(`الحد الأقصى لهذا المنتج هو ${maxQty} قطع.`);
 }

 existing.units=combined;
 existing.quantity=combined.length;
}else{
 cart.push({
  ...line,
  quantity,
  units
 });
}
 renderCart();
}
function renderCart(){
 const el=$('cartItems');
 el.replaceChildren();

 $('cartCount').textContent=cart.reduce((s,x)=>s+x.quantity,0);

 let total=0;

 if(!cart.length){
  el.innerHTML='<p class="muted">السلة فارغة.</p>';
 }

 cart.forEach((line,i)=>{
  const p=productsCache.find(x=>x.id===line.id);

  if(!Array.isArray(line.units)){
   line.units=Array.from({length:line.quantity},()=>({
    color:line.color||'',
    size:line.size||'',
    custom:line.custom||''
   }));
  }

  line.quantity=line.units.length;
  const currentUnitPrice=priceForQuantity(p,line.quantity);
total+=currentUnitPrice*line.quantity;

  const row=document.createElement('div');
  row.className='cart-row';

  const details=line.units.map((u,n)=>{
   const choice=[u.color,u.size,u.custom].filter(Boolean).join(' / ');
   return `القطعة ${n+1}: ${choice||'لم يتم اختيار الخيارات'}`;
  }).join('\n');

  const info=document.createElement('div');
  const name=document.createElement('b');
  name.textContent=line.name;

  const choices=document.createElement('small');
  choices.style.whiteSpace='pre-line';
  choices.textContent=details+
 (line.quantity>1?'\n'+money(currentUnitPrice)+' للقطعة':'');
  info.append(name,choices);

  const controls=document.createElement('div');
  controls.className='qty-controls';

  const minus=document.createElement('button');
  minus.textContent='−';

  const count=document.createElement('b');
  count.textContent=line.quantity;

  const plus=document.createElement('button');
  plus.textContent='+';

  const del=document.createElement('button');
  del.className='danger';
  del.textContent='حذف';

  minus.onclick=()=>{
   if(line.quantity<=1){
    cart.splice(i,1);
   }else{
    line.units.pop();
    line.quantity=line.units.length;
   }
   renderCart();
  };

  plus.onclick=()=>{
   if(!p)return;

   const limit=Math.min(Number(p.maxQty)||3,99);

   if(line.quantity>=limit){
    alert('بلغت الحد الأقصى المسموح لهذا المنتج.');
    return;
   }

   line.units.push({color:'',size:'',custom:''});
   line.quantity=line.units.length;
   renderCart();
  };

  del.onclick=()=>{
   cart.splice(i,1);
   renderCart();
  };

  controls.append(minus,count,plus,del);
  row.append(info,controls);
  el.append(row);
 });

 $('cartTotal').textContent='المجموع: '+money(total);

 refreshCheckoutSummary();
}
function getSelectedDelivery(){
 const companyIndex=$('checkoutShippingCompany').value;
 const wilaya=$('customerWilaya').value;
 const type=$('deliveryType').value==='المنزل'?'home':'office';

 if(companyIndex===''||!wilaya)return null;

 const company=shippingCompanies[Number(companyIndex)];
 if(!company)return null;

 const rate=company.wilayaRates?.[wilaya];
 if(!rate||rate[type]===undefined)return null;

 return {
  company:company.name,
  cost:Number(rate[type])||0
 };
}

function refreshCheckoutSummary(){
 const quantity=cart.reduce((s,x)=>s+x.quantity,0);
 const subtotal=cart.reduce((sum,line)=>{
 const p=productsCache.find(x=>x.id===line.id);
 return sum+priceForQuantity(p||{price:line.price},line.quantity)*line.quantity;
},0);
 const delivery=getSelectedDelivery();

 $('deliveryPriceInfo').textContent=delivery
  ?'سعر التوصيل: '+money(delivery.cost)
  :'اختر الولاية وشركة التوصيل لمعرفة السعر.';

 $('checkoutSummary').textContent=
  `عدد القطع: ${quantity} — المنتجات: ${money(subtotal)} — التوصيل: ${delivery?money(delivery.cost):'غير محدد'} — الإجمالي: ${money(subtotal+(delivery?.cost||0))}`;
}

function renderCheckoutOptions(){
 const el=$('checkoutProductOptions');
 el.replaceChildren();

 cart.forEach((line,index)=>{
  const p=productsCache.find(x=>x.id===line.id);
  if(!p)return;

  const mode=p.optionMode||'none';

  if(!Array.isArray(line.units))line.units=[];
  while(line.units.length<line.quantity){
   line.units.push({color:'',size:'',custom:''});
  }
  line.units=line.units.slice(0,line.quantity);

  const box=document.createElement('div');
  box.className='checkout-item-options';

  const title=document.createElement('b');
  title.textContent=line.name;
  box.append(title);
  const priceInfo=document.createElement('p');
priceInfo.className='muted';

const unitPrice=priceForQuantity(p,line.quantity);

priceInfo.textContent=line.quantity>1
 ? money(unitPrice)+' للقطعة'
 : '';

box.append(priceInfo);
  function available(field,v,unit){
   const colors=p.colors||[];
   const sizes=p.sizes||[];

   if(mode==='color_size'){
    if(field==='color'){
     return unit.size
      ?getStock(p,v,unit.size)>=1
      :sizes.some(s=>getStock(p,v,s)>=1);
    }
    if(field==='size'){
     return unit.color
      ?getStock(p,unit.color,v)>=1
      :colors.some(c=>getStock(p,c,v)>=1);
    }
   }

   if(field==='color')return getStock(p,v,'')>=1;
   if(field==='size')return getStock(p,'',v)>=1;
   if(field==='custom')return getStock(p,'','',v)>=1;

   return true;
  }

  line.units.forEach((unit,unitIndex)=>{
   const unitBox=document.createElement('div');
   unitBox.className='checkout-unit';

   const unitTitle=document.createElement('b');
   unitTitle.textContent='القطعة '+(unitIndex+1);

   const opts=document.createElement('div');
   opts.className='product-options';
   opts.innerHTML=productOptionControls(p);

   opts.querySelectorAll('.variant-choice').forEach(btn=>{
    const field=btn.dataset.field;
    const v=btn.dataset.value;

    btn.classList.toggle('selected',unit[field]===v);
    btn.disabled=!available(field,v,unit);
   });

   opts.addEventListener('click',e=>{
    const btn=e.target.closest('.variant-choice');
    if(!btn||btn.disabled)return;

    const field=btn.dataset.field;
    unit[field]=btn.dataset.value;

    if(field==='color')unit.size='';
    if(field==='size')unit.color=unit.color||'';

    line.color=line.units[0]?.color||'';
    line.size=line.units[0]?.size||'';
    line.custom=line.units[0]?.custom||'';
    line.variantKey=variantKey(line.color,line.size,line.custom);

    renderCheckoutOptions();
   });

   unitBox.append(unitTitle,opts);
   box.append(unitBox);
  });

  const qty=document.createElement('div');
  qty.className='checkout-qty';

  const minus=document.createElement('button');
  minus.type='button';
  minus.textContent='−';

  const value=document.createElement('span');
  value.className='checkout-qty-value';
  value.textContent=line.quantity;

  const plus=document.createElement('button');
  plus.type='button';
  plus.textContent='+';

  minus.onclick=()=>{
   if(line.quantity>1){
    line.quantity--;
    line.units.pop();
    renderCheckoutOptions();
   }
  };

  plus.onclick=()=>{
   const limit=Math.min(Number(p.maxQty)||3,99);
   if(line.quantity<limit){
    line.quantity++;
    line.units.push({color:'',size:'',custom:''});
    renderCheckoutOptions();
   }else{
    alert('بلغت الحد الأقصى المسموح لهذا المنتج.');
   }
  };

  qty.append(minus,value,plus);
  box.append(qty);
  el.append(box);
 });

 refreshCheckoutSummary();
}

function openCheckout(){
 if(!cart.length)return alert('السلة فارغة.');
 $('cartPanel').classList.add('hidden');
 $('checkoutPanel').classList.remove('hidden');
 renderCheckoutOptions();
 $('checkoutPanel').scrollIntoView({behavior:'smooth'});
}
$('customerWilaya').addEventListener('change',async()=>{
 const select=$('customerCommune');
 const code=$('customerWilaya').value.match(/^\d+/)?.[0];

 select.disabled=true;
 select.innerHTML='<option value="">جاري تحميل البلديات...</option>';

 if(!code){
  select.innerHTML='<option value="">اختر الولاية أولاً</option>';
  refreshCheckoutSummary();
  return;
 }

 await communesReady;

 const list=communesByWilaya[code]||[];

 if(!list.length){
  select.innerHTML='<option value="">تعذر تحميل البلديات</option>';
  refreshCheckoutSummary();
  return;
 }

 select.innerHTML='<option value="">اختر البلدية</option>'+
  list.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');

 select.disabled=false;
 refreshCheckoutSummary();
});
$('deliveryType').addEventListener('change',refreshCheckoutSummary);
$('checkoutShippingCompany').addEventListener('change',refreshCheckoutSummary);
$('checkoutCartBtn').onclick=openCheckout;$('closeCheckoutBtn').onclick=()=>$('checkoutPanel').classList.add('hidden');
$('checkoutForm').addEventListener('submit',async e=>{
 e.preventDefault();

 if(!cart.length)return alert('السلة فارغة.');

 const customerName=$('customerName').value.trim();
 const phone=$('customerPhone').value.trim();
 const wilaya=$('customerWilaya').value;
 const commune=$('customerCommune').value.trim();
 const address=$('customerAddress').value.trim();

 if(!/^0[567][0-9]{8}$/.test(phone)){
  return alert('رقم الهاتف غير صحيح.');
 }

 const items=[];

 for(const line of cart){
  const p=productsCache.find(x=>x.id===line.id);
  if(!p)return alert('أحد المنتجات غير موجود.');

  if(!Array.isArray(line.units)){
   line.units=Array.from({length:line.quantity},()=>({
    color:line.color||'',
    size:line.size||'',
    custom:line.custom||''
   }));
  }

  const mode=p.optionMode||'none';
  const limit=Math.min(Number(p.maxQty)||3,99);

  if(line.units.length<1||line.units.length>limit){
   return alert('الكمية غير صحيحة للمنتج: '+line.name);
  }

  const counts={};

  for(let i=0;i<line.units.length;i++){
   const unit=line.units[i];

   if(mode==='color'&&!unit.color)
    return alert(`اختر لون القطعة ${i+1} من ${line.name}.`);

   if(mode==='size'&&!unit.size)
    return alert(`اختر قياس القطعة ${i+1} من ${line.name}.`);

   if(mode==='color_size'&&(!unit.color||!unit.size))
    return alert(`اختر اللون والقياس للقطعة ${i+1} من ${line.name}.`);

   if(mode==='custom'&&!unit.custom)
    return alert(`اختر الخيار للقطعة ${i+1} من ${line.name}.`);

   const key=variantKey(unit.color,unit.size,unit.custom);
   counts[key]=(counts[key]||0)+1;

   items.push({
    productId:line.id,
    productName:line.name,
    unitPrice:priceForQuantity(p,line.units.length),
    quantity:1,
    color:unit.color||'',
    size:unit.size||'',
    custom:unit.custom||'',
    variantKey:key
   });
  }

  for(const [key,q] of Object.entries(counts)){
   const unit=line.units.find(u=>
    variantKey(u.color,u.size,u.custom)===key
   );

   const stock=getStock(
    p,unit.color,unit.size,unit.custom
   );

   if(q>stock){
    return alert('المخزون غير كافٍ للمنتج: '+line.name);
   }
  }
 }

 const delivery=getSelectedDelivery();

 if(!delivery){
  return alert('اختر شركة التوصيل وتأكد من توفر سعر التوصيل لهذه الولاية.');
 }

 const quantity=items.length;
 const productSubtotal=items.reduce(
  (s,x)=>s+x.unitPrice,0
 );

 const shippingCost=delivery.cost;
 const total=productSubtotal+shippingCost;
 const first=items[0];

 const btn=$('submitOrderBtn');
 btn.disabled=true;

 try{
  await addDoc(collection(db,'orders'),{
   customerName,
   phone,
   wilaya,
   commune,
   address,
   fullAddress:`${commune}، ${wilaya}، ${address}`,
   note:$('customerNote').value.trim(),
   deliveryType:$('deliveryType').value,
   deliveryCompany:delivery.company,
   shippingCost,
   productSubtotal,
   items,
   productId:first.productId,
   productName:first.productName,
   quantity,
   total,
   status:'جديد',
   inventoryDeducted:false,
   createdAt:serverTimestamp()
  });

  alert('تم إرسال طلبك بنجاح.');

  cart=[];
  renderCart();
  $('checkoutForm').reset();
  $('checkoutPanel').classList.add('hidden');

 }catch(err){
  alert('تعذر إرسال الطلب: '+err.message);
 }finally{
  btn.disabled=false;
 }
});

async function imageToDataURL(file,maxBytes=85000){if(!file.type.startsWith('image/'))throw Error('الملف ليس صورة.');const bitmap=await createImageBitmap(file);let w=bitmap.width,h=bitmap.height,scale=Math.min(1,1000/Math.max(w,h));w=Math.round(w*scale);h=Math.round(h*scale);const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');for(let i=0;i<20;i++){canvas.width=w;canvas.height=h;ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',Math.max(.35,.78-i*.025)));if(blob&&blob.size<=maxBytes){bitmap.close?.();return await new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(blob)})}if(i%3===2){w=Math.max(280,Math.round(w*.85));h=Math.max(280,Math.round(h*.85))}}bitmap.close?.();throw Error('حجم الصورة كبير جداً، اختر صورة أصغر.')}
async function saveImages(files){if(files.length>5)throw Error('الحد الأقصى 5 صور.');const out=[];for(const f of files)out.push(await imageToDataURL(f));return out}
function updateVariantEditor(){
 const mode=$('pOptionMode').value,colors=splitList($('pColors').value),sizes=splitList($('pSizes').value),customs=splitList($('pCustomValues').value);
 const needsColor=['color','color_size'].includes(mode),needsSize=['size','color_size'].includes(mode),needsCustom=mode==='custom';
 $('simpleStockWrap').classList.toggle('hidden',mode!=='none');
 if(mode==='none'){$('variantStockEditor').innerHTML='';return}
 let pairs=[];
 if(needsColor&&needsSize)colors.forEach(c=>sizes.forEach(s=>pairs.push({c,s,key:variantKey(c,s,''),label:`${c} — ${s}`})));
 else if(needsColor)colors.forEach(c=>pairs.push({c,key:variantKey(c,'',''),label:c}));
 else if(needsSize)sizes.forEach(s=>pairs.push({s,key:variantKey('',s,''),label:s}));
 else if(needsCustom)customs.forEach(v=>pairs.push({custom:v,key:variantKey('','',v),label:v}));
 $('variantStockEditor').innerHTML=pairs.length?'<h4>حدد كمية كل اختيار</h4><div class="stock-grid">'+pairs.map((p,i)=>`<label class="stock-cell">${esc(p.label)}<input type="number" min="0" value="0" data-stock-key="${encodeURIComponent(p.key)}"></label>`).join('')+'</div>':'<p class="muted">أدخل قيم الخيارات أعلاه لفهرسة المخزون لكل لون/قياس.</p>';
}
['pOptionMode','pColors','pSizes','pCustomValues'].forEach(id=>$(id).addEventListener('input',updateVariantEditor));

$('addProductBtn').onclick=async()=>{
 if(!isAdmin())return alert('هذه الخاصية للمدير فقط.');

 const name=$('pName').value.trim();
 const price=Number($('pPrice').value);
 const price2=$('pPrice2').value===''?price:Number($('pPrice2').value);
const price3=$('pPrice3').value===''?price:Number($('pPrice3').value);
 const mode=$('pOptionMode').value;
 const category=$('pCategory').value;
 const maxQty=Number($('pMaxQty').value);

 if(!Number.isFinite(price2)||price2<0||
   !Number.isFinite(price3)||price3<0)
 return alert('أدخل أسعار الكمية بشكل صحيح.');
 if(!Number.isInteger(maxQty)||maxQty<1||maxQty>99)
  return alert('أدخل حداً أقصى صحيحاً بين 1 و99.');

 const colors=splitList($('pColors').value);
 const sizes=splitList($('pSizes').value);
 const customValues=splitList($('pCustomValues').value);

 if((['color','color_size'].includes(mode)&&!colors.length)||
    (['size','color_size'].includes(mode)&&!sizes.length)||
    (mode==='custom'&&!customValues.length))
  return alert('أدخل قيم الخيارات المطلوبة.');

 let variantStock={},stock=0;

 if(mode==='none'){
  stock=Number($('pStock').value);
  if(!Number.isInteger(stock)||stock<0)
   return alert('أدخل كمية صحيحة.');
 }else{
  try{
   document.querySelectorAll('[data-stock-key]').forEach(inp=>{
    const q=Number(inp.value);
    if(!Number.isInteger(q)||q<0)throw Error('كمية غير صحيحة');
    variantStock[decodeURIComponent(inp.dataset.stockKey)]=q;
    stock+=q;
   });
  }catch(err){
   return alert(err.message);
  }
 }

 const btn=$('addProductBtn');
 btn.disabled=true;

 try{
  const old=editingProductId
    ?productsCache.find(p=>p.id===editingProductId)
    :null;

  if(editingProductId&&!old)
    throw Error('تعذر العثور على المنتج المراد تعديله.');

  const files=Array.from($('pImages').files||[]);
  const images=files.length
    ?await saveImages(files)
    :(old?.images|| (old?.imageUrl?[old.imageUrl]:[]));

  const payload={
    name,
    price,
    price2,
    price3,
    stock,
    maxQty,
    description:$('pDesc').value.trim(),
    category,
    optionMode:mode,
    colors,
    sizes,
    customLabel:$('pCustomLabel').value.trim(),
    customValues,
    variantStock,
    images,
    imageUrl:images[0]||'',
    sponsored:old?.sponsored||false
  };

  if(editingProductId){
    await updateDoc(doc(db,'products',editingProductId),payload);
  }else{
    await addDoc(collection(db,'products'),{
      ...payload,
      createdAt:serverTimestamp()
    });
  }

  editingProductId=null;

  [
   'pName','pPrice','pPrice2','pPrice3','pStock','pMaxQty','pDesc',
   'pColors','pSizes','pCustomLabel','pCustomValues','pImages'
  ].forEach(id=>$(id).value='');

  $('pMaxQty').value='3';
  $('pOptionMode').value='none';
  $('addProductBtn').textContent='حفظ المنتج';
  $('cancelEditBtn').classList.add('hidden');
  updateVariantEditor();

  notice('تم حفظ المنتج أو تعديل بياناته بنجاح.');
  await loadProducts();
 }catch(err){
  alert('تعذر حفظ المنتج: '+err.message);
 }finally{
  btn.disabled=false;
 }
};
$('cancelEditBtn').onclick=()=>{
 editingProductId=null;

 [
  'pName','pPrice','pPrice2','pPrice3','pStock','pDesc',
  'pColors','pSizes','pCustomLabel',
  'pCustomValues','pImages'
 ].forEach(id=>$(id).value='');

 $('pMaxQty').value='3';
 $('pOptionMode').value='none';
 $('addProductBtn').textContent='حفظ المنتج';
 $('cancelEditBtn').classList.add('hidden');

 updateVariantEditor();
 notice('تم إلغاء التعديل.');
};
async function renderSponsoredAdmin(){const el=$('sponsoredList');el.replaceChildren();const list=productsCache;if(!list.length){el.textContent='لا توجد منتجات.';return}list.forEach(p=>{const row=document.createElement('div');row.className='order';const t=document.createElement('b');t.textContent=p.name;const b=document.createElement('button');b.className='secondary';b.textContent=p.sponsored?'إلغاء التمويل':'جعله ممولاً';b.onclick=async()=>{await updateDoc(doc(db,'products',p.id),{sponsored:!p.sponsored});await loadProducts();renderSponsoredAdmin()};row.append(t,b);el.append(row)})}
async function loadLogo(){try{const s=await getDocs(collection(db,'settings'));s.forEach(d=>{if(d.id==='store'&&d.data().logoUrl)$('storeLogo').src=d.data().logoUrl})}catch(e){console.warn(e)}}
$('saveLogoBtn').onclick=async()=>{if(!isAdmin())return;const f=$('logoFile').files[0];if(!f)return alert('اختر صورة الشعار.');try{const logoUrl=await imageToDataURL(f,100000);await setDoc(doc(db,'settings','store'),{logoUrl},{merge:true});$('storeLogo').src=logoUrl;alert('تم حفظ الشعار.')}catch(e){alert(e.message)}};
async function loadShipping(){
  try{
    const s=await getDocs(collection(db,'settings'));
    s.forEach(d=>{
      if(d.id==='shipping'){
        shippingCompanies=(d.data().companies||[]).map(c=>({
          ...c,
          wilayaRates:c.wilayaRates||Object.fromEntries(
            WILAYAS.map(w=>[w,{
              home:Number(c.home)||0,
              office:Number(c.office)||0
            }])
          )
        }));
      }
    });
    renderShipping();
   const select=$('checkoutShippingCompany');
select.innerHTML='<option value="">اختر شركة التوصيل</option>';

shippingCompanies.forEach((c,i)=>{
 const option=document.createElement('option');
 option.value=String(i);
 option.textContent=c.name;
 select.append(option);
});

refreshCheckoutSummary();
  }catch(e){console.warn(e)}
}

function renderShipping(){
  const el=$('shippingCompanies');
  el.replaceChildren();

  if(!shippingCompanies.length){
    el.textContent='لم تتم إضافة شركات توصيل.';
    return;
  }

  shippingCompanies.forEach((c,i)=>{
    const card=document.createElement('div');
    card.className='shipping-company-card';

    const head=document.createElement('div');
    head.className='shipping-company-head';

    const name=document.createElement('b');
    name.textContent=c.name;

    const del=document.createElement('button');
    del.className='danger';
    del.textContent='حذف الشركة';
    del.onclick=async()=>{
      if(!confirm('هل تريد حذف شركة التوصيل؟'))return;
      shippingCompanies.splice(i,1);
      await setDoc(doc(db,'settings','shipping'),{companies:shippingCompanies},{merge:true});
      renderShipping();
    };

    head.append(name,del);
    card.append(head);

    const wrap=document.createElement('div');
    wrap.className='shipping-table-wrap';

    const table=document.createElement('table');
    table.className='shipping-table';
    table.innerHTML='<thead><tr><th>الولاية</th><th>سعر المنزل (دج)</th><th>سعر المكتب (دج)</th></tr></thead>';

    const body=document.createElement('tbody');

    WILAYAS.forEach(w=>{
      const rate=c.wilayaRates?.[w]||{home:0,office:0};
      const tr=document.createElement('tr');
      tr.innerHTML=`
        <td>${esc(w)}</td>
        <td><input type="number" min="0" data-w="${esc(w)}" data-t="home" value="${Number(rate.home)||0}"></td>
        <td><input type="number" min="0" data-w="${esc(w)}" data-t="office" value="${Number(rate.office)||0}"></td>
      `;
      body.append(tr);
    });

    table.append(body);
    wrap.append(table);

    const save=document.createElement('button');
    save.textContent='حفظ أسعار هذه الشركة';
    save.onclick=async()=>{
      const rates={};
      WILAYAS.forEach(w=>{
        const home=card.querySelector(`input[data-w="${w}"][data-t="home"]`);
        const office=card.querySelector(`input[data-w="${w}"][data-t="office"]`);
        rates[w]={
          home:Math.max(0,Number(home.value)||0),
          office:Math.max(0,Number(office.value)||0)
        };
      });

      c.wilayaRates=rates;
      try{
        await setDoc(doc(db,'settings','shipping'),{companies:shippingCompanies},{merge:true});
        alert('تم حفظ أسعار التوصيل لكل الولايات.');
      }catch(e){
        alert('تعذر الحفظ: '+e.message);
      }
    };

    card.append(wrap,save);
    el.append(card);
  });
}

$('addShipCompanyBtn').onclick=async()=>{
  const name=$('shipCompany').value.trim();
  if(!name)return alert('أدخل اسم شركة التوصيل.');

  const wilayaRates=Object.fromEntries(
    WILAYAS.map(w=>[w,{home:0,office:0}])
  );

  shippingCompanies.push({name,wilayaRates});

  try{
    await setDoc(doc(db,'settings','shipping'),{companies:shippingCompanies},{merge:true});
    $('shipCompany').value='';
    renderShipping();
    alert('تمت إضافة الشركة. أدخل أسعار الولايات ثم احفظها.');
  }catch(e){
    shippingCompanies.pop();
    alert('تعذر الحفظ: '+e.message);
  }
};
async function loadOrders(){if(!isAdmin())return;try{const snap=await getDocs(collection(db,'orders'));ordersCache=snap.docs.map(d=>({id:d.id,...d.data()}));ordersCache.sort((a,b)=>dateOf(b)-dateOf(a));renderOrders();renderStats()}catch(e){$('ordersList').textContent='تعذر تحميل الطلبات: '+e.message}}
async function deleteOrderSafely(order){
 if(!isAdmin())return;

 if(!confirm('هل تريد حذف هذه الطلبية نهائياً؟'))return;

 try{
  await runTransaction(db,async tx=>{
   const orderRef=doc(db,'orders',order.id);
   const orderSnap=await tx.get(orderRef);

   if(!orderSnap.exists())
    throw Error('الطلبية غير موجودة.');

   const data=orderSnap.data();

   let lines=data.items||[{
    productId:data.productId,
    productName:data.productName,
    quantity:data.quantity||1,
    color:'',
    size:'',
    custom:''
   }];

   const ids=[...new Set(lines.map(x=>x.productId))];
   const refs=ids.map(id=>doc(db,'products',id));
   const snaps=[];

   if(data.inventoryDeducted){
    for(const ref of refs){
     snaps.push(await tx.get(ref));
    }

    const products=new Map(
     snaps.map((s,i)=>[ids[i],s])
    );

    const changes=new Map();

    for(const line of lines){
     const pSnap=products.get(line.productId);

     if(!pSnap?.exists())
      throw Error('تعذر إعادة المخزون: أحد المنتجات غير موجود.');

     const p=pSnap.data();
     const q=Number(line.quantity)||1;
     const mode=p.optionMode||'none';

     const change=changes.get(line.productId)||{
      stock:0,
      variants:{}
     };

     if(mode==='none'){
      change.stock+=q;
     }else{
      const key=line.variantKey||variantKey(
       line.color,line.size,line.custom
      );

      if(!key||!p.variantStock?.hasOwnProperty(key))
       throw Error('تعذر تحديد اختيار المخزون لإحدى القطع.');

      change.variants[key]=(change.variants[key]||0)+q;
     }

     changes.set(line.productId,change);
    }

    for(const [id,change] of changes){
     const p=products.get(id).data();
     const update={};

     if(change.stock)
      update.stock=Number(p.stock||0)+change.stock;

     if(Object.keys(change.variants).length){
      const variants={...(p.variantStock||{})};

      for(const [key,q] of Object.entries(change.variants)){
       variants[key]=Number(variants[key]||0)+q;
      }

      update.variantStock=variants;
      update.stock=Object.values(variants)
       .reduce((sum,n)=>sum+Number(n||0),0);
     }

     tx.update(doc(db,'products',id),update);
    }
   }

   tx.delete(orderRef);
  });

  await Promise.all([loadOrders(),loadProducts()]);
  alert('تم حذف الطلبية بنجاح.');

 }catch(err){
  alert('تعذر حذف الطلبية: '+err.message);
 }
}
function renderOrders(){
 $('ordersList').replaceChildren();

 if(!ordersCache.length){
  $('ordersList').textContent='لا توجد طلبات حالياً.';
  return;
 }

 ordersCache.forEach(o=>{
  const row=document.createElement('div');
  row.className='order';

  const items=o.items||[{
   productId:o.productId,
   productName:o.productName,
   quantity:o.quantity||1,
   unitPrice:(o.productSubtotal??o.total??0)/(o.quantity||1)
  }];

  const details=document.createElement('div');

  const heading=document.createElement('b');
  heading.textContent=(o.customerName||'')+' — '+(o.phone||'');

  details.append(heading);

const orderDate=document.createElement('p');
const dateValue=dateOf(o);

orderDate.textContent=dateValue.getTime()>0
 ?'تاريخ الطلب: '+dateValue.toLocaleDateString('ar-DZ')+
  ' — الساعة: '+dateValue.toLocaleTimeString('ar-DZ')
 :'تاريخ الطلب غير متوفر';

details.append(orderDate);

  const productList=document.createElement('div');
  productList.className='order-products';

  items.forEach((item,index)=>{
   const part=document.createElement('p');

   const choices=[
    item.color,
    item.size,
    item.custom
   ].filter(Boolean).join(' / ');

   part.textContent=
    `القطعة ${index+1}: ${item.productName||'منتج'}`
    +(choices?' — '+choices:'')
    +' — '+money(item.unitPrice||0);

   productList.append(part);
  });

  details.append(productList);

  const info=document.createElement('div');
  info.innerHTML=`
   <p>الولاية: ${esc(o.wilaya||'')}</p>
   <p>البلدية: ${esc(o.commune||'')}</p>
   <p>العنوان: ${esc(o.address||'')}</p>
   <p>طريقة التوصيل: ${esc(o.deliveryType||'')}</p>
   <p>شركة التوصيل: ${esc(o.deliveryCompany||'غير محددة')}</p>
   <p>مجموع المنتجات: ${money(o.productSubtotal??o.total)}</p>
   <p>سعر التوصيل: ${money(o.shippingCost||0)}</p>
   <p><b>الإجمالي النهائي: ${money(o.total)}</b></p>
   <p>حالة المخزون: ${o.inventoryDeducted?'تم خصمه':'لم يُخصم بعد'}</p>
  `;

  const status=document.createElement('select');

  ['جديد','مؤكد','قيد التوصيل','تم التسليم','ملغى'].forEach(s=>{
   const op=document.createElement('option');
   op.value=s;
   op.textContent=s;
   op.selected=(o.status||'جديد')===s;
   status.append(op);
  });

  const save=document.createElement('button');
save.textContent='حفظ الحالة';
save.onclick=()=>changeOrderStatus(o,status.value,save);

const del=document.createElement('button');
del.className='danger';
del.textContent='حذف الطلبية';
del.onclick=()=>deleteOrderSafely(o);

row.append(details,info,status,save,del);
  $('ordersList').append(row);
 });
}
async function changeOrderStatus(order,newStatus,button){
 if(!isAdmin())return;
 button.disabled=true;

 try{
  await runTransaction(db,async tx=>{
   const orderRef=doc(db,'orders',order.id);
   const fresh=await tx.get(orderRef);

   if(!fresh.exists())throw Error('الطلب غير موجود.');

   const data=fresh.data();
   const oldStatus=data.status||'جديد';

   if(oldStatus===newStatus)return;

   if(['قيد التوصيل','تم التسليم'].includes(newStatus)&&!data.inventoryDeducted){
    throw Error('يجب تأكيد الطلب أولاً حتى يُخصم المخزون.');
   }

   if(newStatus==='مؤكد'&&!data.inventoryDeducted){

    const lines=data.items||[{
     productId:data.productId,
     productName:data.productName,
     quantity:data.quantity||1,
     variantKey:''
    }];

    const productIds=[...new Set(lines.map(x=>x.productId))];
    const refs=productIds.map(id=>doc(db,'products',id));
    const snaps=[];

    for(const ref of refs)snaps.push(await tx.get(ref));

    const productMap=new Map(
     snaps.map((s,i)=>[productIds[i],s])
    );

    const updates=new Map();

    for(const line of lines){
     const snap=productMap.get(line.productId);

     if(!snap?.exists()){
      throw Error('المنتج '+(line.productName||'')+' لم يعد موجوداً.');
     }

     const p=snap.data();
     const mode=p.optionMode||'none';
     const q=Number(line.quantity)||0;

     if(q<1)throw Error('كمية الطلب غير صحيحة.');

     const prev=updates.get(line.productId)||{
      stockDelta:0,
      variantDeltas:{},
      total:0
     };

     prev.total+=q;

     if(prev.total>Math.min(Number(p.maxQty)||3,99)){
      throw Error('الطلب تجاوز الحد الأقصى المسموح للمنتج: '+p.name);
     }

     if(mode==='none'){
      prev.stockDelta+=q;
     }else{
      const key=line.variantKey||variantKey(
       line.color,line.size,line.custom
      );

      prev.variantDeltas[key]=
       (prev.variantDeltas[key]||0)+q;
     }

     updates.set(line.productId,prev);
    }

    for(const [id,change] of updates){
     const snap=productMap.get(id);
     const p=snap.data();
     const payload={};

     if(change.stockDelta){
      const available=Number(p.stock||0);

      if(available<change.stockDelta){
       throw Error('المخزون غير كافٍ للمنتج: '+p.name);
      }

      payload.stock=available-change.stockDelta;
     }

     if(Object.keys(change.variantDeltas).length){
      const vs={...(p.variantStock||{})};

      for(const [key,q] of Object.entries(change.variantDeltas)){
       const available=Number(vs[key]||0);

       if(available<q){
        throw Error('المخزون غير كافٍ للاختيار '+key+' من '+p.name);
       }

       vs[key]=available-q;
      }

      payload.variantStock=vs;
      payload.stock=Object.values(vs).reduce(
       (s,n)=>s+Number(n||0),0
      );
     }

     tx.update(doc(db,'products',id),payload);
    }

    tx.update(orderRef,{
     status:newStatus,
     inventoryDeducted:true,
     confirmedAt:serverTimestamp()
    });

   }else{
    if(data.inventoryDeducted&&newStatus==='ملغى'){
     throw Error('تم خصم المخزون لهذا الطلب. لا تلغه تلقائياً.');
    }

    tx.update(orderRef,{status:newStatus});
   }
  });

  await Promise.all([loadOrders(),loadProducts()]);
  alert('تم تحديث حالة الطلب بنجاح.');

 }catch(e){
  alert('لم يتم تأكيد الطلب: '+e.message);
 }finally{
  button.disabled=false;
 }
}
function renderStats(){
 const now=new Date();

 const rows=ordersCache.filter(o=>{
  const d=dateOf(o);
  return d.getTime()>0
   &&d.getMonth()===now.getMonth()
   &&d.getFullYear()===now.getFullYear();
 });

 const confirmed=rows.filter(o=>
  ['مؤكد','قيد التوصيل','تم التسليم'].includes(o.status)
 );

 const delivered=rows.filter(o=>
  o.status==='تم التسليم'
 );

 $('monthOrders').textContent=rows.length;
 $('monthConfirmed').textContent=confirmed.length;

 $('monthRevenue').textContent=money(
  delivered.reduce((sum,o)=>{
   const productsValue=Number(
    o.productSubtotal??(
     Number(o.total||0)-Number(o.shippingCost||0)
    )
   );
   return sum+productsValue;
  },0)
 );
}$('reloadOrdersBtn').onclick=loadOrders;
document.querySelectorAll('[data-admin-tab]').forEach(b=>b.onclick=async()=>{document.querySelectorAll('.admin-tab').forEach(t=>t.classList.add('hidden'));$(b.dataset.adminTab).classList.remove('hidden');if(b.dataset.adminTab==='ordersTab')await loadOrders();if(b.dataset.adminTab==='statsTab')renderStats();if(b.dataset.adminTab==='sponsoredTab')renderSponsoredAdmin();if(b.dataset.adminTab==='shippingTab')loadShipping()});
$('loginBtn').onclick=async()=>{try{await signInWithPopup(auth,provider)}catch(e){alert('تعذر تسجيل الدخول: '+e.message)}};$('logoutBtn').onclick=()=>signOut(auth);
onAuthStateChanged(auth,async u=>{currentUser=u;showAdmin();if(isAdmin()){await Promise.all([loadOrders(),loadShipping()]);renderProducts()}});
$('searchBox').addEventListener('input',renderProducts);$('sortProducts').addEventListener('change',renderProducts);$('refreshBtn').onclick=loadProducts;$('searchToggle').onclick=()=>{$('searchToolbar').classList.toggle('hidden');$('searchBox').focus()};$('menuBtn').onclick=()=>$('categorySection').scrollIntoView({behavior:'smooth'});
$('openCartBtn').onclick=$('navCartBtn').onclick=()=>{$('cartPanel').classList.toggle('hidden');renderCart();$('cartPanel').scrollIntoView({behavior:'smooth'})};$('closeCartBtn').onclick=()=>$('cartPanel').classList.add('hidden');
initLists();updateVariantEditor();loadLogo();loadProducts();loadShipping();renderCart();
