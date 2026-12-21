// Cute Vietnamese-inspired Chibi SVG mascots & dynamic 3D Gold Stacks.
// Matches the 6 token IDs defined in server/boardData.js.

(function () {
  const CHIBI_DEFS = {
    'non-la': {
      name: 'Nón Lá',
      bg: '#FFE4EC',
      ring: '#E11D48',
      svg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140" width="120" height="140">
  <defs>
    <radialGradient id="ped_nl" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#fff0f5"/>
      <stop offset="100%" stop-color="#f472b6"/>
    </radialGradient>
    <linearGradient id="aodai" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#60a5fa"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
    <linearGradient id="hat_nl" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fef3c7"/>
      <stop offset="100%" stop-color="#d97706"/>
    </linearGradient>
  </defs>
  <ellipse cx="60" cy="122" rx="34" ry="11" fill="url(#ped_nl)" stroke="#fff" stroke-width="3"/>
  <ellipse cx="60" cy="120" rx="26" ry="7" fill="#fff" opacity="0.4"/>
  <!-- Dress body -->
  <path d="M40 84 Q60 76 80 84 L86 117 Q60 125 34 117 Z" fill="url(#aodai)" stroke="#1e3a8a" stroke-width="2"/>
  <path d="M52 84 L60 118 L68 84" fill="#fff" opacity="0.88"/>
  <circle cx="60" cy="96" r="4" fill="#facc15"/>
  <!-- Arms -->
  <ellipse cx="36" cy="93" rx="7" ry="11" transform="rotate(24 36 93)" fill="#fde2cc" stroke="#d49e7a" stroke-width="1.5"/>
  <ellipse cx="84" cy="93" rx="7" ry="11" transform="rotate(-24 84 93)" fill="#fde2cc" stroke="#d49e7a" stroke-width="1.5"/>
  <!-- Hair back -->
  <ellipse cx="60" cy="59" rx="30" ry="26" fill="#3b221a"/>
  <!-- Face -->
  <ellipse cx="60" cy="61" rx="25" ry="22" fill="#ffe5d0" stroke="#c88d67" stroke-width="1.8"/>
  <!-- Bangs -->
  <path d="M35 55 Q44 37 60 39 Q76 37 85 55 Q74 47 64 51 Q54 46 35 55 Z" fill="#4a2c22"/>
  <!-- Eyes -->
  <ellipse cx="50" cy="62" rx="4.5" ry="5.5" fill="#2d1a14"/>
  <ellipse cx="70" cy="62" rx="4.5" ry="5.5" fill="#2d1a14"/>
  <circle cx="51.8" cy="60" r="1.8" fill="#fff"/>
  <circle cx="71.8" cy="60" r="1.8" fill="#fff"/>
  <!-- Blush & smile -->
  <ellipse cx="42" cy="68" rx="4.5" ry="2.6" fill="#f472b6" opacity="0.6"/>
  <ellipse cx="78" cy="68" rx="4.5" ry="2.6" fill="#f472b6" opacity="0.6"/>
  <path d="M55 70 Q60 75 65 70" fill="none" stroke="#9f4a3c" stroke-width="2" stroke-linecap="round"/>
  <!-- Nón lá hat -->
  <path d="M16 47 L60 12 L104 47 Q60 56 16 47 Z" fill="url(#hat_nl)" stroke="#92400e" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M26 42 Q60 49 94 42" fill="none" stroke="#b45309" stroke-width="1.2" opacity="0.5"/>
  <path d="M37 32 Q60 38 83 32" fill="none" stroke="#b45309" stroke-width="1.2" opacity="0.5"/>
  <path d="M32 48 Q60 58 88 48" fill="none" stroke="#e11d48" stroke-width="2.6" stroke-linecap="round"/>
</svg>`,
    },
    'xe-may': {
      name: 'Xe Máy DJ',
      bg: '#E0F2FE',
      ring: '#2563EB',
      svg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140" width="120" height="140">
  <defs>
    <radialGradient id="ped_dj" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#e0f2fe"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </radialGradient>
    <linearGradient id="hair_dj" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#a855f7"/>
      <stop offset="100%" stop-color="#3b82f6"/>
    </linearGradient>
  </defs>
  <ellipse cx="60" cy="122" rx="34" ry="11" fill="url(#ped_dj)" stroke="#fff" stroke-width="3"/>
  <ellipse cx="60" cy="120" rx="26" ry="7" fill="#fff" opacity="0.45"/>
  <!-- Cape/jacket -->
  <path d="M36 86 Q60 76 84 86 L88 117 Q60 125 32 117 Z" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
  <path d="M46 86 L60 112 L74 86" fill="#38bdf8"/>
  <circle cx="60" cy="95" r="5" fill="#facc15" stroke="#fff" stroke-width="1.2"/>
  <!-- Cat ears helmet -->
  <polygon points="36,36 42,14 54,30" fill="#ec4899" stroke="#831843" stroke-width="2"/>
  <polygon points="84,36 78,14 66,30" fill="#ec4899" stroke="#831843" stroke-width="2"/>
  <!-- Hair -->
  <ellipse cx="60" cy="54" rx="31" ry="27" fill="url(#hair_dj)" stroke="#312e81" stroke-width="2"/>
  <!-- Headphones -->
  <rect x="24" y="49" width="11" height="22" rx="5" fill="#0ea5e9" stroke="#fff" stroke-width="2"/>
  <rect x="85" y="49" width="11" height="22" rx="5" fill="#0ea5e9" stroke="#fff" stroke-width="2"/>
  <!-- Face -->
  <ellipse cx="60" cy="61" rx="24" ry="21" fill="#ffe7d6" stroke="#c88d67" stroke-width="1.8"/>
  <path d="M36 53 Q50 38 66 42 Q79 44 84 55 Q72 47 60 51 Q48 45 36 53 Z" fill="url(#hair_dj)"/>
  <!-- Eyes -->
  <ellipse cx="50" cy="62" rx="4.8" ry="5.8" fill="#1e1b4b"/>
  <ellipse cx="70" cy="62" rx="4.8" ry="5.8" fill="#1e1b4b"/>
  <circle cx="51.8" cy="59.8" r="2" fill="#67e8f9"/>
  <circle cx="71.8" cy="59.8" r="2" fill="#67e8f9"/>
  <circle cx="48.5" cy="64" r="1.2" fill="#fff"/>
  <circle cx="68.5" cy="64" r="1.2" fill="#fff"/>
  <ellipse cx="42" cy="69" rx="4" ry="2.4" fill="#fb7185" opacity="0.65"/>
  <ellipse cx="78" cy="69" rx="4" ry="2.4" fill="#fb7185" opacity="0.65"/>
  <path d="M54 71 Q60 76 66 71" fill="none" stroke="#881337" stroke-width="2" stroke-linecap="round"/>
  <!-- Small scooter emblem -->
  <circle cx="60" cy="110" r="6" fill="#f43f5e" stroke="#fff" stroke-width="1.5"/>
</svg>`,
    },
    'thuyen-rong': {
      name: 'Bé Nấm Xanh',
      bg: '#DCFCE7',
      ring: '#059669',
      svg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140" width="120" height="140">
  <defs>
    <radialGradient id="ped_nm" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#dcfce7"/>
      <stop offset="100%" stop-color="#34d399"/>
    </radialGradient>
    <radialGradient id="cap_nm" cx="45%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#f87171"/>
      <stop offset="100%" stop-color="#b91c1c"/>
    </radialGradient>
  </defs>
  <ellipse cx="60" cy="122" rx="34" ry="11" fill="url(#ped_nm)" stroke="#fff" stroke-width="3"/>
  <ellipse cx="60" cy="120" rx="26" ry="7" fill="#fff" opacity="0.4"/>
  <!-- Leaf dress -->
  <path d="M38 86 Q60 76 82 86 L90 115 Q60 126 30 115 Z" fill="#22c55e" stroke="#15803d" stroke-width="2"/>
  <path d="M36 108 Q48 118 60 108 Q72 118 84 108 L80 118 Q60 126 40 118 Z" fill="#86efac"/>
  <circle cx="60" cy="94" r="5" fill="#fef08a"/>
  <!-- Face -->
  <ellipse cx="60" cy="64" rx="24" ry="21" fill="#ffe7d2" stroke="#c88d67" stroke-width="1.8"/>
  <!-- Eyes -->
  <ellipse cx="50" cy="65" rx="4.5" ry="5.5" fill="#2d1a14"/>
  <ellipse cx="70" cy="65" rx="4.5" ry="5.5" fill="#2d1a14"/>
  <circle cx="51.6" cy="63" r="1.8" fill="#fff"/>
  <circle cx="71.6" cy="63" r="1.8" fill="#fff"/>
  <ellipse cx="42" cy="71" rx="4.5" ry="2.5" fill="#fb7185" opacity="0.6"/>
  <ellipse cx="78" cy="71" rx="4.5" ry="2.5" fill="#fb7185" opacity="0.6"/>
  <path d="M55 73 Q60 77 65 73" fill="none" stroke="#9f4a3c" stroke-width="2" stroke-linecap="round"/>
  <!-- Mushroom cap -->
  <path d="M18 52 Q20 14 60 14 Q100 14 102 52 Q60 60 18 52 Z" fill="url(#cap_nm)" stroke="#7f1d1d" stroke-width="2.2"/>
  <circle cx="40" cy="34" r="7" fill="#fff" opacity="0.92"/>
  <circle cx="62" cy="24" r="6" fill="#fff" opacity="0.92"/>
  <circle cx="82" cy="36" r="7.5" fill="#fff" opacity="0.92"/>
  <circle cx="54" cy="43" r="4.5" fill="#fff" opacity="0.88"/>
</svg>`,
    },
    'meo-tai-loc': {
      name: 'Mèo Tài Lộc',
      bg: '#FEF3C7',
      ring: '#D97706',
      svg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140" width="120" height="140">
  <defs>
    <radialGradient id="ped_mt" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#fef9c3"/>
      <stop offset="100%" stop-color="#f59e0b"/>
    </radialGradient>
  </defs>
  <ellipse cx="60" cy="122" rx="34" ry="11" fill="url(#ped_mt)" stroke="#fff" stroke-width="3"/>
  <ellipse cx="60" cy="120" rx="26" ry="7" fill="#fff" opacity="0.45"/>
  <!-- Body -->
  <path d="M37 86 Q60 76 83 86 L86 117 Q60 125 34 117 Z" fill="#fffbeb" stroke="#d97706" stroke-width="2"/>
  <path d="M40 86 Q60 95 80 86 L82 94 Q60 103 38 94 Z" fill="#dc2626"/>
  <circle cx="60" cy="96" r="7" fill="#facc15" stroke="#b45309" stroke-width="1.6"/>
  <rect x="57.5" y="93.5" width="5" height="5" fill="#b45309" rx="0.8"/>
  <!-- Ears -->
  <polygon points="34,42 36,15 56,31" fill="#fffbeb" stroke="#d97706" stroke-width="2"/>
  <polygon points="40,38 40,22 51,32" fill="#fb7185"/>
  <polygon points="86,42 84,15 64,31" fill="#fffbeb" stroke="#d97706" stroke-width="2"/>
  <polygon points="80,38 80,22 69,32" fill="#fb7185"/>
  <!-- Head -->
  <ellipse cx="60" cy="58" rx="29" ry="25" fill="#fffbeb" stroke="#d97706" stroke-width="2"/>
  <!-- Forehead coin -->
  <circle cx="60" cy="39" r="5" fill="#ef4444"/>
  <!-- Eyes -->
  <ellipse cx="48" cy="58" rx="4.5" ry="5.5" fill="#2d1a14"/>
  <ellipse cx="72" cy="58" rx="4.5" ry="5.5" fill="#2d1a14"/>
  <circle cx="49.5" cy="56" r="1.8" fill="#fff"/>
  <circle cx="73.5" cy="56" r="1.8" fill="#fff"/>
  <!-- Nose & smile -->
  <polygon points="57,65 63,65 60,69" fill="#f43f5e"/>
  <path d="M52 70 Q56 75 60 70 Q64 75 68 70" fill="none" stroke="#92400e" stroke-width="1.9" stroke-linecap="round"/>
  <ellipse cx="40" cy="66" rx="4.5" ry="2.5" fill="#fb7185" opacity="0.55"/>
  <ellipse cx="80" cy="66" rx="4.5" ry="2.5" fill="#fb7185" opacity="0.55"/>
</svg>`,
    },
    'nha-cao-tang': {
      name: 'Tiểu Thư Sen',
      bg: '#F3E8FF',
      ring: '#7C3AED',
      svg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140" width="120" height="140">
  <defs>
    <radialGradient id="ped_ls" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#f3e8ff"/>
      <stop offset="100%" stop-color="#a78bfa"/>
    </radialGradient>
  </defs>
  <ellipse cx="60" cy="122" rx="34" ry="11" fill="url(#ped_ls)" stroke="#fff" stroke-width="3"/>
  <ellipse cx="60" cy="120" rx="26" ry="7" fill="#fff" opacity="0.45"/>
  <!-- Dress -->
  <path d="M38 86 Q60 78 82 86 L92 117 Q60 125 28 117 Z" fill="#fff" stroke="#6d28d9" stroke-width="2"/>
  <path d="M40 94 Q60 102 80 94 L85 116 Q60 123 35 116 Z" fill="#60a5fa"/>
  <path d="M46 86 Q60 93 74 86" fill="none" stroke="#f59e0b" stroke-width="3"/>
  <!-- Hair -->
  <ellipse cx="60" cy="56" rx="31" ry="27" fill="#1e1b4b"/>
  <!-- Flower crown -->
  <circle cx="42" cy="31" r="6" fill="#f9a8d4" stroke="#be185d" stroke-width="1.4"/>
  <circle cx="60" cy="26" r="7" fill="#fdf2f8" stroke="#ec4899" stroke-width="1.4"/>
  <circle cx="78" cy="31" r="6" fill="#f9a8d4" stroke="#be185d" stroke-width="1.4"/>
  <circle cx="60" cy="26" r="2.5" fill="#facc15"/>
  <!-- Face -->
  <ellipse cx="60" cy="61" rx="24" ry="21" fill="#ffe9d8" stroke="#c88d67" stroke-width="1.8"/>
  <path d="M36 54 Q48 39 60 43 Q72 39 84 54 Q73 46 60 50 Q47 46 36 54 Z" fill="#1e1b4b"/>
  <ellipse cx="50" cy="62" rx="4.5" ry="5.5" fill="#1e1b4b"/>
  <ellipse cx="70" cy="62" rx="4.5" ry="5.5" fill="#1e1b4b"/>
  <circle cx="51.6" cy="60" r="1.8" fill="#fff"/>
  <circle cx="71.6" cy="60" r="1.8" fill="#fff"/>
  <ellipse cx="42" cy="68" rx="4.5" ry="2.5" fill="#f472b6" opacity="0.55"/>
  <ellipse cx="78" cy="68" rx="4.5" ry="2.5" fill="#f472b6" opacity="0.55"/>
  <path d="M55 71 Q60 75 65 71" fill="none" stroke="#9f4a3c" stroke-width="2" stroke-linecap="round"/>
</svg>`,
    },
    'vuong-mien': {
      name: 'Hoàng Tử',
      bg: '#CFFAFE',
      ring: '#0891B2',
      svg: `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140" width="120" height="140">
  <defs>
    <radialGradient id="ped_vm" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#cffafe"/>
      <stop offset="100%" stop-color="#06b6d4"/>
    </radialGradient>
  </defs>
  <ellipse cx="60" cy="122" rx="34" ry="11" fill="url(#ped_vm)" stroke="#fff" stroke-width="3"/>
  <ellipse cx="60" cy="120" rx="26" ry="7" fill="#fff" opacity="0.45"/>
  <!-- Royal coat -->
  <path d="M36 86 Q60 76 84 86 L86 117 Q60 125 34 117 Z" fill="#0e7490" stroke="#164e63" stroke-width="2"/>
  <path d="M52 84 L60 116 L68 84 Z" fill="#fef3c7"/>
  <circle cx="60" cy="96" r="3.5" fill="#f59e0b"/>
  <!-- Hair -->
  <ellipse cx="60" cy="56" rx="29" ry="25" fill="#451a03"/>
  <!-- Crown -->
  <polygon points="36,36 42,16 52,28 60,12 68,28 78,16 84,36" fill="#facc15" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="60" cy="24" r="3.5" fill="#ef4444"/>
  <!-- Face -->
  <ellipse cx="60" cy="61" rx="24" ry="21" fill="#ffe5cc" stroke="#c88d67" stroke-width="1.8"/>
  <path d="M36 53 Q48 39 62 42 Q76 40 84 54 Q70 46 58 50 Q46 46 36 53 Z" fill="#451a03"/>
  <ellipse cx="50" cy="62" rx="4.5" ry="5.5" fill="#2d1a14"/>
  <ellipse cx="70" cy="62" rx="4.5" ry="5.5" fill="#2d1a14"/>
  <circle cx="51.6" cy="60" r="1.8" fill="#fff"/>
  <circle cx="71.6" cy="60" r="1.8" fill="#fff"/>
  <ellipse cx="42" cy="68" rx="4" ry="2.4" fill="#fb7185" opacity="0.55"/>
  <ellipse cx="78" cy="68" rx="4" ry="2.4" fill="#fb7185" opacity="0.55"/>
  <path d="M54 71 Q60 76 66 71" fill="none" stroke="#92400e" stroke-width="2" stroke-linecap="round"/>
</svg>`,
    },
  };

  const IMAGE_CACHE = {};
  let onLoadCb = null;

  const PORTRAIT_URLS = {
    'non-la': '/assets/textures/chibi-non-la.jpg',
    'xe-may': '/assets/textures/chibi-xe-may.jpg',
    'thuyen-rong': '/assets/textures/chibi-thuyen-rong.jpg',
    'meo-tai-loc': '/assets/textures/chibi-meo-tai-loc.jpg',
    'nha-cao-tang': '/assets/textures/chibi-nha-cao-tang.jpg',
    'vuong-mien': '/assets/textures/chibi-vuong-mien.jpg',
  };

  function getChibiSvg(tokenId) {
    const url = PORTRAIT_URLS[tokenId] || PORTRAIT_URLS['non-la'];
    const label = (CHIBI_DEFS[tokenId] || CHIBI_DEFS['non-la']).name;
    return `<img class="chibi-portrait-img" src="${url}" alt="${label}" loading="eager" />`;
  }

  function getChibiImage(tokenId) {
    const key = CHIBI_DEFS[tokenId] ? tokenId : 'non-la';
    if (!IMAGE_CACHE[key]) {
      const img = new Image();
      const svg = CHIBI_DEFS[key].svg.trim();
      img.onload = () => {
        if (typeof onLoadCb === 'function') onLoadCb(key);
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      IMAGE_CACHE[key] = img;
    }
    return IMAGE_CACHE[key];
  }

  function preloadChibis(callback) {
    onLoadCb = callback;
    Object.keys(CHIBI_DEFS).forEach((k) => getChibiImage(k));
  }

  // Dynamic 3D stacked gold coins & gold bars SVG based on player wealth
  function getGoldStackSvg(cashK = 15000) {
    const rows = cashK >= 20000 ? 6 : cashK >= 12000 ? 5 : cashK >= 6000 ? 4 : cashK >= 2000 ? 3 : cashK > 0 ? 2 : 0;
    if (rows === 0) return '';
    const coinPile = (cx, baseY, count) => {
      let s = '';
      for (let i = 0; i < count; i += 1) {
        const y = baseY - i * 4.6;
        s += `<ellipse cx="${cx}" cy="${y + 2}" rx="10" ry="3.8" fill="#d97706"/>`;
        s += `<ellipse cx="${cx}" cy="${y}" rx="10" ry="3.8" fill="#facc15" stroke="#b45309" stroke-width="0.6"/>`;
        s += `<ellipse cx="${cx}" cy="${y - 0.5}" rx="6.5" ry="2.2" fill="#fef08a" opacity="0.65"/>`;
      }
      return s;
    };
    const bar = (x, y) => `
      <g>
        <polygon points="${x},${y} ${x + 18},${y - 7} ${x + 30},${y - 2} ${x + 12},${y + 5}" fill="#fde047" stroke="#b45309" stroke-width="0.7"/>
        <polygon points="${x},${y} ${x + 12},${y + 5} ${x + 12},${y + 11} ${x},${y + 6}" fill="#f59e0b" stroke="#b45309" stroke-width="0.6"/>
        <polygon points="${x + 12},${y + 5} ${x + 30},${y - 2} ${x + 30},${y + 4} ${x + 12},${y + 11}" fill="#d97706" stroke="#92400e" stroke-width="0.6"/>
      </g>`;

    const base = 52;
    let body = '';
    if (rows >= 4) body += bar(14, base - 26);
    if (rows >= 5) body += bar(26, base - 31);
    if (rows >= 6) body += bar(20, base - 38);
    body += coinPile(16, base - 2, Math.max(1, rows - 1));
    body += coinPile(36, base + 2, rows);
    body += coinPile(54, base - 1, Math.max(1, rows - 2));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 62" width="72" height="62" aria-hidden="true">${body}</svg>`;
  }

  window.ChibiAssets = {
    DEFS: CHIBI_DEFS,
    getChibiSvg,
    getChibiImage,
    preloadChibis,
    getGoldStackSvg,
  };
})();
