// واجهة المتجر: البحث، الانتقال للأقسام، وترتيب البطاقات دون مراقبة تسبب تعليق الصفحة.
document.addEventListener('DOMContentLoaded', () => {
  const searchToolbar = document.getElementById('searchToolbar');
  const searchBox = document.getElementById('searchBox');
  const searchToggle = document.getElementById('searchToggle');
  const menuBtn = document.getElementById('menuBtn');

  searchToggle?.addEventListener('click', () => {
    searchToolbar?.classList.toggle('hidden');
    searchBox?.focus();
  });

  menuBtn?.addEventListener('click', () => {
    document.querySelector('.category-section')?.scrollIntoView({behavior: 'smooth'});
  });

  const products = document.getElementById('products');
  const sort = document.getElementById('sortProducts');

  function sortCards() {
    if (!products || !sort) return;

    const cards = Array.from(products.querySelectorAll('.card'));
    const priceOf = card => {
      const text = card.querySelector('.price')?.textContent || '';
      return Number(text.replace(/[^0-9]/g, '')) || 0;
    };

    if (sort.value === 'price-low') {
      cards.sort((a, b) => priceOf(a) - priceOf(b));
    } else if (sort.value === 'price-high') {
      cards.sort((a, b) => priceOf(b) - priceOf(a));
    } else {
      return; // الترتيب الافتراضي من Firebase يبقى كما هو.
    }

    // إعادة ترتيب مرة واحدة عند تغيير الاختيار فقط.
    const fragment = document.createDocumentFragment();
    cards.forEach(card => fragment.appendChild(card));
    products.appendChild(fragment);
  }

  sort?.addEventListener('change', sortCards);
});
