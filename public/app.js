const tg = window.Telegram && window.Telegram.WebApp;
const $ = s => document.querySelector(s);
const eur = c => (c / 100).toFixed(2).replace('.', ',') + ' €';
const cart = new Map();
let products = [];

if (tg) { tg.ready(); tg.expand(); }

function total() {
  return products.reduce((s, p) => s + p.price * (cart.get(p.id) || 0), 0);
}

function refresh() {
  const t = total();
  $('#total').textContent = t ? `Total : ${eur(t)}` : '';
  products.forEach(p => { $('#q-' + p.id).textContent = cart.get(p.id) || 0; });

  const recap = $('#recap-list');
  recap.textContent = '';
  products.forEach(p => {
    const q = cart.get(p.id) || 0;
    if (!q) return;
    const li = document.createElement('li');
    li.textContent = `${q} × ${p.name} — ${eur(p.price * q)}`;
    recap.append(li);
  });
  $('#recap').hidden = !cart.size;

  if (!tg) return;
  if (t) { tg.MainButton.setText(`Commander · ${eur(t)}`); tg.MainButton.show(); }
  else tg.MainButton.hide();
}

function change(id, d) {
  const n = Math.max(0, Math.min(20, (cart.get(id) || 0) + d));
  n ? cart.set(id, n) : cart.delete(id);
  refresh();
}

function render() {
  const ul = $('#list');
  products.forEach(p => {
    const li = document.createElement('li');
    li.dataset.cat = p.category || 'Autres'; // la catégorie du produit
    const info = document.createElement('div'); info.className = 'info';
    for (const [cls, txt] of [['name', p.name], ['desc', p.desc], ['price', eur(p.price)]]) {
      const d = document.createElement('div'); d.className = cls; d.textContent = txt; info.append(d); // textContent : pas d'injection HTML
    }
    const qty = document.createElement('div'); qty.className = 'qty';
    const minus = document.createElement('button'); minus.textContent = '−'; minus.setAttribute('aria-label', `Retirer ${p.name}`);
    const n = document.createElement('span'); n.id = 'q-' + p.id; n.textContent = '0';
    const plus = document.createElement('button'); plus.textContent = '+'; plus.setAttribute('aria-label', `Ajouter ${p.name}`);
    minus.onclick = () => change(p.id, -1);
    plus.onclick = () => change(p.id, 1);
    qty.append(minus, n, plus);
    li.append(info, qty);
    ul.append(li);
  });
}

// ÉCRAN 1 : les cartes de catégories
function buildCategories() {
  const nav = $('#categories');
  const cats = [...new Set(products.map(p => p.category || 'Autres'))];
  cats.forEach(c => {
    const b = document.createElement('button');
    b.className = 'cat-card';
    b.textContent = c;
    b.onclick = () => openCategory(c);
    nav.append(b);
  });
  $('#back').onclick = showHome;
  if (tg && tg.BackButton) tg.BackButton.onClick(showHome); // bouton retour de Telegram
  showHome();
}

function showHome() {
  $('#categories').hidden = false;
  $('#list').hidden = true;
  $('#back').hidden = true;
  $('#cat-title').textContent = '';
  if (tg && tg.BackButton) tg.BackButton.hide();
}

// ÉCRAN 2 : les articles d'une catégorie (les autres sont cachés, le panier reste intact)
function openCategory(cat) {
  document.querySelectorAll('#list li').forEach(li => {
    li.hidden = li.dataset.cat !== cat;
  });
  $('#categories').hidden = true;
  $('#list').hidden = false;
  $('#back').hidden = false;
  $('#cat-title').textContent = cat;
  if (tg && tg.BackButton) tg.BackButton.show();
  window.scrollTo(0, 0);
}

async function submit() {
  if (!cart.size) return;
  tg.MainButton.showProgress();
  try {
    const r = await fetch('/api/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        initData: tg.initData, // signé par Telegram, vérifié côté serveur
        items: [...cart].map(([id, qty]) => ({ id, qty })),
        note: $('#note').value,
      }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Erreur');
    tg.showAlert(`Commande #${data.orderId} envoyée. Merci !`, () => tg.close());
  } catch (e) {
    tg.showAlert(`La commande n'a pas pu être envoyée : ${e.message}`);
  } finally {
    tg.MainButton.hideProgress();
  }
}

(async () => {
  if (!tg || !tg.initData) {
    $('#msg').textContent = 'Ouvrez cette boutique depuis Telegram pour commander.';
    return;
  }
  try {
    products = await (await fetch('/api/products')).json();
    render(); buildCategories(); refresh();
    tg.MainButton.onClick(submit);
  } catch { $('#msg').textContent = 'Impossible de charger les produits.'; }
})();
