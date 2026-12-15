import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, query, orderBy, serverTimestamp, doc, deleteDoc, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig, ADMIN_UID } from "./firebase-config.js";

const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),provider=new GoogleAuthProvider();
const $=id=>document.getElementById(id);
let currentUser=null,productsCache=[];
const placeholder='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="350"><rect width="100%" height="100%" fill="#252525"/><text x="50%" y="50%" fill="#d6ad45" text-anchor="middle" font-size="24">BOUSSAD MARKETPLACE</text></svg>');
$('storeLogo').src='./logo.png';
function isAdmin(){return !!currentUser&&currentUser.uid===ADMIN_UID}
function showAdmin(){$('adminPanel').classList.toggle('hidden',!isAdmin());$('loginBtn').classList.toggle('hidden',!!currentUser);$('logoutBtn').classList.toggle('hidden',!currentUser)}
function message(s){$('adminMessage').textContent=s;$('adminMessage').classList.remove('hidden')}
function clearMessage(){$('adminMessage').classList.add('hidden')}
$('loginBtn').onclick=async()=>{try{await signInWithPopup(auth,provider)}catch(e){alert('تعذر تسجيل الدخول: '+e.message)}};
$('logoutBtn').onclick=()=>signOut(auth);
onAuthStateChanged(auth,async user=>{currentUser=user;showAdmin();if(isAdmin())loadOrders()});
async function loadLogo(){try{const s=await getDocs(collection(db,'settings'));s.forEach(d=>{if(d.id==='store'&&d.data().logoUrl)$('storeLogo').src=d.data().logoUrl})}catch(e){console.warn(e)}}
async function loadProducts(){
 $('products').innerHTML='<p class="muted">جار تحميل المنتجات...</p>';
 try{const snap=await getDocs(query(collection(db,'products'),orderBy('createdAt','desc')));productsCache=snap.docs.map(d=>({id:d.id,...d.data()}));renderProducts()}
 catch(e){$('products').innerHTML='<p class="muted">تعذر تحميل المنتجات: '+escapeText(e.message)+'</p>';console.error(e)}
}
function escapeText(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderProducts(){
 const term=$('searchBox').value.trim().toLowerCase(),list=productsCache.filter(p=>(p.name||'').toLowerCase().includes(term));
 $('products').innerHTML=list.length?'':'<p class="muted">لا توجد منتجات حالياً.</p>';
 list.forEach(p=>{
  const card=document.createElement('article');card.className='card';
  const wrap=document.createElement('div');wrap.className='carousel';
  const imgs=Array.isArray(p.images)&&p.images.length?p.images:(p.imageUrl?[p.imageUrl]:[]);
  let index=0;const img=document.createElement('img');img.className='product-img';img.src=imgs[0]||placeholder;img.alt=p.name||'منتج';wrap.append(img);
  if(imgs.length>1){const tools=document.createElement('div');tools.className='carousel-tools';const prev=document.createElement('button');prev.className='secondary';prev.textContent='❮';const count=document.createElement('span');count.className='counter';count.textContent='1 / '+imgs.length;const next=document.createElement('button');next.className='secondary';next.textContent='❯';function show(){img.src=imgs[index];count.textContent=(index+1)+' / '+imgs.length}prev.onclick=()=>{index=(index-1+imgs.length)%imgs.length;show()};next.onclick=()=>{index=(index+1)%imgs.length;show()};tools.append(prev,count,next);wrap.append(tools)}
  const h=document.createElement('h3');h.textContent=p.name||'منتج';
  const desc=document.createElement('p');desc.className='muted';desc.textContent=p.description||'';
  const price=document.createElement('p');price.className='price';price.textContent=(Number(p.price)||0).toLocaleString('fr-DZ')+' دج';
  const stock=document.createElement('p');stock.className='muted';stock.textContent='المتوفر: '+(p.stock??'—');
  const order=document.createElement('button');order.textContent='اطلب الآن';order.disabled=Number(p.stock)===0;order.onclick=()=>placeOrder(p);
  card.append(wrap,h,desc,price,stock,order);
  if(isAdmin()){const del=document.createElement('button');del.className='danger';del.style.marginRight='8px';del.textContent='حذف';del.onclick=async()=>{if(confirm('حذف المنتج؟')){try{await deleteDoc(doc(db,'products',p.id));await loadProducts()}catch(e){alert('تعذر الحذف: '+e.message)}}};card.append(del)}
  $('products').append(card);
 });
}
async function placeOrder(p){
 const name=prompt('أدخل اسمك:');if(!name)return;
 const phone=prompt('أدخل رقم هاتفك (10 أرقام يبدأ بـ 05 أو 06 أو 07):');if(!phone)return;
 if(!/^0[567][0-9]{8}$/.test(phone.trim()))return alert('رقم الهاتف غير صحيح.');
 const address=prompt('أدخل الولاية والبلدية والعنوان:');if(!address)return;
 const qty=Math.max(1,Math.floor(Number(prompt('الكمية؟','1'))||1));
 if(qty>Number(p.stock))return alert('الكمية المطلوبة غير متوفرة.');
 try{await addDoc(collection(db,'orders'),{customerName:name.trim(),phone:phone.trim(),address:address.trim(),productId:p.id,productName:p.name,quantity:qty,total:(Number(p.price)||0)*qty,status:'جديد',createdAt:serverTimestamp()});alert('تم إرسال طلبك بنجاح. سنتواصل معك لتأكيده.')}
 catch(e){alert('تعذر إرسال طلبك: '+e.message)}
}
async function imageToDataURL(file,maxBytes=85000){
 if(!file.type.startsWith('image/'))throw new Error('الملف المحدد ليس صورة.');
 const bitmap=await createImageBitmap(file);
 let w=bitmap.width,h=bitmap.height;const maxDim=1000;if(Math.max(w,h)>maxDim){const scale=maxDim/Math.max(w,h);w=Math.round(w*scale);h=Math.round(h*scale)}
 const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d');
 for(let attempt=0;attempt<18;attempt++){
  canvas.width=w;canvas.height=h;ctx.clearRect(0,0,w,h);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',Math.max(.38,.78-attempt*.035)));
  if(!blob)throw new Error('تعذر ضغط الصورة.');
  if(blob.size<=maxBytes){bitmap.close?.();return await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('تعذرت قراءة الصورة.'));r.readAsDataURL(blob)})}
  if(attempt%3===2){w=Math.max(320,Math.round(w*.82));h=Math.max(320,Math.round(h*.82))}
 }
 bitmap.close?.();throw new Error('تعذر ضغط إحدى الصور إلى الحجم المطلوب. اختر صورة أصغر.');
}
async function saveImageFiles(files){
 if(files.length>5)throw new Error('يمكن اختيار 5 صور كحد أقصى.');
 const out=[];for(const f of files)out.push(await imageToDataURL(f));
 return out;
}
$('saveLogoBtn').onclick=async()=>{
 if(!isAdmin())return alert('هذه الخاصية للمدير فقط.');
 const f=$('logoFile').files[0];if(!f)return alert('اختر صورة الشعار أولاً.');
 const btn=$('saveLogoBtn');btn.disabled=true;btn.textContent='جار ضغط الشعار وحفظه...';
 try{const logoUrl=await imageToDataURL(f,100000);await setDoc(doc(db,'settings','store'),{logoUrl,updatedAt:serverTimestamp()},{merge:true});$('storeLogo').src=logoUrl;alert('تم حفظ الشعار داخل Firestore.')}
 catch(e){alert('تعذر حفظ الشعار: '+e.message)}finally{btn.disabled=false;btn.textContent='حفظ الشعار'}
};
$('addProductBtn').onclick=async()=>{
 if(!isAdmin())return alert('هذه الخاصية للمدير فقط.');
 const name=$('pName').value.trim(),price=Number($('pPrice').value),stock=Number($('pStock').value),description=$('pDesc').value.trim(),files=Array.from($('pImage').files||[]);
 if(!name||$('pPrice').value===''||!Number.isFinite(price)||price<0)return alert('أدخل اسم المنتج وسعراً صحيحاً.');
 if(!Number.isFinite(stock)||stock<0)return alert('أدخل كمية صحيحة.');
 if(files.length>5)return alert('يمكن اختيار 5 صور كحد أقصى.');
 const btn=$('addProductBtn');btn.disabled=true;btn.textContent='جار ضغط الصور وحفظ المنتج...';clearMessage();
 try{
  const images=await saveImageFiles(files);
  await addDoc(collection(db,'products'),{name,price,stock,description,images,imageUrl:images[0]||'',createdAt:serverTimestamp()});
  $('pName').value=$('pPrice').value=$('pStock').value=$('pDesc').value='';$('pImage').value='';
  message('تم حفظ المنتج بنجاح.');await loadProducts();
 }catch(e){console.error(e);alert('تعذر حفظ المنتج: '+(e.message||e));}
 finally{btn.disabled=false;btn.textContent='حفظ المنتج'}
};
async function loadOrders(){
 if(!isAdmin())return;
 try{const snap=await getDocs(query(collection(db,'orders'),orderBy('createdAt','desc')));$('ordersList').innerHTML='';
  if(!snap.size){$('ordersList').textContent='لا توجد طلبات حالياً.';return}
  snap.forEach(d=>{const o=d.data(),el=document.createElement('div');el.className='order';const line=document.createElement('div');line.textContent=`${o.customerName||''} — ${o.phone||''} — ${o.productName||''} × ${o.quantity||1} — ${o.total||0} دج — ${o.status||'جديد'} — ${o.address||''}`;
   const select=document.createElement('select');select.style.cssText='width:100%;margin-top:10px;padding:9px;background:#111;color:#fff;border:1px solid #3a3324;border-radius:8px';
   ['جديد','قيد التأكيد','قيد التوصيل','تم التسليم','ملغى'].forEach(s=>{const op=document.createElement('option');op.value=s;op.textContent=s;op.selected=(o.status||'جديد')===s;select.append(op)});
   select.onchange=async()=>{try{await updateDoc(doc(db,'orders',d.id),{status:select.value});alert('تم تحديث حالة الطلب.')}catch(e){alert('تعذر تحديث الحالة: '+e.message)}};
   el.append(line,select);$('ordersList').append(el);
  });
 }catch(e){$('ordersList').textContent='تعذر تحميل الطلبات: '+e.message}
}
$('reloadOrdersBtn').onclick=loadOrders;
$('searchBox').addEventListener('input',renderProducts);$('refreshBtn').onclick=loadProducts;
loadLogo();loadProducts();
