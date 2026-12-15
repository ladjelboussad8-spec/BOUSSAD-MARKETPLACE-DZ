// تحسينات واجهة العرض فقط؛ لا يغيّر بيانات Firebase أو صلاحيات الإدارة.
document.addEventListener('DOMContentLoaded',()=>{
 const search=document.getElementById('searchToolbar');
 document.getElementById('searchToggle')?.addEventListener('click',()=>{search.classList.toggle('hidden');document.getElementById('searchBox')?.focus()});
 document.getElementById('menuBtn')?.addEventListener('click',()=>document.querySelector('.category-section')?.scrollIntoView({behavior:'smooth'}));
 const products=document.getElementById('products'),sort=document.getElementById('sortProducts');
 const sortCards=()=>{
  if(!products||!sort)return;
  const cards=[...products.querySelectorAll('.card')];
  const priceOf=c=>{const t=c.querySelector('.price')?.textContent||'';return Number(t.replace(/[^0-9]/g,''))||0};
  if(sort.value==='price-low')cards.sort((a,b)=>priceOf(a)-priceOf(b));
  else if(sort.value==='price-high')cards.sort((a,b)=>priceOf(b)-priceOf(a));
  cards.forEach(c=>products.appendChild(c));
 };
 sort?.addEventListener('change',sortCards);
 if(products)new MutationObserver(sortCards).observe(products,{childList:true});
});
