import { backHref, backLabel as hubLabel } from '../services/nav.js';
import { settings } from '../config.js';
import { weekRecipeIds, shoppingCount } from '../services/meal-plan.js';
import { foodArt, foodFor } from '../art.js';

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SOFT = {
  breakfast: ['#F6E3C8', '#EBCB9A'], lunch: ['#D6E6E1', '#B5D1C8'],
  dinner: ['#F6D9C8', '#E9BFA6'], dessert: ['#F6DCE6', '#E9B9CB'],
};
export function mealArt(meal, hint = '', style = '') {
  const h = String(hint).toLowerCase().replace(/pancakes?/g, 'breakfast')
    .replace(/\b(crab|fish|salmon|rice|potato|corn) ?cakes?\b/g, '').replace(/\bbaked?\b/g, '');
  const k = foodFor(meal, h);
  const svg = foodArt[k](SOFT[k][0], SOFT[k][1]);
  return style ? svg.replace('style="display:block;', `style="display:block;${style}`) : svg;
}
export const recipeArt = (r, style) => mealArt(r.mine ? r.type : r.cuisine, `${r.cuisine || ''} ${r.type || ''} ${r.title || ''}`, style);
export const cropFood = (svg) => svg.replace('viewBox="0 0 386 210"', 'viewBox="56 16 274 204"');
export const FILL = 'position:absolute;left:0;right:0;top:0;bottom:0;margin:auto;width:100%;height:100%;';

export function kitchenStyles() {
  const a = settings.accent;
  return `
  <style>
    .k-wrap{height:100%;padding:32px 40px 40px;display:flex;flex-direction:column;gap:22px}
    .k-top{display:flex;align-items:center;gap:16px;min-height:56px}
    .k-title{font-size:34px;font-weight:500;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .k-tabs{display:flex;gap:6px;background:#FFFFFF;border-radius:999px;padding:6px;flex:none}
    .k-tab{min-height:48px;padding:0 20px;border-radius:999px;font-size:17px;font-weight:600;display:inline-flex;align-items:center;gap:8px;color:#1D2430}
    .k-tab.on{background:#1D2430;color:#FFFFFF}
    .k-count{min-width:26px;height:26px;padding:0 8px;border-radius:999px;background:${a};color:#FFFFFF;font-size:14px;display:inline-flex;align-items:center;justify-content:center}
    .k-btn{min-height:52px;padding:0 24px;border-radius:999px;border:none;font-size:18px;font-weight:600;font-family:Inter,sans-serif;
      cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;background:#FFFFFF;color:#1D2430;flex:none;transition:transform .1s ease}
    .k-btn:active{transform:scale(.96)}
    .k-btn.solid{background:${a};color:#FFFFFF}
    .k-btn.dark{background:#1D2430;color:#FFFFFF}
    .k-btn.line{background:transparent;border:2px solid #D9DDE2}
    .k-btn.sm{min-height:44px;padding:0 16px;font-size:16px}
    .k-scroll{flex-grow:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}
    .k-tag{display:inline-flex;align-items:center;border-radius:999px;padding:4px 12px;font-size:14px;font-weight:600;background:#F1F2F4;color:#1D2430;white-space:nowrap}
    a.k-tag{position:relative}
    a.k-tag::after{content:"";position:absolute;top:-9px;bottom:-9px;left:-4px;right:-4px}
    .k-badge{display:inline-flex;align-items:center;border-radius:999px;padding:4px 12px;font-size:14px;font-weight:600;background:${a};color:#FFFFFF;white-space:nowrap}
    .k-input{min-height:56px;border-radius:999px;border:2px solid #D9DDE2;background:#FFFFFF;padding:0 24px;font-size:19px;
      font-family:Inter,sans-serif;color:#1D2430;outline:none;min-width:0}
    .k-input:focus{border-color:#1D2430}
    .k-art{position:relative;flex:1 1 0;min-height:0}
    .k-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;color:#4A5363;font-size:20px;padding:40px}
  </style>`;
}

export function kitchenTop({ title, back = backHref(), backLabel = hubLabel(), active = '', extra = '' }) {
  const tab = (id, href, label) => `<a href="${href}" class="k-tab${active === id ? ' on' : ''}">${label}<span data-kcount="${id}" style="display:none" class="k-count"></span></a>`;
  return `
    <div class="k-top">
      ${back === 'history'
        ? `<button data-back class="k-btn">${esc(backLabel)}</button>`
        : `<a href="${back}" class="k-btn">${esc(backLabel)}</a>`}
      <div class="k-title display">${esc(title)}</div>
      ${extra}
      <nav class="k-tabs">
        ${tab('recipes', '#/recipes', 'Recipes')}
        ${tab('plan', '#/plan', 'Week plan')}
        ${tab('shopping', '#/shopping', 'Shopping list')}
      </nav>
    </div>`;
}

export function wireBack(el, fallback) {
  el.addEventListener('click', (e) => {
    if (!e.target.closest('[data-back]')) return;
    if (history.length > 1) history.back(); else location.hash = fallback;
  });
}

export async function fillCounts(el) {
  const set = (id, n) => {
    const b = el.querySelector(`[data-kcount="${id}"]`);
    if (!b) return;
    b.textContent = n;
    b.style.display = n ? '' : 'none';
  };
  set('plan', weekRecipeIds().length);
  try { const n = await shoppingCount(); if (el.isConnected) set('shopping', n); } catch (e) { }
}

const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
const rr = (seed, i) => { const x = Math.sin((seed % 9973) * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
const P = (n) => Math.round(n * 10) / 10;
const circ = (x, y, r, f, more = '') => `<circle cx="${P(x)}" cy="${P(y)}" r="${r}" fill="${f}"${more}/>`;
const ell = (x, y, rx, ry, f, rot = 0) => `<ellipse cx="${P(x)}" cy="${P(y)}" rx="${rx}" ry="${ry}" fill="${f}"${rot ? ` transform="rotate(${Math.round(rot)} ${P(x)} ${P(y)})"` : ''}/>`;
const sq = (x, y, s, f, rot = 0) => `<rect x="${P(x - s / 2)}" y="${P(y - s / 2)}" width="${s}" height="${s}" rx="${P(s * 0.22)}" fill="${f}"${rot ? ` transform="rotate(${Math.round(rot)} ${P(x)} ${P(y)})"` : ''}/>`;
const scatter = (seed, n, R, fn, ox = 0, oy = 0) => {
  let out = '';
  for (let i = 0; i < n; i++) {
    const a = rr(seed, i) * 6.283;
    const d = Math.sqrt(rr(seed, i + 40)) * R;
    out += fn(ox + Math.cos(a) * d, oy + Math.sin(a) * d, i);
  }
  return out;
};
const GREEN = ['#4F8A36', '#6FAE45', '#3E7A2E'];
const lime = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-12 0A12 12 0 0 0 12 0Z" fill="#5E9A2A"/><path d="M-9 0A9 9 0 0 0 9 0Z" fill="#D7EFA0"/></g>`;
const lemon = (x, y) => circ(x, y, 14, '#F2D24B') + circ(x, y, 10.5, '#FBEFA0');
const sides = (seed, d) => circ(-34, 36, 13, GREEN[0]) + circ(-19, 46, 11, GREEN[1]) + circ(-45, 49, 9, GREEN[2])
  + circ(31, 38, 21, '#F6EBCF') + (d ? sq(29, 34, 9, '#FFE38A', 20) + circ(-36, 33, 4, '#7DBB55') : '');

export function plateKind(r) {
  const c = String((r && (r.cuisine || r.c)) || '');
  const ty = String((r && (r.type || r.ty)) || '');
  const s = ` ${c} ${ty} ${(r && (r.title || r.t)) || ''} `.toLowerCase();
  const has = (re) => re.test(s);
  if (c === 'desserts' || ty === 'dessert') {
    return has(/pie\b|tart\b|cobbler|crisp\b|galette/) ? 'pie'
      : has(/cookie|brownie|\bbars?\b|blondie|fudge|\bbark\b|truffle|snickerdoodle|macaroon|biscotti|shortbread/) ? 'cookies' : 'cake';
  }
  if (has(/soup|stew|chowder|bisque/)) return 'soup';
  if (c !== 'breakfast' && has(/sandwich|panini|grilled cheese|\bsubs?\b|hoagie|banh mi|po.?boy|cheesesteak/)) return 'sandwich';
  if (has(/salad|slaw|tabbouleh|fattoush/)) return 'salad';
  if (has(/taco|tostada|quesadilla|fajita|burrito|enchilada|taquito|gyro|\bwraps?\b|shawarma/)) return 'taco';
  if (c === 'breakfast' || ty === 'breakfast') {
    return has(/pancake|waffle|french toast|crepe/) ? 'pancakes'
      : has(/sandwich|bagel|biscuit|croissant/) ? 'sandwich'
        : has(/oat|granola|parfait|smoothie|yogurt|chia|muffin|scone|bread\b/) ? 'oats' : 'eggs';
  }
  if (has(/pizza|calzone|flatbread/)) return 'pizza';
  if (has(/dumpling|potsticker|gyoza|wonton|mandu|egg roll|spring roll|samosa|empanada|pierogi/)) return 'dumplings';
  if (has(/burger|slider|sloppy joe/)) return 'burger';
  if (has(/noodle|ramen|udon|soba|pad thai|lo mein|chow mein|\bpho\b|japchae|yakisoba|pad see/)) return 'noodles';
  if (has(/pasta|spaghetti|penne|lasagna|macaroni|mac and|mac &|fettuccine|linguine|ziti|rigatoni|gnocchi|ravioli|tortellini|carbonara|alfredo|bolognese|orzo|stroganoff|\bscampi/)) return 'pasta';
  if (has(/curry|curries|masala|korma|vindaloo|butter chicken|paneer/)) return 'curry';
  if (has(/soup|stew|chowder|bisque|gumbo|\bdal\b|broth|jjigae|pozole|hummus|\bdips?\b|tzatziki|guacamole|queso|etouffee/)
    || (has(/\bchili\b/) && !has(/chili[- ](lime|garlic|sauce|oil|crisp|glazed|rubbed)|sweet chili/))) return 'soup';
  if (has(/sandwich|panini|\bmelt\b|\bblt\b|\bsubs?\b|hoagie|grilled cheese|\bclub\b|po.?boy|banh mi|toast\b|hot dog|cheesesteak/)) return 'sandwich';
  if (has(/rice|stir-fry|stir fry|bibimbap|risotto|paella|biryani|jambalaya|pilaf|bowl|teriyaki|donburi|katsu|\bpoke\b/)) return 'rice';
  if (has(/shrimp|prawn/)) return 'shrimp';
  if (has(/salmon|fish|\bcod\b|tilapia|tuna|halibut|trout|mahi|seafood|scallop|crab|lobster/)) return 'fish';
  if (has(/chicken|turkey|wing|drumstick/)) return 'chicken';
  const tags = (r && (r.tags || r.g)) || [];
  if (ty === 'sides' || ty === 'veg' || tags.indexOf('vegetarian') >= 0 || tags.indexOf('vegan') >= 0) return 'veg';
  return 'steak';
}

const PLATES = {
  taco(seed, d, s) {
    const meat = /chicken|turkey/.test(s) ? '#C98A4B' : /fish|shrimp|cod/.test(s) ? '#E9B48A' : /bean|veg|potato/.test(s) ? '#5B3A2A' : '#7A3B1E';
    const one = (rot) => `<g transform="rotate(${rot}) translate(0 -38)">${ell(0, 0, 36, 25, '#EBC983')}<path d="M-24-2Q-18-10-6-6Q3-11 12-5Q23-8 25 1Q18 8 6 6Q-6 9-15 6Q-25 6-24-2Z" fill="${meat}"/>${ell(-8, -3, 4, 2.5, '#4E9A3A')}${ell(10, 3, 4, 2.5, '#4E9A3A')}${d ? sq(-14, 2, 4, '#FFF') + sq(3, -4, 4, '#FFF') + ell(17, -1, 3, 2, '#D9432B') : ''}</g>`;
    return one(-30) + one(90) + one(210) + circ(0, 0, 14, '#FFFFFF') + circ(0, 0, 11, '#C4391F') + (d ? lime(60, 58, 30) + lime(-62, -52, -150) : '');
  },
  pasta(seed, d, s) {
    const white = /alfredo|carbonara|mac|cheese|cream|cacio|scampi|garlic|lemon|stroganoff/.test(s);
    const sauce = /pesto/.test(s) ? '#5E8A2E' : white ? '#F6E7BD' : '#B5351F';
    return circ(0, 0, 58, '#EBC56F')
      + '<g fill="none" stroke="#D2A247" stroke-width="5" stroke-linecap="round"><path d="M-44-8Q-20-44 22-36Q52-24 44 10"/><path d="M-36 20Q-10 52 28 36"/><path d="M-46 8Q-40 34-18 44"/></g>'
      + `<path d="M-26-6Q-22-28 2-26Q26-26 28-4Q30 18 8 24Q-18 28-26-6Z" fill="${sauce}"/>`
      + (white ? scatter(seed, 5, 18, (x, y) => circ(x, y, 2, '#4A3A2A')) : '')
      + ell(-4, -6, 8, 4, '#3E8A3A', -30) + ell(8, 4, 7, 3.5, '#4E9A3A', 40)
      + (d ? scatter(seed + 3, 9, 40, (x, y) => circ(x, y, 1.8, '#FFFDF2')) : '');
  },
  noodles(seed, d, s) {
    const dry = /pad thai|lo mein|chow mein|japchae|yakisoba|pad see|stir|sesame|peanut|cold/.test(s);
    return circ(0, 0, 78, dry ? '#E2B25C' : '#B9722F')
      + `<g fill="none" stroke="${dry ? '#F0CD7E' : '#F5E3A6'}" stroke-width="5" stroke-linecap="round"><path d="M-52-10Q-24-52 20-44Q56-30 50 8"/><path d="M-44 22Q-12 58 34 40"/><path d="M-30-8Q-6-30 20-14Q34 6 10 22Q-18 26-30 4"/></g>`
      + ell(26, -24, 15, 19, '#FFFDF6', 20) + circ(27, -24, 8, '#F2A93B')
      + ell(-30, 22, 17, 10, dry ? '#C98A4B' : '#C9785A', -25)
      + scatter(seed, 6, 50, (x, y, i) => ell(x, y, 5, 2.5, GREEN[i % 3], rr(seed, i) * 180))
      + (d ? scatter(seed + 5, 4, 46, (x, y) => circ(x, y, 3, '#D9432B')) + '<rect x="-52" y="-34" width="22" height="26" rx="3" fill="#24332A" transform="rotate(-18 -41 -21)"/>' : '');
  },
  soup(seed, d, s) {
    const col = /hummus/.test(s) ? '#E3CC9A' : /tzatziki/.test(s) ? '#F2F0E2' : /guacamole|pea\b|broccoli|spinach|verde/.test(s) ? '#8FAE4E'
      : /queso|cheese|corn|potato|chowder|cream|cauliflower/.test(s) ? '#EFDDA8' : /tomato|chili|minestrone|tortilla|pozole|salsa|jjigae|kimchi|taco/.test(s) ? '#B8432A'
        : /dal\b|lentil|squash|pumpkin|carrot|sweet potato/.test(s) ? '#D9952B' : /beef|gumbo|french onion|mushroom|bean/.test(s) ? '#7A4A26' : '#D2A04A';
    const thick = /hummus|dip|guacamole|queso|tzatziki/.test(s);
    return circ(0, 0, 78, col)
      + `<path d="M-38 8Q-22-34 16-30Q50-20 38 14" fill="none" stroke="rgba(255,255,255,${thick ? '.38' : '.5'})" stroke-width="${thick ? 9 : 6}" stroke-linecap="round"/>`
      + (thick ? circ(4, 6, 12, 'rgba(160,110,20,.45)') + (d ? '<path d="M52 40L84 52L60 76Z" fill="#E9C685"/><path d="M-80 30L-54 50L-78 66Z" fill="#E9C685"/>' : '')
        : scatter(seed, 5, 50, (x, y, i) => sq(x, y, 9, ['#E8C27A', '#D9772B', '#F4EBD0'][i % 3], rr(seed, i) * 90)))
      + scatter(seed + 2, d ? 8 : 5, 54, (x, y, i) => circ(x, y, 2.6, GREEN[i % 3]));
  },
  salad(seed, d) {
    return circ(0, 0, 78, '#5C9440')
      + scatter(seed, 7, 46, (x, y, i) => ell(x, y, 24, 14, ['#7DB24F', '#4F8A36', '#95C465'][i % 3], rr(seed, i + 9) * 180))
      + scatter(seed + 1, 4, 50, (x, y) => circ(x, y, 8, '#D9432B') + (d ? circ(x - 2, y - 2, 3, '#F08A6E') : ''))
      + scatter(seed + 2, 3, 48, (x, y) => circ(x, y, 8, '#D6EBB0', ' stroke="#5E9A2A" stroke-width="2"'))
      + scatter(seed + 3, 4, 44, (x, y, i) => sq(x, y, 8, '#FFFDF6', rr(seed, i) * 90))
      + (d ? scatter(seed + 4, 3, 40, (x, y) => circ(x, y, 9, 'none', ' stroke="#9A62A8" stroke-width="2.5"')) : '');
  },
  rice(seed, d, s) {
    const sauce = /green curry|basil|pesto/.test(s) ? '#8FA94B' : /curry|masala|korma|butter chicken|paneer|vindaloo|biryani|paella|jambalaya/.test(s) ? '#D17F2A'
      : /teriyaki|bulgogi|beef|pork|katsu/.test(s) ? '#6B3418' : '#8A4B25';
    const bits = [[26, -24], [40, 2], [26, 26], [16, -4], [42, -16], [32, 40], [14, 14]];
    return circ(-14, 0, 52, '#FBF5E8')
      + scatter(seed, d ? 12 : 6, 40, (x, y, i) => ell(x, y, 3, 1.4, '#E1D6C0', rr(seed, i) * 180), -22, 0)
      + `<path d="M4-52Q54-46 58 0Q56 48 6 54Q-10 28 4 0Q-12-28 4-52Z" fill="${sauce}"/>`
      + bits.slice(0, d ? 7 : 5).map(([x, y], i) => ell(x, y, 7, 4.5, ['#4E9A3A', '#D9432B', '#F2A43A', '#6FAE45'][i % 4], rr(seed, i + 3) * 180)).join('')
      + (/bibimbap|donburi|egg|katsu|fried rice/.test(s) ? ell(-6, -2, 17, 15, '#FFFDF6') + circ(-6, -2, 7.5, '#F2A93B') : '')
      + (d ? scatter(seed + 6, 6, 20, (x, y) => circ(x, y, 1.4, '#FFF6D8'), 30, 4) : '');
  },
  curry(seed, d, s) { return PLATES.rice(seed, d, /curry|masala|korma|paneer|vindaloo|butter/.test(s) ? s : `${s} curry`); },
  pizza(seed, d, s) {
    const white = /white|alfredo|bianca|garlic/.test(s);
    return circ(0, 0, 66, '#D39A4E') + circ(0, 0, 57, white ? '#F4E6C0' : '#C4432B') + circ(0, 0, 53, '#F3D27F')
      + (/margherita|veg|caprese/.test(s) ? scatter(seed, 5, 40, (x, y) => circ(x, y, 9, '#D9432B'))
        : scatter(seed, 6, 40, (x, y) => circ(x, y, 8.5, '#A8321F')))
      + scatter(seed + 2, 4, 42, (x, y, i) => ell(x, y, 8, 4, '#3E8A3A', rr(seed, i) * 180))
      + '<path d="M0-66V66M-57-33L57 33M-57 33L57-33" stroke="rgba(110,55,15,.28)" stroke-width="1.6" fill="none"/>';
  },
  burger(seed, d) {
    const fries = [[30, 26, 20], [42, 34, -30], [34, 44, 60], [50, 22, 80], [26, 38, -60], [46, 46, 10]];
    return fries.slice(0, d ? 6 : 4).map(([x, y, a]) => `<rect x="${x - 16}" y="${y - 3.5}" width="32" height="7" rx="3" fill="#F2C24B" transform="rotate(${a} ${x} ${y})"/>`).join('')
      + circ(-14, -8, 39, '#6FAE45') + circ(-14, -8, 34, '#D08A35') + ell(-23, -19, 17, 10, 'rgba(255,255,255,.22)', -30)
      + scatter(seed, 6, 22, (x, y, i) => ell(x, y, 3, 1.6, '#FFF3CF', rr(seed, i) * 180), -14, -8)
      + circ(46, -32, 12, '#FFFFFF') + circ(46, -32, 9, '#C4391F');
  },
  sandwich(seed, d, s) {
    const fill = /egg|cheese|grilled cheese|melt/.test(s) ? '#F2C24B' : /tuna|chicken|turkey/.test(s) ? '#E9D9B8' : '#D9432B';
    return '<path d="M-52-32L12-32L-52 32Z" fill="#E9C685" stroke="#B67F3C" stroke-width="4" stroke-linejoin="round"/>'
      + `<path d="M-46 36L18-28" stroke="#6FAE45" stroke-width="7" stroke-linecap="round"/><path d="M-40 40L22-22" stroke="${fill}" stroke-width="5" stroke-linecap="round"/>`
      + '<path d="M-34 46L52-40L52 46Z" fill="#E9C685" stroke="#B67F3C" stroke-width="4" stroke-linejoin="round"/>'
      + (d ? circ(-30, -14, 3, '#D9B36E') + circ(30, 30, 3, '#D9B36E') + circ(40, 12, 2.5, '#D9B36E') + ell(40, -46, 13, 6, '#7DA13C', 30) : '');
  },
  eggs(seed, d) {
    return '<path d="M-52-30Q-40-52-18-44Q6-46 6-22Q8 0-16 2Q-44 6-52-30Z" fill="#FFFDF6"/>' + circ(-22, -22, 11, '#F2A93B')
      + '<path d="M-34 6Q-12-6 6 8Q18 30-4 40Q-32 44-34 6Z" fill="#FFFDF6"/>' + circ(-14, 22, 10, '#F2A93B')
      + '<path d="M14 26q8-9 16 0t16 0t14 0" stroke="#A8432B" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M14 26q8-9 16 0t16 0t14 0" stroke="#E7A07A" stroke-width="3" fill="none" stroke-linecap="round"/>'
      + '<path d="M10 46q8-9 16 0t16 0t12 0" stroke="#98391F" stroke-width="10" fill="none" stroke-linecap="round"/>'
      + '<rect x="16" y="-54" width="42" height="42" rx="9" fill="#E2B15F" stroke="#B67F3C" stroke-width="4" transform="rotate(14 37 -33)"/>'
      + (d ? sq(38, -34, 11, '#FFE38A', 30) + scatter(seed, 6, 12, (x, y) => circ(x, y, 1.5, '#4E9A3A'), -22, 0) : '');
  },
  pancakes(seed, d, s) {
    const waffle = /waffle/.test(s);
    return circ(5, 6, 47, '#C98A3D') + circ(0, 0, 47, '#E3A652') + circ(-3, -4, 44, '#EDBA6A')
      + (waffle ? '<path d="M-34-4H28M-3-36V28M-25-26L20 18M20-26L-25 18" stroke="#C98A3D" stroke-width="3" fill="none" opacity=".7"/>' : '')
      + '<path d="M-30-10Q-22-34 2-30Q30-30 28-6Q40 14 20 14Q14 30 2 16Q-22 24-30-10Z" fill="#7A3B12" opacity=".82"/>'
      + sq(-3, -8, 15, '#FFE38A', 12)
      + scatter(seed, d ? 7 : 4, 16, (x, y, i) => circ(x, y, 6, i % 2 ? '#3F4F9A' : '#C4324A'), 46, 40);
  },
  oats(seed, d) {
    return circ(0, 0, 78, '#E9D9B8')
      + scatter(seed, 5, 30, (x, y) => circ(x, y, 11, '#F7E08A') + circ(x, y, 3, '#E2C45A'), -18, -14)
      + scatter(seed + 1, d ? 9 : 6, 26, (x, y, i) => circ(x, y, 6.5, i % 3 ? '#3F4F9A' : '#C4324A'), 26, 24)
      + '<path d="M-44 30Q-10 10 20-30Q34-44 48-38" fill="none" stroke="#C98A2B" stroke-width="4" stroke-linecap="round" opacity=".7"/>'
      + (d ? scatter(seed + 2, 10, 60, (x, y, i) => ell(x, y, 3, 1.6, '#B98F54', rr(seed, i) * 180)) : '');
  },
  cake(seed, d, s) {
    const top = /chocolate|mocha|devil|brownie|oreo|coffee|tiramisu/.test(s) ? '#6B3A22' : /lemon|banana|pineapple/.test(s) ? '#F5DA6B'
      : /carrot|spice|pumpkin|caramel|pecan/.test(s) ? '#E0A552' : /cheesecake|vanilla|coconut|angel|pudding|cream/.test(s) ? '#FBF1D6' : '#F2A6BC';
    return '<path d="M-52 40L36-50Q62-12 48 40Z" fill="#F7E7C6"/>'
      + `<path d="M-40 34L34-40Q52-10 42 34Z" fill="${top}"/>`
      + '<path d="M36-50Q62-12 48 40" stroke="#E2CFA4" stroke-width="5" fill="none" stroke-linecap="round"/>'
      + circ(24, 10, 9, '#C4324A') + '<path d="M24 2q4-10 12-9" stroke="#4E9A3A" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
      + (d ? scatter(seed, 8, 16, (x, y, i) => circ(x, y, 1.8, ['#F7E7C6', '#E2CFA4'][i % 2]), -44, -30) + circ(6, -8, 4, '#FFFDF6') + circ(-8, 14, 4, '#FFFDF6') : '');
  },
  cookies(seed, d, s) {
    const dark = /chocolate cookie|brownie|double chocolate|fudge|truffle|oreo/.test(s);
    const squares = /brownie|\bbars?\b|blondie|fudge|shortbread/.test(s);
    const dough = dark ? '#6B3A22' : /sugar|shortbread|snickerdoodle|lemon|blondie/.test(s) ? '#EBCB8B' : '#C98F4E';
    return [[-26, -20], [28, -12], [-4, 30]].map(([x, y], n) => (squares ? `<rect x="${x - 23}" y="${y - 23}" width="46" height="46" rx="6" fill="${dough}" transform="rotate(${n * 17 - 10} ${x} ${y})"/>` : circ(x, y, 25, dough))
      + scatter(seed + n, d ? 6 : 4, 17, (cx, cy) => circ(cx, cy, 3, dark ? '#F4E3C4' : '#4A2814'), x, y)).join('');
  },
  pie(seed, d, s) {
    const fill = /cherry|berry|raspberr|strawberr/.test(s) ? '#A8324A' : /pumpkin|sweet potato/.test(s) ? '#D97F2B' : /pecan|caramel|peanut/.test(s) ? '#8A5226'
      : /lemon|lime|banana|coconut|custard|cream/.test(s) ? '#F1E08A' : /chocolate|mud/.test(s) ? '#5A3220' : '#E0A04A';
    const lattice = /apple|cherry|berry|peach|cobbler/.test(s);
    return circ(0, 0, 64, '#D9A557') + circ(0, 0, 52, fill)
      + (lattice ? '<path d="M-30-42V42M0-52V52M30-42V42M-42-30H42M-52 0H52M-42 30H42" stroke="#E8C27A" stroke-width="8" fill="none"/>'
        : circ(0, 0, 20, '#FFFDF6') + circ(-8, -6, 9, '#FFFFFF') + circ(8, 5, 8, '#FFFFFF'))
      + '<circle r="58" fill="none" stroke="#C58F45" stroke-width="5" stroke-dasharray="7 5"/>';
  },
  dumplings(seed, d, s) {
    const fried = /samosa|empanada|egg roll|spring roll|fried|potsticker|gyoza/.test(s);
    let out = '';
    for (let k = 0; k < 6; k++) out += `<g transform="rotate(${k * 60 + 10}) translate(0 -46)"><path d="M-22 7Q0-22 22 7Q0 14-22 7Z" fill="${fried ? '#E8B766' : '#F6E9C8'}" stroke="${fried ? '#C58F45' : '#D9C08F'}" stroke-width="2"/>${d ? '<path d="M-10-3l2 6M0-7v7M10-3l-2 6" stroke="#C9A96A" stroke-width="1.6" fill="none"/>' : ''}</g>`;
    return out + circ(0, 0, 17, '#FFFFFF') + circ(0, 0, 13, '#3A2414') + (d ? scatter(seed, 5, 9, (x, y) => circ(x, y, 1.6, '#6FAE45')) : '');
  },
  fish(seed, d, s) {
    const white = /cod|tilapia|halibut|fish|mahi|trout|crab|scallop|lobster/.test(s) && !/salmon|tuna/.test(s);
    return `<g transform="rotate(-20)"><rect x="-46" y="-30" width="80" height="42" rx="19" fill="${white ? '#F1DDB4' : '#F08F6E'}"/>`
      + `<path d="M-26-26v34M-8-28v38M10-28v38" stroke="${white ? '#DDBF86' : '#F6B49A'}" stroke-width="3" fill="none"/></g>`
      + lemon(40, 30)
      + '<path d="M-56 22L-14 44M-52 34L-12 54M-44 44L-10 62" stroke="#5E9A3A" stroke-width="6" fill="none" stroke-linecap="round"/>'
      + (d ? scatter(seed, 7, 22, (x, y) => circ(x, y, 1.8, '#3E8A3A'), -8, -12) + '<path d="M40 16v28M26 30h28" stroke="#E2C23A" stroke-width="1.5" fill="none"/>' : '');
  },
  shrimp(seed, d) {
    const spots = [[-22, -22, 20], [20, -26, 110], [30, 14, 200], [-6, 28, 290], [-34, 10, 330], [0, -2, 60]];
    return circ(0, 0, 54, '#F6EBCF')
      + spots.slice(0, d ? 6 : 5).map(([x, y, a]) => `<path d="M-8 6A10 10 0 1 1 8 6" stroke="#F0876B" stroke-width="7.5" fill="none" stroke-linecap="round" transform="translate(${x} ${y}) rotate(${a})"/>`).join('')
      + scatter(seed, d ? 9 : 5, 46, (x, y, i) => circ(x, y, 2.2, GREEN[i % 3])) + lime(50, 44, 40);
  },
  chicken(seed, d) {
    return '<path d="M-40-28Q-34-58 0-56Q34-54 40-26Q44 4 10 12Q-30 16-40-28Z" fill="#D9963F"/>' + ell(-12, -36, 18, 9, 'rgba(255,255,255,.2)', -15)
      + (d ? '<path d="M-22-14l14-30M-4-8l14-34M14-6l12-28" stroke="#A8662A" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>' : '')
      + sides(seed, d);
  },
  steak(seed, d, s) {
    const pork = /pork|ham\b|sausage|bratwurst/.test(s);
    return `<path d="M-42-26Q-38-58 -2-56Q36-56 42-28Q46 2 12 12Q-32 18-42-26Z" fill="${pork ? '#B96A48' : '#7A3B1E'}"/>`
      + `<path d="M-24-12l16-32M-6-6l16-36M12-4l14-30" stroke="${pork ? '#8A4526' : '#4A2210'}" stroke-width="4" fill="none" stroke-linecap="round"/>`
      + sides(seed, d);
  },
  veg(seed, d) {
    const cols = ['#E08A2B', '#6FAE45', '#D9432B', '#F2C24B', '#8A4B8F', '#4F8A36'];
    return scatter(seed, d ? 16 : 11, 50, (x, y, i) => (i % 3 === 2 ? sq(x, y, 15, cols[i % 6], rr(seed, i) * 90) : circ(x, y, 9, cols[i % 6]) + circ(x, y, 4, 'rgba(255,255,255,.22)')))
      + scatter(seed + 4, 6, 50, (x, y) => circ(x, y, 2, '#3E7A2E'));
  },
};

// Plain meals say what's on the plate (r.parts), so each food is drawn as itself. Every food fits a circle of 50 around 0,0.
const shape = (d, f) => `<path d="${d}" fill="${f}"/>`;
const line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bar = (x, y, w, h, f, rot = 0, rx = h / 2) => `<rect x="${P(x - w / 2)}" y="${P(y - h / 2)}" width="${w}" height="${h}" rx="${P(rx)}" fill="${f}"${rot ? ` transform="rotate(${Math.round(rot)} ${P(x)} ${P(y)})"` : ''}/>`;
const at = (x, y, rot, s, svg) => `<g transform="translate(${P(x)} ${P(y)}) rotate(${Math.round(rot)}) scale(${s})">${svg}</g>`;
// An even heap: the middle pieces land on top
const pile = (n, R, fn, ox = 0, oy = 0) => {
  let out = '';
  for (let i = n - 1; i >= 0; i--) { const d = R * Math.sqrt((i + 0.4) / n); out += fn(ox + Math.cos(i * 2.4) * d, oy + Math.sin(i * 2.4) * d, i); }
  return out;
};
const crumbs = (n, R, c, ox = 0, oy = 0, squash = 0.6) => pile(n, R, (x, y) => circ(x, oy + (y - oy) * squash, 1.8, c), ox, oy);
const butter = (x, y, rot = 12) => ell(x, y + 1, 12, 8, 'rgba(255,214,90,.55)') + bar(x, y, 13, 11, '#FFE38A', rot, 2);
const cream = (x, y) => circ(x, y, 10, '#FFFFFF') + line(`M${x - 5} ${y + 1}q4-7 9-2`, '#DDE3E6', 2);
const shreds = (n, R, ox = 0, oy = 0) => pile(n, R, (x, y, i) => bar(x, y, 10, 2.8, i % 2 ? '#F5A83A' : '#FFC95C', i * 67), ox, oy);

const STEAK = 'M-47-2Q-46-31-14-34Q20-38 41-22Q53-8 41 13Q28 33 3 28Q-12 24-26 30Q-46 28-47-2Z';
const bone = bar(6, 0, 34, 13, '#C9B48E') + circ(-8, -6, 7.5, '#C9B48E') + circ(-8, 6, 7.5, '#C9B48E') + bar(6, 0, 34, 9, '#FFF9EA') + circ(-8, -6, 5.5, '#FFF9EA') + circ(-8, 6, 5.5, '#FFF9EA');
const chop = (rim, meat) => line('M-24 38Q-50 18-32-18', '#C9B48E', 14) + line('M-24 38Q-50 18-32-18', '#FFF9EA', 10)
  + shape('M-30 6Q-44-26-12-35Q24-42 42-16Q54 10 34 27Q14 40-4 22Q-14 12-30 6Z', rim) + shape('M-24 1Q-34-21-9-28Q21-34 35-12Q44 8 29 20Q14 30 1 16Q-10 5-24 1Z', meat);
const cutlet = (x, y, rot, s = 1) => at(x, y, rot, s, shape('M-38 2Q-42-16-24-20Q-12-27 4-22Q22-26 34-14Q42-2 34 12Q24 24 8 20Q-6 26-20 20Q-36 18-38 2Z', '#B9742A')
  + shape('M-33 1Q-36-12-21-16Q-10-22 4-17Q20-21 30-11Q36-2 29 9Q21 18 8 15Q-6 21-18 15Q-31 14-33 1Z', '#E2A244') + crumbs(16, 28, '#F7D48C') + crumbs(7, 24, '#B9742A', 3, 2));
const links = (n) => Array.from({ length: n }, (_, i) => at(0, (i - (n - 1) / 2) * 17, -8, 1, line('M-28 3Q0-7 28 3', '#7E3F20', 14) + line('M-22-1Q0-8 18-2', '#B9754A', 3))).join('');
const strips = (n) => Array.from({ length: n }, (_, i) => at(0, (i - (n - 1) / 2) * 17, -6, 1, line('M-39 0q10-9 20 0t20 0t20 0t18 0', '#A33B26', 13) + line('M-39 0q10-9 20 0t20 0t20 0t18 0', '#F0B690', 3.6))).join('');
const friedEgg = (x, y, rot = 0) => at(x, y, rot, 1, shape('M-24-2Q-24-20-6-20Q8-25 19-13Q28 0 18 12Q6 23-8 18Q-24 16-24-2Z', '#FFFFFF') + line('M-24-2Q-24-20-6-20Q8-25 19-13Q28 0 18 12Q6 23-8 18Q-24 16-24-2Z', '#E6DCC6', 1.6) + circ(-1, -2, 9.5, '#F5A623') + circ(-4, -5, 2.6, '#FFD98A'));
const twoEggs = friedEgg(-20, -20) + friedEgg(24, -16, 70);
const scramble = (n, R, x, y) => pile(n, R, (a, b, i) => ell(a, b, 11, 8, ['#F7CF4E', '#FBE084', '#F2BF38'][i % 3], i * 50), x, y);

const bowl = (soup, food) => circ(0, 0, 50, '#5F7F96') + circ(0, 0, 45, '#EAF0F2') + circ(0, 0, 41, soup) + food;
const cube = (f, s = 11) => (x, y, i) => sq(x, y, s, f, i * 37);
const bean = (x, y, i) => ell(x, y, 7, 4.6, '#7E2418', i * 50) + ell(x - 1, y - 1.4, 3, 1.2, '#B9574A', i * 50);
const coin = (r) => (x, y) => circ(x, y, r, '#D96F1E') + circ(x, y, r * 0.76, '#F2913A') + circ(x, y, r * 0.3, '#F8B66C');

const strands = (c1, c2) => circ(0, 0, 47, c1) + line('M-38-14Q-14-44 22-34M-42 4Q-32-30 4-32Q38-30 40 2M-36 20Q-4 48 30 28M-26 32Q10 46 38 14M-34-4Q-26-22-6-24M34-14Q38 12 20 30M-40 12Q-34 30-14 38M-22 10Q-18-14 6-13Q26-6 15 10Q2 22-10 12Q-10-2 4-1', c2, 4);
const ribbons = (c1, c2) => circ(0, 0, 47, c1) + line('M-36-16Q-10-44 24-30M-38 6Q-30-24 2-24Q32-22 36 6M-32 24Q0 46 32 22M-20 8Q-12-12 8-8Q24 0 14 16Q-2 26-20 8', c2, 8);
const curls = (n, R, tones) => pile(n, R, (x, y, i) => at(x, y, i * 73, 1, line('M-12 3q6-9 12-3t12-3', tones[2], 8) + line('M-12 3q6-9 12-3t12-3', tones[i % 2], 5.5)));
const elbows = (n, R, c = ['#EE9F2C', '#D98516', '#FFC852', '#FBB53C']) => circ(0, 0, R + 3, c[0]) + pile(n, R, (x, y, i) => at(x, y, i * 81, 1, line('M-6 3Q0-8 6 3', c[1], 8.5) + line('M-6 3Q0-8 6 3', c[2 + (i + 1) % 2], 5.5)));
const tubes = (n, R, c = ['#B5351F', '#C98F3A', '#F3CF7E', '#EFA45C', '#9A5F1E']) => circ(0, 0, R + 5, c[0]) + pile(n, R, (x, y, i) => at(x, y, i * 63, 1, bar(0, 0, 25, 11, c[1], 0, 3) + bar(0, 0, 23, 8.5, i % 3 ? c[2] : c[3], 0, 2.5) + ell(11, 0, 2.2, 3.4, c[4])));
const sauce = shape('M-29-3Q-30-26-6-27Q20-32 28-9Q34 13 13 24Q-10 31-24 17Q-31 9-29-3Z', '#B5351F');
const ball = (x, y, r = 10) => circ(x, y, r, '#6B3018') + circ(x - r * 0.25, y - r * 0.3, r * 0.45, '#96502C');
const chickenBit = (x, y, i) => bar(x, y, 17, 11, '#C98438', i * 55, 4) + bar(x, y - 1.5, 13, 7, '#F2D9A8', i * 55, 3);

const slice = (f, crust) => `<path d="M-19-10Q-26-24-10-24H10Q26-24 19-10V20Q19 24 15 24H-15Q-19 24-19 20Z" fill="${f}" stroke="${crust}" stroke-width="4" stroke-linejoin="round"/>`;
// Two halves, cut side up: bread, what's in it, bread
const half = (fill, bread, crust) => shape('M-32 13L32 13L32 20Q32 24 28 24H-28Q-32 24-32 20Z', crust) + bar(0, 17, 60, 6, bread, 0, 2) + fill + shape('M-32-6L0-34L32-6L32 0L-32 0Z', crust) + shape('M-26-6L0-29L26-6Z', bread);
const sandwich = (fill, bread = '#F3DDB0', crust = '#B67F3C') => at(-20, -13, -8, 0.82, half(fill, bread, crust)) + at(18, 18, 6, 0.86, half(fill, bread, crust));
const layer = (y, h, c) => bar(0, y, 66, h, c, 0, 2.5);
const leaf = (y) => line(`M-32 ${y}q5 6 10 0t11 0t11 0t11 0t11 0t10 0`, '#6FAE45', 5);
const drip = '<path d="M-33 1H33V8L26 15L18 8H-6L-14 17L-22 8H-33Z" fill="#F9A825"/>';
const stack = (top, fill, base) => fill + shape('M-40 21H40V26Q40 36 28 36H-28Q-40 36-40 26Z', base) + top;
const muffinTop = shape('M-40-9V-17Q-40-29-26-29H26Q40-29 40-17V-9Z', '#E3B46A') + bar(0, -26, 60, 7, '#F6E3BC') + bar(0, -11, 80, 4, '#F6E3BC');
const eggLayer = shape('M-43-6Q-20-12 0-8Q24-13 43-5Q46 5 34 4Q18 1 4 6Q-16 1-34 6Q-46 4-43-6Z', '#FFFFFF') + ell(4, -5, 13, 5, '#F5A623');
const cheddar = shape('M-41 4H41L26 13L10 6L-8 15L-24 6Z', '#F9A825');
const hoagie = (fill) => bar(0, 0, 98, 46, '#B9752E', 0, 22) + bar(0, 0, 90, 34, '#F6DDA8', 0, 17) + fill + line('M-38 21Q0 27 38 21', '#DDA050', 4);
const nachos = (bit) => pile(15, 40, (x, y, i) => at(x, y, i * 77, 1, '<path d="M0-15L14 10H-14Z" fill="#F2BE4E" stroke="#CF912C" stroke-width="2.5" stroke-linejoin="round"/>')) + shape('M-28-6Q-22-26-2-22Q18-30 26-8Q36 4 22 12Q18 28 8 16Q-4 18-10 28Q-18 24-18 12Q-32 8-28-6Z', '#FFAE2B') + pile(9, 20, bit) + cream(2, -2);
const redDog = bar(0, 0, 94, 14, '#B9432B');
const hotdog = (y, top = line('M-34 0l8-4l8 8l8-8l8 8l8-8l8 8l8-8l8 8l5-4', '#FFD23B', 3.4)) => at(0, y, 0, 1, bar(0, 0, 80, 32, '#C98A3D', 0, 16) + bar(0, 0, 74, 22, '#F3D49A', 0, 11) + redDog + top);
const tacoShell = (shell, edge) => `<path d="M-32 12Q-31-17 0-17Q31-17 32 12Q32 15 28 15H-28Q-32 15-32 12Z" fill="${shell}" stroke="${edge}" stroke-width="2.5"/>` + circ(-13, 0, 2.6, edge) + circ(9, -6, 2.2, edge) + circ(15, 6, 2.6, edge);
const taco = (x, y, rot, meat, shell, edge) => at(x, y, rot, 1, pile(9, 20, (a, b, i) => circ(a * 1.25, -14 + b * 0.35, 6, i % 3 ? meat : '#6FAE45')) + pile(6, 20, (a, b, i) => bar(a, -17 + b * 0.2, 9, 2.8, '#FFB52E', i * 67))
  + tacoShell(shell, edge));
const tacos = (meat, shell, edge) => taco(-14, -16, -6, meat, shell, edge) + taco(14, 24, 5, meat, shell, edge);
const wedge = (x, y, rot, ooze) => at(x, y, rot, 1, line('M-26 17Q0 27 26 17', ooze, 8) + '<path d="M0-30L30 14Q0 27-30 14Z" fill="#F0D6A0" stroke="#C99750" stroke-width="3" stroke-linejoin="round"/>' + ell(-6, 4, 6, 4, '#C98F48', 20) + ell(10, 8, 5, 3, '#C98F48', -20) + ell(1, -12, 4, 3, '#C98F48'));
const quesadilla = (ooze) => wedge(-19, -14, -14, ooze) + wedge(21, -10, 16, ooze) + wedge(0, 21, 180, ooze) + cream(0, 2);
// Cut in half, so the filling shows
const roll = (x, y, rot, fill) => at(x, y, rot, 1, bar(-6, 0, 76, 34, '#C99750', 0, 15) + bar(-6, 0, 72, 30, '#F2DDB0', 0, 14) + ell(-22, -5, 7, 4, '#D3A25C') + ell(0, 6, 6, 3.4, '#D3A25C') + line('M-34 6Q-10-2 12-11', '#DDBB7C', 2.5)
  + ell(29, 0, 11, 17, '#F2DDB0') + ell(29, 0, 8, 13.5, fill[0]) + circ(28, -6, 3.6, fill[1]) + circ(31, 1, 3.4, fill[2]) + circ(27, 7, 3.4, fill[1]));
const wraps = (...fill) => roll(-5, -18, -8, fill) + roll(5, 20, -8, fill);
const pizza = (r, n) => circ(0, 0, r, '#C98A3D') + circ(0, 0, r * 0.88, '#C4432B') + circ(0, 0, r * 0.82, '#F8DC8C') + pile(n, r * 0.66, (x, y) => circ(x, y, P(r * 0.15), '#B5301F') + circ(x - 1, y - 1, P(r * 0.07), '#D65A42'));
const flap = (x, y, r) => circ(x, y + 5, r, '#B9742A') + circ(x, y, r, '#E3A652') + circ(x, y, r - 3.5, '#C9853A');
const flaps = flap(4, 9, 38) + flap(-2, 2, 38) + flap(1, -5, 38);
const pancakes = flaps + butter(1, -7);
const ring = (x, y, r, top, edge) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${edge}" stroke-width="25"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${top}" stroke-width="14"/>`;
const leaves = (n, R) => circ(0, 0, R + 8, '#4F8A36') + pile(n, R, (x, y, i) => at(x, y, i * 70, 1, shape('M-15 0Q-14-9-6-8Q0-14 7-8Q16-8 15 1Q14 9 6 8Q-1 13-7 8Q-15 9-15 0Z', ['#7DB24F', '#A3CF6E', '#5F9E3E'][i % 3]) + line('M-9 0H9', '#CBE6A0', 1.8)));
const cucumber = (x, y) => circ(x, y, 9, '#3E7A2E') + circ(x, y, 7, '#DDF0BC') + circ(x, y, 3, '#BBDC90');
const spud = (top) => ell(0, 0, 47, 32, '#8A5A2E') + ell(0, -2, 43, 27, '#B07A42') + shape('M-34-2Q-18-22 0-19Q20-22 34-2Q18 18 0 15Q-20 18-34-2Z', '#FBEBB8') + top;
const berry = (x, y, i) => at(x, y, i * 40, 1, shape('M-8-5Q0-11 8-5Q8 5 0 10Q-8 5-8-5Z', '#D32F3A') + shape('M-6-6L0-3L6-6L0-10Z', '#4E9A3A') + circ(-2, 1, 1, '#FFD9A0') + circ(3, 0, 1, '#FFD9A0'));
const roundSlice = (x) => ell(x, 0, 19, 27, '#7A3F1E') + ell(x + 1.5, 0, 15.5, 23, '#E6AE98') + ell(x + 2, -2, 8, 13, '#F0C6B4');
const loafSlice = (x, y) => at(x, y, 0, 1, '<path d="M-24 18Q-27 6-22-6Q-14-22 2-21Q20-20 24-5Q27 8 24 18Q0 23-24 18Z" fill="#A9684A" stroke="#4E2614" stroke-width="5" stroke-linejoin="round"/>' + crumbs(8, 18, '#D9A584', 0, 0, 0.8) + crumbs(7, 17, '#74402A', 3, 3, 0.8));
const drumstick = (x, y, rot) => at(x, y, rot, 1, at(-40, 0, 0, 1, bone) + shape('M-26-6Q-8-8 4-18Q22-27 38-14Q50 0 38 14Q22 27 4 18Q-8 8-26 6Z', '#A85F22') + shape('M-22-4Q-6-6 6-15Q22-22 34-12Q44 0 34 10Q20 20 6 13Q-8 5-22 4Z', '#D98E3A') + ell(20, -9, 12, 4.5, 'rgba(255,255,255,.32)', 6) + crumbs(7, 16, '#8E4A1A', 20, 4, 0.6));
const burger = (fill) => shape('M-41 19H41V24Q41 37 28 37H-28Q-41 37-41 24Z', '#D08A35') + fill + shape('M-42-9Q-42-40 0-40Q42-40 42-9Q42-7 38-7H-38Q-42-7-42-9Z', '#DB9640')
  + [[-22, -22], [-8, -31], [6, -22], [20, -29], [28, -17]].map(([x, y]) => ell(x, y, 3.6, 2, '#FFF3CF', x)).join('');
const lettuce = at(0, 0, 0, 1.24, leaf(-5));

// More breakfasts: the same foods put together other ways
const bagelTop = shape('M-42-10V-19Q-42-39 0-39Q42-39 42-19V-10Q42-7 38-7H-38Q-42-7-42-10Z', '#C9853A') + ell(0, -27, 14, 6, '#8E5420') + ell(0, -25, 11, 4, '#F6E3BC') + bar(0, -10, 82, 5, '#F6E3BC');
const biscuitTop = shape('M-39-7V-24Q-38-37-24-38H24Q38-37 39-24V-7Z', '#F6DFA6') + shape('M-39-22Q-38-37-24-38H24Q38-37 39-22Q20-27 0-23Q-20-19-39-22Z', '#D9963F') + line('M-36-14Q-18-10 0-14T36-14', '#DDB56C', 2.5);
const croissantTop = shape('M-49 4Q-46-14-31-24Q-18-39 0-39Q18-39 31-24Q46-14 49 4Q36-7 20-7H-20Q-36-7-49 4Z', '#D98E36') + line('M-36-10Q-34-20-27-26M-19-9Q-19-26-11-36M19-9Q19-26 11-36M36-10Q34-20 27-26', '#9E5A1C', 3) + line('M-7-30Q0-33 7-30M-26-18l5-6M26-18l-5-6', '#F6C67C', 4);
const grid = (rx, ry) => line([-0.6, -0.2, 0.2, 0.6].map((k) => { const c = Math.sqrt(1 - k * k) * 0.94; return `M${P(rx * k)} ${P(-ry * c)}V${P(ry * c)}M${P(-rx * c)} ${P(ry * k)}H${P(rx * c)}`; }).join(''), '#C07A2C', 3);
const waffle = (x, y, r) => at(x, y, 0, 1, circ(0, 3, r, '#A8662A') + circ(0, 0, r, '#D9963F') + circ(0, 0, r - 3, '#F2C272') + grid(r - 3, r - 3));
const waffles = waffle(-15, -13, 32) + waffle(15, 13, 32);
const waffleTop = ell(0, -13, 43, 20, '#B9742A') + ell(0, -18, 43, 20, '#D9963F') + ell(0, -19, 39, 17, '#F2C272') + at(0, -19, 0, 1, grid(39, 17));
const INSIDE = {
  bacon: line('M-40 17q8-9 16 0t16 0t16 0t16 0t16 0', '#A33B26', 9) + line('M-40 16q8-9 16 0t16 0t16 0t16 0t16 0', '#F0B690', 2.4),
  sausage: bar(0, 14, 84, 15, '#7E3F20', 0, 7),
  ham: line('M-38 16q9 6 19 0t19 0t19 0t19 0', '#EE8F92', 9),
  steak: pile(12, 36, (x, y, i) => bar(x, 14 + y * 0.12, 19, 7, i % 2 ? '#5E2D17' : '#96582F', i * 23 % 40 - 20, 3)),
  chicken: bar(0, 11, 90, 19, '#B9742A', 0, 8) + bar(0, 10, 84, 13, '#E8AE52', 0, 6) + crumbs(14, 38, '#FBE2A6', 0, 10, 0.12),
  eggs: pile(12, 38, (x, y, i) => ell(x, 13 + y * 0.12, 9, 6, ['#F7CF4E', '#FBE084', '#F2BF38'][i % 3], i * 50)),
};
const eggy = (top, base, meat) => stack(top, INSIDE[meat] + cheddar + eggLayer, base);
// Only one thing inside, so the top sits lower
const plainStack = (top, base, fill, drop) => at(0, -drop / 2, 0, 1, stack(at(0, drop, 0, 1, top), fill, base));
const EGG_HALF = shape('M-32 0H32Q35 7 28 9Q14 6 2 10Q-14 6-27 9Q-35 7-32 0Z', '#FFFFFF') + ell(3, 3.5, 10, 4, '#F5A623');
const CHEESE_HALF = shape('M-33 7H33L22 15L10 9L-4 17L-18 9Z', '#F9A825');
const eggToast = (meat) => sandwich(meat + CHEESE_HALF + EGG_HALF, '#E0A040', '#9E6224');

const baconBit = (x, y, i) => bar(x, y, 10, 6.5, '#A33B26', i * 50, 1.5) + bar(x, y, 9, 2, '#F0B690', i * 50, 1);
const hamBit = cube('#EE8F92', 10);
const crumble = (x, y, i) => circ(x, y, 5, i % 2 ? '#6B3018' : '#8E4C28') + circ(x + 3, y + 2, 3.4, '#6B3018');
const steakBit = (x, y, i) => sq(x, y, 13, '#5E2D17', i * 37) + sq(x - 1, y - 1, 8, '#96582F', i * 37);
const potatoBit = (x, y, i) => sq(x, y, 13, '#B9782E', i * 47) + sq(x - 0.6, y - 0.8, 9.5, '#F6CF74', i * 47);
const smokedCoin = (x, y) => circ(x, y, 9.5, '#7E2E1C') + circ(x, y - 0.7, 7.4, '#CF6E50') + circ(x - 2, y - 2, 1.4, '#F0B59A');
const cheesy = (bit, n = 9) => scramble(16, 37, 0, 0) + shreds(9, 34, 2, 2) + (bit ? pile(n, 34, bit, 3, -2) : '');
const lowEggs = at(0, -3, 0, 0.92, friedEgg(-20, 4) + friedEgg(23, -4, 70));
const hash = (bit, n, top = lowEggs) => pile(22, 43, (x, y, i) => (i % 5 > 2 ? bit : potatoBit)(x, y, i)) + pile(n, 38, bit, 2, 2) + top;
const skillet = (food) => line('M20-22L39-41', '#22262B', 11) + circ(-6, 6, 42, '#22262B') + circ(-6, 6, 37.5, '#3A4148') + at(-6, 6, 0, 0.84, food);
const casserole = (base, top) => bar(0, 0, 90, 62, '#2C4A72', 0, 13) + bar(0, 0, 97, 16, '#4C6FA0', 0, 7) + bar(0, 0, 86, 58, '#4C6FA0', 0, 11) + bar(0, 0, 77, 49, base, 0, 7) + top;
const breadBit = (x, y, i) => bar(x * 1.02, y * 0.6, 17, 15, '#B9742A', i * 41, 4) + bar(x * 1.02 - 0.6, y * 0.6 - 1, 13, 11, i % 2 ? '#F0C06A' : '#E3A44A', i * 41, 3);
const gravy = (c) => shape('M-38-8Q-34-28-14-24Q2-34 16-23Q36-24 38-6Q42 12 26 16Q18 32 6 22Q-6 30-14 20Q-34 22-38-8Z', c);

const eggTaco = (x, y, rot, bit) => at(x, y, rot, 1, pile(9, 20, (a, b, i) => ell(a * 1.2, -15 + b * 0.35, 8, 6.5, i % 2 ? '#F7CF4E' : '#FBE084', i * 50)) + pile(5, 21, (a, b, i) => bit(a, -20 + b * 0.22, i)) + tacoShell('#F6E6C2', '#CFA868'));
const eggTacos = (bit) => eggTaco(-14, -14, -6, bit) + eggTaco(14, 25, 5, bit);
const eggWedges = (bit) => FOODS.eggquesadilla() + pile(6, 14, bit, 0, 1);
const CUTS = line('M0-48V48M-42-24L42 24M-42 24L42-24', 'rgba(110,55,15,.3)', 1.6);
const whitePizza = (base, top) => circ(0, 0, 49, '#C98A3D') + circ(0, 0, 43, base) + top + CUTS;

const berryCut = (x, y, i) => at(x, y, i * 67, 1, shape('M-9-5Q-5-10 0-7Q5-10 9-5Q9 6 0 11Q-9 6-9-5Z', '#D32F3A') + shape('M-5-3Q0-6 5-3Q5 4 0 7Q-5 4-5-3Z', '#F79A94') + line('M0-2V3', '#FFE9E2', 2));
const blueberry = (x, y) => circ(x, y, 6.2, '#34407F') + circ(x - 0.8, y - 0.8, 4.6, '#5667B4') + circ(x - 0.5, y - 0.5, 1.6, '#28315F');
const banana = (x, y) => circ(x, y, 9.5, '#E3BE4A') + circ(x, y, 8, '#FFF2BC') + circ(x - 1.8, y - 1, 1, '#B9924A') + circ(x + 1.8, y - 1, 1, '#B9924A') + circ(x, y + 2, 1, '#B9924A');
const pb = (x, y, s = 1) => at(x, y, 0, s, shape('M-23-2Q-24-18-8-17Q6-24 17-13Q28 0 17 11Q8 22-6 16Q-22 16-23-2Z', '#8F5220') + line('M-15-7Q-6-14 3-8T17-9M-15 2Q-6-5 3 1T18 0M-12 11Q-4 5 4 10T14 8', '#DDA562', 3));
const oats = (top) => bowl('#EADBB8', pile(20, 36, (x, y, i) => ell(x, y, 5, 3, i % 2 ? '#F8EFD8' : '#D2B98A', i * 40)) + top);
const yogurt = (top) => bowl('#FFFFFF', line('M-30 12Q-36-20-8-28Q26-32 30-4M-18 26Q8 36 26 18', '#DCE4E8', 4) + top);
const curds = (n, R) => pile(n, R, (x, y, i) => circ(x, y + 1, 6.5, '#D3D9D6') + circ(x, y, 6, i % 3 ? '#FFFFFF' : '#F8F4E6'));
const oatRing = (x, y) => `<circle cx="${P(x)}" cy="${P(y)}" r="4.6" fill="none" stroke="#B07A34" stroke-width="5.2"/><circle cx="${P(x)}" cy="${P(y - 0.5)}" r="4.6" fill="none" stroke="#E3B265" stroke-width="3.2"/>`;
const flake = (x, y, i) => at(x, y, i * 71, 1, shape('M-10-2Q-8-9 0-7Q9-10 10-1Q11 7 2 7Q-8 9-10-2Z', '#D08A22') + shape('M-8-2Q-6-7 0-5.5Q7-8 8-1.5Q8 4 1 4.5Q-7 6-8-2Z', i % 2 ? '#FBC24A' : '#F3AE34') + line('M-4 0Q0-3 4 0', '#D9942A', 1.6));
// Tall glasses, seen from the side
const glass = (x, s, inside) => at(x, 0, 0, s, shape('M-23-42H23L16 42Q16 45 12 45H-12Q-16 45-16 42Z', '#C3D5DE') + inside + line('M-16-32L-11 34', 'rgba(255,255,255,.75)', 3));
const band = (y1, y2, c) => { const w = (y) => P(20.5 - (y + 42) / 12); return shape(`M${-w(y1)} ${y1}H${w(y1)}L${w(y2)} ${y2}H${-w(y2)}Z`, c); };
const smoothie = (c, foam, fruit) => line('M8-30L17-46', '#D9432B', 4.5) + glass(0, 1, band(-32, 41, c) + ell(0, -32, 19.5, 5, foam) + line('M-9 10Q0 0 9 10M-8-10Q0-18 10-10', foam, 3)) + fruit;
const parfaitGlass = (x) => glass(x, 0.98, band(-34, 41, '#FFFFFF') + [[-16, blueberry], [24, blueberry]].map(([y, f]) => [-11, 0, 11].map((a) => f(a * (y > 0 ? 0.8 : 1), y)).join('')).join('') + [-11, 0, 11].map((a) => oatRing(a * 0.9, 4)).join('') + ell(0, -34, 20, 6, '#FFFFFF') + oatRing(-10, -36) + blueberry(1, -37) + oatRing(11, -36));
const link = (x, y, rot, c = '#6B3018', hi = '#B9754A') => at(x, y, rot, 1, bar(0, 0, 46, 13, c) + bar(-1, -2, 40, 3, hi) + bar(0, 1, 32, 21, '#B9742A', 0, 9) + bar(0, 0, 31, 18, '#E8B25A', 0, 8) + line('M-6-8L-10 8M4-8L0 8M13-7L10 7', '#B9742A', 2.4));

const tomato = (x, y) => circ(x, y, 14, '#C92F22') + circ(x, y, 11.5, '#EE6A55') + [0, 1, 2, 3].map((i) => ell(x + Math.cos(i * 1.57 + 0.6) * 6, y + Math.sin(i * 1.57 + 0.6) * 6, 3.4, 2.6, '#F9B59A', i * 90 + 34)).join('');
const tot = (x, y, rot, s = 1) => at(x, y, rot, s, bar(0, 0, 26, 17, '#A8622A', 0, 6) + bar(0, -1, 23, 13.5, '#E5A03C', 0, 5) + line('M-7-3L-2-4M2 2L7 0M-6 3L-3 2', '#FBD98A', 2.6));
const toastSlices = [[-17, -8, -10], [17, 8, 8]].map(([x, y, r]) => at(x, y, r, 1.12, slice('#EDBE6E', '#A8662A') + ell(0, 0, 13, 14, '#F9DC98'))).join('');
const frenchSlices = [[-17, -6, -10], [16, 7, 8]].map(([x, y, r]) => at(x, y, r, 1.2, slice('#E9AE4C', '#A8662A') + ell(-6, -9, 8, 5, '#C98232', 20) + ell(7, 7, 8, 6, '#C98232', -20) + crumbs(8, 14, '#8A4E20', 0, 0, 1))).join('');

// More lunches: sandwiches, subs and buns by filling, then bowls, pasta and freezer food
const cracker = (x, y, r, top = '') => at(x, y, r, 1, bar(0, 1, 33, 33, '#C98F48', 0, 4) + bar(0, 0, 31, 31, '#F7E2B0', 0, 3) + [-9, 0, 9].map((a) => [-9, 0, 9].map((b) => circ(a, b, 1.5, '#B98440')).join('')).join('') + crumbs(4, 13, '#FFFFFF', 3, 4, 1) + top);
const TOAST = ['#EBC078', '#A8662A'];
const GRILLED = ['#E0A040', '#9E6224'];
const PALE = '#FFF0B8';
const meltHalf = (c) => shape('M-33 1H33V8L26 15L18 8H-6L-14 17L-22 8H-33Z', c);
const folds = (y, c, hi) => line(`M-29 ${y}q6 5 12 0t12 0t12 0t12 0t10 0`, c, 7) + line(`M-29 ${y - 1}q6 5 12 0t12 0t12 0t12 0t10 0`, hi, 2);
const baconHalf = line('M-30 12q5-5 10 0t10 0t10 0t10 0t10 0t10 0', '#A33B26', 7) + line('M-30 11q5-5 10 0t10 0t10 0t10 0t10 0t10 0', '#F0B690', 1.8);
const clubHalf = (x, y, rot) => at(x, y, rot, 0.69, bar(0, 29, 64, 9, '#A8662A', 0, 3) + bar(0, 27, 60, 5, '#EBC078', 0, 2) + at(0, 9, 0, 1, baconHalf) + layer(16, 5, '#D9342B') + bar(0, 10, 66, 8, '#A8662A', 0, 2) + bar(0, 9.5, 62, 4.5, '#EBC078', 0, 2)
  + layer(3, 7, '#D9AE8C') + leaf(-2) + line('M0-30V-50', '#D9B47A', 3) + circ(0, -52, 5, '#D9432B') + shape('M-32-10L0-38L32-10L32-3L-32-3Z', '#A8662A') + shape('M-26-10L0-33L26-10Z', '#EBC078'));
const wave = (y, c, w = 9) => line(`M-38 ${y}q9 6 19 0t19 0t19 0t19 0`, c, w);
const ruffle = (y) => line(`M-42 ${y}q7 7 14 0t14 0t14 0t14 0t14 0t14 0`, '#6FAE45', 7);
const sub = (meat) => hoagie(line('M-40-11q7-7 14 0t14 0t14 0t14 0t14 0t10 0', '#6FAE45', 9) + [-30, -10, 10, 30].map((x) => circ(x, -4, 9, '#C92F22') + circ(x, -4, 6.6, '#EE6A55')).join('') + shape('M-40-1L-22 9L-6-1L12 9L26-1L40 8V11H-40Z', PALE) + meat);
const whiteMelt = shape('M-38-7Q-20-14 0-9Q22-14 38-6Q40 3 30 2L24 10L14 3Q4 6-2 4L-9 12L-17 3Q-28 7-34 3Q-41 0-38-7Z', '#FFF3C8');
const patty = (c) => bar(0, 13, 88, 16, c, 0, 7);
const meltBun = (c) => shape('M-43 1H43L28 14L14 5L-8 16L-22 5Z', c);
const rollTop = shape('M-42-9Q-42-40 0-40Q42-40 42-9Q42-7 38-7H-38Q-42-7-42-9Z', '#D9923E') + ell(-10, -28, 18, 6, '#F3C27A', -12);
const sliders = (fill) => [[-21, -18], [21, -18], [-21, 19], [21, 19]].map(([x, y]) => at(x, y, 0, 0.47, stack(rollTop, fill, '#D08A35'))).join('');
const cup = (x, y, c, r = 15) => circ(x, y, r, '#5F7F96') + circ(x, y, r - 2.5, '#EAF0F2') + circ(x, y, r - 5, c);
const openFace = (meat, edge, sauce) => at(0, 0, 0, 1.6, slice('#F3DDB0', '#B67F3C')) + [-16, -1, 14].map((y, i) => at(i * 4 - 4, y, -12, 1, ell(0, 0, 27, 14, edge) + ell(0, -1.5, 25, 11.5, meat))).join('') + at(0, 0, 0, 1, shape('M-10-25Q4-31 13-22Q17-8 14 2Q17 14 12 21Q11 32 5 30Q0 28 0 20Q-8 24-10 15Q-6 4-11-6Q-15-17-10-25Z', sauce) + line('M-3-20Q5-24 8-16M-3 2Q0 8-1 13', 'rgba(255,255,255,.45)', 3));
const cheesyWedges = wedge(-19, -14, -14, '#F9A825') + wedge(21, -10, 16, '#F9A825') + wedge(0, 21, 180, '#F9A825');
const meatyWedges = (bit) => cheesyWedges + pile(9, 22, bit, 0, 2) + at(0, 2, 0, 0.85, cream(0, 0));
const steakStrip = (x, y, i) => bar(x, y, 21, 7.5, '#5E2D17', i * 37 % 60 - 30, 3) + bar(x, y - 0.8, 16, 3, '#B0705A', i * 37 % 60 - 30, 1.5);
const tuna = (x, y, i) => ell(x, y, 7, 4.6, i % 2 ? '#E3CDB0' : '#C9A883', i * 50);
const beef = (x, y, i) => circ(x, y, 6, ['#7A3B1E', '#8E4C28', '#5E2D17'][i % 3]);
const pea = (x, y) => circ(x, y, 4.6, '#4C8F33') + circ(x - 0.6, y - 0.8, 3.4, '#7CC04E');
const kernel = (x, y, i) => bar(x, y, 8, 6.5, i % 2 ? '#FFDD4F' : '#F5BE22', i * 61, 2.5);
const pinto = (x, y, i) => ell(x, y, 6.5, 4.4, '#2E2226', i * 50) + ell(x - 1, y - 1.3, 2.6, 1.1, '#7A666C', i * 50);
const dogCoin = (x, y) => circ(x, y, 7.5, '#A33B26') + circ(x, y - 0.6, 5.8, '#E07A62');
const floret = (x, y, s = 1) => at(x, y, 0, s, shape('M-4 2H4L5 14Q0 17-5 14Z', '#A9CF74') + circ(-8, 0, 7, '#3E7A2E') + circ(8, 0, 7, '#3E7A2E') + circ(0, -5, 8.5, '#4F9238') + circ(-3, -7, 2, '#86BF5A') + circ(5, -2, 2, '#86BF5A'));
const pepperoni = (x, y) => circ(x, y, 7, '#B5301F') + circ(x - 1.5, y - 1.5, 3, '#D65A42');
const bits = (n, R, ...fns) => pile(n, R, (x, y, i) => fns[i % fns.length](x, y, i));
const filledTaco = (x, y, rot, bit, shell, edge) => at(x, y, rot, 1, pile(8, 21, (a, b, i) => bar(a * 1.2, -15 + b * 0.35, 13, 4, i % 2 ? '#7DB24F' : '#A3CF6E', i * 47)) + pile(6, 20, (a, b, i) => bit(a * 1.1, -15 + b * 0.25, i)) + pile(5, 18, (a, b, i) => bar(a, -21 + b * 0.15, 9, 2.8, '#FFB52E', i * 67)) + tacoShell(shell, edge));
const filledTacos = (bit, shell = '#F6E6C2', edge = '#CFA868') => filledTaco(-14, -13, -6, bit, shell, edge) + filledTaco(14, 26, 5, bit, shell, edge);
const fillet = (x, y, i) => bar(x, y, 15, 10, '#D9C49A', i * 41, 4) + bar(x, y - 1, 12, 7, '#FFFDF4', i * 41, 3);
const greens = (top) => leaves(14, 38) + top;
const fan = (x, y, rot, edge, c) => at(x, y, rot, 1, [-15, -5, 5, 15].map((a) => bar(a * 1.1, 0, 12, 33, edge, 12, 3) + bar(a * 1.1 + 1, 0, 7, 28, c, 12, 2)).join(''));
const ranch = line('M-30 5q7-9 14 0t14 0t14 0t14 0', '#FFFFFF', 4);
const tomatoWedge = (x, y, rot) => at(x, y, rot, 1, shape('M-12-6H12Q11 9 0 9Q-11 9-12-6Z', '#C92F22') + shape('M-9-6H9Q8 5 0 5Q-8 5-9-6Z', '#F07E68') + ell(-3.5, -2, 1.6, 2.4, '#FBD0A8') + ell(3.5, -2, 1.6, 2.4, '#FBD0A8'));
const riceBowl = (food) => bowl('#EFE5CC', pile(26, 38, (x, y, i) => ell(x, y, 5.5, 2.6, i % 3 ? '#FFFFFF' : '#D3C29E', i * 53)) + food);
const friedRice = (bit, n) => circ(0, 0, 46, '#C99B5C') + pile(30, 41, (x, y, i) => ell(x, y, 5.5, 2.6, i % 3 ? '#F3DDAE' : '#E3C084', i * 53)) + pile(9, 37, (x, y, i) => ell(x, y, 7, 5, i % 2 ? '#F7CF4E' : '#FBE084', i * 50), 3, -3) + pile(11, 39, pea, -3, 2) + (bit ? pile(n, 34, bit, 1, 4) : '');
const WHITE = ['#E9DDBE', '#CDB98C', '#FFFBEC', '#F6EBCB'];
const pocket = (x, y, rot, ooze) => at(x, y, rot, 1, (ooze || '') + shape('M-42 14Q-42-24 0-24Q42-24 42 14Q42 18 36 18H-36Q-42 18-42 14Z', '#A8662A') + shape('M-39 12Q-38-21 0-21Q38-21 39 12Q39 15 35 15H-35Q-39 15-39 12Z', '#E3A64A') + '<path d="M-37 11Q-36-19 0-19Q36-19 37 11" fill="none" stroke="#F6CF86" stroke-width="5" stroke-dasharray="4 4"/>' + line('M-14 6l5-9M-2 5l5-9M10 6l5-9', '#8E5420', 3) + ell(-20, 3, 5, 3, '#C98232', -30));
const stick = (x, y, rot, w = 44) => at(x, y, rot, 1, bar(0, 1, w, 15, '#A8662A', 0, 5) + bar(0, 0, w - 3, 12, '#E8AE52', 0, 4) + crumbs(7, w * 0.4, '#FBE2A6', 0, 0, 0.25) + crumbs(3, w * 0.36, '#B9742A', 3, 1, 0.25));
const nugget = (x, y, i) => at(x, y, i * 57, 1, shape('M-15-1Q-15-11-5-11Q3-14 10-9Q18-4 14 5Q9 13 0 10Q-14 12-15-1Z', '#A8662A') + shape('M-13-1Q-13-9-5-9Q3-12 9-8Q15-3 12 3Q8 10 0 8Q-12 9-13-1Z', '#E8AE52') + crumbs(5, 10, '#FBE2A6', 0, -1, 0.8));
const breadPizza = (x, y, rot) => at(x, y, rot, 1, bar(0, 3, 90, 34, '#A8662A', 0, 15) + bar(0, 0, 90, 33, '#E3B46A', 0, 15) + bar(0, 0, 81, 25, '#C4432B', 0, 11) + bar(0, 0, 75, 19, '#F8DC8C', 0, 8) + [-27, -9, 9, 27].map((a, i) => pepperoni(a, i % 2 ? 3 : -3)).join(''));

// More dinners: baking dishes, carved meat and gravy, stir-fries
const low = (f) => (x, y, i) => f(x, y * 0.56, i);
const prawn = (x, y, i, s = 0.8) => at(x, y, i * 80, s, line('M-7 9A11 11 0 1 1 9 6', '#E8694C', 10) + line('M-7 9A11 11 0 1 1 9 6', '#F9A98E', 5) + shape('M7 5L17 9L9 16Z', '#D9432B'));
const pepperStrip = (x, y, i) => at(x, y, i * 67, 1, line('M-10 3Q0-7 10 3', i % 2 ? '#C4321F' : '#3E7A2E', 7) + line('M-10 3Q0-7 10 3', i % 2 ? '#EE6A55' : '#7DB24F', 3.6));
const beanPod = (x, y, i) => at(x, y, i * 47, 1, line('M-15 2Q0-5 15 2', '#2F6B25', 7) + line('M-15 2Q0-5 15 2', '#6DB344', 4.2));
const noodleBit = (x, y, i) => at(x, y, i * 73, 0.85, line('M-12 3q6-9 12-3t12-3', '#C08A3A', 8) + line('M-12 3q6-9 12-3t12-3', i % 2 ? '#F8DD94' : '#FBEBB8', 5.5));
const stuffBit = (x, y, i) => bar(x, y, 15, 14, '#8E5A28', i * 41, 4) + bar(x - 0.6, y - 0.9, 11, 10, ['#DDA85C', '#C98A42', '#EBC27C'][i % 3], i * 41, 3) + (i % 3 ? '' : ell(x, y, 3.4, 1.8, '#5E8F36', i * 50));
const riceGrain = (x, y, i) => ell(x, y, 5, 2.4, i % 3 ? '#FFFBEC' : '#DCC68F', i * 53);
const pool = (c) => shape('M-47 4Q-50-22-24-32Q4-44 28-31Q50-22 47 4Q46 30 18 36Q-12 44-32 30Q-45 22-47 4Z', c);
const lemonSlice = (x, y, s = 0.85) => at(x, y, 0, s, lemon(0, 0) + line('M0-9V9M-8-4L8 4M-8 4L8-4', '#F2D24B', 1.6));
const shine = line('M-24-10Q-14-18-4-14M8-16Q18-20 26-12', 'rgba(255,255,255,.4)', 3);
// Slices leaning on each other, with gravy across the middle
const carved = (edge, meat, hi, c) => [-28, -10, 8, 26].map((x) => at(x, 0, 14, 1, ell(0, 0, 18, 32, edge) + ell(1.5, 0, 14.5, 28, meat) + line('M-3-14Q4-4 0 10', hi, 3))).join('') + at(0, 4, -4, 0.62, gravy(c) + shine);
const pierogi = (x, y, r) => at(x, y, r, 1, shape('M-22 8Q-20-15 0-15Q20-15 22 8Q0 13-22 8Z', '#B9853E') + shape('M-19 6Q-17-12 0-12Q17-12 19 6Q0 10-19 6Z', '#F6E0A8') + ell(2, -3, 9, 4.5, '#DDA550', -8) + line('M-15 4l1 3M-8 6v3M0 6v3M8 6v3M15 4l-1 3', '#B9853E', 1.8));
const tortellino = (x, y, i) => at(x, y, i * 80, 1, line('M-6 7A9 9 0 1 1 6 7', '#C08A3A', 12) + line('M-6 7A9 9 0 1 1 6 7', '#F8DD94', 8.5) + shape('M-7-6Q0-19 7-6Q0-10-7-6Z', '#E3B85E'));
const kabob = (y) => at(0, y, -7, 1, line('M-49 0H49', '#C9A05E', 3.4) + [-31, -14, 3, 20, 35].map((x, i) => (i % 2 ? bar(x, 0, 11, 25, '#3E7A2E', 6, 4) + bar(x - 1, -1, 6.5, 20, '#7DB24F', 6, 3) : bar(x, 0, 20, 23, '#7A4218', -4, 5) + bar(x - 0.6, -1.5, 16, 17, '#C98448', -4, 4) + line(`M${x - 6} 4l5-9M${x + 1} 5l5-9`, '#7A4218', 2.6))).join(''));
const cob = (x, y, rot) => at(x, y, rot, 1, bar(0, 0, 36, 21, '#D9981A', 0, 8) + [-6, 0, 6].map((b) => [-12, -6, 0, 6, 12].map((a) => bar(a, b, 5, 5, (a + b) % 4 ? '#FFDD4F' : '#FFCF33', 0, 2)).join('')).join('') + ell(17, 0, 4, 9, '#FBEBB0') + ell(17, 0, 2, 4.5, '#DDBB6C'));
const stuffedShell = (x, y, rot) => at(x, y, rot, 1, shape('M-26 2Q-24-16 0-17Q24-16 26 2Q22 17 0 17Q-22 17-26 2Z', '#C98F3A') + shape('M-23 2Q-21-13 0-14Q21-13 23 2Q19 14 0 14Q-19 14-23 2Z', '#F6D98C') + line('M-17-7L-14-3M-9-11L-7-6M0-12V-7M9-11L7-6M17-7L14-3M-15 9L-13 6M-6 12L-5 9M6 12L5 9M15 9L13 6', '#C98F3A', 2.4) + shape('M-18 2Q-17-5-10-5Q-6-9 0-6Q7-9 11-5Q18-4 17 3Q14 9 7 8Q0 12-7 8Q-16 9-18 2Z', '#FFFFFF') + crumbs(5, 11, '#6B8F3A', 0, 1, 0.4));
const stuffedPepper = (x, y) => at(x, y, 0, 1, shape('M-22-10Q-27 20-15 31Q-8 35 0 30Q8 35 15 31Q27 20 22-10Z', '#3E7A2E') + shape('M-19-8Q-23 18-13 27Q-7 27-6 12L-7-8ZM-3-8L-2 26Q4 28 6 12L7-8Z', '#6FAE45') + ell(0, -11, 22, 9, '#2F6B25') + pile(12, 17, (a, b, i) => (i % 3 ? beef(a, -14 + b * 0.5, i) : ell(a, -15 + b * 0.5, 5, 2.6, '#FFFBEC', i * 53))) + shape('M-15-17Q-10-28 1-26Q14-26 16-16Q17-9 11-10L8-3L3-11Q-4-7-7-10L-10-5L-13-11Q-17-12-15-17Z', '#F9A825') + line('M-7-20Q1-23 8-19', '#FFC95C', 2.6));
const friedPrawn = (x, y, rot) => at(x, y, rot, 1, shape('M9-1L16-3L26 6L18 8L17 17L6 8Z', '#D9532F') + line('M13 3L21 6M12 5L14 12', '#F9A98E', 2.6) + shape('M-17 9Q-22-16 0-17Q19-17 18 0Q13 6 6 2Q5-5-1-4Q-7-2-6 11Q-12 17-17 9Z', '#A8662A') + shape('M-15 8Q-19-14 0-15Q17-15 16-1Q13 3 8 0Q6-7-1-6Q-9-4-8 9Q-12 14-15 8Z', '#E8AE52') + [[-12, 4], [-13, -4], [-7, -10], [1, -11], [8, -9], [12, -3]].map(([a, b], i) => circ(a, b, 1.7, i % 2 ? '#B9742A' : '#FBE2A6')).join(''));

const FOODS = {
  steak: () => shape(STEAK, '#D9A878') + at(0, 0, 0, 0.92, shape(STEAK, '#7A3B1E')) + line('M-32 8L-14-24M-14 16L6-24M6 18L25-20M24 14L36-6', '#4A2210', 4.5) + butter(-2, -4),
  porkchops: () => chop('#F0D2A2', '#C07A48') + line('M-14-4L-2-22M4 8L18-20M21 13L31-9', '#8E4E28', 4),
  breadedpork: () => chop('#B9742A', '#E2A244') + crumbs(20, 27, '#F7D48C', 8, -7, 0.8) + crumbs(8, 24, '#B9742A', 10, -5, 0.8),
  bakedchicken: () => shape('M-47 0Q-48-28-18-33Q14-36 32-16Q40-4 49 14Q50 22 40 22Q22 20 6 28Q-42 38-47 0Z', '#A8622A') + shape('M-42 0Q-43-24-17-28Q12-31 28-13Q36-2 43 15Q22 14 4 23Q-38 32-42 0Z', '#E09A44') + ell(-14, -18, 17, 5, 'rgba(255,255,255,.35)', -6) + line('M-30 14L-20-8M-13 18L-2-10M5 14L15-7', '#8E4A1A', 4.5) + crumbs(10, 30, '#B5521E', -4, 2, 0.7),
  drumsticks: () => drumstick(4, -18, -10) + drumstick(4, 20, -10),
  breadedchicken: () => cutlet(-6, -15, -8) + cutlet(8, 16, 10),
  meatloaf: () => shape('M-49 14Q-50-22-26-29Q-6-34 8-26V22H-40Q-49 22-49 14Z', '#6B3018') + line('M-39-8Q-32-20-18-22', '#9E5C3A', 5) + loafSlice(-6, 0) + loafSlice(21, 9),
  hamburgersteak: () => ell(0, 7, 50, 34, '#C8935A') + ell(0, 2, 38, 28, '#40200F') + ell(0, -2, 38, 27, '#6E391C') + crumbs(18, 33, '#9A5C36', 0, -2, 0.7) + line('M-22 14L-6 2M-4 19L14 5M16 17L28 7', '#40200F', 4.5) + shape('M-37-4Q-34-29 0-29Q34-29 37-4Q35 5 29-1Q22-8 18 2Q13 12 8 1Q2-7-6 0Q-11 11-17 1Q-24-7-29 1Q-35 6-37-4Z', '#D9A468') + line('M-22-17Q-8-24 8-22', '#F0CFA0', 4),
  hamsteak: () => ell(0, 0, 48, 34, '#F7DCC6') + ell(0, 0, 44, 30, '#E88E8A') + line('M-30 8L-16-18M-10 20L2 4M12 20L30-14', '#B9544E', 4) + circ(4, -8, 8, '#FBEFE0') + circ(4, -8, 4, '#D9A08C'),
  smokedsausage: () => pile(11, 37, (x, y, i) => ell(x, y * 0.85, 14, 11, '#7E2E1C', i * 30) + ell(x, y * 0.85 - 1, 11, 8.4, '#CF6E50', i * 30) + circ(x - 3, y * 0.85 - 2, 1.6, '#F0B59A') + circ(x + 3, y * 0.85 + 1, 1.6, '#F0B59A')),
  porkroast: () => shape('M-48 0Q-48-27-24-27H-8V27H-24Q-48 27-48 0Z', '#8A4E26') + line('M-40-8Q-34-19-22-19', '#B9784A', 4) + [-10, 9, 28].map(roundSlice).join(''),
  salmon: () => at(-2, -4, -10, 1, shape('M-46 2Q-46-20-24-22L30-20Q46-18 44 0Q44 18 28 19L-22 22Q-46 22-46 2Z', '#F08A5E') + line('M-30-14Q-18 0-30 14M-14-16Q-2 0-14 16M2-16Q14 0 2 15M18-15Q30 0 18 14', '#FBC9AC', 3.4)) + at(30, 22, 0, 0.95, lemon(0, 0) + line('M0-9V9M-8-4L8 4M-8 4L8-4', '#F2D24B', 1.6)),
  fish: () => [[0, -16, -6], [2, 17, -6]].map(([x, y, r]) => at(x, y, r, 1, shape('M-46 0Q-30-20-4-18Q18-16 30-4L46-15Q50-8 44 0Q50 8 46 15L30 5Q16 18-6 18Q-32 18-46 0Z', '#A8662A') + shape('M-40 0Q-26-16-4-14Q18-12 30 0L43-9Q43-4 38 0Q43 5 43 9L30 1Q14 14-6 14Q-28 14-40 0Z', '#EBB057') + crumbs(13, 26, '#FBE2A6', -6, 0, 0.35) + line('M-14-8Q-8 0-14 8M0-9Q6 0 0 9M13-7Q18 0 13 7', '#C07E30', 2.4))).join(''),
  shrimp: () => ell(0, 2, 48, 42, '#F7DD8A') + [[-22, -20, 10], [16, -25, 80], [32, 5, 160], [8, 27, 230], [-24, 19, 300], [2, 0, 30]].map(([x, y, a]) => at(x, y, a, 1, line('M-7 9A11 11 0 1 1 9 6', '#E8694C', 10) + line('M-7 9A11 11 0 1 1 9 6', '#F9A98E', 5) + shape('M7 5L17 9L9 16Z', '#D9432B'))).join('') + crumbs(8, 36, '#FFFDF2', 4, 4, 1),
  potroast: () => pile(6, 38, cube('#F1D487', 17), 0, 5) + [[-34, 14, 20], [-10, 34, -10], [26, 28, 40], [38, 4, 80]].map(([x, y, a]) => bar(x, y, 22, 10, '#F0862E', a)).join('')
    + shape('M-34-6Q-36-34-4-36Q32-38 36-12Q36 12 6 14Q-30 16-34-6Z', '#5E2D17') + line('M-24-6Q-4-14 26-10M-24-16Q0-26 26-20M-16 4Q4-2 24 2', '#96582F', 4),
  burgers: () => burger(lettuce + bar(0, 13, 88, 16, '#6B3018', 0, 7) + shape('M-43 1H43L28 14L14 5L-8 16L-22 5Z', '#F9A825')),
  tacos: () => tacos('#7A3B1E', '#F5C04A', '#D0902A'),
  chickentacos: () => tacos('#D9A05A', '#F6E6C2', '#CFA868'),
  quesadillas: () => quesadilla('#F9A825'),
  burritos: () => wraps('#7A3B1E', '#F9A825', '#A8683C'),
  nachos: () => nachos((x, y) => circ(x, y, 5, '#6B3018')),
  spaghetti: () => strands('#DDA94A', '#F6D98C') + sauce + pile(14, 21, (x, y, i) => circ(x, y, 4, i % 2 ? '#6B2A16' : '#8A3A1E')) + crumbs(9, 18, '#FFF6D8', 1, 0, 1),
  meatballs: () => strands('#DDA94A', '#F6D98C') + sauce + ball(-13, -9, 11.5) + ball(13, -11, 11.5) + ball(1, 11, 11.5) + crumbs(7, 22, '#FFF6D8', 2, 0, 1),
  ziti: () => tubes(17, 40) + shape('M-30-8Q-26-30-4-24Q16-34 27-12Q38 2 23 12Q16 28 2 18Q-16 26-22 12Q-34 6-30-8Z', 'rgba(255,246,214,.88)') + ell(-10, -6, 6, 4, '#E2A650', 20) + ell(12, 4, 6, 4, '#E2A650', -20),
  sausagepasta: () => tubes(18, 40) + pile(9, 32, (x, y) => ball(x, y, 6.5), 3, 2) + crumbs(9, 30, '#FFF6D8', 0, 0, 1),
  alfredo: () => ribbons('#E6CB8E', '#FFF1CC') + pile(6, 27, chickenBit),
  noalfredo: () => ribbons('#E6CB8E', '#FFF1CC') + crumbs(9, 32, '#5A4A36', 0, 0, 1),
  chili: () => bowl('#9E3218', pile(13, 34, (x, y, i) => (i % 2 ? bean(x, y, i) : circ(x, y, 5, '#6B2412'))) + shreds(9, 15)),
  stew: () => bowl('#8A5226', pile(13, 34, (x, y, i) => (i % 3 === 0 ? sq(x, y, 15, '#4E2614', i * 37) : i % 3 === 1 ? sq(x, y, 14, '#F3DA94', i * 37) : coin(7.5)(x, y)))),
  chickensoup: () => bowl('#EFC04E', line('M-28-12q9-12 18 0t18 0t16-2M-24 14q9-12 18 0t18 0t14-2M-14-26q8-9 16 0t14 0', '#FFF0BE', 6) + pile(9, 31, (x, y, i) => (i % 3 === 0 ? bar(x, y, 15, 9, '#FFF9EC', i * 40, 3) : i % 3 === 1 ? coin(6.5)(x, y) : line(`M${P(x - 5)} ${P(y)}q5-7 10 0`, '#6FAE45', 4.5)))),
  potatosoup: () => bowl('#F8E8BC', pile(9, 32, cube('#EBCB7A', 12)) + shreds(8, 17) + pile(7, 24, (x, y, i) => bar(x, y, 9, 6, '#A33B26', i * 50, 1.5), 3, 2)),
  grilledcheese: () => sandwich(drip, '#E0A040', '#9E6224'),
  chickensandwich: () => burger(lettuce + bar(0, 10, 92, 18, '#B9742A', 0, 8) + bar(0, 9, 86, 12, '#E8AE52', 0, 6) + crumbs(14, 38, '#FBE2A6', 0, 9, 0.12) + line('M-38 0Q-30 7-22 0T-6 0T10 0T26 0T40 0', '#FFFDF2', 5)),
  sloppyjoes: () => burger(pile(30, 40, (x, y, i) => circ(x * 1.1, 8 + y * 0.32, 7, ['#8E3A1E', '#B5472A', '#74301A'][i % 3])) + circ(-46, 27, 4.5, '#B5472A') + circ(43, 30, 5, '#8E3A1E')),
  pattymelts: () => sandwich(bar(0, 9, 68, 12, '#5E2D17', 0, 5) + drip, '#E0A040', '#9E6224'),
  hotdogs: () => hotdog(-18) + hotdog(18),
  pizza: () => pizza(49, 10) + CUTS,
  cheesesteaks: () => hoagie(pile(16, 24, (x, y, i) => bar(x * 1.5, y * 0.45, 19, 8, i % 2 ? '#6B3018' : '#8E4C28', i * 40, 3)) + shape('M-30-4Q-14-12 0-6Q18-12 31-3Q24 6 14 3L8 11L-2 3Q-14 6-18 11Q-28 6-30-4Z', '#FFF3C8')),
  meatballsubs: () => hoagie(bar(0, 0, 82, 24, '#B5351F') + ball(-27, 0, 12) + ball(0, 0, 12) + ball(27, 0, 12) + line('M-34-7Q-24 5-14-6Q-2 7 12-6Q22 6 34-5', '#FFF3C8', 5)),
  beefnoodles: () => circ(0, 0, 44, '#B98A54') + curls(18, 37, ['#F8DD94', '#F1CC74', '#B07A34']) + pile(12, 33, (x, y) => ball(x, y, 5.5), 2, 3),
  chickenrice: () => FOODS.rice() + pile(7, 30, chickenBit),
  macham: () => elbows(24, 41) + pile(9, 32, cube('#EE8F92', 11)),
  shepherds: () => ell(0, 0, 50, 40, '#4C6FA0') + ell(0, 0, 45, 35, '#5E2D17') + pile(13, 12, (x, y, i) => circ(x * 1.4, y, 3.8, i % 2 ? '#6FAE45' : '#8E4C28'), 23, 16)
    + shape('M-43-2Q-42-33 0-34Q42-33 44-4Q30-4 24 2Q12 2 8 14Q0 20 2 34Q-40 32-43-2Z', '#FBE9B4') + line('M-32-4q8-9 16 0t16 0M-24-18q8-9 16 0t16 0t16 0M-26 11q8-9 16 0t10 0', '#DFA64C', 4),
  brinner: () => twoEggs + at(0, 24, 0, 0.95, strips(2)),
  pancakedinner: () => at(-8, -9, 0, 0.88, pancakes) + at(16, 34, -8, 0.8, links(2)),
  baconeggs: () => FOODS.brinner(),
  sausageeggs: () => twoEggs + at(0, 24, 0, 1, links(2)),
  hameggs: () => at(0, 21, 0, 0.72, FOODS.hamsteak()) + twoEggs,
  scrambled: () => scramble(20, 38, 0, 0),
  bacontoast: () => stack(muffinTop, line('M-40 17q8-9 16 0t16 0t16 0t16 0t16 0', '#A33B26', 9) + cheddar + eggLayer, '#E3B46A'),
  sausagesandwich: () => stack(muffinTop, bar(0, 14, 84, 15, '#7E3F20', 0, 7) + cheddar + eggLayer, '#E3B46A'),
  hambagel: () => stack(bagelTop, line('M-38 16q9 6 19 0t19 0t19 0t19 0', '#EE8F92', 9) + cheddar + eggLayer, '#C9853A'),
  burrito: () => wraps('#FBD85A', '#7E3F20', '#F9A825'),
  pancakes: () => at(0, 0, 0, 1.08, pancakes),
  frenchtoast: () => frenchSlices + butter(12, 4),
  oatmeal: () => oats(line('M-18 4Q-12-18 8-14Q24-4 10 10Q-4 14-4 2', '#B06E2C', 9)),
  oatmealberry: () => oats(pile(6, 22, berry)),
  bagel: () => [[-20, -13], [20, 14]].map(([x, y]) => ring(x, y, 18, '#FFFFFF', '#C9853A')).join(''),
  pbtoast: () => [[-18, -7, -8], [17, 7, 8]].map(([x, y, r]) => at(x, y, r, 1.15, slice('#F0CD8C', '#A8662A') + shape('M-14-8Q-18-19-6-18Q4-22 13-17Q16-6 13 4Q18 16 6 17Q-6 21-14 15Q-17 4-14-8Z', '#B87432') + line('M-8-8Q0-14 7-8M-7 3Q0-3 8 3M-6 12Q0 7 6 11', '#DDA562', 3))).join(''),
  biscuits: () => [[-20, -12], [20, 10]].map(([x, y]) => circ(x, y + 5, 25, '#B9772E') + circ(x, y, 25, '#EBBB68') + circ(x, y, 20, '#F5D493')).join('') + shape('M-38-12Q-30-32-12-26Q4-22 12-10Q34-10 38 8Q36 26 22 24Q14 38 4 26Q-4 14-14 12Q-22 24-28 8Q-40 0-38-12Z', '#FFFCF2') + pile(9, 26, (x, y) => circ(x, y * 0.7 + x * 0.35, 3.4, '#8A5030')),
  eggquesadilla: () => wedge(-19, -14, -14, '#FFD23B') + wedge(21, -10, 16, '#FFD23B') + wedge(0, 21, 180, '#FFD23B') + scramble(5, 9, 0, 1),

  turkey: () => sandwich(leaf(2) + layer(6, 5, '#FFF0B8') + layer(11, 6, '#D9AE8C')),
  ham: () => sandwich(leaf(2) + layer(6, 5, '#FFF0B8') + layer(11, 6, '#EE8F92')),
  hamhot: () => sandwich(layer(10, 7, '#EE8F92') + drip, '#E0A040', '#9E6224'),
  blt: () => sandwich(leaf(1) + layer(6, 6, '#D9342B') + line('M-30 11q5-4 10 0t10 0t10 0t10 0t10 0t10 0', '#8E2F1E', 5), '#EBC078', '#A8662A'),
  tuna: () => sandwich(leaf(1) + pile(16, 28, (x, y, i) => circ(x, 8 + y * 0.12, 5, i % 2 ? '#E3CDB0' : '#CFAF8C'))),
  eggsalad: () => sandwich(pile(18, 28, (x, y, i) => circ(x, 6 + y * 0.14, 5.4, i % 3 ? '#FBD85A' : '#FFFFFF'))),
  turkeywrap: () => wraps('#8CC25A', '#E3BFA0', '#F9A825'),
  gc: () => FOODS.grilledcheese(),
  cheesequesadilla: () => FOODS.quesadillas(),
  beanburrito: () => wraps('#8A5434', '#F9A825', '#A8683C'),
  hotdog: () => FOODS.hotdogs(),
  macaroni: () => elbows(26, 42),
  loadedpotato: () => at(0, 0, 0, 1.03, spud(shreds(12, 19) + cream(0, -3) + pile(8, 24, (x, y, i) => bar(x, y * 0.6, 8, 5.5, '#A33B26', i * 50, 1.5), 2, 3))),
  soup: () => FOODS.chickensoup(),
  chefsalad: () => leaves(16, 38) + [[-24, -18, '#EE8F92'], [22, -20, '#DDB592'], [-22, 18, '#F9B233']].map(([x, y, c]) => [-7, 0, 7].map((o) => bar(x, y + o, 27, 5.5, c, 18, 2)).join('')).join('') + cucumber(0, -34) + cucumber(2, 34) + [[14, 10], [31, 13]].map(([x, y]) => ell(x, y, 9, 11.5, '#FFFFFF') + circ(x, y + 1, 5.5, '#F5B52E')).join('') + line('M-10-6q5-7 10 0t10 0', '#FFFFFF', 4),
  minipizzas: () => [[-24, -22], [24, -22], [-24, 23], [24, 23]].map(([x, y]) => at(x, y, 0, 1, pizza(22, 0) + circ(-6, -5, 5, '#B5301F') + circ(7, -2, 5, '#B5301F') + circ(-1, 8, 5, '#B5301F'))).join(''),
  butternoodles: () => strands('#DDA94A', '#F9E2A0') + crumbs(18, 34, '#FFFDF2', 0, 0, 1) + butter(0, 0),

  mash: () => shape('M-45 6Q-50-14-32-22Q-24-40-4-36Q18-44 30-26Q48-18 45 4Q46 26 26 30Q8 42-12 35Q-40 34-45 6Z', '#EBD293') + shape('M-39 3Q-42-12-27-18Q-20-33-3-30Q15-36 26-21Q40-14 38 2Q38 19 22 23Q6 33-11 27Q-34 27-39 3Z', '#FFF3CB') + line('M-26 6Q-20-18 4-18Q26-14 20 4Q10 18-6 11', '#E8CC86', 4.5) + butter(1, -2),
  baked: () => spud(cream(-9, -4) + butter(12, -1)),
  roasted: () => pile(11, 37, (x, y, i) => at(x, y, i * 47, 1, bar(0, 0, 25, 19, '#A8682A', 0, 6) + bar(-1, -1, 20, 14, '#F0C25C', 0, 4) + line('M-7 4H4', '#C98A34', 3))),
  fries: () => pile(17, 31, (x, y, i) => bar(x, y, 42, 8.5, '#D4952A', i * 41 - 20, 2) + bar(x, y - 0.8, 40, 5.5, i % 2 ? '#FFD76A' : '#F8C548', i * 41 - 20, 1.5)),
  rice: () => circ(0, 0, 46, '#E4DAC6') + circ(0, -1, 43, '#FBF6EA') + pile(46, 41, (x, y, i) => ell(x, y, 5, 2.2, i % 3 ? '#FFFFFF' : '#D8CBB0', i * 53)),
  noodles: () => circ(0, 0, 42, '#D9A64C') + curls(22, 39, ['#FBE29C', '#F5D27C', '#C08A3A']) + butter(0, 0),
  mac: () => FOODS.macaroni(),
  garlicbread: () => [[-20, -16, -14], [16, -12, 8], [-2, 18, -4]].map(([x, y, r]) => at(x, y, r, 1, ell(0, 0, 27, 18, '#A8662A') + ell(0, -1, 23, 14.5, '#F7D27C') + ell(0, -1, 15, 9, '#FFE9A8') + crumbs(9, 18, '#B9772E', 0, 0, 0.6) + crumbs(5, 13, '#6B8F3A', 2, 1, 0.6))).join(''),
  rolls: () => [[-21, -8], [21, -8], [0, 21]].map(([x, y]) => circ(x, y + 3, 24, '#A8622A') + circ(x, y, 23, '#D9923E') + ell(x - 5, y - 8, 11, 6, '#F3C27A', -20)).join(''),
  greenbeans: () => pile(15, 30, (x, y, i) => at(x * 0.7, y * 1.1, (i * 29) % 50 - 25, 1, line('M-30 2Q0-6 30 2', '#2F6B25', 8) + line('M-30 2Q0-6 30 2', i % 2 ? '#6DB344' : '#559A36', 5))),
  broccoli: () => [[-23, -12, -20], [22, -14, 18], [0, 16, 0]].map(([x, y, r]) => at(x, y, r, 1, shape('M-6 2H6L8 24Q0 28-8 24Z', '#A9CF74') + [[-14, 0], [14, 0], [-9, -11], [9, -11], [0, -3]].map(([a, b], i) => circ(a, b, 11, i % 2 ? '#3E7A2E' : '#4F9238')).join('') + crumbs(10, 17, '#86BF5A', 0, -5, 0.8))).join(''),
  corn: () => circ(0, 0, 43, '#DDA01E') + pile(44, 42, (x, y, i) => at(x, y, i * 61, 1, bar(0, 0, 11, 9, '#D9981A', 0, 3.5) + bar(0, -0.6, 8.5, 6.5, i % 2 ? '#FFDD4F' : '#FFCF33', 0, 3))),
  peas: () => circ(0, 0, 42, '#3E7A2E') + pile(38, 42, (x, y) => circ(x, y, 7, '#4C8F33') + circ(x - 0.6, y - 0.8, 5.6, '#7CC04E') + circ(x - 2, y - 2.4, 1.6, '#C4E89C')),
  carrots: () => pile(15, 38, coin(12)),
  asparagus: () => [-28, -14, 0, 14, 28].map((y, i) => at((i % 2) * 5 - 2, y, -6, 1, line('M-36 0H28', '#4C8F33', 8.5) + line('M-36-1H26', '#8CC25A', 3.5) + shape('M22-6Q34-10 46 0Q34 10 22 6Z', '#3A6E2C') + line('M-14 3l5-6M4 3l5-6M28 3l5-5', '#2F5E24', 2.2))).join(''),
  salad: () => leaves(15, 37) + cucumber(-19, -14) + cucumber(17, -19) + cucumber(20, 15) + cucumber(-11, 21) + line('M-28 4q7-9 14 0t14 0t14 0t14 0', '#FFFFFF', 4.5),
  beans: () => shape('M-45 4Q-46-22-20-30Q8-42 30-26Q48-12 44 8Q38 32 8 34Q-36 38-45 4Z', '#7A4A30') + line('M-32 8Q-16-2 0 8T32 6M-26-10Q-8-22 10-12T34-10M-20 22Q0 14 20 22', '#A06C4A', 5) + pile(5, 32, (x, y, i) => ell(x, y, 6, 4, '#5E3320', i * 50)) + shreds(13, 21),
  chips: () => pile(12, 36, (x, y, i) => at(x, y, i * 53, 1, ell(0, 0, 18, 14, '#D9A02E') + ell(0, 0, 16, 12, '#FFDC78') + line('M-9-4Q0-9 9-4M-10 3Q0-2 10 3', '#E8B848', 2.4))),
  tomatosoup: () => bowl('#D9472B', line('M-20 4Q-16-20 6-18Q26-12 18 6Q8 18-4 10Q-10 0 2-4', '#FFE3C8', 5)),
  toast: () => [[-15, -8, -10], [15, 8, 8]].map(([x, y, r]) => at(x, y, r, 1.12, slice('#EDBE6E', '#A8662A') + ell(0, 0, 13, 14, '#F9DC98'))).join('') + butter(16, 8),
  hashbrowns: () => ell(0, 0, 47, 37, '#B9742A') + pile(42, 42, (x, y, i) => bar(x, y * 0.78, 20, 4, ['#F3C766', '#D9963A', '#FBE09A', '#C07A2A'][i % 4], i * 47)),
  muffin: () => [[-20, -13], [20, 13]].map(([x, y]) => circ(x, y, 27, '#C08238') + circ(x, y, 23, '#F6DFA8') + pile(13, 20, (a, b, i) => ell(a, b, 3, 2, i % 2 ? '#D9A650' : '#C98F3C', i * 40), x, y) + butter(x, y)).join(''),
  bacon: () => strips(4),
  sausage: () => at(0, 0, 0, 1.15, links(3)),

  steakeggs: () => at(0, 23, 0, 0.78, FOODS.steak()) + twoEggs,
  porkchopeggs: () => at(0, 23, 0, 0.74, FOODS.porkchops()) + twoEggs,
  pattyeggs: () => ell(0, 25, 31, 22, '#40200F') + ell(0, 22, 31, 21, '#7A4122') + crumbs(18, 27, '#A8683C', 0, 22, 0.65) + line('M-17 28L-7 15M-3 32L9 14M13 29L20 18', '#40200F', 4) + twoEggs,
  smokedsausageeggs: () => pile(8, 26, (x, y) => smokedCoin(x * 1.15, y * 0.62), 0, 36) + twoEggs,
  cornedbeefhash: () => ell(0, 0, 48, 42, '#8E4632') + pile(36, 45, (x, y, i) => sq(x, y * 0.86, 10, ['#C96F5C', '#E9C583', '#A8503C', '#DE8F7C'][i % 4], i * 47)) + lowEggs,
  turkeysausageeggs: () => [-20, 20].map((x) => ell(x, 26, 19, 16, '#6E4526') + ell(x, 24, 19, 15, '#AD7748') + crumbs(9, 15, '#7E5230', x, 24, 0.75) + crumbs(5, 12, '#D9AC7C', x + 2, 22, 0.7)).join('') + twoEggs,
  countrysteak: () => at(0, 21, 0, 1.06, cutlet(0, 0, 0)) + at(0, 20, 0, 0.6, gravy('#F6EEDC')) + crumbs(8, 17, '#4A3A30', 0, 20, 0.6) + twoEggs,
  friedeggs: () => at(-1, 2, 0, 1.14, friedEgg(-19, -9) + friedEgg(20, 11, 70)) + crumbs(8, 34, '#5A4A36', 2, 4, 0.8),
  cheesyscramble: () => cheesy() + pile(15, 34, (x, y, i) => bar(x, y, 12, 3, i % 2 ? '#F08C1E' : '#F9A825', i * 67), 0, -3),
  baconscramble: () => cheesy(baconBit),
  hamscramble: () => cheesy(hamBit),
  sausagescramble: () => cheesy(crumble),
  potatoscramble: () => scramble(18, 38, 0, 0) + pile(12, 37, potatoBit, 2, -2),
  boiledeggs: () => [[-21, -20, -20], [21, -18, 25], [-19, 22, 15], [22, 22, -15]].map(([x, y, r]) => at(x, y, r, 1, ell(0, 1, 18.4, 23, '#CFC5B0') + ell(0, 0, 17, 21.5, '#FFFFFF') + circ(0, 3, 10, '#E8A41E') + circ(0, 3, 8.4, '#FFCB45'))).join('') + crumbs(9, 40, '#5A4A36', 0, 0, 1),
  poachedtoast: () => [[-18, -9, -8], [18, 9, 8]].map(([x, y, r]) => at(x, y, r, 1.15, slice('#EDBE6E', '#A8662A') + shape('M-15 2Q-17-14-3-16Q13-18 16-3Q19 12 6 16Q-1 20-8 15Q-15 12-15 2Z', '#D9CFB8') + shape('M-15 0Q-17-15-3-17Q13-19 16-4Q18 10 6 14Q-1 18-8 13Q-15 10-15 0Z', '#FFFFFF') + ell(0, -2, 8.5, 7.5, '#FFE3A0') + ell(-3, -5, 4, 2.2, '#FFFFFF', -20) + crumbs(5, 11, '#5A4A36', 1, 1, 1))).join(''),
  eggsinahole: () => [[-18, -9, -8], [18, 9, 8]].map(([x, y, r]) => at(x, y, r, 1.15, slice('#E2A74E', '#A8662A') + circ(0, 0, 14, '#A8662A') + circ(0, 0, 12.5, '#FFFFFF') + circ(0, 0, 7, '#F5A623') + circ(-2, -2, 2, '#FFD98A'))).join(''),
  eggsgrits: () => bowl('#F6EBCB', crumbs(26, 39, '#DCC68F', 0, 0, 1) + at(0, 1, 0, 0.8, friedEgg(-19, -6) + friedEgg(21, 6, 70))),
  sausagecasserole: () => casserole('#F9CF52', [[-24, -11], [3, -12], [27, -8], [-14, 9], [13, 10]].map(([x, y], i) => breadBit(x, y / 0.6, i * 3)).join('') + pile(7, 33, (x, y) => ell(x, y * 0.55, 8, 4.5, '#FFE58E'), 4, 3) + pile(9, 34, (x, y, i) => crumble(x, y * 0.55, i)) + shreds(6, 18)),
  tatertotcasserole: () => casserole('#F9A825', [-15, 0, 15].map((y) => [-27, -9, 9, 27].map((x) => tot(x, y, 90, 0.72)).join('')).join('') + pile(8, 32, (x, y, i) => bar(x, y * 0.55, 11, 2.8, '#FFC95C', i * 67) + baconBit(x + 5, y * 0.55 + 4, i))),
  hashbrowncasserole: () => casserole('#E8A53A', pile(30, 34, (x, y, i) => bar(x, y * 0.58, 15, 3.6, ['#FFE39A', '#F9B94A', '#FFF0BE', '#E39A34'][i % 4], i * 47)) + pile(10, 34, (x, y, i) => hamBit(x, y * 0.58, i))),
  bacononwhite: () => eggToast(line('M-30 13q5-5 10 0t10 0t10 0t10 0t10 0t10 0', '#A33B26', 7)),
  sausageonwhite: () => eggToast(bar(0, 13, 62, 10, '#6B3018', 0, 5)),
  hamonwhite: () => eggToast(layer(13, 7, '#EE8F92')),
  eggonwhite: () => sandwich(shape('M-33 1H33Q36 11 27 13Q14 9 2 13Q-14 9-26 14Q-36 11-33 1Z', '#FFFFFF') + ell(2, 5, 13, 5.5, '#F5A623') + line('M8 8V15', '#F5A623', 4)),
  hamenglish: () => eggy(muffinTop, '#E3B46A', 'ham'),
  eggenglish: () => stack(muffinTop, INSIDE.eggs + at(0, -7, 0, 1, cheddar), '#E3B46A'),
  turkeyenglish: () => stack(muffinTop, bar(0, 14, 84, 15, '#A8683C', 0, 7) + crumbs(12, 36, '#D9AC7C', 0, 14, 0.12) + cheddar + eggLayer, '#E3B46A'),
  baconbagel: () => eggy(bagelTop, '#C9853A', 'bacon'),
  sausagebagel: () => eggy(bagelTop, '#C9853A', 'sausage'),
  eggbagel: () => stack(bagelTop, INSIDE.eggs + at(0, -7, 0, 1, cheddar), '#C9853A'),
  steakbagel: () => eggy(bagelTop, '#C9853A', 'steak'),
  baconbiscuit: () => eggy(biscuitTop, '#E3B05A', 'bacon'),
  sausageeggbiscuit: () => eggy(biscuitTop, '#E3B05A', 'sausage'),
  hambiscuit: () => eggy(biscuitTop, '#E3B05A', 'ham'),
  sausagebiscuit: () => plainStack(biscuitTop, '#E3B05A', INSIDE.sausage, 14),
  chickenbiscuit: () => plainStack(biscuitTop, '#E3B05A', INSIDE.chicken, 9),
  baconcroissant: () => eggy(croissantTop, '#D98E36', 'bacon'),
  sausagecroissant: () => eggy(croissantTop, '#D98E36', 'sausage'),
  hameggcroissant: () => eggy(croissantTop, '#D98E36', 'ham'),
  hamcheesecroissant: () => plainStack(croissantTop, '#D98E36', INSIDE.ham + cheddar, 10),
  wafflesandwich: () => eggy(waffleTop, '#D9963F', 'sausage'),
  baconroll: () => burger(INSIDE.bacon + cheddar + eggLayer),
  baconburrito: () => wraps('#FBD85A', '#B5301F', '#F9A825'),
  hameggburrito: () => wraps('#FBD85A', '#EE7F86', '#F9A825'),
  steakburrito: () => wraps('#5E2D17', '#FBD85A', '#96582F'),
  potatoburrito: () => wraps('#FBD85A', '#7E3F20', '#FFF6D8'),
  beaneggburrito: () => wraps('#8A5434', '#FBD85A', '#F9A825'),
  bacontacos: () => eggTacos(baconBit),
  sausagetacos: () => eggTacos(crumble),
  potatotacos: () => eggTacos(potatoBit),
  baconeggquesadilla: () => eggWedges(baconBit),
  sausagequesadilla: () => eggWedges(crumble),
  hameggquesadilla: () => eggWedges(hamBit),
  baconpizza: () => whitePizza('#FBE6AE', scramble(11, 34, 0, 0) + pile(12, 36, baconBit, 2, -2)),
  gravypizza: () => whitePizza('#FBF3DF', pile(6, 30, (x, y, i) => ell(x, y, 11, 8, '#F8DC8C', i * 40)) + pile(14, 36, crumble, 1, -1)),
  strawberrypancakes: () => at(0, 0, 0, 1.08, flaps + pile(6, 22, berryCut, 1, -6)),
  blueberrypancakes: () => at(0, 0, 0, 1.08, flaps + pile(11, 30, blueberry, 1, -5) + butter(1, -7)),
  bananapancakes: () => FOODS.pancakes(),
  pbpancakes: () => at(0, 0, 0, 1.08, flaps + pb(1, -5, 1.1)),
  pancakeseggs: () => at(0, 20, 0, 0.72, pancakes) + at(0, -4, 0, 0.95, twoEggs),
  waffles: () => waffles + butter(15, 12),
  pbwaffles: () => waffles + pb(-17, -15, 0.85) + pb(15, 12, 0.95),
  strawberrywaffles: () => waffles + pile(7, 27, berryCut, 0, 0) + at(1, 0, 0, 1.15, cream(0, 0)),
  waffleseggs: () => waffle(-14, 18, 27) + waffle(17, 22, 25) + at(0, -4, 0, 0.95, twoEggs),
  strawberryfrench: () => frenchSlices + pile(6, 22, berryCut, 0, 2),
  frencheggs: () => at(0, 21, 0, 0.72, frenchSlices + butter(12, 4)) + at(0, -3, 0, 0.95, twoEggs),
  stuffedfrench: () => sandwich(shape('M-33-1H33Q36 8 32 15H-32Q-36 8-33-1Z', '#FFFFFF') + line('M-26 8Q-12 4 0 8T26 8', '#DDE3E6', 2.4), '#EDB656', '#A8662A') + crumbs(7, 13, '#8A4E20', -24, -26, 0.4) + crumbs(7, 13, '#8A4E20', 20, 5, 0.4),
  frenchcasserole: () => casserole('#E9AE4C', pile(17, 34, breadBit) + crumbs(20, 32, '#8A4E20', 0, 0, 0.6)),
  hamhash: () => hash(hamBit, 7),
  sausageskillet: () => skillet(circ(0, 0, 41, '#C07A2A') + pile(26, 40, (x, y, i) => bar(x, y, 19, 4, ['#F3C766', '#D9963A', '#FBE09A'][i % 3], i * 47)) + scramble(5, 27, 0, 0) + pile(8, 34, crumble, 3, 1) + shreds(6, 24)),
  baconskillet: () => skillet(hash(baconBit, 6, shreds(8, 36) + lowEggs)),
  steakhash: () => hash(steakBit, 5),
  smokedskillet: () => skillet(pile(20, 41, potatoBit) + pile(9, 36, smokedCoin, 2, 0) + shreds(12, 32)),
  beefhash: () => hash(crumble, 9),
  loadedhashbrowns: () => FOODS.hashbrowns() + shreds(10, 28) + pile(8, 31, (x, y, i) => baconBit(x, y * 0.8, i), 2, 2) + at(0, 0, 0, 1.2, cream(0, 0)),
  homefrieseggs: () => at(0, 21, 0, 0.72, FOODS.roasted()) + at(0, -3, 0, 0.97, twoEggs),
  potatopancakes: () => [[-22, -18], [23, -14], [-1, 23]].map(([x, y]) => circ(x, y + 3, 24, '#8E5420') + circ(x, y, 24, '#B9742A') + circ(x, y, 21, '#E3A64A') + pile(12, 18, (a, b, i) => bar(a, b, 11, 2.6, ['#F6CF74', '#C98A34', '#FBE09A'][i % 3], i * 47), x, y)).join('') + at(0, 0, 0, 1.25, cream(0, 0)),
  hamburgergravy: () => at(0, 0, 0, 1.03, toastSlices) + gravy('#E2C79C') + pile(15, 29, crumble, 0, -2),
  gravyhashbrowns: () => FOODS.hashbrowns() + at(0, 1, 0, 0.94, gravy('#FFFCF2')) + pile(10, 26, crumble, 0, -1) + crumbs(8, 28, '#4A3A30', 2, 0, 0.8),
  biscuitseggs: () => [-21, 21].map((x) => circ(x, 25, 21, '#B9772E') + circ(x, 21, 21, '#E3AC55') + circ(x, 20, 17, '#F5D493') + ell(x - 3, 17, 8, 4, '#E8B866', -15)).join('') + at(0, -3, 0, 0.97, twoEggs),
  sausageblanket: () => link(-21, -19, -24) + link(21, -15, -24) + link(-19, 14, -24) + link(20, 20, -24),
  bananaoatmeal: () => oats(pile(6, 24, banana)),
  blueberryoatmeal: () => oats(pile(12, 25, blueberry)),
  cinnamonoatmeal: () => oats(crumbs(34, 27, '#9A5A24', 0, 0, 1) + butter(0, 0)),
  creamofwheat: () => bowl('#FBEBC4', line('M-28 6Q-30-22-4-26Q24-26 26-2Q22 20 0 20Q-14 16-12 2', '#EBD49C', 4) + butter(3, -3)),
  cheesegrits: () => bowl('#FFD25E', crumbs(30, 38, '#FFF0B8', 0, 0, 1) + shreds(15, 24)),
  cheerios: () => bowl('#FFFFFF', pile(20, 38, oatRing)),
  cornflakes: () => bowl('#FFFFFF', pile(17, 36, flake)),
  ricekrispies: () => bowl('#FFFFFF', `<g stroke="#C99A54" stroke-width="1.2">${pile(42, 38, (x, y, i) => ell(x, y, 5, 3, i % 3 ? '#F6DDA6' : '#EBC584', i * 53))}</g>`),
  yogurtstrawberry: () => yogurt(pile(6, 23, berryCut)),
  yogurtbanana: () => yogurt(pile(6, 24, banana)),
  parfait: () => at(0, 0, 0, 0.94, parfaitGlass(-23) + parfaitGlass(23)),
  pbsmoothie: () => smoothie('#D9AE74', '#F3DDB4', banana(-18, -36)),
  strawberrysmoothie: () => smoothie('#F0899A', '#FBC6CC', at(-18, -36, 0, 1, berry(0, 0, 0))),
  cottagestrawberry: () => bowl('#F1EEE2', curds(26, 38) + pile(6, 21, berryCut)),
  cottagetomato: () => [0, 1, 2, 3, 4].map((i) => { const a = 0.35 + i * 0.6; return tomato(Math.cos(a) * 31, Math.sin(a) * 31); }).join('') + at(-2, -11, 0, 1, curds(24, 30)) + crumbs(7, 24, '#5A4A36', -2, -11, 1),
  pbbananatoast: () => FOODS.pbtoast() + [[-26, -15], [-12, -17], [-21, 0], [10, 0], [25, 2], [9, 16], [23, 18]].map(([x, y]) => banana(x, y)).join(''),
  cheesetoast: () => [[-18, -8, -8], [18, 8, 8]].map(([x, y, r]) => at(x, y, r, 1.15, slice('#F0CD8C', '#A8662A') + shape('M-19-12Q-20-21-9-21H9Q20-21 18-10V16Q19 25 13 23Q9 17 5 20Q0 27-5 21Q-10 16-14 21Q-20 22-18 14Z', '#F9A825') + ell(-6, -8, 6, 4, '#FFC95C', -20) + ell(7, 3, 5, 3.4, '#FFC95C', 20) + ell(-5, 9, 3.4, 2.4, '#D9801E'))).join(''),
  pbbagel: () => [[-20, -13], [20, 14]].map(([x, y]) => ring(x, y, 18, '#F6E3BC', '#C9853A') + `<circle cx="${x}" cy="${y}" r="18" fill="none" stroke="#A9682A" stroke-width="12"/>` + [0, 1, 2, 3, 4, 5].map((i) => at(x + Math.cos(i * 1.05) * 18, y + Math.sin(i * 1.05) * 18, i * 60 + 45, 1, line('M-5 1Q-2-5 1 0T6-1', '#E8B878', 2.6))).join('')).join(''),

  tots: () => pile(14, 37, (x, y, i) => tot(x, y, i * 47)),
  crackers: () => [[-20, -19, -10], [21, -15, 12], [-16, 20, 8], [22, 22, -8]].map(([x, y, r]) => cracker(x, y, r)).join(''),
  pickle: () => [-24, 0, 24].map((y, i) => at((i % 2) * 5 - 2, y * 0.95, -10, 1, shape('M-42 0Q-38-12-18-11H20Q40-11 42 1Q38 12 18 11H-20Q-40 12-42 0Z', '#4F7A2A') + shape('M-38-1Q-32-8-16-7.5H18Q34-7 38 0Q32 5 17 5H-18Q-34 6-38-1Z', '#C3D37A') + [-24, -12, 0, 12, 24].map((x, k) => ell(x, k % 2 ? 1 : -3, 3, 1.5, '#F3F2C4')).join(''))).join(''),
  cornbread: () => [[-14, -14, -8], [15, 17, 7]].map(([x, y, r]) => at(x, y, r, 1, bar(0, 5, 47, 45, '#D9A02E', 0, 5) + bar(0, -1, 47, 42, '#F9CE55', 0, 5) + bar(0, -2, 41, 36, '#E9A83A', 0, 5) + crumbs(16, 20, '#FFE08A', 0, -2, 1) + crumbs(5, 16, '#B9742A', 3, 0, 1))).join('') + butter(15, 14),
  cabbage: () => pile(24, 37, (x, y, i) => at(x, y, i * 63, 1, shape('M-15-2Q-8-9 1-6Q10-10 15-1Q9 7 0 4Q-9 9-15-2Z', ['#E3E6A6', '#C3CF78', '#F3F1CC'][i % 3]) + line('M-9-1Q0-4 9 0', i % 3 ? '#A3AE58' : '#A8662A', 2))) + crumbs(7, 32, '#5A4A36', 0, 0, 1),
  stuffing: () => pile(26, 39, (x, y, i) => bar(x, y, 15, 14, '#8E5A28', i * 41, 4) + bar(x - 0.6, y - 0.9, 11, 10, ['#DDA85C', '#C98A42', '#EBC27C'][i % 3], i * 41, 3)) + pile(12, 36, (x, y, i) => ell(x, y, 3.6, 1.9, '#5E8F36', i * 50), 3, 2),

  turkeymelt: () => sandwich(layer(10, 7, '#D9AE8C') + meltHalf(PALE), ...GRILLED),
  turkeyclub: () => clubHalf(-23, -3, -6) + clubHalf(23, 7, 6),
  turkeybagel: () => plainStack(bagelTop, '#C9853A', wave(15, '#D9AE8C', 10) + wave(13, '#F0D2B8', 2.5) + shape('M-42 1H42Q46 9 36 11Q20 7 4 12Q-14 7-34 11Q-46 9-42 1Z', '#FFFFFF'), 9),
  turkeysub: () => sub(wave(11, '#D9AE8C') + wave(9.5, '#F0D2B8', 2.4)),
  turkeysalad: () => greens(fan(-14, -14, 0, '#C99A78', '#EBCBAE') + cucumber(25, -20) + cucumber(33, -2) + cucumber(-30, 18) + shreds(8, 14, 16, 22) + pile(8, 25, baconBit, 4, 8) + ranch),
  turkeygravy: () => openFace('#EBCBAE', '#B98A66', '#C98F3C'),
  turkeyburger: () => burger(lettuce + patty('#A8683C') + crumbs(12, 38, '#D9AC7C', 0, 15, 0.1) + meltBun(PALE)),
  turkeychili: () => bowl('#C4572E', bits(14, 34, bean, (x, y) => circ(x, y, 5.5, '#C9935E')) + shreds(9, 15)),
  turkeycroissant: () => plainStack(croissantTop, '#D98E36', wave(17, '#D9AE8C') + shape('M-41 6H41L26 14L10 8L-8 16L-24 8Z', PALE) + ruffle(5), 10),
  italiansub: () => sub(wave(6, '#EE8F92', 7) + wave(12, '#A8322A', 7) + pile(7, 34, (x, y) => circ(x, 13 + y * 0.06, 1.3, '#F3C4B4'))),
  hamsub: () => hoagie(wave(9, '#EE8F92', 11) + wave(-8, '#EE8F92', 11) + whiteMelt),
  hamcroissant: () => FOODS.hamcheesecroissant(),
  hamsliders: () => sliders(wave(16, '#EE8F92', 11) + meltBun(PALE)),
  hamquesadilla: () => cheesyWedges + pile(8, 18, hamBit, 0, 2),
  hamwrap: () => wraps('#EE8F92', '#8CC25A', PALE),
  hampotato: () => at(0, 0, 0, 1.03, spud(shreds(12, 20) + pile(9, 24, (x, y, i) => hamBit(x, y * 0.6, i)))),
  hampeapasta: () => tubes(13, 40, ['#EADBB0', '#D2B67A', '#FFF6DA', '#F6E6BC', '#B9985A']) + pile(8, 35, hamBit, 2, 2) + pile(11, 38, pea, -2, -2),
  hampockets: () => { const o = ell(3, 16, 20, 7, '#F9A825') + ell(-8, 17, 8, 5, '#EE8F92'); return pocket(-3, -22, -5, o) + pocket(3, 22, -5, o); },
  hamfriedrice: () => friedRice(hamBit, 9),
  hamcrackers: () => [[-21, -20, -8], [21, -18, 8], [-19, 21, 6], [22, 22, -8]].map(([x, y, r]) => cracker(x, y, r, circ(0, 0, 13.5, '#D9737A') + circ(0, 0, 12, '#F09A9C') + bar(1, 0, 16, 16, '#F9A825', 14, 2) + bar(0, -1, 11, 3, '#FFC95C', 14))).join(''),
  hammacsalad: () => elbows(17, 40, WHITE) + pile(9, 35, hamBit, 2, 1) + pile(6, 35, cube('#F9A825', 7), -4, -3) + pile(7, 36, (x, y, i) => bar(x, y, 7, 5, '#9CCB62', i * 40, 2), 3, -4),
  bologna: () => sandwich(ell(0, 11, 37, 6.5, '#8E4A34') + ell(0, 9.5, 36, 5, '#E59A8C') + shape('M-34 0H34L24 9L12 3L-4 10L-18 3Z', '#F9A825') + line('M-28 10q5-3 10 0t10 0t10 0t10 0t10 0', '#FFD23B', 2)),
  salamisand: () => sandwich(folds(11, '#A8322A', '#E59482') + layer(5, 5, PALE) + leaf(0)),
  roastbeef: () => sandwich(folds(11, '#7E4034', '#CF8478') + layer(5, 5, PALE) + leaf(0)),
  frenchdip: () => at(-2, -17, -6, 0.88, hoagie(pile(14, 24, (x, y, i) => bar(x * 1.5, y * 0.45, 22, 7, ['#7E4034', '#A8604E', '#8E4C3A'][i % 3], i * 31 % 50 - 25, 3)) + at(0, -5, 0, 0.8, whiteMelt))) + cup(12, 26, '#7A4218', 22) + line('M4 20Q12 15 20 20', '#B9783C', 2.5),
  beefcheddar: () => burger(pile(16, 38, (x, y, i) => bar(x, 12 + y * 0.2, 26, 7, ['#7E4034', '#A8604E', '#C98474'][i % 3], i * 23 % 36 - 18, 3)) + shape('M-40-5H40L30 5L18-1L4 8L-12 0L-26 6Z', '#F9A825')),
  beefgravy: () => openFace('#B5695A', '#6B3428', '#4A2612'),
  beefwrap: () => wraps('#9C5548', '#F9A825', '#8CC25A'),
  steaksalad: () => greens(cucumber(-30, -14) + cucumber(-22, -30) + cucumber(30, 16) + shreds(8, 14, -18, 24) + fan(6, -4, 24, '#4A2210', '#B0604E') + at(2, 22, 0, 0.7, ranch)),
  steakquesadilla: () => meatyWedges(steakStrip),
  steaktacos: () => filledTacos(steakStrip),
  steaksandwich: () => sandwich(pile(11, 26, (x, y, i) => steakStrip(x, 6 + y * 0.2, i)), ...TOAST),
  steakrice: () => riceBowl(at(-13, 3, 0, 1, fan(0, 0, 8, '#4A2210', '#B0604E')) + floret(23, -20) + floret(29, 3) + floret(16, 20)),
  beefnoodlesoup: () => bowl('#9A5A24', line('M-30-12q9-12 18 0t18 0t18-2M-26 14q9-12 18 0t18 0t16-2M-14-28q8-9 16 0t14 0M-12 30q8-9 16 0t12 0', '#F3D48E', 6) + bits(10, 32, steakBit, coin(6.5), (x, y) => line(`M${P(x - 5)} ${P(y)}q5-7 10 0`, '#7DB24F', 4.5))),
  baconburger: () => burger(patty('#6B3018') + meltBun('#F9A825') + line('M-44 2q8-8 16 0t16 0t16 0t16 0t16 0t8 0', '#A33B26', 8) + line('M-44 1q8-8 16 0t16 0t16 0t16 0t16 0t8 0', '#F0B690', 2.2)),
  sliders: () => sliders(patty('#6B3018') + meltBun('#F9A825')),
  bunless: () => at(0, 3, 0, 1, pile(6, 34, (x, y, i) => at(x, y * 0.9, i * 70, 1.1, shape('M-15 0Q-14-9-6-8Q0-14 7-8Q16-8 15 1Q14 9 6 8Q-1 13-7 8Q-15 9-15 0Z', i % 2 ? '#7DB24F' : '#A3CF6E') + line('M-9 0H9', '#CBE6A0', 1.8)), -8, -2)) + circ(-9, 0, 29, '#40200F') + circ(-9, -2, 28, '#6E391C') + crumbs(9, 26, '#9A5C36', -9, -2, 1) + at(-9, -2, 9, 1, shape('M-21-20H20L22 19L9 21L4 27L-2 21H-20Z', '#F9A825')) + line('M-23-6l7-6l7 9l7-9l7 9M-22 8l7-6l7 9l7-9l7 9', '#FFE04F', 3) + tomato(32, -16) + tomato(31, 15),
  pizzaburger: () => burger(patty('#6B3018') + shape('M-44 0H44Q46 10 36 13Q30 6 22 12Q14 18 8 9Q-4 6-10 14Q-18 18-24 8Q-34 14-42 9Z', '#C4321F') + shape('M-42-6H42Q42 2 32 3L26 9L18 1Q4 5-4 1L-12 8L-20 1Q-36 5-42-6Z', '#FFF8E0')),
  beefquesadilla: () => meatyWedges(crumble),
  tacosalad: () => pile(9, 42, (x, y, i) => { const a = i * 0.7; return at(Math.cos(a) * 35, Math.sin(a) * 35, a * 57.3 + 90, 1, '<path d="M0-14L13 10H-13Z" fill="#F2BE4E" stroke="#CF912C" stroke-width="2.5" stroke-linejoin="round"/>'); }) + leaves(9, 25) + pile(12, 21, beef, 0, 1) + shreds(11, 21) + bits(5, 28, (x, y) => sq(x, y, 9, '#E0452F', 20)) + cream(0, -2),
  burgermac: () => elbows(18, 41) + pile(14, 37, crumble, 1, 2),
  tacorice: () => riceBowl(pile(13, 17, beef, -17, 5) + pile(11, 13, kernel, 18, -15) + shreds(9, 13, 18, 14) + cream(2, 2)),
  beefaroni: () => elbows(18, 41, ['#A8301C', '#94301A', '#EE8A5A', '#E0683C']) + pile(13, 37, crumble, 1, 2) + shreds(7, 18),
  vegbeefsoup: () => bowl('#A84A22', bits(20, 35, crumble, cube('#F3DA94', 12), pea, coin(6), kernel)),
  burgersoup: () => bowl('#F5BE58', pile(7, 32, cube('#FBE7A6', 12)) + pile(11, 33, crumble, 3, 2) + shreds(9, 14)),
  meatballnoodles: () => circ(0, 0, 46, '#A8733C') + curls(15, 38, ['#F8DD94', '#F1CC74', '#B07A34']) + at(0, 1, 0, 0.78, gravy('#B9813F')) + [[-16, -11], [12, -14], [-4, 7], [21, 7], [-22, 12]].map(([x, y]) => ball(x, y, 10.5)).join('') + line('M-9 1Q-4-4 1 1M7-20Q12-25 17-20', '#C98F58', 2.5),
  chilimac: () => elbows(15, 41, ['#8E3A1C', '#8A4418', '#F3B056', '#E39440']) + bits(14, 36, bean, (x, y) => circ(x, y, 5, '#6B2412')) + shreds(11, 17),
  taquitos: () => [-29, -10, 9, 28].map((y, i) => at((i % 2) * 4 - 2, y, -5, 1, bar(0, 1, 80 - Math.abs(i - 1.5) * 10, 16, '#C98A3D', 0, 7) + bar(0, 0, 78 - Math.abs(i - 1.5) * 10, 12.5, '#F5CF82', 0, 6) + line('M-27 3Q0 6 26-3', '#D9A24E', 2.2) + ell(-18, -2, 5, 2.4, '#D9A24E') + ell(9, -3, 4, 2, '#D9A24E') + ell(36 - Math.abs(i - 1.5) * 5, 0, 4.4, 6.4, '#C98A3D') + ell(36.5 - Math.abs(i - 1.5) * 5, 0, 2.8, 4.4, '#6B3018'))).join('') + shreds(12, 20, -4, 0) + at(-4, 0, 0, 1.05, cream(0, 0)),
  bacongc: () => sandwich(baconHalf + shape('M-33 0H33V5L26 11L18 5H-6L-14 13L-22 5H-33Z', '#F9A825'), ...GRILLED),
  baconmac: () => elbows(17, 41) + pile(10, 37, baconBit, 1, 2),
  baconquesadilla: () => meatyWedges(baconBit),
  friedeggsand: () => eggToast(''),
  eggfriedrice: () => friedRice((x, y, i) => ell(x, y, 9, 6.5, i % 2 ? '#F7CF4E' : '#FBE084', i * 50), 7),
  deviledeggs: () => [0, 1, 2, 3, 4, 5].map((i) => { const a = i * 1.047 + 0.5; return at(Math.cos(a) * 32, Math.sin(a) * 32, a * 57.3 + 90, 1, ell(0, 1, 14, 17.5, '#CFC5B0') + ell(0, 0, 13, 16.5, '#FFFFFF') + [[0, -5], [-5, 1], [5, 1], [0, 6], [0, 0]].map(([x, y]) => circ(x, y, 4.6, '#F5B52E')).join('') + circ(0, -1, 3, '#FFDC78') + crumbs(4, 7, '#C4432B', 0, 0, 1)); }).join('') + [-7, 1, 9].map((y) => at(0, y, -8, 1, bar(0, 0, 27, 11, '#D9737A', 0, 5) + bar(0, -1, 25, 7.5, '#F3A5A6', 0, 4))).join(''),
  ramenegg: () => bowl('#D98E36', line('M-34-10q5-9 10 0t10 0t10 0t10 0t10 0t10 0M-36 2q5-9 10 0t10 0t10 0t10 0t10 0t10 0t8 0M-34 14q5-9 10 0t10 0t10 0t10 0t10 0t10 0M-26 26q5-9 10 0t10 0t10 0t10 0t8 0M-24-22q5-9 10 0t10 0t10 0t10 0t8 0', '#A8662A', 7) + line('M-34-10q5-9 10 0t10 0t10 0t10 0t10 0t10 0M-36 2q5-9 10 0t10 0t10 0t10 0t10 0t10 0t8 0M-34 14q5-9 10 0t10 0t10 0t10 0t10 0t10 0M-26 26q5-9 10 0t10 0t10 0t10 0t8 0M-24-22q5-9 10 0t10 0t10 0t10 0t8 0', '#FBE29C', 4.6) + [[-13, -10, -25], [14, 12, 20]].map(([x, y, r]) => at(x, y, r, 1, ell(0, 0, 13.5, 17, '#FFFFFF') + circ(0, 2, 8.4, '#E8A41E') + circ(0, 2, 6.8, '#FFCB45'))).join('')),
  cobb: () => leaves(9, 38) + ([[-27, '#D9A05A', '#F6E3BE'], [27, '#F9A825', '#FFC95C']].map(([x, c, hi]) => pile(8, 17, (a, b, i) => bar(x + a * 0.45, b * 1.25, 11, 7, c, i * 47, 2) + bar(x + a * 0.45, b * 1.25 - 1, 7, 3, hi, i * 47, 1.5))).join('') + pile(10, 19, (a, b, i) => baconBit(-10 + a * 0.4, b * 1.6, i)) + [-22, 0, 22].map((y) => ell(8, y, 8.5, 10.5, '#FFFFFF') + circ(8, y + 1, 5, '#F5B52E')).join('') + [[-2, 39], [0, -39]].map(([x, y]) => tomatoWedge(x, y, 0)).join('')),
  pepperonigc: () => sandwich([-22, -7, 8, 23].map((x) => ell(x, 12, 8, 4, '#A8281A')).join('') + layer(8, 5, '#D9472B') + shape('M-33 0H33V4L26 10L18 4H-6L-14 13L-22 4H-33Z', '#FFF8E0'), ...GRILLED),
  mozzsticks: () => stick(-17, -27, -12) + stick(-12, -9, -8, 50) + stick(-20, 9, -12) + stick(-10, 27, -6) + at(25, -23, 30, 1, stick(0, 0, 0, 30) + shape('M-13-6Q-18-7-20-3Q-27-2-28 1Q-22 2-20 4Q-16 7-13 6Z', '#FFFFFF')) + cup(28, 10, '#C4321F', 17),
  broccolisoup: () => bowl('#F7B441', line('M-30 8Q-32-24-4-28Q26-28 30-2', '#FFD27A', 4) + [[-16, -14], [14, -17], [2, 6], [-22, 14], [24, 10], [2, 27]].map(([x, y]) => floret(x, y - 3, 0.75)).join('') + shreds(6, 24, 2, -3)),
  beantacos: () => filledTacos((x, y) => ell(x, y + 1, 10, 7, '#A06C4A') + ell(x - 1, y - 1, 7, 3, '#C6946C'), '#F5C04A', '#D0902A'),
  beannachos: () => nachos((x, y, i) => ell(x * 1.1, y * 1.1, 9, 6.5, '#96623F', i * 40) + ell(x * 1.1 - 1, y * 1.1 - 1, 5.5, 2.6, '#C08D64', i * 40)),
  beanbowl: () => riceBowl(pile(13, 17, pinto, -17, 5) + pile(11, 13, kernel, 18, -15) + shreds(9, 13, 18, 14) + cream(2, 2)),
  hambeansoup: () => bowl('#E3BE80', bits(20, 35, (x, y, i) => ell(x, y, 7.5, 5, '#C9A768', i * 50) + ell(x, y - 0.6, 6.4, 4, '#FFFBEC', i * 50), hamBit, (x, y, i) => (i % 2 ? coin(6)(x, y) : ell(x, y, 7, 4.6, '#FFF6DC', i * 40)))),
  chilidogs: () => [-18, 18].map((y) => hotdog(y, pile(15, 30, (x, b, i) => circ(x, b * 0.17, 5.5, ['#8E3218', '#6B2412', '#A8482A'][i % 3])) + pile(9, 28, (x, b, i) => bar(x, b * 0.16, 10, 2.8, i % 2 ? '#F5A83A' : '#FFC95C', i * 67)))).join(''),
  pigsblanket: () => [[-21, -19], [21, -15], [-19, 14], [20, 20]].map(([x, y]) => link(x, y, -24, '#B9432B', '#EE8A6E')).join(''),
  hotdogmac: () => elbows(18, 41) + pile(10, 36, dogCoin, 1, 2),
  sausagesub: () => hoagie(bar(0, 0, 82, 26, '#B5351F') + bar(0, 0, 84, 17, '#7E3F20') + line('M-34-3Q0-7 32-3', '#B9754A', 3) + line('M-24 6l5-11M-8 6l5-11M8 6l5-11M24 6l5-11', '#5E2D17', 2.4) + line('M-34-8Q-24 4-14-7Q-2 6 12-7Q22 5 34-6', '#FFF3C8', 5)),
  brats: () => [-18, 18].map((y) => hotdog(y, bar(0, 0, 95, 17, '#A8703E') + bar(0, -1, 90, 12, '#D9A66C') + line('M-30 4l5-9M-12 4l5-9M6 4l5-9M24 4l5-9', '#8E5428', 2.4) + line('M-36 1q6-7 12 0t12 0t12 0t12 0t12 0t10 0', '#E3B020', 3.4))).join(''),
  smokedsand: () => hoagie(shape('M-41-12H41L30-2L16-9L2 0L-14-8L-28 0Z', PALE) + [-30, -15, 0, 15, 30].map((x) => at(x, 1, 0, 1.15, smokedCoin(0, 0))).join('') + line('M-36 3q6-7 12 0t12 0t12 0t12 0t12 0t10 0', '#FFD23B', 3.6)),
  sausagepotato: () => pile(20, 42, potatoBit) + pile(10, 36, smokedCoin, 2, 0) + shreds(12, 30),
  redbeans: () => FOODS.rice() + shape('M-34-2Q-32-28-4-30Q30-30 34-4Q34 24 4 28Q-30 28-34-2Z', '#A8482A') + pile(10, 27, bean) + pile(6, 26, smokedCoin, 3, 1),
  tunamelt: () => sandwich(pile(14, 28, (x, y, i) => circ(x, 10 + y * 0.12, 5, i % 2 ? '#E3CDB0' : '#CFAF8C')) + shape('M-33 0H33V4L26 11L18 4H-6L-14 13L-22 4H-33Z', '#F9A825'), ...GRILLED),
  tunacrackers: () => [0, 1, 2, 3, 4].map((i) => { const a = i * 1.257 + 0.3; return at(Math.cos(a) * 34, Math.sin(a) * 34, 0, 0.72, cracker(0, 0, a * 57.3)); }).join('') + circ(0, 1, 23, '#B9946C') + pile(20, 21, tuna) + bits(6, 18, (x, y, i) => bar(x, y, 6, 3.6, '#8CC25A', i * 40, 1.5)),
  tunapasta: () => elbows(17, 40, WHITE) + pile(11, 36, tuna, 2, 2) + pile(11, 38, pea, -2, -2),
  fishsandwich: () => burger(lettuce + bar(0, 11, 84, 18, '#A8662A', 0, 4) + bar(0, 10, 80, 14, '#EBB057', 0, 3) + crumbs(14, 36, '#FBE2A6', 0, 11, 0.12) + shape('M-42-3H42L30 9L16 1L-6 11L-20 1Z', '#F9A825') + line('M-36-5Q-28 2-20-5T-4-5T12-5T28-5T38-5', '#FFFDF2', 5)),
  fishsticks: () => [-27, -9, 9, 27].map((y, i) => stick(-10 + (i % 2) * 3, y, -4, 58 - Math.abs(i - 1.5) * 6)).join('') + cup(31, 2, '#FFFDF2', 16) + bits(5, 8, (x, y) => circ(31 + x, 2 + y, 1.6, '#6B8F3A')),
  fishtacos: () => filledTacos(fillet),
  popshrimp: () => pile(17, 37, (x, y, i) => circ(x, y + 1, 10.5, '#A8662A') + circ(x, y, 9.4, i % 2 ? '#E8AE52' : '#DD9A40') + crumbs(4, 7, '#FBE2A6', x, y, 1)) + lemon(30, 27),
  salmonpatties: () => [[-22, -17], [23, -13], [-2, 23]].map(([x, y]) => circ(x, y + 3, 24, '#8E5420') + circ(x, y, 24, '#C07A3A') + circ(x, y, 20.5, '#E39A68') + pile(9, 17, (a, b, i) => ell(a, b, 4, 2.6, ['#F7B99A', '#A8602C', '#FBE2A6'][i % 3], i * 47), x, y)).join(''),
  lemontilapia: () => at(-2, -2, -10, 1, ell(4, 6, 46, 24, '#FFE08A') + shape('M-46 2Q-42-18-20-21Q10-26 34-12Q48-4 44 5Q30 18 4 20Q-36 24-46 2Z', '#C98F48') + shape('M-42 1Q-38-15-19-18Q10-22 32-10Q44-3 40 3Q28 14 4 16Q-34 20-42 1Z', '#FFFAEC') + line('M-32 1Q0-6 34-2M-24-10Q-14-6-10-3M-4-15Q4-10 8-6M14-14Q22-9 24-5M-22 10Q-14 5-10 0M2 12Q8 6 10 1', '#DDB876', 3) + crumbs(14, 32, '#C98232', 0, 0, 0.45)) + at(-10, -6, 0, 0.85, lemon(0, 0) + line('M0-9V9M-8-4L8 4M-8 4L8-4', '#F2D24B', 1.6)) + at(20, 21, 0, 0.95, lemon(0, 0) + line('M0-9V9M-8-4L8 4M-8 4L8-4', '#F2D24B', 1.6)),
  shrimprice: () => friedRice((x, y, i) => at(x, y, i * 80, 0.78, line('M-7 9A11 11 0 1 1 9 6', '#E8694C', 10) + line('M-7 9A11 11 0 1 1 9 6', '#F9A98E', 5)), 6),
  chickensalad: () => sandwich(pile(13, 28, (x, y, i) => bar(x, 7 + y * 0.14, 11, 9, i % 2 ? '#FFF6E0' : '#EBD3A8', i * 41, 3)) + pile(5, 26, (x, y, i) => bar(x, 8 + y * 0.12, 5, 3.6, '#8CC25A', i * 40, 1.5)) + leaf(0)),
  nuggets: () => pile(10, 35, nugget, -3, -3) + cup(24, 25, '#FFFDF2', 17) + bits(4, 8, (x, y) => circ(24 + x, 25 + y, 1.3, '#6B8F3A')),
  snackwraps: () => [[-6, -18], [4, 20]].map(([x, y]) => at(x, y, -8, 1, roll(0, 0, 0, ['#8CC25A', '#A3CF6E', '#F9A825']) + at(31, 1, 0, 0.8, nugget(2, 0, 0)) + line('M27-11q5 3 8-1', '#8CC25A', 4) + line('M28 13l9-3', '#F9A825', 3))).join(''),
  grilledchicksand: () => burger(lettuce + bar(0, 12, 88, 17, '#A8622A', 0, 7) + bar(0, 11, 84, 13, '#E3AC66', 0, 6) + line('M-28 16l6-10M-10 16l6-10M8 16l6-10M26 16l6-10', '#7A4218', 3.6) + shape('M-42-3H42L30 6L16-1L-6 8L-20-1Z', PALE)),
  cbrwrap: () => wraps('#F2D9A8', '#A33B26', '#8CC25A'),
  chickensaladbowl: () => greens(fan(0, -6, 0, '#B9742A', '#F2D9A8') + tomatoWedge(-30, -14, 40) + tomatoWedge(31, -12, -40) + tomatoWedge(-26, 16, -30) + cucumber(22, 24) + cucumber(32, 8) + shreds(9, 13, -3, 25)),
  caesar: () => greens(fan(-6, -8, -12, '#B9742A', '#F2D9A8') + [[27, -20], [32, 2], [18, 18], [-6, 27], [-28, 18], [-32, -10], [4, -34]].map(([x, y], i) => sq(x, y, 13, '#A8662A', i * 37) + sq(x - 0.5, y - 0.8, 9.5, '#EBC078', i * 37)).join('') + pile(9, 34, (x, y, i) => bar(x, y, 11, 3.4, '#FFF8DC', i * 67, 1), 4, 4)),
  chickenricesoup: () => bowl('#EFC04E', pile(18, 37, (x, y, i) => ell(x, y, 4.6, 2.2, '#FFFBEC', i * 53)) + bits(11, 32, chickenBit, coin(6.5), (x, y) => line(`M${P(x - 5)} ${P(y)}q5-7 10 0`, '#6FAE45', 4.5))),
  chickparmsub: () => hoagie(bar(0, 0, 88, 32, '#A8662A', 0, 12) + bar(0, -1, 84, 27, '#E3A64A', 0, 11) + crumbs(16, 39, '#FBE2A6', 0, 0, 0.3) + shape('M-32-5Q-18-13 0-9Q20-13 32-4Q35 8 22 8Q4 12-14 8Q-34 10-32-5Z', '#C4321F') + at(0, -1, 0, 0.72, whiteMelt)),
  porkfritter: () => burger(at(0, 10, 0, 1, bar(0, 0, 99, 13, '#A8662A', 0, 6) + bar(0, -1, 95, 9, '#E2A244', 0, 4)) + crumbs(16, 43, '#FBE2A6', 0, 9, 0.07) + [-24, 0, 24].map((x) => bar(x, 0, 20, 5, '#6B8F3A') + bar(x, -0.6, 16, 2, '#B5C96A')).join('') + line('M-38-5q6 5 12 0t12 0t12 0t12 0t12 0t12 0', '#FFD23B', 3)),
  marinara: () => strands('#DDA94A', '#F6D98C') + at(0, 0, 0, 1.08, sauce) + line('M-16-8Q-4-18 10-12M-14 8Q2 16 16 4', '#DB5A3C', 4) + crumbs(16, 20, '#FFF6D8', 0, 0, 1),
  creamypenne: () => tubes(16, 40, ['#E07E4E', '#C4682E', '#F9C98E', '#F3AE74', '#A8501E']) + crumbs(16, 34, '#FFF6D8', 0, 0, 1),
  ravioli: () => circ(0, 0, 46, '#B5351F') + [[-20, -22, -8], [20, -20, 10], [-24, 16, 6], [17, 20, -10], [-2, -1, 4]].map(([x, y, r]) => at(x, y, r, 1, `<rect x="-14.5" y="-14.5" width="29" height="29" rx="3" fill="#F3CF7E" stroke="#D9A650" stroke-width="3" stroke-dasharray="3 2"/>` + bar(0, 0, 18, 18, '#FBE5A8', 0, 6))).join('') + shape('M-13-6Q-10-15 0-12Q12-15 14-3Q16 9 5 11Q-5 16-11 8Q-17 3-13-6Z', '#D9472B') + line('M-27-20q6-5 12 1M16-20q7-3 9 4M-28 18q7 4 9-3M14 23q7 0 10-6', '#D9472B', 6) + crumbs(14, 36, '#FFF6D8', 0, 0, 1),
  tortellini: () => ell(0, 2, 47, 44, '#F7DD8A') + pile(11, 36, tortellino) + crumbs(14, 36, '#FFFDF2', 0, 0, 1) + butter(2, 0),
  italianpasta: () => tubes(12, 40, ['#EBD79A', '#C98F3A', '#FBE5A8', '#F3CF7E', '#9A5F1E']) + pile(5, 32, (x, y) => circ(x, y, 9, '#8E2A1E') + circ(x, y, 7.4, '#C4483A') + crumbs(4, 6, '#F3C4B4', x, y, 1), -2, 2) + pile(6, 36, cube('#FFFFFF', 10), 4, -3) + [[-24, -24], [28, 12], [-12, 32]].map(([x, y]) => cucumber(x, y)).join('') + [[24, -20], [-31, 9], [10, 28]].map(([x, y], i) => tomatoWedge(x, y, i * 70)).join(''),
  ranchpasta: () => elbows(14, 40, WHITE) + pile(8, 36, baconBit, 2, 2) + pile(8, 38, pea, -2, -2) + shreds(8, 32, 3, -3),
  pizzapasta: () => tubes(13, 40) + shape('M-32-8Q-28-32-4-26Q18-36 30-13Q40 4 25 14Q18 30 2 20Q-18 28-24 13Q-37 6-32-8Z', '#FFF3C8') + pile(7, 25, pepperoni),
  chilipotato: () => at(0, 0, 0, 1.03, spud(pile(15, 24, (x, y, i) => (i % 3 ? circ(x, y * 0.6, 6, i % 2 ? '#8E3218' : '#6B2412') : bean(x, y * 0.6, i))) + shreds(11, 15))),
  broccolipotato: () => at(0, 0, 0, 1.03, spud(shape('M-30-4Q-12-18 4-14Q24-14 30 0Q22 12 16 8L10 18L2 10Q-8 14-14 9L-20 16L-24 6Z', '#F9A825') + [[-17, -4], [3, -6], [20, -1], [-5, 6]].map(([x, y]) => floret(x, y, 0.85)).join('') + shreds(5, 18))),
  chilifries: () => FOODS.fries() + pile(18, 23, (x, y, i) => (i % 4 ? circ(x, y, 6, i % 2 ? '#8E3218' : '#6B2412') : bean(x, y, i))) + shape('M-16-3Q-14-16 0-14Q15-16 16-2Q18 9 9 8L5 16L-1 9Q-8 13-11 7Q-18 5-16-3Z', '#F9A825') + shreds(9, 25),
  loadedtots: () => FOODS.tots() + shape('M-28-6Q-22-26-2-22Q18-30 26-8Q36 4 22 12Q18 28 8 16Q-4 18-10 28Q-18 24-18 12Q-32 8-28-6Z', '#FFAE2B') + pile(9, 25, baconBit) + cream(2, -2),
  pierogies: () => [[-20, -25, -14], [21, -19, 12], [-22, 9, 10], [20, 16, -12], [-1, 34, 4]].map((a) => pierogi(...a)).join('') + pile(9, 32, baconBit, 1, 2) + at(0, -3, 0, 1.1, cream(0, 0)),
  hampotatosoup: () => bowl('#F8E8BC', pile(9, 33, cube('#EBCB7A', 12)) + pile(9, 33, hamBit, 3, 2) + shreds(6, 12)),
  cornchowder: () => bowl('#FBE9B0', pile(6, 32, cube('#F0D48C', 12)) + pile(20, 36, kernel, 2, 1) + pile(7, 27, baconBit, 3, 3)),
  frenchbreadpizza: () => breadPizza(-2, -19, -5) + breadPizza(2, 20, -5),
  sausagepizza: () => pizza(49, 0) + pile(17, 35, crumble) + CUTS,
  cheesepizza: () => pizza(49, 0) + pile(11, 35, (x, y, i) => ell(x, y, 7, 5, i % 3 ? '#FFEDB4' : '#E3A650', i * 40)) + CUTS,
  calzone: () => at(-3, 0, 0, 0.94, pocket(-5, -23, -4) + pocket(-7, 21, -4)) + cup(29, 21, '#C4321F', 16),
  pizzarolls: () => pile(13, 36, (x, y, i) => at(x, y, i * 47, 1, bar(0, 1, 25, 18, '#A8662A', 0, 4) + bar(0, 0, 22.5, 15, i % 2 ? '#EDB95E' : '#E0A048', 0, 3) + line('M-8-5V5M8-5V5', '#B9742A', 2) + ell(0, -1, 4, 2.6, '#F9DC98') + (i % 4 ? '' : ell(11, 1, 3.4, 4, '#C4321F')))),

  porkgravy: () => FOODS.porkchops() + at(9, -3, -8, 0.8, gravy('#E0BD88') + shine) + crumbs(7, 20, '#6B4A2A', 9, -3, 0.8),
  porkstuffing: () => FOODS.porkchops() + pile(14, 23, stuffBit, 9, -5),
  porkricebake: () => casserole('#EFE0B8', pile(30, 36, low(riceGrain)) + [[-19, -2, -14], [17, 3, 10]].map(([x, y, r]) => at(x, y, r, 1, ell(0, 1, 17, 13, '#8E4E28') + ell(0, -0.5, 15.5, 11, '#D08E58') + line('M-7 4L-2-7M1 5L6-6', '#8E4E28', 2.8))).join('')),
  sundaypork: () => pile(8, 41, cube('#F1D487', 16)) + [[-36, 14, 20], [-12, 36, -10], [26, 30, 40], [40, -2, 80], [-22, -32, 30]].map(([x, y, a]) => bar(x, y, 22, 10, '#F0862E', a)).join('') + pile(6, 22, (x, y, i) => at(x, y, i * 50, 1, bar(0, 0, 28, 21, '#9A6234', 0, 6) + bar(-0.5, -1.5, 24, 16, '#E6C09A', 0, 5) + line('M-8-4H7M-7 1H8', '#C99468', 2))),
  pulledpork: () => burger(pile(28, 40, (x, y, i) => bar(x * 1.08, 8 + y * 0.32, 20, 5.5, ['#A8683C', '#D9A46C', '#C08450', '#8E5230'][i % 4], i * 37 % 80 - 40)) + bar(-43, 27, 13, 4.5, '#C08450', 30) + bar(42, 28, 13, 4.5, '#A8683C', -25)),
  porktacos: () => filledTacos((x, y, i) => bar(x, y, 15, 5, i % 2 ? '#8E5230' : '#C98A54', i * 43)),
  ribs: () => at(0, -1, -6, 1, [-35, -21, -7, 7, 21, 35].map((x) => line(`M${x}-24V33`, '#C9B48E', 9) + line(`M${x}-24V33`, '#FFF9EA', 5.5)).join('') + shape('M-46-20Q-46-31-34-30L34-32Q46-32 46-20V14Q46 24 35 23H-35Q-46 24-46 14Z', '#5E2412') + [-35, -21, -7, 7, 21, 35].map((x) => bar(x, -4, 11, 47, '#9A4322', 0, 5) + line(`M${x - 2}-20V2`, '#D07A4A', 2.6)).join('') + crumbs(16, 42, '#4A1A0C', 0, -4, 0.5)),
  porktendersandwich: () => FOODS.porkfritter(),
  porkfriedrice: () => friedRice((x, y, i) => sq(x, y, 11, '#9A6234', i * 37) + sq(x - 0.6, y - 0.8, 7.5, '#DDAE84', i * 37), 9),
  porkkabobs: () => kabob(-17) + kabob(17),
  scallopedham: () => casserole('#F7C65A', [-15, 0, 15].map((y, r) => [-28, -14, 0, 14, 28].map((x) => ell(x + r % 2 * 4 - 2, y, 9.5, 8, '#D99A34') + ell(x + r % 2 * 4 - 2, y - 0.8, 8, 6.5, '#FFF0BE')).join('')).join('') + pile(9, 34, low(hamBit), 2, 3) + shreds(4, 14)),
  hamgreenbeans: () => pile(12, 38, beanPod) + bits(13, 36, (x, y, i) => sq(x, y, 16, '#C9605E', i * 37) + sq(x - 0.6, y - 0.8, 12.5, '#F09A9C', i * 37), potatoBit),
  hamcasserole: () => casserole('#F6DFA0', pile(15, 35, low(noodleBit)) + pile(9, 34, low(hamBit), 2, 1) + pile(10, 35, low(pea), -3, -1)),
  hamhashbrown: () => FOODS.hashbrowncasserole(),
  kielbasacabbage: () => pile(15, 38, (x, y, i) => at(x, y, i * 63, 1.1, shape('M-15-2Q-8-9 1-6Q10-10 15-1Q9 7 0 4Q-9 9-15-2Z', ['#DDE39A', '#B9CB6E', '#F0F0C4'][i % 3]) + line('M-9-1Q0-4 9 0', '#98A84E', 2))) + pile(6, 37, potatoBit, 3, 3) + pile(8, 32, smokedCoin, -1, -1),
  sausagepeppers: () => hoagie(pile(9, 24, (x, y, i) => pepperStrip(x * 1.5, y * 0.55, i)) + bar(0, 2, 88, 15, '#7E3F20') + line('M-36-1Q0-5 34-1', '#B9754A', 3) + line('M-24 7l5-9M-8 7l5-9M8 7l5-9M24 7l5-9', '#5E2D17', 2.4) + [-30, -4, 22].map((x, i) => pepperStrip(x + 4, i % 2 ? 5 : -4, i)).join('')),
  sheetsausage: () => pile(10, 38, beanPod) + pile(10, 38, potatoBit, 2, 3) + pile(9, 33, smokedCoin, -2, -1),
  sausagerice: () => FOODS.rice() + pile(17, 35, crumble) + pile(8, 34, (x, y, i) => bar(x, y, 7, 4.6, '#8CC25A', i * 40, 2), 3, 3),
  kielbasapierogies: () => pile(6, 34, smokedCoin, 3, 3) + pierogi(-20, -25, -14) + pierogi(22, -17, 12) + pierogi(-23, 11, 10) + pierogi(20, 18, -12) + pile(4, 11, smokedCoin, 0, -2) + smokedCoin(-3, 37),
  chickenfriedsteak: () => cutlet(0, 0, -6, 1.24) + at(-2, -1, 10, 0.64, gravy('#FFFCF2') + line('M-24-8Q-12-16 0-10M6-14Q18-18 26-8', '#E3DAC4', 3)) + crumbs(10, 18, '#4A3A30', -2, -1, 0.8),
  cubedsteak: () => at(0, 3, 0, 1, pool('#B9824A')) + at(0, 0, 0, 0.86, shape(STEAK, '#4A2210') + at(0, -2, 0, 0.94, shape(STEAK, '#8A4A28')) + line('M-34-14L-18 20M-20-24L-2 22M-4-28L14 20M12-28L30 12M-38 6L-14-28M-26 20L6-28M-6 22L26-24M12 20L38-12', '#5E2D17', 3)) + at(-10, -2, 0, 0.42, gravy('#A8703C')) + at(20, 5, 40, 0.32, gravy('#A8703C')),
  londonbroil: () => [-32, -16, 0, 16, 32].map((x) => at(x, 0, 16, 1, bar(0, 0, 19, 62 - Math.abs(x) * 0.35, '#40200F', 0, 7) + bar(1.4, 0, 13, 54 - Math.abs(x) * 0.35, '#9A5040', 0, 5) + bar(1.8, 0, 7.5, 42 - Math.abs(x) * 0.35, '#DD7A74', 0, 3.5))).join(''),
  steakfajitas: () => [[-19, -14], [19, 15]].map(([x, y]) => circ(x, y + 1.5, 29, '#C99750') + circ(x, y, 28, '#F2DDB0') + ell(x - 17, y - 12, 4, 3, '#D3A25C') + ell(x + 17, y + 13, 4, 3, '#D3A25C') + pile(8, 17, (a, b, i) => (i % 2 ? steakStrip : pepperStrip)(a, b, i >> 1), x, y)).join(''),
  peppersteak: () => pool('#A06A38') + pile(20, 36, (x, y, i) => (i % 2 ? steakStrip : pepperStrip)(x, y, i >> 1)) + crumbs(8, 34, '#B9783C', 0, 0, 1),
  beefbroccoli: () => pool('#A06A38') + pile(13, 35, steakStrip) + [[-25, -17], [2, -24], [27, -13], [-13, 6], [15, 8], [-28, 18], [2, 27]].map(([x, y]) => floret(x, y, 1.05)).join('') + pile(4, 18, steakStrip, 4, -3),
  roastbeefgravy: () => carved('#4E2614', '#B5695A', '#D99A8C', '#6B3A1C'),
  beeftips: () => pool('#9A6234') + pile(11, 33, (x, y, i) => at(x, y, i * 37, 1, bar(0, 0, 20, 17, '#40200F', 0, 5) + bar(-1, -1.5, 15, 11, '#8A4A28', 0, 4) + line('M-5-3H3', '#C08058', 2.4))) + line('M-36 4Q-32 22-16 30M20 28Q34 22 38 8', '#C08E58', 3),
  stroganoff: () => circ(0, 0, 46, '#D9BC90') + curls(15, 38, ['#F8DD94', '#FBEBB8', '#B98A4A']) + at(0, 0, 0, 0.72, gravy('#E6CFA8')) + pile(9, 26, steakBit) + at(2, -1, 0, 0.9, cream(0, 0)),
  hotroastbeef: () => FOODS.beefgravy(),
  cornedbeef: () => pile(4, 14, (x, y, i) => sq(x, y, 17, '#C9A04A', i * 37) + sq(x - 0.6, y - 0.8, 14, '#F6DC90', i * 37), -26, 25) + [[2, 39, 10], [18, 35, -30], [-42, 6, 70]].map(([x, y, a]) => bar(x, y, 20, 10, '#F0862E', a)).join('') + at(27, 13, 20, 1, shape('M-20 17Q-24-14 4-24Q24-14 20 14Q0 24-20 17Z', '#8FAE4A') + shape('M-16 14Q-19-11 4-20Q20-12 17 11Q0 19-16 14Z', '#E3EBAE') + line('M0 16Q0-4 4-18M-10 14Q-12 0-4-10M10 14Q14 0 9-10', '#A8BC5E', 2.6)) + [-27, -11, 5].map((x) => at(x, -15, 14, 1, ell(0, 0, 16, 26, '#A8483E') + ell(1.4, 0, 13, 22.5, '#E07F78') + line('M-3-12Q3-3 0 9', '#F3B0A6', 3))).join(''),
  tunanoodle: () => casserole('#F9C552', pile(14, 35, low(noodleBit)) + pile(9, 34, low(tuna), 2, 1) + pile(8, 35, low(pea), -3, -1) + shreds(5, 18) + pile(15, 36, (x, y, i) => circ(x, y * 0.56, 2.6, i % 2 ? '#B9742A' : '#E8AE52'), 1, 1)),
  tunamelts: () => FOODS.tunamelt(),
  lemonfish: () => FOODS.lemontilapia(),
  parmfish: () => [[-3, -17, -8], [3, 17, -8]].map(([x, y, r]) => at(x, y, r, 1, shape('M-44 2Q-40-14-20-16Q10-20 32-9Q46-3 42 4Q28 15 4 16Q-36 19-44 2Z', '#D9C49A') + shape('M-41 0Q-37-14-19-16Q10-20 31-9Q42-3 38 1Q26 10 4 11Q-34 14-41 0Z', '#E2A244') + pile(16, 33, (a, b, i) => bar(a, b * 0.32 - 2, 9, 2.8, i % 2 ? '#FFF3C8' : '#FBD98A', i * 67)) + crumbs(8, 31, '#A8501E', 2, -2, 0.35))).join(''),
  friedshrimp: () => [[-26, -18, 0], [6, -29, 60], [31, -7, 120], [23, 24, 200], [-9, 30, 260], [-32, 13, 320], [-1, 1, 20]].map((a) => friedPrawn(...a)).join(''),
  scampi: () => strands('#DDA94A', '#F9E2A0') + [[-22, -16], [12, -24], [27, 5], [4, 24], [-25, 16], [1, -1]].map(([x, y], i) => prawn(x, y, i, 0.9)).join('') + crumbs(12, 36, '#FFFDF2', 0, 0, 1),
  shrimpstirfry: () => pool('#C98A4A') + bits(8, 37, (x, y) => floret(x, y, 0.95), coin(8)) + bits(7, 36, coin(8), (x, y) => floret(x, y, 0.95)) + pile(5, 28, prawn, 1, 1),
  shrimpboil: () => cob(-20, -22, -25) + cob(23, 20, 30) + [[-5, -12], [22, 0], [-33, 20], [4, 38]].map(([x, y]) => smokedCoin(x, y)).join('') + [[10, -36], [-36, -2], [38, -9], [-14, 34], [5, 6]].map(([x, y]) => circ(x, y, 10.5, '#A8482A') + circ(x - 0.6, y - 0.8, 8.6, '#F6D88A')).join('') + [[20, -16], [-20, 14], [1, -1], [4, 25]].map(([x, y], i) => prawn(x, y, i, 0.95)).join(''),
  stuffedshells: () => circ(0, 0, 47, '#B5351F') + stuffedShell(-18, -26, -12) + stuffedShell(23, -13, 14) + stuffedShell(-21, 7, 6) + stuffedShell(19, 20, -8) + stuffedShell(-13, 35, 4) + line('M2-38Q10-42 18-36M-2-8Q2-4 0 2M36 4Q40 8 38 14', '#DB5A3C', 4),
  creamytortellini: () => ell(0, 2, 47, 44, '#F6ECCB') + pile(11, 36, tortellino) + line('M-30-10Q-20-20-8-14M8-24Q22-26 28-14M-20 16Q-8 8 6 14M16 24Q26 20 32 10', '#FFFBEC', 5) + pile(14, 37, pea, 2, 2),
  bakedmac: () => casserole('#EE9F2C', pile(18, 36, (x, y, i) => at(x, y * 0.56, i * 81, 1, line('M-6 3Q0-8 6 3', '#D98516', 8.5) + line('M-6 3Q0-8 6 3', i % 2 ? '#FFC852' : '#FBB53C', 5.5))) + pile(26, 35, (x, y, i) => circ(x, y * 0.56, 2.6, ['#A8662A', '#E3B265', '#C9853A'][i % 3]), 1, 1)),
  creamytomatopenne: () => FOODS.creamypenne(),
  carbonara: () => strands('#E3BE74', '#FBE9B4') + pile(13, 34, baconBit) + crumbs(12, 37, '#FFFDF2', 2, 0, 1) + crumbs(8, 35, '#5A4A36', 0, 2, 1),
  friedeggsandwich: () => FOODS.bacononwhite(),
  frenchtoastdinner: () => at(0, -13, 0, 0.86, FOODS.frenchtoast()) + at(0, 30, 0, 0.78, strips(2)),
  eggskillet: () => FOODS.baconskillet(),
  eggburritos: () => wraps('#FBD85A', '#C98A34', '#F9A825'),
  gravybiscuits: () => at(-1, 14, 0, 0.88, FOODS.biscuits()) + at(4, -25, 0, 0.95, friedEgg(0, 0)),
  broccolicheddar: () => FOODS.broccolisoup(),
  cheeseburgersoup: () => FOODS.burgersoup(),
  tacosoup: () => bowl('#B5401F', bits(21, 35, beef, pinto, kernel) + shreds(10, 14, 0, -1) + at(0, 0, 0, 0.85, cream(0, 0))),
  sausagepotatosoup: () => bowl('#F6E6BE', pile(9, 32, (x, y, i) => ell(x, y, 10, 8, '#D9B25C', i * 40) + ell(x, y - 0.6, 8.4, 6.4, '#FBEBB0', i * 40)) + pile(11, 34, crumble, 2, 2) + crumbs(8, 30, '#6B8F3A', 0, 0, 1)),
  lasagna: () => shape('M-28-32H30Q34-32 35-28L43 0V30Q43 34 39 34H-39Q-43 34-43 30V0L-33-28Q-32-32-28-32Z', '#9E2C18') + [4, 14, 24].map((y) => line(`M-41 ${y}q10 4 20 0t20 0t20 0t22 0`, '#F6D98C', 4.6) + line(`M-40 ${y + 4.6}q10 4 20 0t20 0t20 0t20 0`, '#FFFDF2', 3)).join('') + shape('M-28-32H30Q34-32 35-28L43-2Q40 6 34 1Q28 0 26 9Q22 14 19 5Q10-1 4 3Q0 14-5 10Q-8 0-18 2Q-24 2-26 12Q-31 14-32 4Q-40 4-43-1L-33-28Q-32-32-28-32Z', '#F8DC8C') + ell(-16, -18, 9, 5, '#D9472B', -10) + ell(14, -10, 10, 5, '#D9472B', 8) + ell(18, -25, 6, 3, '#E2A650') + ell(-8, -7, 6, 3, '#E2A650') + ell(-28, -8, 5, 3, '#E2A650'),
  goulash: () => FOODS.beefaroni(),
  cheeseburgermac: () => FOODS.burgermac(),
  totcasserole: () => casserole('#7A4A2A', at(23, 12, 0, 0.8, bits(14, 18, crumble, pea, coin(5), kernel)) + [-15, 0, 15].map((y, r) => [-29, -14.5, 0, 14.5, 29].map((x, i) => (r + i > 4 && r ? '' : tot(x, y, 90, 0.62))).join('')).join('') + shreds(6, 15, -12, -4)),
  stuffedpeppers: () => stuffedPepper(-23, -5) + stuffedPepper(23, 3),
  swedishmeatballs: () => pool('#E0C294') + pile(9, 32, (x, y) => circ(x, y + 1.5, 12, '#C49C64') + circ(x, y, 11, '#7E4424') + circ(x - 2.6, y - 3.2, 5, '#A8683C')) + line('M-34 4Q-26-4-18 3M-6-13Q4-20 13-12M8 14Q18 6 28 14', '#F0DCB4', 5) + pile(9, 36, (x, y, i) => ell(x, y, 2.6, 1.5, '#5E8F36', i * 50), 3, 2),
  beefenchiladas: () => [-25, 0, 25].map((y) => at(0, y, 0, 1, bar(0, 1, 84 - Math.abs(y) * 0.5, 24, '#B9853E', 0, 9) + bar(0, 0, 82 - Math.abs(y) * 0.5, 21, '#F2D6A0', 0, 8))).join('') + shape('M-26-37Q0-42 26-37Q32-24 27-13Q34 0 28 13Q32 26 24 37Q0 42-25 37Q-32 26-27 13Q-34 0-28-13Q-32-26-26-37Z', '#B5351F') + line('M-26-13H26M-26 13H26', '#8E2514', 3) + [-25, 0, 25].map((y) => shape(`M-20 ${y - 3}Q-12 ${y - 10} 0 ${y - 7}Q14 ${y - 11} 20 ${y - 2}Q22 ${y + 6} 12 ${y + 5}Q6 ${y + 10} 0 ${y + 5}Q-8 ${y + 9}-12 ${y + 5}Q-22 ${y + 5}-20 ${y - 3}Z`, '#F9A825') + line(`M-10 ${y - 2}Q0 ${y - 5} 10 ${y - 2}`, '#FFC95C', 3)).join(''),
  beefquesadillas: () => FOODS.beefquesadilla(),
  burritobowl: () => riceBowl(pile(12, 16, beef, -18, -13) + pile(11, 15, pinto, 18, -15) + pile(9, 16, (x, y, i) => bar(x, y, 15, 4.4, i % 2 ? '#7DB24F' : '#A3CF6E', i * 47), 18, 17) + shreds(11, 15, -17, 18) + cream(1, 1)),
  chickenparm: () => at(9, -13, 0, 0.78, strands('#DDA94A', '#F6D98C')) + at(-3, 14, -6, 1, cutlet(0, 0, 0, 1.08) + at(0, -1, 0, 0.88, shape('M-30-3Q-28-15-14-14Q4-20 16-14Q30-12 29 0Q27 11 14 11Q-2 17-15 12Q-29 10-30-3Z', '#C4321F')) + at(0, 0, 0, 1.22, shape('M-19-4Q-16-12-6-10Q6-14 14-9Q23-4 17 2L13 9L8 4Q0 8-5 6L-10 11L-13 4Q-20 3-19-4Z', '#FFF3C8') + ell(-6, -4, 4, 2.2, '#E2A650') + ell(9, -2, 4, 2.2, '#E2A650')) + crumbs(5, 14, '#6B8F3A', 0, 0, 0.5)),
  potpie: () => circ(0, 0, 49, '#8A949C') + circ(0, 0, 46, '#F3DFA0') + at(22, 23, 0, 1, bits(13, 17, pea, coin(5), (x, y, i) => bar(x, y, 11, 8, '#FFF9EC', i * 40, 3), kernel)) + shape('M43 5A44 44 0 1 0 2 44Q8 30 4 22Q0 12 10 8Q20 0 30 6Q38 8 43 5Z', '#B9742A') + shape('M40 0A40 40 0 1 0-2 40Q4 30 0 21Q-4 10 8 4Q18-4 30 2Q36 4 40 0Z', '#E9AE4C') + Array.from({ length: 17 }, (_, i) => { const a = 1.75 + i * 0.285; return circ(Math.cos(a) * 42, Math.sin(a) * 42, 4.6, i % 2 ? '#F6CF86' : '#D9963F'); }).join('') + line('M-12-6L-22-20M-2-10V-27M8-10L18-24M-14 4L-29 6', '#9E5A1C', 4),
  chickendumplings: () => bowl('#F0D184', [[-19, -16], [14, -20], [-14, 18], [22, 10]].map(([x, y], i) => at(x, y, i * 55, 1, shape('M-14 1Q-17-7-9-10Q-3-16 4-11Q14-12 13-3Q18 5 9 9Q3 15-4 10Q-14 11-14 1Z', '#D3B272') + shape('M-12 0Q-15-7-8-9Q-3-14 3-10Q12-10 11-3Q15 4 8 7Q2 12-4 8Q-13 8-12 0Z', '#FBF1D6') + crumbs(4, 7, '#DDC492', 0, 0, 1))).join('') + [[-1, -1], [35, -8], [2, 33], [-34, 2]].map(([x, y], i) => chickenBit(x, y, i)).join('') + [[-1, -33], [-30, 24], [19, 29], [8, 10], [30, -23]].map(([x, y]) => coin(6.5)(x, y)).join('') + line('M-15 1q5-7 10 0M10-4q5-7 10 0M-12 34q5-7 10 0', '#7DB24F', 4.5)),
  chickenbroccolirice: () => casserole('#F9C552', pile(22, 36, low(riceGrain)) + [[-28, -11], [-3, -13], [25, -10], [-15, 9], [11, 7], [31, 11]].map(([x, y]) => floret(x, y, 0.62)).join('') + pile(7, 33, low((x, y, i) => at(x, y, 0, 0.8, chickenBit(0, 0, i))), 4, 3) + shreds(8, 18)),
  chickenstirfry: () => pool('#C98A4A') + bits(8, 37, (x, y) => floret(x, y, 0.95), coin(8)) + bits(7, 36, coin(8), (x, y) => floret(x, y, 0.95)) + pile(8, 31, chickenBit, 2, 1),
  chickencaesar: () => FOODS.caesar(),
  lemonchicken: () => FOODS.bakedchicken() + crumbs(22, 34, '#3E3226', -4, 0, 0.6) + lemonSlice(-14, -4, 0.8) + lemonSlice(10, 4, 0.8),
  grilledchicken: () => FOODS.grilledchicksand(),
  roastturkey: () => carved('#C98A48', '#F6E3CC', '#E3C4A2', '#D9A55A'),
  hotturkey: () => FOODS.turkeygravy(),
  turkeyburgers: () => FOODS.turkeyburger(),
  clubsandwich: () => FOODS.turkeyclub(),
  broccolipotatoes: () => FOODS.broccolipotato(),
};
// Where each thing goes: x, y, size. The main is drawn last, so it sits in front.
const SPOTS = [[[0, 0, 1.4]], [[-14, -26, 1.12], [26, 39, 0.8]], [[0, -31, 1.02], [-37, 34, 0.7], [37, 34, 0.7]]];
function partsArt(parts, seed) {
  const foods = parts.filter((k) => FOODS[k]).slice(0, 3);
  return `<g transform="rotate(${(seed % 17) - 8})">${foods.map((k, i) => { const [x, y, s] = SPOTS[foods.length - 1][i]; return at(x, y, 0, s, FOODS[k]()); }).reverse().join('')}</g>`;
}

const BOWLS = { noodles: 1, soup: 1, salad: 1, oats: 1 };
const BOWL_COLOR = { japanese: '#27323F', korean: '#2B2B2E', thai: '#2F5D62', indian: '#8A5A2A', mexican: '#B5532F', mediterranean: '#2C6E8A' };

const okPic = (u) => (typeof u === 'string' && /^https:\/\/[a-z0-9.-]+\/[^\s"'<>()\\]+$/i.test(u) ? u : '');
let clips = 0;
const badPics = {};
function photoLayer(r, size) {
  let small = okPic(r && (r.thumb || r.img));
  let alt = okPic(r && (r.thumbAlt || r.alt));
  if (badPics[small]) { small = badPics[alt] ? '' : alt; alt = ''; }
  const big = size >= 200 && !badPics[r && r.photo] ? okPic(r && r.photo) : '';
  const pics = [small, big].filter((u, n, a) => u && a.indexOf(u) === n);
  if (!pics.length) return '';
  const id = `kph${++clips}`;
  return `<clipPath id="${id}"><circle r="77"/></clipPath>`
    + pics.map((u) => `<image data-kph${u === small && alt ? ` data-alt="${esc(alt)}"` : ''} href="${esc(u)}" x="-77" y="-77" width="154" height="154" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`).join('')
    + '<circle r="77" fill="none" stroke="rgba(60,30,10,.18)" stroke-width="2"/>';
}
if (typeof document !== 'undefined') {
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (!t || !t.hasAttribute || !t.hasAttribute('data-kph')) return;
    badPics[t.getAttribute('href')] = 1;
    const alt = t.getAttribute('data-alt');
    if (alt && navigator.onLine !== false) { t.removeAttribute('data-alt'); t.setAttribute('href', alt); } else if (t.parentNode) t.parentNode.removeChild(t);
  }, true);
}

export function plateArt(r, size = 120, { detail = size >= 200, style = '' } = {}) {
  const photo = photoLayer(r, size);
  const kind = plateKind(r);
  const c = String((r && (r.cuisine || r.c)) || '');
  const words = ` ${c} ${(r && (r.type || r.ty)) || ''} ${(r && (r.title || r.t)) || ''} `.toLowerCase();
  const seed = hashStr(String((r && r.id) || words));
  const turn = seed % 360;
  const parts = !photo && r && r.parts && FOODS[r.parts[0]] ? r.parts : null;
  const dish = BOWLS[kind] && !photo && !parts
    ? circ(0, 0, 93, BOWL_COLOR[c] || '#F4EDE0') + circ(0, 0, 81, 'rgba(0,0,0,.16)')
    : circ(0, 0, 96, '#F4EDE0') + circ(0, 0, 73, '#FBF8F2', ' stroke="#E3D8C4" stroke-width="2"');
  return `<svg class="k-plate" data-plate="${kind}" width="${size}" height="${size}" viewBox="-104 -104 208 208" aria-hidden="true" focusable="false" style="display:block;flex:none;${style}">`
    + `${circ(3, 5, 97, 'rgba(0,0,0,.24)')}${dish}${parts ? partsArt(parts, seed) : `<g transform="rotate(${turn})">${PLATES[kind](seed, detail && !photo, words)}</g>`}${photo}</svg>`;
}

const TABLES = {
  mexican: ['#CF6A3E', '#B5532F', '#8E3C20'], italian: ['#4E8A5E', '#2E6B45', '#1B4A2E'], american: ['#4C6FA0', '#35557F', '#22395A'],
  chinese: ['#C24A40', '#A8322A', '#73201A'], japanese: ['#5A6C8E', '#3F4F6B', '#28344A'], thai: ['#6A9A4E', '#4F7A3A', '#345426'],
  indian: ['#CF8A2E', '#B5701A', '#7E4C10'], mediterranean: ['#3F8AA8', '#2C6E8A', '#1B4C62'], korean: ['#A8507A', '#8A3B5C', '#5E2640'],
  southern: ['#96623A', '#7A4A2A', '#52301A'], breakfast: ['#C98F2C', '#A9741A', '#7A520E'], lunch: ['#55998A', '#3E7C6E', '#28564C'],
  desserts: ['#C2668C', '#A84E73', '#76334F'], weeknight: ['#8272AE', '#6B5B95', '#473C68'], mine: ['#6A5648', '#4A3A30', '#2C221C'],
};
export const tableColors = (cuisineId) => TABLES[cuisineId] || TABLES.mexican;

export function kitchenLinks(active = '') {
  const one = (id, href, label) => `<a href="${href}" class="x-btn sm ${active === id ? 'white' : 'glass'}">${label}<span data-kcount="${id}" style="display:none" class="x-badge"></span></a>`;
  return one('plan', '#/plan', 'Week plan') + one('shopping', '#/shopping', 'Shopping list');
}
