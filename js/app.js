/* js/app.js — Pengontrol Utama Antarmuka PWA SIPOKO-MP v2.5.0 */
(function (window) {
  'use strict';

  var Q = window.Turbo.Q;
  var T = window.Turbo.T;
  var API = window.Turbo.API;
  var Sesi = window.Turbo.Sesi;

  var BULAN_LIST = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  var STATE = {
    view: 'landing',
    user: null,
    settings: {},
    potensi: [],
    pengurus: [],
    products: [],
    members: [],
    journals: [],
    coa: [],
    summary: null,
    badges: { produk_pending: 0 },
    rahasia: null,
    activeTeamFilter: 'all',
    activeProdCat: 'all',
    activePotensiIdx: 0,
    cardKind: 'member',
    cardEditorMode: false,
    simpananJenis: 'Simpanan Wajib',
    selectedMonths: ['Januari'],
    tempRegPhoto: '',
    tempProfPhoto: '',
    tempUmkmPhoto: '',
    deferredPwaPrompt: null
  };

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function rp(n) {
    return 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
  }

  function el(id) {
    return document.getElementById(id);
  }

  function toast(msg, type) {
    var box = el('toastContainer');
    if (!box) return;
    var bg = type === 'error' ? 'bg-red-700 text-white' : (type === 'success' ? 'bg-emerald-700 text-white' : 'bg-navy-midnight text-white');
    var icon = type === 'error' ? 'error' : (type === 'success' ? 'check_circle' : 'info');
    var item = document.createElement('div');
    item.className = bg + ' keep-light px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-jakarta font-bold pointer-events-auto border border-white/15 transition-all duration-200';
    item.innerHTML = '<span class="material-symbols-outlined text-[18px] shrink-0">' + icon + '</span><span>' + esc(msg) + '</span>';
    box.appendChild(item);
    setTimeout(function () {
      item.style.opacity = '0';
      setTimeout(function () { item.remove(); }, 220);
    }, 3800);
  }

  function compressImage(file, maxDim, quality, cb) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var w = img.width, h = img.height;
        if (w > h && w > maxDim) { h = Math.round((h * maxDim) / w); w = maxDim; }
        else if (h > maxDim) { w = Math.round((w * maxDim) / h); h = maxDim; }
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        cb(cv.toDataURL('image/jpeg', quality || 0.84));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // Deterministic crisp SVG QR & Barcode Generator (Zero external network dependency!)
  function buildSvgQr(seedText, sizePx, darkHex) {
    var s = String(seedText || 'KOPDES');
    var n = 21, h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var finder = function (r, c) {
      var inTL = r < 7 && c < 7;
      var inTR = r < 7 && c >= n - 7;
      var inBL = r >= n - 7 && c < 7;
      if (!inTL && !inTR && !inBL) return null;
      var lr = inBL ? r - (n - 7) : r;
      var lc = inTR ? c - (n - 7) : c;
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    };
    var rects = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var f = finder(r, c);
        var on = f !== null ? f : (((Math.imul(h ^ (r * 31 + c * 17), 2654435761) >>> 13) & 1) === 1);
        if ((r === 7 && (c < 8 || c >= n - 8)) || (c === 7 && (r < 8 || r >= n - 8)) || (r === n - 8 && c < 8)) on = false;
        if (on) rects += '<rect x="' + c + '" y="' + r + '" width="1" height="1"/>';
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" width="' + (sizePx || 52) + '" height="' + (sizePx || 52) + '" fill="' + (darkHex || '#0E1027') + '" shape-rendering="crispEdges">' + rects + '</svg>';
  }

  function buildSvgBarcode(codeText) {
    var str = String(codeText || 'MP-0001');
    var x = 0, bars = '';
    for (var i = 0; i < str.length; i++) {
      var v = str.charCodeAt(i);
      for (var b = 0; b < 5; b++) {
        var w = ((v >> b) & 1) ? 2.2 : 1.1;
        if (b % 2 === 0) bars += '<rect x="' + x.toFixed(1) + '" y="0" width="' + w + '" height="22"/>';
        x += w + 1.1;
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + Math.ceil(x) + ' 22" class="barcode-svg w-32 h-5" fill="#FFFFFF" preserveAspectRatio="none">' + bars + '</svg>';
  }

  function avatarUrl(m) {
    if (m && m.foto_url) return m.foto_url;
    var nm = (m && m.nama_lengkap) || 'Anggota';
    return 'https://ui-avatars.com/api/?name=' + encodeURIComponent(nm) + '&background=AC001E&color=fff&size=256';
  }

  // =========================================================
  // REVISI POIN 3 & 4: GENERATOR HTML KARTU KOPDES (GAMBAR 3) & ID CARD PENGURUS (GAMBAR 4)
  // =========================================================
  function buildKopdesMemberCardFrontHtml(member, mini) {
    var cfg = STATE.settings || {};
    var accent = cfg.card_member_accent || '#C8102E';
    var logo = cfg.logo_url || './assets/logos/logo-2.jpg';
    var namaKop = cfg.nama_koperasi || 'KOPERASI DESA MERAH PUTIH';
    var desa = cfg.nama_desa || 'KELURAHAN SUKAMAJU';
    var ahu = cfg.nomor_ahu || 'AHU-0022726.AH.01.29.TAHUN 2026';
    var bgOp = (cfg.card_member_bg_opacity !== undefined && cfg.card_member_bg_opacity !== '') ? (Number(cfg.card_member_bg_opacity) / 100) : 0.15;
    var bgCustom = cfg.card_member_bg_front ? 'background-image:url(\'' + esc(cfg.card_member_bg_front) + '\');background-size:cover;background-position:center;opacity:' + bgOp + ';' : '';
    var tglGabung = (member && member.tanggal_gabung) || (cfg.tahun_aktif ? ('01 Januari ' + cfg.tahun_aktif) : '01 Januari 2026');
    var clsFrame = mini ? 'kdmp-mini-card kdmp-card-front keep-light' : 'kdmp-card-frame kdmp-card-front keep-light';
    var kopLen = String(namaKop || '').length;
    var kopSizeCls = mini
      ? (kopLen > 30 ? 'text-[8.2px]' : 'text-[9.5px]')
      : (kopLen > 34 ? 'text-[8.8px] sm:text-[9.5px]' : (kopLen > 24 ? 'text-[9.8px] sm:text-[10.5px]' : 'text-[10.5px] sm:text-[11.5px]'));

    return ''
      + '<div class="' + clsFrame + ' p-3.5 sm:p-4 flex flex-col justify-between text-left">'
      + (bgCustom ? '<div class="absolute inset-0 pointer-events-none" style="' + bgCustom + '"></div>' : '')
      // Pita Geometris Merah Sudut Kanan Atas & Gelombang Bawah (Persis Gambar 3)
      + '<svg class="absolute top-0 right-0 w-14 h-12 pointer-events-none" viewBox="0 0 100 80" preserveAspectRatio="none">'
      + '  <polygon points="35,0 100,0 100,65" fill="' + esc(accent) + '"/>'
      + '  <polygon points="58,0 100,0 100,42" fill="#7F0919" opacity="0.45"/>'
      + '</svg>'
      + '<svg class="absolute bottom-0 inset-x-0 w-full h-5 pointer-events-none" viewBox="0 0 360 28" preserveAspectRatio="none">'
      + '  <path d="M0,18 Q110,2 220,16 T360,8 L360,28 L0,28 Z" fill="' + esc(accent) + '"/>'
      + '</svg>'

      // Header Kartu: Logo Kopdes + Nama Koperasi Utuh Tanpa Terpotong
      + '<div class="relative z-10 flex items-start gap-2.5 pr-5">'
      + '  <img src="' + esc(logo) + '" alt="Logo" width="38" height="38" class="logo-box keep-light w-9 h-9 rounded-lg object-contain bg-white border border-slate-100 p-0.5 shrink-0" style="background:#FFFFFF"/>'
      + '  <div class="min-w-0 flex-1 leading-tight">'
      + '    <div class="font-jakarta ' + kopSizeCls + ' font-extrabold uppercase tracking-tight leading-[1.14] break-words whitespace-normal" style="color:' + esc(accent) + '">' + esc(namaKop) + '</div>'
      + '    <div class="font-jakarta text-[8.5px] sm:text-[9px] font-extrabold uppercase text-slate-900 keep-dark-ink leading-[1.15] break-words whitespace-normal mt-0.5">' + esc(desa) + '</div>'
      + '    <div class="font-mono text-[7px] text-slate-500 truncate mt-0.5">' + esc(ahu) + '</div>'
      + '  </div>'
      + '</div>'

      // Isi Tengah: Foto Potret + Data Anggota + QR Code Kanan Bawah
      + '<div class="relative z-10 flex items-end justify-between gap-2.5 my-auto pt-1 pb-2">'
      + '  <div class="flex items-center gap-2.5 min-w-0 flex-1">'
      + '    <div class="w-14 h-[68px] sm:w-16 sm:h-[76px] rounded-lg overflow-hidden shrink-0 p-0.5 shadow-sm" style="background:' + esc(accent) + '">'
      + '      <img src="' + esc(avatarUrl(member)) + '" alt="Foto ' + esc(member.nama_lengkap) + '" width="64" height="76" class="w-full h-full object-cover rounded-[6px] bg-slate-100"/>'
      + '    </div>'
      + '    <div class="min-w-0 flex-1 leading-snug">'
      + '      <div class="font-jakarta text-xs sm:text-[13.5px] font-extrabold text-slate-900 keep-dark-ink truncate">' + esc(member.nama_lengkap) + '</div>'
      + '      <span class="block text-[7.5px] text-slate-500 mt-0.5">No. Anggota</span>'
      + '      <div class="font-jakarta text-[10.5px] sm:text-[11.5px] font-extrabold tracking-wide truncate" style="color:' + esc(accent) + '">' + esc(member.id_anggota) + '</div>'
      + '      <span class="block text-[7px] text-slate-500 mt-0.5">Bergabung Sejak</span>'
      + '      <div class="font-jakarta text-[8.5px] font-bold text-slate-800 keep-dark-ink">' + esc(tglGabung) + '</div>'
      + '    </div>'
      + '  </div>'
      + '  <div class="qr-box keep-light p-1 rounded border border-slate-200 shrink-0" style="background:#FFFFFF;border-color:#CBD5E1">'
      +      buildSvgQr(member.id_anggota + '|' + namaKop, mini ? 40 : 48, '#0e1e37')
      + '  </div>'
      + '</div>'
      + '</div>';
  }

  function buildKopdesMemberCardBackHtml(member) {
    var cfg = STATE.settings || {};
    var accent = cfg.card_member_accent || '#C8102E';
    var logo = cfg.logo_url || './assets/logos/logo-2.jpg';
    var web = cfg.web_koperasi || 'www.kopdesmp.id';
    var namaKop = cfg.nama_koperasi || 'Koperasi Desa Merah Putih';

    return ''
      + '<div class="kdmp-card-frame kdmp-card-back p-4 flex flex-col justify-between text-left" style="--kdmp-accent:' + esc(accent) + ';background:linear-gradient(135deg,' + esc(accent) + ' 0%, #7A0616 100%)">'
      + '  <svg class="absolute inset-0 w-full h-full opacity-15 pointer-events-none" viewBox="0 0 360 220" preserveAspectRatio="none">'
      + '    <circle cx="310" cy="35" r="95" fill="#FFFFFF"/>'
      + '    <path d="M0,165 Q140,110 360,175 L360,220 L0,220 Z" fill="#000000"/>'
      + '  </svg>'
      + '  <div class="relative z-10 flex items-center gap-2.5">'
      + '    <img src="' + esc(logo) + '" alt="Logo" width="34" height="34" class="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shrink-0"/>'
      + '    <div class="min-w-0 flex-1">'
      + '      <span class="font-jakarta text-sm font-extrabold tracking-tight text-white">KDMP <em class="font-normal">Card</em></span>'
      + '      <span class="block text-[7.8px] uppercase tracking-wider text-white/85 leading-tight break-words whitespace-normal">' + esc(namaKop) + '</span>'
      + '    </div>'
      + '  </div>'
      + '  <p class="relative z-10 text-[9px] text-white/95 leading-relaxed max-w-[265px] my-auto">'
      + '    Kartu ini merupakan identitas resmi anggota ' + esc(namaKop) + ' dan berlaku selama tercatat sebagai anggota aktif.'
      + '  </p>'
      + '  <div class="relative z-10 flex items-end justify-between gap-2 pt-1 border-t border-white/15">'
      + '    <span class="text-[8.5px] font-jakarta font-semibold text-white/90 truncate">' + esc(web) + '</span>'
      + '    <div class="text-right shrink-0">'
      +        buildSvgBarcode(member.id_anggota)
      + '      <div class="font-mono text-[7.5px] tracking-widest text-white/90 mt-0.5">' + esc(member.id_anggota) + '</div>'
      + '    </div>'
      + '  </div>'
      + '</div>';
  }

  function buildOfficerLanyardCardHtml(member) {
    var cfg = STATE.settings || {};
    var c1 = cfg.card_officer_accent1 || '#B45309';
    var c2 = cfg.card_officer_accent2 || '#1E1B4B';
    var logo = cfg.logo_url || './assets/logos/logo-2.jpg';
    var namaKop = cfg.nama_koperasi || 'KOPERASI DESA MERAH PUTIH';
    var jabatan = (member.jabatan_struktural || (member.role === 'pengawas' ? 'DEWAN PENGAWAS' : member.role === 'bendahara' ? 'BENDAHARA' : 'PENGURUS')).toUpperCase();
    var kategoriPita = member.role === 'pengawas' ? 'PENGAWAS' : 'PENGURUS';
    var bgLayer = cfg.card_officer_bg || avatarUrl(member);
    var offOp = (cfg.card_officer_bg_opacity !== undefined && cfg.card_officer_bg_opacity !== '') ? (Number(cfg.card_officer_bg_opacity) / 100) : 0.20;
    var offKopCls = String(namaKop || '').length > 28 ? 'text-[6.4px]' : 'text-[7.2px]';

    return ''
      + '<div class="officer-id-frame p-3 flex flex-col justify-between text-left" style="background:linear-gradient(165deg,' + esc(c1) + ' 0%,' + esc(c2) + ' 72%,#090B1A 100%)">'
      // Watermark Potret Latar Halus (Gaya Gambar 4)
      + '  <div class="absolute inset-0 bg-cover bg-top mix-blend-luminosity pointer-events-none" style="background-image:url(\'' + esc(bgLayer) + '\');opacity:' + offOp + '"></div>'
      // Lubang Slot Lanyard di Tengah Atas
      + '  <div class="relative z-20 mx-auto w-10 h-1.5 rounded-full bg-black/45 border border-white/20 mb-1"></div>'

      // Baris Atas: Lencana Putih Logo Kiri (Nama Koperasi Tampil Penuh 2 Baris) + Pita Sudut Kanan
      + '  <div class="relative z-20 flex items-center justify-between gap-1.5">'
      + '    <div class="keep-light rounded-xl pl-1 pr-2 py-0.5 flex items-center gap-1.5 shadow-sm min-w-0 flex-1" style="background:#FFFFFF;color:#0E1027">'
      + '      <img src="' + esc(logo) + '" alt="Logo" width="20" height="20" class="w-5 h-5 rounded-full object-contain shrink-0"/>'
      + '      <span class="font-jakarta ' + offKopCls + ' font-extrabold leading-[1.12] break-words whitespace-normal flex-1" style="color:#0E1027">' + esc(namaKop) + '</span>'
      + '    </div>'
      + '    <span class="px-1.5 py-0.5 rounded-md bg-white/20 backdrop-blur-sm border border-white/25 font-jakarta text-[7.2px] font-extrabold tracking-wider uppercase text-white shrink-0">' + esc(kategoriPita) + '</span>'
      + '  </div>'

      // Area Tengah: Jabatan Vertikal di Kiri (rotate -90deg agar tajam di PDF) + Foto Potret Utama di Kanan
      + '  <div class="relative z-20 flex items-center justify-between gap-1.5 my-auto py-1.5">'
      + '    <div class="officer-vertical-role-wrap">'
      + '      <div class="officer-vertical-role font-jakarta text-[10px] font-extrabold uppercase text-white">' + esc(jabatan) + '</div>'
      + '    </div>'
      + '    <div class="flex-1 max-w-[152px] aspect-[4/5] rounded-2xl overflow-hidden border border-white/20 shadow-xl bg-slate-800">'
      + '      <img src="' + esc(avatarUrl(member)) + '" alt="Potret ' + esc(member.nama_lengkap) + '" width="240" height="300" class="w-full h-full object-cover object-top"/>'
      + '    </div>'
      + '  </div>'

      // Nameplate Pill Bagian Bawah
      + '  <div class="relative z-20 text-center space-y-1">'
      + '    <div class="rounded-full py-1.5 px-3 shadow-lg border border-white/20" style="background:linear-gradient(90deg,' + esc(c1) + ',#D97706)">'
      + '      <div class="font-jakarta text-[11.5px] font-extrabold uppercase tracking-wide text-white leading-tight break-words">' + esc(member.nama_lengkap) + '</div>'
      + '    </div>'
      + '    <div class="bg-black/45 rounded-lg py-1 px-2 flex items-center justify-between text-[7.5px] font-mono text-amber-200">'
      + '      <span class="truncate">' + esc(member.id_anggota) + '</span>'
      + '      <span>RESMI</span>'
      + '    </div>'
      + '  </div>'
      + '</div>';
  }

  var LANDING_SNAP_KEY = 'sipoko_mp_landing_snap_v1';
  var DEFAULT_HERO_IMG = 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1600&q=80';

  function setAppLoading(show, text) {
    var ov = el('appLoadingOverlay');
    if (!ov) return;
    if (text && el('appLoaderText')) el('appLoaderText').innerText = text;
    if (show) ov.classList.remove('is-hidden');
    else ov.classList.add('is-hidden');
  }

  function saveLandingSnapshot(statsObj) {
    try {
      var prev = {};
      try { prev = JSON.parse(localStorage.getItem(LANDING_SNAP_KEY) || '{}') || {}; } catch (e0) {}
      localStorage.setItem(LANDING_SNAP_KEY, JSON.stringify({
        settings: STATE.settings || {},
        potensi: STATE.potensi || [],
        pengurus: STATE.pengurus || [],
        produk: STATE.products || [],
        stats: statsObj || prev.stats || null,
        ts: Date.now()
      }));
    } catch (e) {}
  }

  function loadLandingSnapshot() {
    try {
      var raw = localStorage.getItem(LANDING_SNAP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  // =========================================================
  // RENDER LANDING PAGE & JAJARAN PENGURUS BARU (GAMBAR 2)
  // =========================================================
  function applyBrandingAndLanding(allowDefaultHero) {
    var cfg = STATE.settings || {};
    var logo = cfg.logo_url || './assets/logos/logo-2.jpg';
    var fav = cfg.favicon_url || logo;

    // Update Favicon / Icon Bar Browser Secara Real-Time (Revisi Poin 8)
    var favEl = el('dynamicFavicon');
    var appIconEl = el('dynamicAppleIcon');
    if (favEl) favEl.href = fav;
    if (appIconEl) appIconEl.href = fav;

    ['landingLogoImg', 'footerLogoImg', 'sidebarLogoImg', 'mobileHeaderLogo', 'loginModalLogo', 'cmsLogoPreview', 'appLoaderLogo'].forEach(function (id) {
      var img = el(id);
      if (img) img.src = logo;
    });
    if (el('cmsFaviconPreview')) el('cmsFaviconPreview').src = fav;

    var kop = cfg.nama_koperasi || 'KOPERASI DESA MERAH PUTIH';
    var desa = cfg.nama_desa || 'KELURAHAN SUKAMAJU';
    if (el('landingCoopName')) el('landingCoopName').innerText = kop;
    if (el('landingDesaName')) el('landingDesaName').innerText = desa;
    if (el('footerCoopName')) el('footerCoopName').innerText = kop;
    if (el('appHeaderSub')) el('appHeaderSub').innerText = kop;
    if (el('appLoaderTitle')) el('appLoaderTitle').innerText = kop;
    if (el('neracaCoopTitle')) el('neracaCoopTitle').innerText = 'LAPORAN NERACA SALDO ' + kop;
    if (el('footerWebText')) el('footerWebText').innerText = cfg.web_koperasi || 'www.kopdesmp.id';
    if (el('heroHeadlineEl') && cfg.hero_headline) el('heroHeadlineEl').innerText = cfg.hero_headline;
    if (el('heroSubheadlineEl') && cfg.hero_subheadline) el('heroSubheadlineEl').innerText = cfg.hero_subheadline;

    var heroImg = el('heroImageEl');
    if (heroImg) {
      var targetHero = cfg.hero_image_url || (allowDefaultHero ? DEFAULT_HERO_IMG : '');
      if (el('alurDaftarImageEl') && cfg.alur_daftar_image_url) el('alurDaftarImageEl').src = cfg.alur_daftar_image_url;
      if (targetHero) {
        if (heroImg.getAttribute('src') !== targetHero) heroImg.src = targetHero;
        heroImg.classList.remove('opacity-0');
        heroImg.classList.add('opacity-40');
      }
    }

    if (el('footerAlamat') && cfg.footer_alamat) el('footerAlamat').innerText = cfg.footer_alamat;
    if (el('footerEmail') && cfg.footer_email) el('footerEmail').innerText = cfg.footer_email;
    if (el('footerTelepon') && cfg.footer_telepon) el('footerTelepon').innerText = cfg.footer_telepon;
    if (el('footerJam') && cfg.footer_jam) el('footerJam').innerText = cfg.footer_jam;
    if (el('footerCopyright') && cfg.footer_copyright) el('footerCopyright').innerText = cfg.footer_copyright;

    var yr = cfg.tahun_aktif || String(new Date().getFullYear());
    ['statActiveYear', 'badgeActiveYear', 'neracaPrintYear'].forEach(function (id) {
      if (el(id)) el(id).innerText = yr;
    });

    renderPotensiCards();
    renderTeamPoster(STATE.activeTeamFilter);
    renderLandingProducts(STATE.activeProdCat);
  }

  function renderPotensiCards() {
    var grid = el('potensiGrid');
    if (!grid) return;
    if (!STATE.potensi || STATE.potensi.length === 0) {
      grid.innerHTML = '<div class="w-full p-8 rounded-xl lp-hairline-card text-center text-xs text-[#E2FBCE]/70">Data potensi desa belum ditambahkan.</div>';
      return;
    }
    if (typeof STATE.activePotensiIdx !== 'number' || STATE.activePotensiIdx >= STATE.potensi.length) {
      STATE.activePotensiIdx = 0;
    }
    grid.innerHTML = STATE.potensi.map(function (p, idx) {
      var num = ('0' + (idx + 1)).slice(-2);
      var expanded = idx === STATE.activePotensiIdx;
      return ''
        + '<article onclick="App.expandPotensiPanel(' + idx + ')" class="lp-acc-panel ' + (expanded ? 'is-expanded' : '') + '" data-acc-idx="' + idx + '">'
        + '  <img src="' + esc(p.gambar) + '" alt="' + esc(p.judul) + '" width="900" height="600" loading="lazy"/>'
        + '  <div class="absolute inset-0 bg-gradient-to-t from-[#243044] via-[#243044]/52 to-[#243044]/20 pointer-events-none"></div>'
        // Collapsed Vertical Index Label
        + '  <div class="lp-acc-collapsed-label absolute inset-0 flex md:flex-col items-center justify-between md:justify-end gap-3 p-4 sm:p-5 z-10">'
        + '    <span class="lp-mono text-xs text-[#F4721E] font-semibold">' + num + '</span>'
        + '    <span class="lp-acc-index-vertical text-sm font-semibold text-[#F7EFE7] truncate">' + esc(p.judul) + '</span>'
        + '  </div>'
        // Expanded Detail Body
        + '  <div class="lp-acc-expanded-body absolute inset-x-0 bottom-0 p-5 sm:p-7 z-20 flex flex-col gap-3">'
        + '    <div class="flex items-center justify-between gap-2">'
        + '      <span class="text-xs font-semibold uppercase tracking-wider text-[#F4721E]">' + esc(p.kategori) + '</span>'
        + '    </div>'
        + '    <h3 class="lp-serif text-2xl sm:text-4xl text-[#F7EFE7] leading-[1.08]">' + esc(p.judul) + '</h3>'
        + '    <p class="text-xs sm:text-sm text-[#E9D9CA]/90 leading-relaxed max-w-lg line-clamp-3">' + esc(p.deskripsi_singkat) + '</p>'
        + '    <button type="button" onclick="event.stopPropagation(); App.openPotensiDetail(' + idx + ')" class="min-h-[40px] px-4 rounded-lg lp-cta-orange text-xs w-fit flex items-center gap-2 mt-1">'
        + '      <span>Baca Rincian Program</span>'
        + '      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>'
        + '    </button>'
        + '  </div>'
        + '</article>';
    }).join('');
  }

  // REVISI POIN 2: Desain Poster Pilar Gradasi "Meet The Team" (Gambar 2)
  function renderTeamPoster(filterRole) {
    STATE.activeTeamFilter = filterRole || 'all';
    var grid = el('teamPosterGrid');
    if (!grid) return;

    document.querySelectorAll('.team-tab-btn').forEach(function (b) {
      var active = b.getAttribute('data-team-role') === STATE.activeTeamFilter;
      b.className = 'team-tab-btn shrink-0 min-h-[40px] px-4 rounded-lg text-xs ' + (active ? 'lp-cta-lime' : 'lp-cta-outline');
    });

    var sorted = (STATE.pengurus || []).slice().sort(function (a, b) { return (Number(a.urutan) || 99) - (Number(b.urutan) || 99); });
    var list = STATE.activeTeamFilter === 'all'
      ? sorted.filter(function (t) { return String(t.tampil_semua) !== 'false'; }).slice(0, 4)
      : sorted.filter(function (t) { return t.divisi === STATE.activeTeamFilter; });

    grid.className = 'team-pillar-grid mobile-snap-row ' + (list.length <= 1 ? 'cols-1' : (list.length === 2 ? 'cols-2' : (list.length === 3 ? 'cols-3' : 'cols-4')));

    if (list.length === 0) {
      grid.innerHTML = '<div class="col-span-full p-8 rounded-2xl bg-white/10 text-center text-sm text-white/80">Belum ada pengurus pada kategori ini.</div>';
      return;
    }

    var themes = ['pillar-amber', 'pillar-rose', 'pillar-teal', 'pillar-indigo'];
    grid.innerHTML = list.map(function (t, i) {
      var parts = String(t.nama || '').trim().split(/\s+/);
      var line1 = parts[0] || '';
      var line2 = parts.slice(1).join(' ') || '';
      var pillarCls = t.tema_pilar ? ('pillar-' + t.tema_pilar) : themes[i % themes.length];
      var isCenterElevated = (list.length === 3 && i === 1) || (list.length === 4 && (i === 1 || i === 2));
      var jabDisplay = String(t.jabatan || '').trim() || (t.divisi === 'manager' ? 'Manager' : '');

      return ''
        + '<article class="team-pillar-card ' + esc(pillarCls) + (isCenterElevated ? ' elevated' : '') + '">'
        + '  <img src="' + esc(t.foto_url || avatarUrl({ nama_lengkap: t.nama })) + '" alt="' + esc(t.nama) + '" width="400" height="533" loading="lazy" class="team-pillar-photo-bg"/>'
        + '  <div class="team-pillar-scrim"></div>'
        + '  <div class="relative z-20 p-5 sm:p-6 pt-16 mt-auto text-left">'
        + '    <h3 class="font-jakarta text-xl sm:text-2xl font-extrabold text-white leading-[1.12] tracking-tight drop-shadow">'
        +        esc(line1) + (line2 ? '<br/>' + esc(line2) : '')
        + '    </h3>'
        + (jabDisplay ? ('    <span class="inline-block mt-2 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 font-jakarta text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-white">' + esc(jabDisplay) + '</span>') : '')
        + '  </div>'
        + '</article>';
    }).join('');
  }

  function renderLandingProducts(cat) {
    STATE.activeProdCat = cat || 'all';
    var grid = el('productsGrid');
    if (!grid) return;

    document.querySelectorAll('.prod-cat-btn').forEach(function (b) {
      var active = b.getAttribute('data-prod-cat') === STATE.activeProdCat;
      b.className = 'prod-cat-btn shrink-0 min-h-[40px] px-4 rounded-lg text-xs ' + (active ? 'lp-cta-lime' : 'lp-cta-outline');
    });

    var approved = (STATE.products || []).filter(function (p) { return (p.status || 'approved') === 'approved'; });
    var filtered = STATE.activeProdCat === 'all' ? approved : approved.filter(function (p) { return p.kategori === STATE.activeProdCat; });

    if (filtered.length === 0) {
      grid.innerHTML = '<div class="col-span-full p-10 rounded-2xl bg-white border border-slate-200 text-center text-sm text-slate-500">Belum ada produk UMKM terverifikasi pada kategori ini.</div>';
      return;
    }

    var catLabelMap = {
      kuliner: 'Kuliner & Olahan Pangan',
      pertanian: 'Pertanian & Perkebunan',
      kerajinan: 'Kerajinan & Kriya Desa',
      peternakan: 'Peternakan & Perikanan',
      jasa: 'Jasa, Wisata & Niaga'
    };

    grid.innerHTML = filtered.map(function (p) {
      var wa = String(p.whatsapp || STATE.settings.wa_hotline || '6281234567890').replace(/\D/g, '');
      if (wa.indexOf('0') === 0) wa = '62' + wa.slice(1);
      var link = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Halo, saya tertarik memesan produk "' + p.nama_produk + '" (' + rp(p.harga) + ') dari Etalase Koperasi Desa Merah Putih.');
      var pid = esc(p.id_produk);
      var catLbl = catLabelMap[p.kategori] || p.kategori;
      return ''
        + '<article class="bg-white rounded-2xl overflow-hidden border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow flex flex-col">'
        + '  <div onclick="App.openProductDetail(\'' + pid + '\')" class="relative aspect-[4/3] bg-slate-100 overflow-hidden cursor-pointer group flex items-center justify-center">'
        + '    <img src="' + esc(p.foto_url || './assets/logos/logo-2.jpg') + '" alt="' + esc(p.nama_produk) + '" width="480" height="360" loading="lazy" class="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"/>'
        + '    <div class="absolute top-3 left-3 flex flex-wrap gap-1.5 pr-3">'
        +        (p.no_halal ? '<span class="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-jakarta text-[10px] font-bold shadow-sm">HALAL</span>' : '')
        +        (p.no_bpom ? '<span class="px-2 py-0.5 rounded-md bg-blue-600 text-white font-jakarta text-[10px] font-bold shadow-sm">BPOM/P-IRT</span>' : '')
        +        (p.no_nib ? '<span class="px-2 py-0.5 rounded-md bg-navy-midnight/90 text-white font-jakarta text-[10px] font-bold shadow-sm">NIB</span>' : '')
        +        (p.sop_produk ? '<span class="px-2 py-0.5 rounded-md bg-amber-500 text-navy-midnight font-jakarta text-[10px] font-extrabold shadow-sm keep-dark-ink">SOP</span>' : '')
        + '    </div>'
        + '  </div>'
        + '  <div class="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">'
        + '    <div onclick="App.openProductDetail(\'' + pid + '\')" class="cursor-pointer">'
        + '      <span class="font-jakarta text-[10px] uppercase font-bold text-primary">' + esc(catLbl) + '</span>'
        + '      <h3 class="font-jakarta text-base font-extrabold text-navy-midnight mt-0.5 hover:text-primary transition-colors">' + esc(p.nama_produk) + '</h3>'
        + '      <div class="flex items-baseline justify-between gap-2 mt-1">'
        + '        <p class="font-jakarta text-lg font-extrabold text-primary tabular-nums">' + rp(p.harga) + '</p>'
        + '        <span class="text-[10.5px] text-slate-500 truncate">Oleh: ' + esc(p.pengaju_nama || 'UMKM Kopdes') + '</span>'
        + '      </div>'
        + '      <p class="text-xs text-slate-500 mt-1.5 line-clamp-2">' + esc(p.deskripsi || '') + '</p>'
        + '    </div>'
        + '    <div class="space-y-2 pt-1">'
        + '      <button type="button" onclick="App.openProductDetail(\'' + pid + '\')" class="w-full min-h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-navy-midnight font-jakarta text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors">'
        + '        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">verified</span>'
        + '        <span>Cek Halal, BPOM &amp; SOP Produk</span>'
        + '      </button>'
        + '      <a href="' + esc(link) + '" target="_blank" rel="noopener" class="min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-jakarta text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm">'
        + '        <span class="material-symbols-outlined text-[17px]" aria-hidden="true">chat</span>'
        + '        <span>Pesan Langsung via WhatsApp</span>'
        + '      </a>'
        + '    </div>'
        + '  </div>'
        + '</article>';
    }).join('');
  }

  // =========================================================
  // SHELL NAVIGATION, RBAC, & MOBILE BOTTOM DOCK
  // =========================================================
  function getRoleMenus(user) {
    if (!user) return [];
    var r = user.role;
    if (r === 'bendahara') {
      return [
        { id: 'dashboard', icon: 'dashboard', label: 'Beranda' },
        { id: 'jurnal', icon: 'menu_book', label: 'Jurnal & Kas' },
        { id: 'anggota', icon: 'group', label: 'Anggota', badge: STATE.badges.nama_pending || 0 },
        { id: 'rekap-wajib', icon: 'calendar_month', label: 'Rekap Wajib' },
        { id: 'shu', icon: 'pie_chart', label: 'Bagi SHU' },
        { id: 'produk-admin', icon: 'fact_check', label: 'UMKM', badge: STATE.badges.produk_pending || 0 },
        { id: 'pilar-desa', icon: 'landscape', label: 'Pilar Desa' },
        { id: 'crm', icon: 'campaign', label: 'WA CRM' },
        { id: 'keamanan', icon: 'shield_lock', label: 'Keamanan' },
        { id: 'cms', icon: 'tune', label: 'CMS & Logo' }
      ];
    }
    if (r === 'pengawas') {
      // Pengawas TIDAK punya tombol Studio Kartu & TIDAK punya tombol Landing Page
      return [
        { id: 'dashboard', icon: 'dashboard', label: 'Pantau Kas' },
        { id: 'jurnal', icon: 'menu_book', label: 'Buku Besar' },
        { id: 'anggota', icon: 'group', label: 'Anggota' },
        { id: 'rekap-wajib', icon: 'calendar_month', label: 'Rekap Wajib' },
        { id: 'shu', icon: 'pie_chart', label: 'Estimasi SHU' }
      ];
    }
    // Anggota (termasuk Pengurus dengan jabatan_struktural)
    return [
      { id: 'member-portal', icon: 'account_balance_wallet', label: 'Simpanan' },
      { id: 'anggota', icon: 'group', label: 'Anggota' }
    ];
  }

  function renderNavigationShell() {
    var user = STATE.user;
    if (!user) return;
    var menus = getRoleMenus(user);
    var isBendahara = user.role === 'bendahara';
    var isPengawas = user.role === 'pengawas';
    var isAnggota = user.role === 'anggota';

    // Desktop Full Left Sidebar (240px Stitch Violet-Indigo)
    var desk = el('desktopSidebarNav');
    if (desk) {
      desk.innerHTML = menus.map(function (m) {
        var active = STATE.view === m.id;
        var badgeHtml = m.badge > 0 ? '<span class="ml-auto min-w-[20px] h-[20px] px-1.5 rounded-full bg-amber-400 text-navy-midnight text-[10px] font-extrabold flex items-center justify-center">' + m.badge + '</span>' : '';
        return '<button type="button" onclick="App.navigate(\'' + m.id + '\')" aria-label="' + esc(m.label) + '" class="ws-sidebar-btn ' + (active ? 'active' : '') + '">'
          + '<span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">' + m.icon + '</span>'
          + '<span class="truncate">' + esc(m.label) + '</span>'
          + badgeHtml
          + '</button>';
      }).join('');
    }

    // Mobile Bottom Bar (Maks 4 tab utama + 1 tombol Menu/Profil agar selalu >=44px dan tidak pernah terpotong!)
    var mob = el('mobileBottomNav');
    if (mob) {
      var primaryMob = menus.slice(0, 4);
      mob.style.gridTemplateColumns = 'repeat(' + (primaryMob.length + 1) + ', minmax(0, 1fr))';
      var htmlMob = primaryMob.map(function (m) {
        var active = STATE.view === m.id;
        return '<button type="button" onclick="App.navigate(\'' + m.id + '\')" class="mobile-nav-btn ' + (active ? 'active' : '') + '">'
          + '<span class="mob-pill px-2.5 py-0.5 rounded-full flex items-center justify-center"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">' + m.icon + '</span></span>'
          + '<span class="truncate max-w-[64px]">' + esc(m.label) + '</span>'
          + '</button>';
      }).join('');
      htmlMob += '<button type="button" onclick="App.openMobileMoreDrawer()" class="mobile-nav-btn">'
        + '<span class="mob-pill px-2.5 py-0.5 rounded-full flex items-center justify-center"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">apps</span></span>'
        + '<span>Lainnya</span>'
        + '</button>';
      mob.innerHTML = htmlMob;
    }

    // Tampilkan Greeting & 4 KPI hanya pada halaman Dashboard agar sub-menu mobile langsung fokus ke konten
    var isDashView = STATE.view === 'dashboard';
    if (el('wsHeroGreetingRow')) el('wsHeroGreetingRow').classList.toggle('hidden', !isDashView);
    if (el('wsHeroKpiRow')) el('wsHeroKpiRow').classList.toggle('hidden', !isDashView);
    if (el('wsHeroBand')) {
      el('wsHeroBand').className = 'ws-hero-band px-3.5 sm:px-6 lg:px-8 pt-3.5 sm:pt-4 ' + (isDashView ? 'pb-5 sm:pb-6' : 'pb-3.5 sm:pb-4');
    }

    // REVISI POIN 5: Sembunyikan Studio Kartu & Landing Page secara mutlak dari Pengawas & Anggota
    if (el('btnTopStudioKartu')) el('btnTopStudioKartu').style.display = isBendahara ? '' : 'none';
    if (el('btnTopSetorSimpanan')) el('btnTopSetorSimpanan').style.display = isBendahara ? '' : 'none';
    if (el('btnDashLanding')) el('btnDashLanding').style.display = isBendahara ? 'inline-flex' : 'none';
    if (el('btnDashUmkmSubmit')) {
      el('btnDashUmkmSubmit').style.display = (isBendahara || isPengawas) ? 'inline-flex' : 'none';
      var spSpan = el('btnDashUmkmSubmit').querySelector('span:last-child');
      if (spSpan) spSpan.innerText = isBendahara ? '+ Tambah Produk UMKM' : 'Ajukan Produk UMKM';
    }
    if (el('btnAddJournal')) el('btnAddJournal').style.display = isBendahara ? '' : 'none';
    if (el('btnAddMember')) el('btnAddMember').style.display = isBendahara ? '' : 'none';
    if (el('btnImportMembers')) el('btnImportMembers').style.display = isBendahara ? '' : 'none';
    if (el('mobileBendaharaQuickBar')) {
      el('mobileBendaharaQuickBar').classList.toggle('hidden', !isBendahara);
      el('mobileBendaharaQuickBar').classList.toggle('grid', isBendahara);
    }

    // Header & Sidebar User Identity (Revisi Poin 1 & 7)
    var jabLabel = user.jabatan_struktural || user.role.toUpperCase();
    if (el('topUserName')) el('topUserName').innerText = user.nama_lengkap;
    if (el('topUserRoleDesc')) el('topUserRoleDesc').innerText = jabLabel;
    if (el('sidebarUserName')) el('sidebarUserName').innerText = user.nama_lengkap;
    if (el('sidebarUserRole')) el('sidebarUserRole').innerText = jabLabel;
    if (el('roleBadgeHeader')) el('roleBadgeHeader').innerText = jabLabel;
    if (el('greetingHeadline')) el('greetingHeadline').innerText = 'Ringkasan koperasi';
    if (el('portalWelcomeTitle')) el('portalWelcomeTitle').innerText = 'Portal ' + user.nama_lengkap;
    if (el('lblLandingLogin')) el('lblLandingLogin').innerText = 'Portal';

    var initChars = String(user.nama_lengkap || 'U').split(' ').filter(Boolean).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
    ['topUserAvatar', 'sidebarUserAvatar'].forEach(function (avId) {
      var avEl = el(avId);
      if (!avEl) return;
      if (user.foto_url) {
        avEl.innerHTML = '<img src="' + esc(user.foto_url) + '" alt="" width="32" height="32" class="w-full h-full object-cover"/>';
      } else {
        avEl.innerText = initChars;
      }
    });

    // Role Banner
    var banner = el('roleBannerNotice');
    if (banner) {
      if (isPengawas) {
        banner.className = 'mb-5 p-3.5 rounded-xl ws-role-banner text-xs font-jakarta font-semibold flex flex-wrap items-center justify-between gap-2';
        banner.innerHTML = '<span>Mode Pengawas (hanya baca): Anda dapat memantau seluruh mutasi jurnal dan neraca tanpa akses mengubah data atau mengedit kartu.</span><span class="ws-meta-pill">Pengawas</span>';
      } else if (isAnggota && user.jabatan_struktural) {
        banner.className = 'mb-5 p-3.5 rounded-xl ws-role-banner text-xs font-jakarta font-semibold flex flex-wrap items-center justify-between gap-2';
        banner.innerHTML = '<span>Akun Anggota dan Pengurus Struktural (' + esc(user.jabatan_struktural) + '): dilengkapi fasilitas ID Card Pengurus dan Kartu Anggota resmi.</span><span class="ws-meta-pill">' + esc(user.jabatan_struktural) + '</span>';
      } else {
        banner.className = 'hidden';
      }
    }

    // Label tombol kartu di Dashboard (Revisi Poin 1 & 5)
    if (el('lblDashCardAction')) {
      el('lblDashCardAction').innerText = isBendahara ? 'Buka Studio Desain & Cetak Kartu' : 'Lihat & Unduh Kartu Identitas Saya';
    }
    if (el('btnPortalOfficerCard')) {
      el('btnPortalOfficerCard').style.display = user.jabatan_struktural ? 'inline-flex' : 'none';
    }
  }

  function navigate(viewName) {
    if (viewName !== 'landing' && !STATE.user) {
      openLoginModal();
      return;
    }

    // RBAC Route Guards
    if (STATE.user) {
      var r = STATE.user.role;
      if ((viewName === 'cms' || viewName === 'pilar-desa' || viewName === 'produk-admin' || viewName === 'crm' || viewName === 'keamanan') && r !== 'bendahara') {
        toast('Halaman tersebut hanya dapat diakses oleh Bendahara (Super Admin).', 'error');
        return;
      }
      if (viewName === 'jurnal' && r === 'anggota') {
        viewName = 'member-portal';
      }
      if (viewName === 'landing' && r !== 'bendahara') {
        // Revisi Poin 5: Pengawas & Anggota tidak dialihkan ke landing page selama sesi aktif
        viewName = r === 'anggota' ? 'member-portal' : 'dashboard';
      }
    }

    STATE.view = viewName;
    if (STATE.user && viewName !== 'landing') {
      Sesi.perbaruiAktivitas(viewName);
    }

    if (viewName === 'landing') {
      el('view-landing').classList.remove('hidden');
      el('appShell').classList.add('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    el('view-landing').classList.add('hidden');
    el('appShell').classList.remove('hidden');
    document.querySelectorAll('.workspace-view').forEach(function (s) { s.classList.add('hidden'); });
    var target = el('view-' + viewName);
    if (target) target.classList.remove('hidden');

    renderNavigationShell();
    loadViewData(viewName);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function loadViewData(v) {
    if (v === 'dashboard' || v === 'member-portal') {
      Q('dash.summary').then(function (d) {
        if (!d) return;
        STATE.summary = d;
        renderDashboardAndPortal();
      }).catch(function () {});
    } else if (v === 'anggota') {
      Q('members.list').then(function (list) {
        STATE.members = (list || []).filter(function (m) {
          return String(m.id_anggota || '').trim() !== '' && String(m.nama_lengkap || '').trim() !== '';
        });
        renderMembersTable();
      });
    } else if (v === 'jurnal') {
      Q('journals.list').then(function (res) {
        if (!res) return;
        STATE.coa = res.akun || [];
        STATE.journals = res.jurnal || [];
        renderJournalsTable();
        if (App.renderJournalReportSummary) App.renderJournalReportSummary();
      });
    } else if (v === 'shu') {
      Promise.all([Q('dash.summary'), Q('members.list')]).then(function (res) {
        if (res[0]) STATE.summary = res[0];
        STATE.members = (res[1] || []).filter(function (m) { return String(m.id_anggota || '').trim() && String(m.nama_lengkap || '').trim(); });
        if (el('shuTotalInput') && Number(el('shuTotalInput').value) === 0 && STATE.summary && STATE.summary.keuangan) {
          el('shuTotalInput').value = Math.max(0, Number(STATE.summary.keuangan.shu_berjalan) || 0);
        }
        if (App.renderShuView) App.renderShuView();
      });
    } else if (v === 'rekap-wajib') {
      Promise.all([Q('members.list'), Q('journals.list')]).then(function (res) {
        STATE.members = (res[0] || []).filter(function (m) { return String(m.id_anggota || '').trim() && String(m.nama_lengkap || '').trim(); });
        if (res[1]) STATE.journals = res[1].jurnal || [];
        if (App.renderRekapWajibView) App.renderRekapWajibView();
      });
    } else if (v === 'produk-admin') {
      Q('products.list').then(function (list) {
        STATE.products = list || [];
        renderAdminProducts();
      });
    } else if (v === 'pilar-desa') {
      renderPilarDesaEditor();
    } else if (v === 'crm') {
      Q('crm.list').then(renderCrmView);
    } else if (v === 'cms') {
      populateCmsEditor();
    } else if (v === 'keamanan') {
      renderFonnteVaultStatus();
    }
  }

  // =========================================================
  // RENDER DASHBOARD (REVISI POIN 1: MINI CARD SESUAI USER LOGIN!) & PORTAL
  // =========================================================
  function renderDashboardAndPortal() {
    var d = STATE.summary;
    if (!d || !d.keuangan) return;
    var k = d.keuangan;

    if (el('metricKasMasuk')) el('metricKasMasuk').innerText = rp(k.kas_masuk_bulan_ini);
    if (el('metricAnggota')) el('metricAnggota').innerText = k.total_anggota + ' Jiwa';
    if (el('metricBeban')) el('metricBeban').innerText = rp(k.total_beban);
    if (el('metricKasUtama')) el('metricKasUtama').innerText = rp(k.total_kas);

    if (el('dashPendapatan')) el('dashPendapatan').innerText = rp(k.total_pendapatan);
    if (el('dashBeban')) el('dashBeban').innerText = rp(k.total_beban);
    if (el('dashShuNetto')) el('dashShuNetto').innerText = rp(k.shu_berjalan);
    if (el('dashPengawasName')) el('dashPengawasName').innerText = d.nama_pengawas || '-';

    // Neraca Modal Values
    if (el('nerKas')) el('nerKas').innerText = rp(k.kas_tunai);
    if (el('nerBank')) el('nerBank').innerText = rp(k.bank_operasional);
    if (el('nerPiutang')) el('nerPiutang').innerText = rp(k.piutang_anggota);
    if (el('nerTotAktiva')) el('nerTotAktiva').innerText = rp(k.total_aktiva);
    if (el('nerPokok')) el('nerPokok').innerText = rp(k.total_pokok);
    if (el('nerWajib')) el('nerWajib').innerText = rp(k.total_wajib);
    if (el('nerSukarela')) el('nerSukarela').innerText = rp(k.total_sukarela);
    if (el('nerShu')) el('nerShu').innerText = rp(k.shu_berjalan);
    if (el('nerTotPasiva')) el('nerTotPasiva').innerText = rp(k.total_pasiva);

    // Cashflow Bars
    var maxVal = Math.max(1, k.total_pokok, k.total_wajib, k.total_sukarela, k.total_beban);
    var barRow = function (lbl, val, fillCls) {
      var pct = Math.min(100, Math.round((val / maxVal) * 100));
      return '<div class="space-y-1.5">'
        + '<div class="flex justify-between text-xs font-jakarta font-semibold"><span>' + esc(lbl) + '</span><span class="tabular-nums">' + rp(val) + '</span></div>'
        + '<div class="ws-bar-track"><div class="ws-bar-fill ' + fillCls + '" style="width:' + pct + '%"></div></div>'
        + '</div>';
    };
    if (el('cashflowBarsContainer')) {
      el('cashflowBarsContainer').innerHTML =
        barRow('Akumulasi Simpanan Pokok', k.total_pokok, 'ws-bar-primary') +
        barRow('Akumulasi Simpanan Wajib', k.total_wajib, 'ws-bar-slate') +
        barRow('Simpanan Sukarela Anggota', k.total_sukarela, 'ws-bar-debit') +
        barRow('Total Pengeluaran & Beban Operasional', k.total_beban, 'ws-bar-kredit');
    }

    // REVISI POIN 1: Render Kartu Live di Dashboard berdasarkan pengguna yang sedang login & desain template aktif!
    if (STATE.user) {
      var cardHtml = buildKopdesMemberCardFrontHtml(STATE.user, true);
      if (el('dashLiveCardMount')) el('dashLiveCardMount').innerHTML = cardHtml;
      if (el('portalMiniCardMount')) el('portalMiniCardMount').innerHTML = cardHtml;
    }

    // Mutasi Jurnal Terkini
    if (el('dashRecentJournals')) {
      var jList = (d.jurnal_terbaru || []).filter(function (j) {
        return String(j.id_jurnal || '').trim() !== '' && String(j.deskripsi || '').trim() !== '';
      });
      el('dashRecentJournals').innerHTML = jList.length === 0
        ? '<p class="text-xs text-slate-500 py-6 text-center">Belum ada transaksi jurnal pada periode ini.</p>'
        : jList.slice(0, 6).map(function (j) {
            var isDeb = Number(j.debit) > 0;
            return '<div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs gap-2">'
              + '<div class="min-w-0">'
              + '  <strong class="font-jakarta text-navy-midnight block truncate">' + esc(j.deskripsi) + '</strong>'
              + '  <span class="text-[11px] text-slate-500">' + esc(j.kode_akun) + ' - ' + esc(j.nama_akun) + '</span>'
              + '</div>'
              + '<strong class="font-jakarta shrink-0 tabular-nums ' + (isDeb ? 'text-emerald-700' : 'text-primary') + '">' + (isDeb ? '+' : '-') + rp(isDeb ? j.debit : j.kredit) + '</strong>'
              + '</div>';
          }).join('');
    }

    // Portal Anggota & Transparansi
    var sp = d.simpanan_saya || { pokok: 0, wajib: 0, sukarela: 0 };
    if (el('portalSaldoPokok')) el('portalSaldoPokok').innerText = rp(sp.pokok);
    if (el('portalSaldoWajib')) el('portalSaldoWajib').innerText = rp(sp.wajib);
    if (el('portalSaldoSukarela')) el('portalSaldoSukarela').innerText = rp(sp.sukarela);

    if (el('transpAnggota')) el('transpAnggota').innerText = k.total_anggota + ' Orang';
    if (el('transpPokok')) el('transpPokok').innerText = rp(k.total_pokok);
    if (el('transpWajib')) el('transpWajib').innerText = rp(k.total_wajib);
    if (el('transpKeluar')) el('transpKeluar').innerText = rp(k.total_beban);

    if (el('transpExpenseList')) {
      var exp = k.pengeluaran_rincian || [];
      el('transpExpenseList').innerHTML = exp.length === 0
        ? '<p class="text-xs text-slate-500 py-3">Belum ada pengeluaran kas koperasi yang tercatat.</p>'
        : exp.map(function (e) {
            return '<div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs gap-2">'
              + '<div class="min-w-0"><strong class="font-jakarta text-navy-midnight block truncate">' + esc(e.deskripsi) + '</strong><span class="text-[11px] text-slate-500">' + esc(e.tanggal) + ' | ' + esc(e.nama_akun) + '</span></div>'
              + '<strong class="font-jakarta text-primary shrink-0 tabular-nums">-' + rp(e.nominal) + '</strong>'
              + '</div>';
          }).join('');
    }

    if (el('portalMyProducts')) {
      var mine = d.produk_saya || [];
      el('portalMyProducts').innerHTML = mine.length === 0
        ? '<p class="text-xs text-slate-500 py-2">Anda belum mengajukan produk UMKM.</p>'
        : mine.map(function (p) {
            var st = p.status === 'approved'
              ? '<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Disetujui &amp; Tayang</span>'
              : (p.status === 'rejected' ? '<span class="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">Ditolak</span>' : '<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">Menunggu Tinjauan</span>');
            return '<div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs gap-2">'
              + '<div><strong class="font-jakarta text-navy-midnight block">' + esc(p.nama_produk) + '</strong><span class="text-[11px] text-slate-500">' + rp(p.harga) + '</span></div>'
              + st + '</div>';
          }).join('');
    }
  }

  // =========================================================
  // TABEL ANGGOTA (Filter Ketat Privasi Peran + Reset PIN & Edit Jabatan)
  // =========================================================
  function renderMembersTable() {
    var head = el('membersTableHead');
    var body = el('membersTableBody');
    if (!head || !body || !STATE.user) return;

    var role = STATE.user.role;
    var isBendahara = role === 'bendahara';
    var isPengawas = role === 'pengawas';
    var q = (el('searchMemberInput') ? el('searchMemberInput').value : '').trim().toLowerCase();

    var filtered = (STATE.members || []).filter(function (m) {
      if (!String(m.id_anggota || '').trim() || !String(m.nama_lengkap || '').trim()) return false;
      if (!q) return true;
      return String(m.nama_lengkap || '').toLowerCase().indexOf(q) > -1 || String(m.id_anggota || '').toLowerCase().indexOf(q) > -1;
    });
    if (el('memberCountBadge')) el('memberCountBadge').innerText = filtered.length + ' Anggota';
    if (el('btnDeleteAllMembers')) {
      var hasDeletable = isBendahara && filtered.some(function (m) { return m.role !== 'bendahara' && (!STATE.user || String(m.id_anggota) !== String(STATE.user.id_anggota)); });
      el('btnDeleteAllMembers').classList.toggle('hidden', !hasDeletable);
    }

    if (isBendahara) {
      var pendNamaCount = (STATE.members || []).filter(function (x) { return !!String(x.nama_ajuan || '').trim(); }).length;
      STATE.badges.nama_pending = pendNamaCount;
      head.innerHTML = '<tr class="divide-x divide-black/10">'
        + '<th class="py-3 px-3 w-11 text-center"><input type="checkbox" id="chkSelectAllMembers" onchange="App.toggleMemberSelectAll(this.checked)" aria-label="Pilih semua anggota" class="w-4 h-4 accent-[#2f7077]"/></th>'
        + '<th class="py-3 px-4">No. Anggota</th>'
        + '<th class="py-3 px-4">Nama</th>'
        + '<th class="py-3 px-4">Jabatan</th>'
        + '<th class="py-3 px-4">Simp. Pokok</th>'
        + '<th class="py-3 px-4">Simp. Wajib</th>'
        + '<th class="py-3 px-4">NIK</th>'
        + '<th class="py-3 px-4">No. WA</th>'
        + '<th class="py-3 px-4 text-center">Tindakan</th>'
        + '</tr>';
      body.innerHTML = filtered.map(function (m) {
        var id = esc(m.id_anggota);
        var isSelfAdmin = STATE.user && (String(m.id_anggota) === String(STATE.user.id_anggota) || m.role === 'bendahara');
        var ajuanHtml = m.nama_ajuan
          ? '<div class="mt-1 p-1.5 rounded-lg bg-amber-50 border border-amber-300 text-[10.5px] text-amber-950 space-y-1">'
            + '<div>Ajuan: <strong>' + esc(m.nama_ajuan) + '</strong></div>'
            + '<div class="flex gap-1">'
            + '  <button type="button" onclick="App.reviewMemberName(\'' + id + '\', true)" class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">Setujui</button>'
            + '  <button type="button" onclick="App.reviewMemberName(\'' + id + '\', false)" class="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">Tolak</button>'
            + '</div></div>'
          : '';
        var kuotaInfo = m.role === 'bendahara' ? 'Foto: Bebas' : ('Foto: ' + (Number(m.foto_ganti_count) || 0) + '/2x');
        var jabLabel = m.jabatan_struktural || (m.role === 'pengawas' ? 'Pengawas' : (m.role === 'bendahara' ? 'Bendahara' : 'Anggota'));
        return '<tr class="hover:bg-slate-50 divide-x divide-black/10">'
          + '<td class="py-3 px-3 text-center">' + (!isSelfAdmin ? '<input type="checkbox" class="chk-member-row w-4 h-4 accent-[#2f7077]" value="' + id + '" onchange="App.updateSelectedMembersUI()"/>' : '') + '</td>'
          + '<td class="py-3 px-4 font-mono text-xs font-bold text-primary whitespace-nowrap">' + id + '<span class="block text-[10px] font-sans font-normal text-slate-400 mt-0.5">' + kuotaInfo + '</span></td>'
          + '<td class="py-3 px-4 whitespace-nowrap"><strong class="font-jakarta text-navy-midnight">' + esc(m.nama_lengkap) + '</strong>' + ajuanHtml + '</td>'
          + '<td class="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">' + esc(jabLabel) + '</td>'
          + '<td class="py-3 px-4 font-semibold text-emerald-700 tabular-nums whitespace-nowrap">' + rp(m.simpanan_pokok) + '</td>'
          + '<td class="py-3 px-4 font-semibold text-navy-midnight tabular-nums whitespace-nowrap">' + rp(m.simpanan_wajib) + '</td>'
          + '<td class="py-3 px-4 font-mono text-[11.5px] text-slate-600 whitespace-nowrap">' + esc(m.nik || '-') + '</td>'
          + '<td class="py-3 px-4 font-mono text-[11.5px] text-slate-600 whitespace-nowrap">' + esc(m.no_wa || '-') + '</td>'
          + '<td class="py-3 px-4 text-center whitespace-nowrap"><div class="inline-flex items-center justify-center gap-1.5">'
          + '  <button type="button" onclick="App.openCardForMember(\'' + id + '\')" class="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-navy-midnight text-[11px] font-semibold border border-black/10">Kartu</button>'
          + '  <button type="button" onclick="App.openEditMemberModal(\'' + id + '\')" class="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-semibold border border-blue-200">Edit</button>'
          + '  <button type="button" onclick="App.resetMemberPinAdmin(\'' + id + '\')" class="px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-semibold border border-amber-200">PIN</button>'
          + (!isSelfAdmin ? '  <button type="button" onclick="App.deleteMemberAdmin(\'' + id + '\')" class="px-2.5 py-1 rounded-md bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-semibold border border-red-200">Hapus</button>' : '')
          + '</div></td></tr>';
      }).join('');
      if (App.updateSelectedMembersUI) App.updateSelectedMembersUI();
    } else if (isPengawas) {
      // Pengawas: Tanpa kolom WA, Tanpa ikon WA, Tanpa NIK
      head.innerHTML = '<tr><th class="py-3 px-4">No. Anggota</th><th class="py-3 px-4">Nama Anggota</th><th class="py-3 px-4">Jabatan / Peran</th><th class="py-3 px-4">Simp. Pokok</th><th class="py-3 px-4">Simp. Wajib</th></tr>';
      body.innerHTML = filtered.map(function (m) {
        return '<tr class="hover:bg-slate-50">'
          + '<td class="py-3 px-4 font-mono font-bold text-primary">' + esc(m.id_anggota) + '</td>'
          + '<td class="py-3 px-4 font-jakarta font-bold text-navy-midnight">' + esc(m.nama_lengkap) + '</td>'
          + '<td class="py-3 px-4 text-xs uppercase text-slate-600">' + esc(m.jabatan_struktural || m.role) + '</td>'
          + '<td class="py-3 px-4 font-jakarta font-bold text-emerald-700 tabular-nums">' + rp(m.simpanan_pokok) + '</td>'
          + '<td class="py-3 px-4 font-jakarta font-bold text-navy-midnight tabular-nums">' + rp(m.simpanan_wajib) + '</td>'
          + '</tr>';
      }).join('');
    } else {
      // Anggota: Hanya Nama Anggota & Status/Jabatan (0 data sensitif)
      head.innerHTML = '<tr><th class="py-3 px-4">No</th><th class="py-3 px-4">Nama Anggota Koperasi</th><th class="py-3 px-4">Peran / Jabatan</th><th class="py-3 px-4">Status</th></tr>';
      body.innerHTML = filtered.map(function (m, idx) {
        return '<tr class="hover:bg-slate-50">'
          + '<td class="py-3 px-4 text-slate-500">' + (idx + 1) + '</td>'
          + '<td class="py-3 px-4 font-jakarta font-bold text-navy-midnight">' + esc(m.nama_lengkap) + '</td>'
          + '<td class="py-3 px-4 text-xs uppercase text-slate-600">' + esc(m.jabatan_struktural || m.role) + '</td>'
          + '<td class="py-3 px-4"><span class="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">' + esc(m.status_aktif || 'Aktif') + '</span></td>'
          + '</tr>';
      }).join('');
    }
  }

  // =========================================================
  // STUDIO DESAIN KARTU (SUPER ADMIN) VS VIEWER KARTU SAYA (PENGAWAS/ANGGOTA)
  // =========================================================
  function openCardStudio(editorAllowed, forcedKind, forcedMemberId) {
    if (!STATE.user) return;
    var isBendahara = STATE.user.role === 'bendahara';
    STATE.cardEditorMode = !!(isBendahara && editorAllowed);
    STATE.cardKind = forcedKind || 'member';

    var ensureMembers = isBendahara && STATE.members.length <= 1
      ? Q('members.list').then(function (l) { STATE.members = l || []; })
      : Promise.resolve();

    ensureMembers.then(function () {
      var adminPanel = el('cardAdminEditorPanel');
      var selectWrap = el('cardMemberSelectWrap');
      var sel = el('cardMemberSelect');

      // REVISI POIN 5: Pengawas & Anggota TIDAK pernah bisa melihat kontrol edit kartu
      if (adminPanel) adminPanel.classList.toggle('hidden', !STATE.cardEditorMode);
      if (selectWrap) selectWrap.style.display = isBendahara ? '' : 'none';

      if (el('cardModalTitle')) {
        el('cardModalTitle').innerText = STATE.cardEditorMode
          ? 'Studio Desain & Cetak Kartu (Super Admin)'
          : ('Kartu Identitas Resmi: ' + STATE.user.nama_lengkap);
      }

      // Apakah pengguna punya akses tab ID Card Pengurus/Pengawas?
      var canSeeOfficerTab = isBendahara || STATE.user.role === 'pengawas' || !!STATE.user.jabatan_struktural;
      if (el('tabCardOfficer')) el('tabCardOfficer').style.display = canSeeOfficerTab ? '' : 'none';
      if (!canSeeOfficerTab && STATE.cardKind === 'officer') STATE.cardKind = 'member';

      if (isBendahara && sel) {
        var list = STATE.members.length ? STATE.members : [STATE.user];
        sel.innerHTML = list.map(function (m) {
          return '<option value="' + esc(m.id_anggota) + '">' + esc(m.id_anggota) + ' - ' + esc(m.nama_lengkap) + '</option>';
        }).join('');
        sel.value = forcedMemberId || STATE.user.id_anggota;
      }

      if (el('cardAccentColorInput')) el('cardAccentColorInput').value = STATE.settings.card_member_accent || '#C8102E';
      if (el('officerColor1Input')) el('officerColor1Input').value = STATE.settings.card_officer_accent1 || '#B45309';
      if (el('officerColor2Input')) el('officerColor2Input').value = STATE.settings.card_officer_accent2 || '#1E1B4B';
      if (el('cardCoopNameInput')) el('cardCoopNameInput').value = STATE.settings.nama_koperasi || '';
      if (el('cardDesaNameInput')) el('cardDesaNameInput').value = STATE.settings.nama_desa || '';
      if (el('cardSubTextInput')) el('cardSubTextInput').value = STATE.settings.nomor_ahu || '';
      if (el('cardWebInput')) el('cardWebInput').value = STATE.settings.web_koperasi || '';
      var mOp = STATE.settings.card_member_bg_opacity !== undefined && STATE.settings.card_member_bg_opacity !== '' ? STATE.settings.card_member_bg_opacity : '15';
      var oOp = STATE.settings.card_officer_bg_opacity !== undefined && STATE.settings.card_officer_bg_opacity !== '' ? STATE.settings.card_officer_bg_opacity : '20';
      if (el('cardMemberOpacityInput')) el('cardMemberOpacityInput').value = mOp;
      if (el('cardMemberOpacityVal')) el('cardMemberOpacityVal').innerText = mOp + '%';
      if (el('cardOfficerOpacityInput')) el('cardOfficerOpacityInput').value = oOp;
      if (el('cardOfficerOpacityVal')) el('cardOfficerOpacityVal').innerText = oOp + '%';

      switchCardKind(STATE.cardKind);
      showModal('cardStudioModal');
    });
  }

  function switchCardKind(kind) {
    STATE.cardKind = kind;
    var b1 = el('tabCardMember'), b2 = el('tabCardOfficer');
    if (b1) b1.className = 'min-h-[40px] px-4 rounded-xl font-jakarta text-xs font-bold ' + (kind === 'member' ? 'bg-navy-midnight text-white' : 'text-navy-midnight');
    if (b2) b2.className = 'min-h-[40px] px-4 rounded-xl font-jakarta text-xs font-bold ' + (kind === 'officer' ? 'bg-navy-midnight text-white' : 'text-navy-midnight');
    renderCardStudioPreview();
  }

  function renderCardStudioPreview() {
    var area = el('cardPrintArea');
    if (!area || !STATE.user) return;

    var targetMember = STATE.user;
    if (STATE.user.role === 'bendahara' && el('cardMemberSelect') && el('cardMemberSelect').value) {
      var found = (STATE.members || []).filter(function (m) { return m.id_anggota === el('cardMemberSelect').value; })[0];
      if (found) targetMember = found;
    }

    if (STATE.cardKind === 'officer') {
      area.innerHTML = '<div class="flex flex-col items-center gap-2 w-full">'
        + '<span class="no-print font-jakarta text-[11px] uppercase font-bold text-slate-400">ID Card Vertikal Pengurus &amp; Pengawas (54 x 85.6 mm)</span>'
        + buildOfficerLanyardCardHtml(targetMember)
        + '</div>';
    } else {
      area.innerHTML = '<div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-center justify-items-center w-full max-w-3xl">'
        + '<div class="flex flex-col items-center w-full"><span class="no-print font-jakarta text-[11px] uppercase font-bold text-slate-400 mb-2">Tampak Depan</span>' + buildKopdesMemberCardFrontHtml(targetMember, false) + '</div>'
        + '<div class="flex flex-col items-center w-full"><span class="no-print font-jakarta text-[11px] uppercase font-bold text-slate-400 mb-2">Tampak Belakang</span>' + buildKopdesMemberCardBackHtml(targetMember) + '</div>'
        + '</div>';
    }
  }

  // =========================================================
  // JURNAL, PRODUK ADMIN, DOKUMEN QR, CRM WA, KEAMANAN, & CMS
  // =========================================================
  function renderJournalsTable() {
    var tb = el('journalTableBody');
    if (!tb) return;
    var totD = 0, totK = 0;
    if (!STATE.journals || STATE.journals.length === 0) {
      tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-500">Belum ada entri jurnal umum.</td></tr>';
    } else {
      tb.innerHTML = STATE.journals.map(function (j) {
        var d = Number(j.debit) || 0, k = Number(j.kredit) || 0;
        totD += d; totK += k;
        return '<tr class="hover:bg-slate-50">'
          + '<td class="py-2.5 px-4 font-mono font-bold text-navy-midnight whitespace-nowrap">' + esc(j.id_jurnal) + '</td>'
          + '<td class="py-2.5 px-4 text-slate-500 whitespace-nowrap">' + esc(j.tanggal) + '</td>'
          + '<td class="py-2.5 px-4"><span class="font-mono text-primary font-bold">' + esc(j.kode_akun) + '</span> ' + esc(j.nama_akun) + '</td>'
          + '<td class="py-2.5 px-4 text-slate-700">' + esc(j.deskripsi) + '</td>'
          + '<td class="py-2.5 px-4 text-right font-jakarta font-bold tabular-nums ' + (d > 0 ? 'text-emerald-700' : 'text-slate-300') + '">' + rp(d) + '</td>'
          + '<td class="py-2.5 px-4 text-right font-jakarta font-bold tabular-nums ' + (k > 0 ? 'text-primary' : 'text-slate-300') + '">' + rp(k) + '</td>'
          + '</tr>';
      }).join('');
    }
    if (el('footDebit')) el('footDebit').innerText = rp(totD);
    if (el('footKredit')) el('footKredit').innerText = rp(totK);
  }

  function renderAdminProducts() {
    var tb = el('adminProductsBody');
    if (!tb) return;
    var list = STATE.products || [];
    var pend = list.filter(function (p) { return p.status === 'pending'; }).length;
    STATE.badges.produk_pending = pend;
    if (el('produkPendingBadge')) el('produkPendingBadge').innerText = pend + ' Menunggu Tinjauan';
    renderNavigationShell();

    if (list.length === 0) {
      tb.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-500">Belum ada produk UMKM. Klik "+ Tambah Produk UMKM" untuk menayangkan produk ke Etalase Landing Page.</td></tr>';
      return;
    }
    tb.innerHTML = list.map(function (p) {
      var id = esc(p.id_produk);
      var st = p.status === 'approved'
        ? '<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Tayang</span>'
        : (p.status === 'rejected' ? '<span class="px-2.5 py-1 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">Ditolak</span>' : '<span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">Menunggu</span>');
      return '<tr class="hover:bg-slate-50">'
        + '<td class="py-3 px-4"><div class="flex items-center gap-2.5"><img src="' + esc(p.foto_url || './assets/logos/logo-2.jpg') + '" alt="" width="44" height="44" class="w-11 h-11 rounded-xl object-cover shrink-0"/><div><strong class="font-jakarta text-navy-midnight block">' + esc(p.nama_produk) + '</strong><span class="text-[10px] uppercase text-primary font-bold">' + esc(p.kategori) + '</span></div></div></td>'
        + '<td class="py-3 px-4"><strong class="font-jakarta block">' + esc(p.pengaju_nama) + '</strong><span class="font-mono text-[10px] text-slate-500">' + esc(p.whatsapp || '-') + '</span></td>'
        + '<td class="py-3 px-4 font-jakarta font-bold text-primary tabular-nums whitespace-nowrap">' + rp(p.harga) + '</td>'
        + '<td class="py-3 px-4 text-[11px] space-y-0.5"><div class="font-mono">Halal: ' + esc(p.no_halal || '-') + '</div><div class="font-mono">BPOM: ' + esc(p.no_bpom || '-') + '</div><div class="text-[10px] text-slate-500 truncate max-w-[180px]">' + esc(p.sop_produk || '-') + '</div></td>'
        + '<td class="py-3 px-4">' + st + '</td>'
        + '<td class="py-3 px-4 text-center"><div class="flex items-center justify-center gap-1.5 flex-wrap">'
        +   (p.status !== 'approved' ? '<button type="button" onclick="App.reviewProduct(\'' + id + '\',\'approved\')" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-jakarta text-[11px] font-bold">Setujui &amp; WA</button>' : '')
        +   (p.status !== 'rejected' ? '<button type="button" onclick="App.reviewProduct(\'' + id + '\',\'rejected\')" class="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-jakarta text-[11px] font-bold">Tolak &amp; WA</button>' : '')
        + '  <button type="button" onclick="App.deleteProduct(\'' + id + '\')" class="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-jakarta text-[11px] font-bold">Hapus</button>'
        + '</div></td></tr>';
    }).join('');
  }

  function renderCrmView(data) {
    if (!data) return;
    var cBox = el('crmContactsContainer');
    var qBox = el('crmQueueContainer');
    if (cBox) {
      var list = data.kontak || [];
      cBox.innerHTML = list.length === 0
        ? '<p class="text-xs text-slate-500 py-3">Klik "Sinkronkan Kontak Anggota" untuk memuat buku kontak koperasi.</p>'
        : list.map(function (k) {
            var isOptOut = k.OptOut === 'YA';
            return '<div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs gap-2">'
              + '<div><strong class="font-jakarta text-navy-midnight">' + esc(k.Nama) + '</strong> <span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-200">' + esc(k.Segmen) + '</span><div class="font-mono text-[11px] text-slate-500">' + esc(k.NoWA) + '</div></div>'
              + '<button type="button" onclick="App.toggleCrmOptOut(\'' + esc(k.KontakID) + '\')" class="px-3 py-1.5 rounded-lg font-jakarta text-[11px] font-bold ' + (isOptOut ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800') + '">' + (isOptOut ? 'Opt-Out (Berhenti)' : 'Aktif Terima WA') + '</button>'
              + '</div>';
          }).join('');
    }
    if (qBox) {
      var ant = data.antrian || [];
      qBox.innerHTML = ant.length === 0
        ? '<p class="text-slate-400">Belum ada riwayat antrean notifikasi.</p>'
        : ant.map(function (a) {
            return '<div class="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-100"><span><strong>' + esc(a.NamaPenerima) + '</strong> (' + esc(a.Event) + ')</span><span class="font-mono text-[11px] text-emerald-700">' + esc(a.Status) + '</span></div>';
          }).join('');
    }
  }

  function populateCmsEditor() {
    var c = STATE.settings || {};
    var setVal = function (id, v) { if (el(id)) el(id).value = v || ''; };
    setVal('cmsNamaKop', c.nama_koperasi);
    setVal('cmsNamaDesa', c.nama_desa);
    setVal('cmsNomorAhu', c.nomor_ahu);
    setVal('cmsWebKop', c.web_koperasi);
    setVal('cmsHeroHeadline', c.hero_headline);
    setVal('cmsHeroSub', c.hero_subheadline);
    setVal('cmsTahunAktif', c.tahun_aktif);
    setVal('cmsTarifPokok', c.tarif_pokok);
    setVal('cmsTarifWajib', c.tarif_wajib);
    setVal('cmsFooterAlamat', c.footer_alamat);
    setVal('cmsFooterEmail', c.footer_email);
    setVal('cmsFooterTelepon', c.footer_telepon);
    setVal('cmsFooterJam', c.footer_jam);
    setVal('cmsFooterCopy', c.footer_copyright);
    if (el('cmsHeroPreview') && c.hero_image_url) el('cmsHeroPreview').src = c.hero_image_url;
    if (el('cmsAlurPreview') && c.alur_daftar_image_url) el('cmsAlurPreview').src = c.alur_daftar_image_url;
    renderCmsPengurusList();
  }

  var PILAR_KATEGORI_LIST = [
    'Pertanian',
    'Perkebunan',
    'Perikanan',
    'Peternakan',
    'Kuliner & Olahan Pangan',
    'Kerajinan & Kriya',
    'Wisata Desa',
    'Jasa & Perdagangan'
  ];

  var PILAR_ICON_MAP = {
    'Pertanian': 'agriculture',
    'Perkebunan': 'forest',
    'Perikanan': 'set_meal',
    'Peternakan': 'pets',
    'Kuliner & Olahan Pangan': 'restaurant_menu',
    'Kerajinan & Kriya': 'palette',
    'Wisata Desa': 'tour',
    'Jasa & Perdagangan': 'storefront'
  };

  function renderPilarDesaEditor() {
    var grid = el('pilarDesaEditorGrid');
    if (!grid) return;
    if (!Array.isArray(STATE.potensi) || STATE.potensi.length === 0) {
      STATE.potensi = [
        { id: 1, kategori: 'Pertanian', judul: 'Pertanian Organik', icon: 'agriculture', deskripsi_singkat: 'Hasil panen unggulan warga desa.', deskripsi_lengkap: 'Program kemitraan hasil tani bersama Koperasi Merah Putih.', gambar: 'https://images.unsplash.com/photo-1523741543316-beb7fc7023d8?auto=format&fit=crop&w=1000&q=80' }
      ];
    }

    grid.innerHTML = STATE.potensi.map(function (p, idx) {
      var curCat = p.kategori || 'Pertanian';
      var optsList = PILAR_KATEGORI_LIST.indexOf(curCat) > -1 ? PILAR_KATEGORI_LIST : PILAR_KATEGORI_LIST.concat([curCat]);
      var optionsHtml = optsList.map(function (k) {
        return '<option value="' + esc(k) + '" ' + (curCat === k ? 'selected' : '') + '>' + esc(k) + '</option>';
      }).join('');

      return '<div class="ws-panel p-5 rounded-xl space-y-3.5">'
        + '<div class="flex items-center justify-between gap-2 border-b border-black/10 pb-2.5">'
        + '  <div class="flex items-center gap-2">'
        + '    <span class="ws-meta-pill">Pilar ' + (idx + 1) + '</span>'
        + '    <strong class="font-jakarta text-sm font-semibold text-navy-midnight truncate">' + esc(p.judul || ('Pilar Desa ' + (idx + 1))) + '</strong>'
        + '  </div>'
        + (STATE.potensi.length > 1 ? '<button type="button" onclick="App.removePilarDesaItem(' + idx + ')" class="ws-btn-secondary px-2.5 min-h-[30px] text-[11px] text-red-700">Hapus</button>' : '')
        + '</div>'
        + '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">'
        + '  <div><label class="block font-jakarta text-xs font-medium mb-1">Judul pilar</label><input type="text" value="' + esc(p.judul || '') + '" oninput="App.updatePilarField(' + idx + ', \'judul\', this.value)" class="w-full min-h-[40px] px-3 rounded-lg ws-well text-xs font-medium"/></div>'
        + '  <div><label class="block font-jakarta text-xs font-medium mb-1">Kategori potensi (terpisah)</label><select onchange="App.updatePilarField(' + idx + ', \'kategori\', this.value)" class="w-full min-h-[40px] px-3 rounded-lg ws-well text-xs font-medium">' + optionsHtml + '</select></div>'
        + '</div>'
        + '<div><label class="block font-jakarta text-xs font-medium mb-1">Deskripsi singkat (tampil di kartu depan)</label><textarea rows="2" oninput="App.updatePilarField(' + idx + ', \'deskripsi_singkat\', this.value)" class="w-full p-3 rounded-lg ws-well text-xs">' + esc(p.deskripsi_singkat || '') + '</textarea></div>'
        + '<div><label class="block font-jakarta text-xs font-medium mb-1">Cerita lengkap (tampil saat pilar diklik)</label><textarea rows="3" oninput="App.updatePilarField(' + idx + ', \'deskripsi_lengkap\', this.value)" class="w-full p-3 rounded-lg ws-well text-xs">' + esc(p.deskripsi_lengkap || '') + '</textarea></div>'
        + '<div class="p-3 rounded-lg ws-well flex items-center gap-3">'
        + '  <div class="w-24 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">'
        + '    <img id="pilarImgPreview_' + idx + '" src="' + esc(p.gambar || './assets/logos/logo-2.jpg') + '" alt="Foto Pilar" width="96" height="64" class="w-full h-full object-contain"/>'
        + '  </div>'
        + '  <div class="min-w-0 flex-1">'
        + '    <input type="file" id="filePilarImg_' + idx + '" accept="image/*" onchange="App.handlePilarImageFile(' + idx + ', this)" class="hidden"/>'
        + '    <button type="button" onclick="document.getElementById(\'filePilarImg_' + idx + '\').click()" class="min-h-[38px] px-3.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 font-jakarta text-xs font-bold">Unggah Foto Pilar ' + (idx + 1) + '</button>'
        + '    <span id="pilarImgStatus_' + idx + '" class="block text-[10.5px] text-slate-500 mt-1">Klik Simpan Pilar Desa setelah memilih gambar baru.</span>'
        + '  </div>'
        + '</div>'
        + '</div>';
    }).join('');
  }

  function renderCmsPengurusList() {
    var box = el('cmsPengurusList');
    if (!box) return;
    var sorted = (STATE.pengurus || []).slice().sort(function (a, b) { return (Number(a.urutan) || 99) - (Number(b.urutan) || 99); });
    STATE.pengurus = sorted.map(function (p, i) { p.urutan = i + 1; return p; });

    box.innerHTML = STATE.pengurus.map(function (t, idx) {
      var checked = String(t.tampil_semua) !== 'false' ? 'checked' : '';
      return '<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">'
        + '<div class="flex items-center gap-2.5 min-w-0">'
        + '  <img src="' + esc(t.foto_url || avatarUrl({ nama_lengkap: t.nama })) + '" alt="" width="40" height="40" class="w-10 h-10 rounded-lg object-cover shrink-0"/>'
        + '  <div class="min-w-0">'
        + '    <strong class="font-jakarta text-navy-midnight block truncate">' + (idx + 1) + '. ' + esc(t.nama) + '</strong>'
        + '    <span class="text-[11px] text-slate-500 block truncate">' + esc(t.jabatan || (t.divisi === 'manager' ? 'Manager (Jabatan Opsional)' : t.divisi)) + ' <span class="uppercase font-bold text-[9.5px] text-slate-400">[' + esc(t.divisi || 'pengurus') + ']</span></span>'
        + '    <label class="inline-flex items-center gap-1 text-[10px] text-primary font-bold mt-0.5"><input type="checkbox" ' + checked + ' onchange="App.togglePengurusInti(' + idx + ', this.checked)"/> Tampil di 4 Pilar Inti</label>'
        + '  </div>'
        + '</div>'
        + '<div class="flex items-center gap-1 shrink-0">'
        + '  <select onchange="App.setPengurusTheme(' + idx + ', this.value)" aria-label="Warna Pilar" class="px-1.5 py-1 rounded bg-white border text-[10px] font-bold">'
        + '    <option value="amber" ' + (t.tema_pilar === 'amber' ? 'selected' : '') + '>Emas</option>'
        + '    <option value="rose" ' + (t.tema_pilar === 'rose' ? 'selected' : '') + '>Marun</option>'
        + '    <option value="teal" ' + (t.tema_pilar === 'teal' ? 'selected' : '') + '>Teal</option>'
        + '    <option value="indigo" ' + (t.tema_pilar === 'indigo' ? 'selected' : '') + '>Indigo</option>'
        + '  </select>'
        + '  <button type="button" onclick="App.movePengurus(' + idx + ',-1)" aria-label="Geser Naik" class="w-7 h-7 rounded bg-white border flex items-center justify-center">&uarr;</button>'
        + '  <button type="button" onclick="App.movePengurus(' + idx + ',1)" aria-label="Geser Turun" class="w-7 h-7 rounded bg-white border flex items-center justify-center">&darr;</button>'
        + '  <button type="button" onclick="App.removePengurus(' + idx + ')" aria-label="Hapus Pengurus" class="w-7 h-7 rounded bg-red-50 text-red-600 flex items-center justify-center">&times;</button>'
        + '</div></div>';
    }).join('');
  }

  function renderFonnteVaultStatus() {
    var st = el('fonnteMaskedStatus');
    if (!st) return;
    if (STATE.rahasia && STATE.rahasia.fonnte_terpasang) {
      st.innerText = 'Aktif (' + STATE.rahasia.fonnte_masked + ')';
      st.className = 'font-mono text-emerald-700';
    } else {
      st.innerText = 'Belum Diisi (Fallback wa.me Aktif)';
      st.className = 'font-mono text-slate-600';
    }
  }

  // =========================================================
  // MODAL HELPERS & ESCAPE KEY ACCESSIBILITY
  // =========================================================
  function showModal(id) {
    closeAllModals();
    var m = el(id);
    if (m) {
      m.classList.remove('hidden');
      m.classList.add('flex');
    }
  }

  function resetRegisterFormFields() {
    STATE.tempRegPhoto = '';
    var frm = el('formRegisterMember');
    if (frm && frm.reset) frm.reset();
    ['regNama', 'regNik', 'regWa', 'regAlamat', 'fileRegPhoto'].forEach(function (id) {
      if (el(id)) el(id).value = '';
    });
    if (el('regRoleCategory')) el('regRoleCategory').value = 'anggota';
    if (el('regJabatanBox')) el('regJabatanBox').classList.add('hidden');
    if (el('regJabatanSelect')) el('regJabatanSelect').innerHTML = '';
    if (el('regSetorPokok')) el('regSetorPokok').checked = true;
    if (el('regPhotoPreview')) el('regPhotoPreview').src = (STATE.settings && STATE.settings.logo_url) || './assets/logos/logo-2.jpg';
    if (el('regPhotoStatus')) el('regPhotoStatus').innerText = 'Foto tampil di Kartu Anggota (pergantian foto mandiri setelah daftar dibatasi maks. 2x).';
    if (el('regNikCount')) { el('regNikCount').innerText = '0/16 digit'; el('regNikCount').className = 'font-mono text-[10.5px] font-bold text-slate-400'; }
    if (el('regWaCount')) { el('regWaCount').innerText = '0/14 digit'; el('regWaCount').className = 'font-mono text-[10.5px] font-bold text-slate-400'; }
    if (el('regSameNameHint')) el('regSameNameHint').classList.add('hidden');
  }

  function closeAllModals() {
    var regModal = el('registerModal');
    if (regModal && !regModal.classList.contains('hidden')) {
      resetRegisterFormFields();
    }
    document.querySelectorAll('.modal-backdrop, #mobileAppDrawer').forEach(function (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAllModals();
  });

  // Idle Session Timer (3 Jam Auto-Logout + Sinkronisasi Aktivitas)
  var idleHandle = null;
  var lastIdleSync = 0;
  function touchIdle() {
    if (!STATE.user) return;
    var now = Date.now();
    if (now - lastIdleSync > 20000) {
      lastIdleSync = now;
      if (typeof Sesi !== 'undefined' && Sesi.perbaruiAktivitas) Sesi.perbaruiAktivitas(STATE.view);
    }
    clearTimeout(idleHandle);
    idleHandle = setTimeout(function () {
      if (STATE.user) {
        App.handleLogout();
        toast('Sesi ditutup otomatis setelah 3 jam demi keamanan akun.', 'info');
      }
    }, 3 * 60 * 60 * 1000);
  }
  ['click', 'keydown', 'touchstart', 'mousemove', 'scroll'].forEach(function (ev) {
    document.addEventListener(ev, touchIdle, { passive: true });
  });

  // =========================================================
  // PWA SERVICE WORKER & INSTALL PROMPT
  // =========================================================
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    STATE.deferredPwaPrompt = e;
    if (el('btnInstallLanding')) el('btnInstallLanding').classList.remove('hidden');
  });

  // =========================================================
  // PUBLIC API (window.App)
  // =========================================================
  var App = {
    init: function () {
      // Theme Init
      var savedTheme = localStorage.getItem('sipoko_theme');
      var isDark = savedTheme === 'dark';
      document.documentElement.classList.toggle('dark', isDark);
      document.querySelectorAll('.theme-icon').forEach(function (ic) { ic.innerText = isDark ? 'light_mode' : 'dark_mode'; });

      var savedSesi = Sesi.baca();
      var snap = loadLandingSnapshot();
      var loaderReleased = false;
      var releaseLoader = function (delayMs) {
        if (loaderReleased) return;
        loaderReleased = true;
        setTimeout(function () { setAppLoading(false); }, delayMs || 0);
      };
      // Pengaman maksimal 5 detik agar overlay loading tidak pernah macet
      setTimeout(function () { releaseLoader(0); }, 5000);

      // 0. Hidrasi Instan dari Snapshot Lokal (Anti-Flash Gambar Hero/Logo Saat Refresh!)
      if (snap) {
        STATE.settings = Object.assign({}, STATE.settings, snap.settings || {});
        if (Array.isArray(snap.potensi)) STATE.potensi = snap.potensi;
        if (Array.isArray(snap.pengurus)) STATE.pengurus = snap.pengurus;
        if (Array.isArray(snap.produk)) STATE.products = snap.produk;
        if (snap.stats) {
          if (el('statTotalKas')) el('statTotalKas').innerText = rp(snap.stats.total_kas);
          if (el('statTotalAnggota')) el('statTotalAnggota').innerText = snap.stats.total_anggota + ' Orang';
          if (el('statTotalProduk')) el('statTotalProduk').innerText = snap.stats.total_produk + ' Produk';
        }
        applyBrandingAndLanding(false);
        if (!savedSesi) releaseLoader(240);
      }

      if (API.isLiveGas()) {
        if (el('demoQuickLoginBox')) el('demoQuickLoginBox').classList.add('hidden');
        API.hangatkan('boot');
      }

      // 1. Load Public Landing Data (Sinkronisasi Segar dari Server & Simpan Snapshot)
      Q('public.landing').then(function (d) {
        if (!d) { releaseLoader(100); return; }
        STATE.settings = Object.assign({}, STATE.settings, d.settings || {});
        STATE.potensi = d.potensi || [];
        STATE.pengurus = d.pengurus || [];
        STATE.products = d.produk || [];
        if (d.stats) {
          if (el('statTotalKas')) el('statTotalKas').innerText = rp(d.stats.total_kas);
          if (el('statTotalAnggota')) el('statTotalAnggota').innerText = d.stats.total_anggota + ' Orang';
          if (el('statTotalProduk')) el('statTotalProduk').innerText = d.stats.total_produk + ' Produk';
        }
        applyBrandingAndLanding(true);
        saveLandingSnapshot(d.stats);
        releaseLoader(150);
      }).catch(function () {
        applyBrandingAndLanding(true);
        releaseLoader(100);
      });

      // 2. Restore Active Session on F5 Refresh (Zero Waiting - Revisi Poin 8 & Turbo2 §4.3)
      if (savedSesi && savedSesi.token && savedSesi.user) {
        setAppLoading(true, 'Memulihkan sesi portal Anda...');
        API.token = savedSesi.token;
        STATE.user = savedSesi.user;
        window.Turbo.Data.pulihkanSesi();
        touchIdle();
        var startView = (savedSesi.view && savedSesi.view !== 'landing')
          ? savedSesi.view
          : (savedSesi.user.role === 'anggota' ? 'member-portal' : 'dashboard');
        navigate(startView);
        releaseLoader(280);

        // Revalidasi sesi diam-diam di latar
        API.panggil('auth.boot', {}, { diam: true }).then(function (b) {
          if (!b) return;
          STATE.user = b.me;
          STATE.settings = Object.assign({}, STATE.settings, b.settings || {});
          STATE.badges = b.badges || STATE.badges;
          STATE.rahasia = b.rahasia || null;
          Sesi.simpan(API.token, STATE.user, STATE.view);
          applyBrandingAndLanding(true);
          saveLandingSnapshot();
          renderNavigationShell();
        }).catch(function () {});
      }
    },

    onSessionExpired: function (msg) {
      Sesi.hapus();
      STATE.user = null;
      navigate('landing');
      toast(msg || 'Sesi telah berakhir.', 'error');
    },

    onSilentRefresh: function (action, d) {
      if (action === 'dash.summary' && d) {
        STATE.summary = d;
        renderDashboardAndPortal();
      }
    },

    toggleDarkMode: function () {
      var dark = document.documentElement.classList.toggle('dark');
      localStorage.setItem('sipoko_theme', dark ? 'dark' : 'light');
      document.querySelectorAll('.theme-icon').forEach(function (ic) { ic.innerText = dark ? 'light_mode' : 'dark_mode'; });
    },

    toggleLandingMobileMenu: function (force) {
      var m = el('landingMobileMenu');
      if (!m) return;
      if (typeof force === 'boolean') m.classList.toggle('hidden', !force);
      else m.classList.toggle('hidden');
    },

    triggerInstallPWA: function () {
      if (STATE.deferredPwaPrompt) {
        STATE.deferredPwaPrompt.prompt();
        STATE.deferredPwaPrompt.userChoice.then(function () { STATE.deferredPwaPrompt = null; });
        return;
      }
      var box = el('genericDialogBox');
      box.innerHTML = '<div class="p-6 space-y-4">'
        + '<h3 class="font-jakarta text-lg font-extrabold text-navy-midnight">Cara Memasang Aplikasi SIPOKO-MP di HP &amp; Laptop</h3>'
        + '<ol class="list-decimal pl-5 space-y-2 text-xs sm:text-sm text-slate-600">'
        + '  <li><strong>Android (Google Chrome):</strong> Ketuk ikon titik tiga di kanan atas browser, lalu pilih <strong>Tambahkan ke Layar Utama / Install App</strong>.</li>'
        + '  <li><strong>iPhone / iPad (Safari):</strong> Ketuk ikon <strong>Bagikan (Share)</strong> di bawah layar, lalu pilih <strong>Add to Home Screen (Tambah ke Layar Utama)</strong>.</li>'
        + '  <li><strong>Laptop / PC (Chrome / Edge):</strong> Klik ikon <strong>Install (+)</strong> di sisi kanan bilah alamat URL atas.</li>'
        + '</ol>'
        + '<div class="flex justify-end"><button type="button" onclick="App.closeAllModals()" class="min-h-[42px] px-5 rounded-full bg-navy-midnight text-white font-jakarta text-xs font-bold">Mengerti</button></div>'
        + '</div>';
      showModal('genericDialogModal');
    },

    handlePrimaryPortalButton: function () {
      if (STATE.user) this.goHomeInApp();
      else this.openLoginModal();
    },

    goHomeInApp: function () {
      if (!STATE.user) { navigate('landing'); return; }
      navigate(STATE.user.role === 'anggota' ? 'member-portal' : 'dashboard');
    },

    navigate: navigate,
    closeAllModals: closeAllModals,
    filterTeam: renderTeamPoster,
    filterProducts: renderLandingProducts,

    expandPotensiPanel: function (idx) {
      STATE.activePotensiIdx = idx;
      document.querySelectorAll('#potensiGrid .lp-acc-panel').forEach(function (p, i) {
        p.classList.toggle('is-expanded', i === idx);
      });
    },

    setHeroSlide: function (idx) {
      var slides = document.querySelectorAll('#heroParallaxWrap .lp-hero-slide');
      if (!slides.length) return;
      STATE.heroSlideIdx = ((idx % slides.length) + slides.length) % slides.length;
      slides.forEach(function (s, i) { s.classList.toggle('is-active', i === STATE.heroSlideIdx); });
      if (el('heroSlideCounter')) el('heroSlideCounter').innerText = ('0' + (STATE.heroSlideIdx + 1)).slice(-2) + ' / ' + ('0' + slides.length).slice(-2);
      var heroCopies = [
        {
          h: (STATE.settings && STATE.settings.hero_headline) || 'Membangun Ekonomi Desa Berdaya, Mandiri, dan Transparan',
          s: (STATE.settings && STATE.settings.hero_subheadline) || 'Portal resmi Koperasi Desa Merah Putih dengan pencatatan akuntansi terbuka, kartu anggota digital, dan etalase usaha warga desa.'
        },
        {
          h: 'Tumbuh Bersama Potensi Pertanian dan Komoditas Desa',
          s: 'Setiap hasil panen dan unit usaha warga tercatat rapi dalam buku kas koperasi yang dapat dipantau bersama oleh anggota.'
        },
        {
          h: 'Produk UMKM Lokal Terhubung Langsung ke Pasar Warga',
          s: 'Anggota dapat mengajukan produk unggulan, lengkap dengan informasi sertifikasi halal, izin edar, dan pemesanan via WhatsApp.'
        }
      ];
      var cur = heroCopies[STATE.heroSlideIdx % heroCopies.length];
      var hEl = el('heroHeadlineEl');
      var sEl = el('heroSubheadlineEl');
      if (hEl) { hEl.style.opacity = '0'; setTimeout(function () { hEl.innerText = cur.h; hEl.style.opacity = '1'; }, 180); }
      if (sEl) { sEl.style.opacity = '0'; setTimeout(function () { sEl.innerText = cur.s; sEl.style.opacity = '1'; }, 180); }
    },

    stepHeroSlide: function (delta) {
      this.setHeroSlide((STATE.heroSlideIdx || 0) + (delta || 1));
    },

    openMobileMoreDrawer: function () {
      if (!STATE.user) return;
      var menus = getRoleMenus(STATE.user);
      var isBendahara = STATE.user.role === 'bendahara';
      var box = el('mobileDrawerLinks');
      var bendaharaShortcuts = isBendahara
        ? '<button type="button" onclick="App.closeAllModals(); App.openSimpananModal();" class="ws-btn-primary min-h-[48px] p-3 rounded-xl flex items-center gap-2.5 font-jakarta text-xs font-semibold"><span class="material-symbols-outlined text-[20px]">add_circle</span><span>Setor Simpanan</span></button>'
          + '<button type="button" onclick="App.closeAllModals(); App.openCardStudio(true);" class="ws-btn-secondary min-h-[48px] p-3 rounded-xl flex items-center gap-2.5 font-jakarta text-xs font-semibold"><span class="material-symbols-outlined text-primary text-[20px]">badge</span><span>Studio Kartu</span></button>'
          + '<button type="button" onclick="App.closeAllModals(); App.navigate(\'landing\');" class="ws-btn-secondary min-h-[48px] p-3 rounded-xl flex items-center gap-2.5 font-jakarta text-xs font-semibold"><span class="material-symbols-outlined text-primary text-[20px]">public</span><span>Landing Page</span></button>'
        : '';
      box.innerHTML = menus.map(function (m) {
        return '<button type="button" onclick="App.closeAllModals(); App.navigate(\'' + m.id + '\');" class="ws-btn-secondary min-h-[48px] p-3 rounded-xl flex items-center gap-2.5 font-jakarta text-xs font-semibold">'
          + '<span class="material-symbols-outlined text-primary text-[20px]">' + m.icon + '</span><span>' + esc(m.label) + '</span></button>';
      }).join('')
        + bendaharaShortcuts
        + '<button type="button" onclick="App.closeAllModals(); App.openProfileModal();" class="ws-btn-secondary min-h-[48px] p-3 rounded-xl flex items-center gap-2.5 font-jakarta text-xs font-semibold"><span class="material-symbols-outlined text-primary text-[20px]">manage_accounts</span><span>Profil &amp; Sandi</span></button>'
        + '<button type="button" onclick="App.toggleDarkMode()" class="ws-btn-secondary min-h-[48px] p-3 rounded-xl flex items-center gap-2.5 font-jakarta text-xs font-semibold"><span class="material-symbols-outlined theme-icon text-primary text-[20px]">dark_mode</span><span>Mode Tema</span></button>'
        + '<button type="button" onclick="App.closeAllModals(); App.triggerInstallPWA();" class="ws-btn-secondary min-h-[48px] p-3 rounded-xl flex items-center gap-2.5 font-jakarta text-xs font-semibold"><span class="material-symbols-outlined text-emerald-700 text-[20px]">install_mobile</span><span>Pasang App</span></button>'
        + '<button type="button" onclick="App.handleLogout()" class="ws-btn-secondary col-span-2 min-h-[46px] p-3 rounded-xl flex items-center justify-center gap-2 font-jakarta text-xs font-semibold text-red-700"><span class="material-symbols-outlined text-[19px]">logout</span><span>Keluar dari Akun</span></button>';
      var dr = el('mobileAppDrawer');
      dr.classList.remove('hidden');
      dr.classList.add('flex');
    },

    openLoginModal: function () { showModal('loginModal'); },
    fillDemo: function (id, pin) {
      el('loginIdentifier').value = id;
      el('loginPin').value = pin;
    },

    // Turbo2 §4.3: Login + Boot + Summary dalam 1 perjalanan jaringan (_sesudah) + Loading Overlay!
    handleLoginSubmit: function (e) {
      e.preventDefault();
      var id = el('loginIdentifier').value.trim();
      var pin = el('loginPin').value.trim();
      var btn = el('btnLoginSubmit');
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="btn-spinner"></span><span>Memverifikasi Akun...</span>';
      }
      setAppLoading(true, 'Sedang masuk ke Portal SIPOKO-MP...');
      window.Turbo.Data.hapusSemua();

      T('auth.login', { identifier: id, pin: pin }, {
        lengkap: true,
        sesudah: [['auth.boot', {}], ['dash.summary', {}]]
      }).then(function (res) {
        var loginData = res.data;
        API.token = loginData.token;
        STATE.user = loginData.user;

        var bootRes = res.sesudah && res.sesudah[0];
        if (bootRes && bootRes.ok && bootRes.data) {
          STATE.user = bootRes.data.me;
          STATE.settings = Object.assign({}, STATE.settings, bootRes.data.settings || {});
          STATE.badges = bootRes.data.badges || STATE.badges;
          STATE.rahasia = bootRes.data.rahasia || null;
        }
        var dashRes = res.sesudah && res.sesudah[1];
        if (dashRes && dashRes.ok) STATE.summary = dashRes.data;

        var targetView = STATE.user.role === 'anggota' ? 'member-portal' : 'dashboard';
        Sesi.simpan(API.token, STATE.user, targetView);
        touchIdle();
        closeAllModals();
        el('loginPin').value = '';
        applyBrandingAndLanding(true);
        saveLandingSnapshot();
        navigate(targetView);
        setTimeout(function () { setAppLoading(false); }, 180);
        toast('Selamat datang, ' + STATE.user.nama_lengkap + '!', 'success');
      }).catch(function (err) {
        setAppLoading(false);
        toast(err.message || 'Gagal masuk.', 'error');
      }).then(function () {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<span>Masuk Sekarang</span>';
        }
      });
    },

    handleLogout: function () {
      Sesi.hapus();
      STATE.user = null;
      STATE.summary = null;
      clearTimeout(idleHandle);
      closeAllModals();
      if (el('lblLandingLogin')) el('lblLandingLogin').innerText = 'Masuk';
      navigate('landing');
      toast('Anda telah keluar dari akun.', 'info');
    },

    // Lupa Kata Sandi / PIN (Revisi Poin 7)
    openForgotPinModal: function () {
      el('formForgotStep1').classList.remove('hidden');
      el('formForgotStep2').classList.add('hidden');
      showModal('forgotPinModal');
    },

    handleForgotStep1: function (e) {
      e.preventDefault();
      T('auth.forgotPin', {
        identifier: el('forgotIdInput').value.trim(),
        no_wa: el('forgotWaInput').value.trim()
      }).then(function (d) {
        el('forgotTargetId').value = d.id_anggota;
        el('forgotInfoAlert').innerText = d.pesan_info;
        el('forgotWaAdminLink').href = d.wa_admin_help || '#';
        el('formForgotStep1').classList.add('hidden');
        el('formForgotStep2').classList.remove('hidden');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    handleForgotStep2: function (e) {
      e.preventDefault();
      T('auth.resetPinWithOtp', {
        id_anggota: el('forgotTargetId').value,
        otp: el('forgotOtpCode').value.trim(),
        pin_baru: el('forgotNewPin').value.trim()
      }).then(function (d) {
        toast(d.pesan, 'success');
        showModal('loginModal');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // Profil, Kuota Foto 2x, Penguncian Nama + Ajuan Super Admin, & Ganti Kata Sandi
    openProfileModal: function () {
      if (!STATE.user) return;
      STATE.tempProfPhoto = '';
      var isSuper = STATE.user.role === 'bendahara';
      el('profileModalIdLabel').innerText = STATE.user.id_anggota + ' (' + STATE.user.role.toUpperCase() + ')';
      el('profPhotoPreview').src = avatarUrl(STATE.user);
      el('profNamaInput').value = STATE.user.nama_lengkap || '';
      el('profJabatanInput').value = STATE.user.jabatan_struktural || '';
      el('profWaInput').value = STATE.user.no_wa || '';
      el('profAlamatInput').value = STATE.user.alamat || '';
      el('profAdminNameFields').style.display = isSuper ? 'block' : 'none';

      if (el('profLockedNameBox')) {
        el('profLockedNameBox').classList.toggle('hidden', isSuper);
        if (el('profLockedNameDisplay')) el('profLockedNameDisplay').innerText = STATE.user.nama_lengkap || '-';
        if (el('profReqNameWrap')) el('profReqNameWrap').classList.add('hidden');
        if (el('profReqNameInput')) el('profReqNameInput').value = '';
        var pendBox = el('profPendingNameNotice');
        if (pendBox) {
          if (STATE.user.nama_ajuan) {
            pendBox.classList.remove('hidden');
            pendBox.innerText = 'Menunggu persetujuan Super Admin untuk perubahan nama menjadi: "' + STATE.user.nama_ajuan + '"';
          } else {
            pendBox.classList.add('hidden');
          }
        }
      }

      var usedFoto = Number(STATE.user.foto_ganti_count) || 0;
      var sisaFoto = Math.max(0, 2 - usedFoto);
      var btnFoto = el('btnProfChangePhoto');
      var badgeFoto = el('profPhotoQuotaBadge');
      if (isSuper) {
        if (btnFoto) btnFoto.disabled = false;
        if (badgeFoto) {
          badgeFoto.innerText = 'Akses Super Admin: Bebas ganti foto tanpa batas';
          badgeFoto.className = 'block text-[11px] font-jakarta font-bold text-emerald-700 mt-1';
        }
      } else if (sisaFoto > 0) {
        if (btnFoto) btnFoto.disabled = false;
        if (badgeFoto) {
          badgeFoto.innerText = 'Sisa kuota ganti foto mandiri: ' + sisaFoto + ' dari 2 kali';
          badgeFoto.className = 'block text-[11px] font-jakarta font-bold text-amber-800 mt-1';
        }
      } else {
        if (btnFoto) btnFoto.disabled = true;
        if (badgeFoto) {
          badgeFoto.innerText = 'Batas ganti foto mandiri (2/2 kali) telah habis. Hubungi Super Admin bila perlu bantuan.';
          badgeFoto.className = 'block text-[11px] font-jakarta font-bold text-red-700 mt-1';
        }
      }

      showModal('profileModal');
    },

    toggleNameRequestBox: function () {
      var w = el('profReqNameWrap');
      if (w) w.classList.toggle('hidden');
    },

    submitNameChangeRequest: function () {
      if (!STATE.user) return;
      var val = (el('profReqNameInput') ? el('profReqNameInput').value : '').trim();
      if (val.length < 2) { toast('Masukkan ejaan nama baru sesuai KTP (min. 2 karakter).', 'error'); return; }
      T('auth.requestNameChange', { nama_ajuan: val }).then(function (d) {
        if (d.user) {
          STATE.user = d.user;
          Sesi.simpan(API.token, STATE.user, STATE.view);
        }
        toast(d.pesan, 'success');
        App.openProfileModal();
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    handleProfilePhotoSelect: function (input) {
      if (!STATE.user) return;
      if (STATE.user.role !== 'bendahara' && (Number(STATE.user.foto_ganti_count) || 0) >= 2) {
        toast('Batas pergantian foto mandiri (maksimal 2 kali) telah habis.', 'error');
        input.value = '';
        return;
      }
      compressImage(input.files[0], 1200, 0.94, function (b64) {
        STATE.tempProfPhoto = b64;
        el('profPhotoPreview').src = b64;
      });
    },

    handleUpdateProfile: function (e) {
      e.preventDefault();
      var waVal = el('profWaInput').value.trim();
      if (waVal && !/^(08|628)\d{8,12}$/.test(waVal)) {
        toast('Nomor WhatsApp harus angka 10-14 digit diawali 08 atau 628.', 'error');
        return;
      }
      var pl = {
        no_wa: waVal,
        alamat: el('profAlamatInput').value.trim()
      };
      if (STATE.user && STATE.user.role === 'bendahara') {
        pl.nama_lengkap = el('profNamaInput').value.trim();
        pl.jabatan_struktural = el('profJabatanInput').value.trim();
      }
      if (STATE.tempProfPhoto) pl.foto_url = STATE.tempProfPhoto;

      T('auth.updateProfile', pl, { sesudah: [['public.landing', {}]] }).then(function (d) {
        STATE.user = d.user;
        if (d.token) API.token = d.token;
        Sesi.simpan(API.token, STATE.user, STATE.view);
        Q('public.landing', {}, { paksa: true }).then(function (ld) {
          if (ld) { STATE.pengurus = ld.pengurus || STATE.pengurus; applyBrandingAndLanding(); }
        });
        renderNavigationShell();
        renderDashboardAndPortal();
        closeAllModals();
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    handleChangePinSubmit: function (e) {
      e.preventDefault();
      T('auth.changePin', {
        pin_lama: el('chgOldPin').value.trim(),
        pin_baru: el('chgNewPin').value.trim()
      }).then(function (d) {
        if (d.token) {
          API.token = d.token;
          Sesi.simpanToken(d.token);
        }
        el('chgOldPin').value = '';
        el('chgNewPin').value = '';
        closeAllModals();
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // Kartu Studio vs Read-Only Viewer
    openCardStudio: openCardStudio,
    switchCardKind: switchCardKind,
    renderCardStudioPreview: renderCardStudioPreview,

    handleDashboardCardButton: function () {
      if (!STATE.user) return;
      if (STATE.user.role === 'bendahara') openCardStudio(true, 'member', STATE.user.id_anggota);
      else openCardStudio(false, 'member', STATE.user.id_anggota);
    },

    openMyCardViewer: function (kind) {
      if (!STATE.user) return;
      openCardStudio(false, kind || 'member', STATE.user.id_anggota);
    },

    openCardForMember: function (idAnggota) {
      openCardStudio(true, 'member', idAnggota);
    },

    setCardPresetAccent: function (hex) {
      if (el('cardAccentColorInput')) el('cardAccentColorInput').value = hex;
      this.onCardDesignInput();
    },

    onCardDesignInput: function () {
      if (!STATE.user || STATE.user.role !== 'bendahara') return;
      STATE.settings.card_member_accent = el('cardAccentColorInput').value;
      STATE.settings.card_officer_accent1 = el('officerColor1Input').value;
      STATE.settings.card_officer_accent2 = el('officerColor2Input').value;
      if (el('cardCoopNameInput')) STATE.settings.nama_koperasi = el('cardCoopNameInput').value;
      if (el('cardDesaNameInput')) STATE.settings.nama_desa = el('cardDesaNameInput').value;
      if (el('cardSubTextInput')) STATE.settings.nomor_ahu = el('cardSubTextInput').value;
      if (el('cardWebInput')) STATE.settings.web_koperasi = el('cardWebInput').value;
      if (el('cardMemberOpacityInput')) {
        STATE.settings.card_member_bg_opacity = el('cardMemberOpacityInput').value;
        if (el('cardMemberOpacityVal')) el('cardMemberOpacityVal').innerText = el('cardMemberOpacityInput').value + '%';
      }
      if (el('cardOfficerOpacityInput')) {
        STATE.settings.card_officer_bg_opacity = el('cardOfficerOpacityInput').value;
        if (el('cardOfficerOpacityVal')) el('cardOfficerOpacityVal').innerText = el('cardOfficerOpacityInput').value + '%';
      }
      applyBrandingAndLanding();
      renderCardStudioPreview();
      renderDashboardAndPortal();
    },

    handleCardCustomImage: function (input, settingKey) {
      if (!STATE.user || STATE.user.role !== 'bendahara') return;
      compressImage(input.files[0], 1400, 0.94, function (b64) {
        STATE.settings[settingKey] = b64;
        applyBrandingAndLanding();
        renderCardStudioPreview();
        renderDashboardAndPortal();
        toast('Gambar template kartu dimuat. Klik "Simpan Desain Template" untuk menyimpan permanen.', 'info');
      });
    },

    saveCardTemplateDesign: function () {
      if (!STATE.user || STATE.user.role !== 'bendahara') return;
      T('cms.save', { settings: STATE.settings }).then(function (d) {
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // Pendaftaran Mandiri & Admin
    togglePasswordVis: function (inputId, btn) {
      var inp = document.getElementById(inputId);
      if (!inp) return;
      var show = inp.type === 'password';
      var nextType = show ? 'text' : 'password';
      inp.type = nextType;
      inp.setAttribute('type', nextType);
      if (btn) {
        btn.setAttribute('aria-pressed', show ? 'true' : 'false');
        var ic = btn.querySelector('.material-symbols-outlined');
        if (ic) ic.textContent = show ? 'visibility_off' : 'visibility';
      }
    },

    onRegCategoryChange: function () {
      var cat = el('regRoleCategory') ? el('regRoleCategory').value : 'anggota';
      var box = el('regJabatanBox');
      var sel = el('regJabatanSelect');
      if (!box || !sel) return;
      if (cat === 'pengurus') {
        box.classList.remove('hidden');
        sel.innerHTML = ''
          + '<option value="KETUA KOPERASI">Ketua Koperasi</option>'
          + '<option value="SEKRETARIS KOPERASI">Sekretaris</option>'
          + '<option value="WAKIL BIDANG ANGGOTA">Wakil Bidang Anggota</option>'
          + '<option value="WAKIL BIDANG USAHA">Wakil Bidang Usaha</option>';
      } else if (cat === 'pengawas') {
        box.classList.remove('hidden');
        sel.innerHTML = ''
          + '<option value="KETUA PENGAWAS">Ketua Pengawas</option>'
          + '<option value="ANGGOTA PENGAWAS">Anggota Pengawas</option>';
      } else if (cat === 'manager') {
        box.classList.remove('hidden');
        sel.innerHTML = ''
          + '<option value="MANAGER">Manager (Umum / Opsional)</option>'
          + '<option value="MANAGER OPERASIONAL">Manager Operasional</option>'
          + '<option value="MANAGER USAHA & UMKM">Manager Usaha &amp; UMKM</option>'
          + '<option value="MANAGER KEUANGAN">Manager Keuangan</option>';
      } else {
        box.classList.add('hidden');
        sel.innerHTML = '';
      }
      this.updateRegIdPreview();
    },

    // Pembatasan Penulisan Nomor NIK (16 Digit) & WhatsApp (10-14 Digit Angka)
    sanitizeNikInput: function (inp, countId) {
      var clean = String(inp.value || '').replace(/\D/g, '').slice(0, 16);
      inp.value = clean;
      if (countId && el(countId)) {
        el(countId).innerText = clean.length + '/16 digit';
        el(countId).className = 'font-mono text-[10.5px] font-bold ' + (clean.length === 16 ? 'text-emerald-700' : 'text-slate-400');
      }
    },

    sanitizePhoneInput: function (inp, countId) {
      var clean = String(inp.value || '').replace(/\D/g, '').slice(0, 14);
      inp.value = clean;
      if (countId && el(countId)) {
        var valid = /^(08|628)\d{8,12}$/.test(clean);
        el(countId).innerText = clean.length + '/14 digit';
        el(countId).className = 'font-mono text-[10.5px] font-bold ' + (valid ? 'text-emerald-700' : 'text-slate-400');
      }
    },

    updateRegIdPreview: function () {
      var badge = el('regIdPreviewBadge');
      if (!badge) return;
      var nama = (el('regNama') ? el('regNama').value : '').trim();
      var words = nama.replace(/[^a-zA-Z\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
      var ini = !words.length ? 'MBR' : (words.length === 1 ? words[0].slice(0, 3).toUpperCase() : words.slice(0, 3).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''));
      var isSelf = el('regModeInput') && el('regModeInput').value === 'self';
      var cat = (!isSelf && el('regRoleCategory')) ? el('regRoleCategory').value : 'anggota';
      var prefix = cat === 'pengawas' ? 'PGW' : (cat === 'pengurus' ? 'PGR' : 'ANG');

      var list = STATE.members || [];
      var maxSeq = list.length || 3;
      list.forEach(function (m) {
        var mt = String(m.id_anggota || '').match(/(\d+)$/);
        if (mt && parseInt(mt[1], 10) > maxSeq) maxSeq = parseInt(mt[1], 10);
      });
      var seq = isSelf && !list.length ? 'AUTO' : ('0000' + (maxSeq + 1)).slice(-4);
      badge.innerText = 'MP-' + prefix + '-' + ini + '-' + seq;

      var hint = el('regSameNameHint');
      if (hint) {
        var sameName = nama.length >= 2 && list.some(function (m) {
          return String(m.nama_lengkap || '').trim().toLowerCase() === nama.toLowerCase();
        });
        if (sameName) {
          hint.classList.remove('hidden');
          hint.innerText = 'Nama "' + nama + '" sudah ada di koperasi. Sistem otomatis membedakan akun ini dengan nomor urut belakang (' + seq + ') agar tidak bertabrakan.';
        } else {
          hint.classList.add('hidden');
        }
      }
    },

    openSelfRegisterModal: function () {
      resetRegisterFormFields();
      el('regModeInput').value = 'self';
      el('regModalTitle').innerText = 'Daftar Anggota Mandiri Koperasi';
      if (el('regModalSubtitle')) el('regModalSubtitle').innerText = 'Akun & PIN langsung terbuat otomatis tanpa perlu kirim WA manual';
      el('regAdminExtraFields').classList.add('hidden');
      this.updateRegIdPreview();
      showModal('registerModal');
    },

    openRegisterMemberModal: function () {
      if (!STATE.user || STATE.user.role !== 'bendahara') return;
      resetRegisterFormFields();
      el('regModeInput').value = 'admin';
      el('regModalTitle').innerText = 'Tambah Anggota / Pengurus / Pengawas';
      if (el('regModalSubtitle')) el('regModalSubtitle').innerText = 'Nomor Anggota & PIN 6-digit dibuat otomatis satu kali saat pendaftaran';
      el('regAdminExtraFields').classList.remove('hidden');
      this.onRegCategoryChange();
      showModal('registerModal');
    },

    openImportMembersModal: function () {
      if (!STATE.user || STATE.user.role !== 'bendahara') return;
      STATE.importMembersQueue = [];
      STATE.importRawMatrix = [];
      if (el('importMembersFileInput')) el('importMembersFileInput').value = '';
      if (el('importMembersPaste')) el('importMembersPaste').value = '';
      if (el('importDetectedSummary')) { el('importDetectedSummary').classList.add('hidden'); el('importDetectedSummary').innerHTML = ''; }
      if (el('importPreviewWrap')) el('importPreviewWrap').classList.add('hidden');
      if (el('importPreviewBody')) el('importPreviewBody').innerHTML = '';
      if (el('btnConfirmImportMembers')) {
        el('btnConfirmImportMembers').disabled = true;
        el('btnConfirmImportMembers').innerText = 'Impor semua data valid';
      }
      showModal('importMembersModal');
    },

    reparseImportMembers: function () {
      if (STATE.importRawMatrix && STATE.importRawMatrix.length) {
        this._parseImportRowsMatrix(STATE.importRawMatrix);
      }
    },

    _parseImportRowsMatrix: function (rows) {
      if (!rows || !rows.length) {
        toast('Tidak ada baris data yang terbaca.', 'error');
        return;
      }
      STATE.importRawMatrix = rows;
      var clean = rows.map(function (r) { return (r || []).map(function (c) { return String(c == null ? '' : c).trim(); }); })
        .filter(function (r) { return r.some(function (c) { return c !== ''; }); });
      if (!clean.length) return;

      var useNik = !el('impFieldNik') || el('impFieldNik').checked;
      var useWa = !el('impFieldWa') || el('impFieldWa').checked;
      var useAlamat = !el('impFieldAlamat') || el('impFieldAlamat').checked;
      var useJabatan = !el('impFieldJabatan') || el('impFieldJabatan').checked;

      var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
      var head = clean[0].map(norm);
      var findCol = function (aliases) {
        for (var i = 0; i < head.length; i++) {
          for (var j = 0; j < aliases.length; j++) {
            if (head[i] && head[i].indexOf(aliases[j]) !== -1) return i;
          }
        }
        return -1;
      };

      var colNama = findCol(['namalengkap', 'nama', 'name']);
      var colNik = findCol(['nik', 'noktp', 'ktp']);
      var colWa = findCol(['nowa', 'whatsapp', 'wa', 'nohp', 'hp', 'telepon', 'telp', 'phone']);
      var colAlamat = findCol(['alamat', 'address', 'domisili', 'rt']);
      var colRole = findCol(['role', 'peran', 'kategori']);
      var colJabatan = findCol(['jabatan', 'divisi', 'posisi']);

      var hasHeader = (colNama !== -1 || colNik !== -1 || colWa !== -1 || colAlamat !== -1);
      var startIdx = hasHeader ? 1 : 0;
      if (!hasHeader) {
        colNama = 0;
        colNik = clean[0].length > 1 ? 1 : -1;
        colWa = clean[0].length > 2 ? 2 : -1;
        colAlamat = clean[0].length > 3 ? 3 : -1;
      } else if (colNama === -1) {
        colNama = 0;
      }

      var existingNiks = {};
      var existingNames = {};
      var allowDupName = !!(el('impAllowDuplicateName') && el('impAllowDuplicateName').checked);
      (STATE.members || []).forEach(function (m) {
        var nk = String(m.nik || '').replace(/\D/g, '');
        if (nk) existingNiks[nk] = true;
        var nmKey = String(m.nama_lengkap || '').trim().toLowerCase();
        if (nmKey) existingNames[nmKey] = true;
      });
      var batchNiks = {};
      var batchNames = {};

      var parsed = [];
      for (var r = startIdx; r < clean.length; r++) {
        var row = clean[r];
        var nama = String(row[colNama] || '').trim();
        var namaKey = nama.toLowerCase();
        var nik = (useNik && colNik !== -1) ? String(row[colNik] || '').replace(/\D/g, '') : '';
        var waRaw = (useWa && colWa !== -1) ? String(row[colWa] || '').replace(/\D/g, '') : '';
        if (waRaw && waRaw.indexOf('8') === 0) waRaw = '0' + waRaw;
        var alamat = (useAlamat && colAlamat !== -1) ? String(row[colAlamat] || '').trim() : '';
        var roleTxt = (useJabatan && colRole !== -1) ? String(row[colRole] || '').toLowerCase() : '';
        var roleVal = roleTxt.indexOf('pengawas') !== -1 ? 'pengawas' : 'anggota';
        var jabVal = (useJabatan && colJabatan !== -1) ? String(row[colJabatan] || '').trim() : '';

        var status = 'Siap impor';
        var valid = true;
        if (nama.length < 2) { status = 'Nama kosong / terlalu pendek'; valid = false; }
        else if (!allowDupName && existingNames[namaKey]) { status = 'Nama sama (terdaftar)'; valid = false; }
        else if (!allowDupName && batchNames[namaKey]) { status = 'Nama ganda di file'; valid = false; }
        else if (nik && !/^\d{16}$/.test(nik)) { status = 'NIK diabaikan (bukan 16 digit)'; nik = ''; }
        else if (nik && existingNiks[nik]) { status = 'NIK sudah terdaftar'; valid = false; }
        else if (nik && batchNiks[nik]) { status = 'NIK ganda di file'; valid = false; }
        if (valid && (existingNames[namaKey] || batchNames[namaKey]) && allowDupName) {
          status = 'Nama sama (tetap diimpor)';
        }
        if (valid && nik) batchNiks[nik] = true;
        if (namaKey) batchNames[namaKey] = true;
        if (waRaw && !/^(08|628)\d{8,12}$/.test(waRaw)) { waRaw = ''; }

        parsed.push({ nama_lengkap: nama, nik: nik, no_wa: waRaw, alamat: alamat, role: roleVal, jabatan_struktural: jabVal, valid: valid, status: status });
      }

      STATE.importMembersQueue = parsed;
      var validCount = parsed.filter(function (x) { return x.valid; }).length;
      var summary = el('importDetectedSummary');
      if (summary) {
        summary.classList.remove('hidden');
        summary.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-2">'
          + '<span><strong>' + parsed.length + ' baris</strong> terdeteksi (' + (hasHeader ? 'header otomatis dikenali' : 'tanpa header, kolom berurutan') + ')</span>'
          + '<span class="ws-meta-pill"><strong class="text-emerald-700">' + validCount + ' siap impor</strong></span>'
          + '</div>'
          + '<div class="text-[11px] text-slate-500">Pemetaan aktif: Nama (kol. ' + (colNama + 1) + ')'
          + (useNik && colNik !== -1 ? ', NIK (kol. ' + (colNik + 1) + ')' : '')
          + (useWa && colWa !== -1 ? ', WA (kol. ' + (colWa + 1) + ')' : '')
          + (useAlamat && colAlamat !== -1 ? ', Alamat (kol. ' + (colAlamat + 1) + ')' : '')
          + (useJabatan && colJabatan !== -1 ? ', Jabatan (kol. ' + (colJabatan + 1) + ')' : '')
          + ' — kolom kosong otomatis dilewati.</div>';
      }
      var body = el('importPreviewBody');
      if (body) {
        body.innerHTML = parsed.map(function (p, i) {
          var badge = p.valid
            ? '<span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">' + esc(p.status) + '</span>'
            : '<span class="px-2 py-0.5 rounded bg-red-50 text-red-700 font-semibold">' + esc(p.status) + '</span>';
          return '<tr>'
            + '<td class="py-2 px-3 tabular-nums">' + (i + 1) + '</td>'
            + '<td class="py-2 px-3 font-medium">' + esc(p.nama_lengkap || '-') + '</td>'
            + '<td class="py-2 px-3 font-mono">' + esc(p.nik || '-') + '</td>'
            + '<td class="py-2 px-3 font-mono">' + esc(p.no_wa || '-') + '</td>'
            + '<td class="py-2 px-3 truncate max-w-[160px]">' + esc(p.alamat || '-') + '</td>'
            + '<td class="py-2 px-3">' + badge + '</td>'
            + '</tr>';
        }).join('');
      }
      if (el('importPreviewWrap')) el('importPreviewWrap').classList.remove('hidden');
      if (el('btnConfirmImportMembers')) {
        el('btnConfirmImportMembers').disabled = validCount === 0;
        el('btnConfirmImportMembers').innerText = validCount > 0 ? ('Impor ' + validCount + ' anggota valid') : 'Impor semua data valid';
      }
    },

    _parseDelimitedText: function (text) {
      var lines = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(function (l) { return l.trim() !== ''; });
      if (!lines.length) return [];
      var first = lines[0];
      var delim = first.indexOf('\t') !== -1 ? '\t' : (first.indexOf(';') !== -1 ? ';' : ',');
      return lines.map(function (line) {
        var out = [], cur = '', inQ = false;
        for (var i = 0; i < line.length; i++) {
          var ch = line[i];
          if (ch === '"') { inQ = !inQ; continue; }
          if (ch === delim && !inQ) { out.push(cur.trim()); cur = ''; continue; }
          cur += ch;
        }
        out.push(cur.trim());
        return out;
      });
    },

    handleImportMembersPaste: function (val) {
      if (!String(val || '').trim()) return;
      this._parseImportRowsMatrix(this._parseDelimitedText(val));
    },

    handleImportMembersFile: function (input) {
      var self = this;
      var file = input && input.files && input.files[0];
      if (!file) return;
      var name = String(file.name || '').toLowerCase();
      if ((name.endsWith('.xlsx') || name.endsWith('.xls')) && typeof window.XLSX !== 'undefined') {
        var reader = new FileReader();
        reader.onload = function (ev) {
          try {
            var wb = window.XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
            var ws = wb.Sheets[wb.SheetNames[0]];
            var rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
            self._parseImportRowsMatrix(rows);
          } catch (err) {
            toast('Gagal membaca file Excel: ' + err.message, 'error');
          }
        };
        reader.readAsArrayBuffer(file);
      } else {
        var tr = new FileReader();
        tr.onload = function (ev) {
          self._parseImportRowsMatrix(self._parseDelimitedText(ev.target.result));
        };
        tr.readAsText(file);
      }
    },

    confirmImportMembers: function () {
      var queue = (STATE.importMembersQueue || []).filter(function (x) { return x.valid; });
      if (!queue.length) return;
      var autoPokok = !!(el('importAutoPokok') && el('importAutoPokok').checked);
      var btn = el('btnConfirmImportMembers');
      if (btn) { btn.disabled = true; btn.innerText = 'Mengimpor...'; }

      var okCount = 0;
      var failCount = 0;
      var idx = 0;
      var step = function () {
        if (idx >= queue.length) {
          closeAllModals();
          toast('Impor selesai: ' + okCount + ' berhasil' + (failCount ? (', ' + failCount + ' gagal') : '') + '.', okCount > 0 ? 'success' : 'error');
          T('members.list', {}, { sesudah: [['dash.summary', {}]] }).then(function (list) {
            STATE.members = Array.isArray(list) ? list : (list && list.members) || STATE.members;
            if (App.renderMembersTable) App.renderMembersTable();
          }).catch(function () {});
          return;
        }
        var item = queue[idx++];
        T('members.register', {
          nama_lengkap: item.nama_lengkap,
          nik: item.nik || '',
          no_wa: item.no_wa || '',
          alamat: item.alamat || '',
          role: item.role || 'anggota',
          jabatan_struktural: item.jabatan_struktural || '',
          setor_simpanan_pokok: autoPokok,
          allow_partial: true
        }).then(function () {
          okCount++;
          step();
        }).catch(function () {
          failCount++;
          step();
        });
      };
      step();
    },

    handleRegPhotoSelect: function (input) {
      compressImage(input.files[0], 1200, 0.94, function (b64) {
        STATE.tempRegPhoto = b64;
        if (el('regPhotoPreview')) el('regPhotoPreview').src = b64;
        el('regPhotoStatus').innerText = 'Foto diri berhasil dimuat & siap dipasang ke Kartu Anggota';
      });
    },

    handleRegisterSubmit: function (e) {
      e.preventDefault();
      var isSelf = el('regModeInput').value === 'self';
      var nama = el('regNama').value.trim();
      var nik = el('regNik').value.replace(/\D/g, '');
      var wa = el('regWa').value.replace(/\D/g, '');
      if (!/^\d{16}$/.test(nik)) {
        toast('NIK KTP wajib tepat 16 digit angka.', 'error');
        return;
      }
      if (!/^(08|628)\d{8,12}$/.test(wa)) {
        toast('Nomor WhatsApp wajib angka 10-14 digit diawali 08 atau 628.', 'error');
        return;
      }

      var action = isSelf ? 'auth.selfRegister' : 'members.register';
      var pl = {
        nama_lengkap: nama,
        nik: nik,
        no_wa: wa,
        alamat: el('regAlamat').value.trim(),
        foto_url: STATE.tempRegPhoto
      };
      if (!isSelf) {
        var cat = el('regRoleCategory') ? el('regRoleCategory').value : 'anggota';
        pl.role = cat === 'pengawas' ? 'pengawas' : 'anggota';
        pl.jabatan_struktural = (cat === 'pengurus' || cat === 'pengawas' || cat === 'manager') && el('regJabatanSelect') ? el('regJabatanSelect').value : '';
        pl.setor_simpanan_pokok = el('regSetorPokok').checked;
      }

      T(action, pl, { sesudah: isSelf ? [['public.landing', {}]] : [['members.list', {}], ['dash.summary', {}]] }).then(function (d) {
        resetRegisterFormFields();
        STATE.lastCreatedCred = { id: d.id_anggota, pin: d.pin_plain, nama: d.nama_lengkap };
        el('waResNama').innerText = d.nama_lengkap;
        el('waResId').innerText = d.id_anggota;
        el('waResPin').innerText = d.pin_plain;

        var waBtn = el('waResLink');
        var selfLoginBtn = el('btnSelfLoginNow');
        if (isSelf) {
          // Daftar Mandiri: TIDAK menampilkan tombol kirim WA & TIDAK membuka tab WA
          if (waBtn) { waBtn.classList.add('hidden'); waBtn.classList.remove('flex'); }
          if (selfLoginBtn) { selfLoginBtn.classList.remove('hidden'); selfLoginBtn.classList.add('flex'); }
          if (el('waResHeading')) el('waResHeading').innerText = 'Pendaftaran Berhasil! Akun Langsung Aktif';
          if (el('waResSubnote')) el('waResSubnote').innerText = 'Simpan atau screenshot Nomor Anggota & PIN di bawah ini untuk masuk ke portal.';
        } else {
          if (selfLoginBtn) { selfLoginBtn.classList.add('hidden'); selfLoginBtn.classList.remove('flex'); }
          if (waBtn && d.wa_link) {
            waBtn.href = d.wa_link;
            waBtn.classList.remove('hidden');
            waBtn.classList.add('flex');
          }
          if (el('waResHeading')) el('waResHeading').innerText = 'Akun Anggota Berhasil Dibuat';
          if (el('waResSubnote')) el('waResSubnote').innerText = 'Anda dapat menyalin kredensial atau mengirimkannya ke WhatsApp anggota.';
          loadViewData(STATE.view);
        }
        showModal('waCredentialModal');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    copyNewCredentials: function () {
      var id = el('waResId') ? el('waResId').innerText : '';
      var pin = el('waResPin') ? el('waResPin').innerText : '';
      var nm = el('waResNama') ? el('waResNama').innerText : '';
      var txt = 'Akun SIPOKO-MP\nNama: ' + nm + '\nNomor Anggota: ' + id + '\nPIN: ' + pin;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () {
          toast('Nomor Anggota & PIN berhasil disalin!', 'success');
        });
      } else {
        toast('Catat ID: ' + id + ' | PIN: ' + pin, 'info');
      }
    },

    useNewCredentialsToLogin: function () {
      var id = el('waResId') ? el('waResId').innerText : '';
      var pin = el('waResPin') ? el('waResPin').innerText : '';
      showModal('loginModal');
      if (el('loginIdentifier')) el('loginIdentifier').value = id;
      if (el('loginPin')) el('loginPin').value = pin;
      toast('Nomor Anggota & PIN telah diisikan. Klik Masuk Sekarang!', 'info');
    },

    openEditMemberModal: function (idAnggota) {
      var m = (STATE.members || []).filter(function (x) { return x.id_anggota === idAnggota; })[0];
      if (!m) return;
      STATE.editingMemberPhoto = '';
      var box = el('genericDialogBox');
      box.innerHTML = '<form onsubmit="App.submitEditMemberAdmin(event, \'' + esc(m.id_anggota) + '\')" class="p-6 space-y-3.5">'
        + '<h3 class="font-jakarta text-base font-extrabold text-navy-midnight">Kelola Anggota (Super Admin): ' + esc(m.id_anggota) + '</h3>'
        + '<p class="text-[11px] text-slate-500">Kode ID akun (<strong>' + esc(m.id_anggota) + '</strong>) bersifat permanen agar tidak menabrak akun lain.</p>'
        + '<div><label class="block font-jakarta text-xs font-bold mb-1">Nama Lengkap (Persetujuan / Koreksi Super Admin)</label><input type="text" id="admEditNama" value="' + esc(m.nama_lengkap) + '" required class="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border text-xs font-bold"/></div>'
        + '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">'
        + '  <div><label class="block font-jakarta text-xs font-bold mb-1">Kategori / Peran</label>'
        + '    <select id="admEditRole" class="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border text-xs font-semibold">'
        + '      <option value="anggota"' + (m.role === 'anggota' && !m.jabatan_struktural ? ' selected' : '') + '>Anggota</option>'
        + '      <option value="pengurus"' + (m.role === 'anggota' && m.jabatan_struktural ? ' selected' : '') + '>Pengurus</option>'
        + '      <option value="pengawas"' + (m.role === 'pengawas' ? ' selected' : '') + '>Pengawas</option>'
        + '      <option value="bendahara"' + (m.role === 'bendahara' ? ' selected' : '') + '>Bendahara (Super Admin)</option>'
        + '    </select>'
        + '  </div>'
        + '  <div><label class="block font-jakarta text-xs font-bold mb-1">Jabatan Struktural (Opsional)</label><input type="text" id="admEditJabatan" value="' + esc(m.jabatan_struktural || '') + '" placeholder="Mis: Ketua, Sekretaris, Manager" class="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border text-xs"/></div>'
        + '</div>'
        + '<div><label class="block font-jakarta text-xs font-bold mb-1">Nomor WhatsApp (10-14 Angka)</label><input type="tel" inputmode="numeric" id="admEditWa" value="' + esc(m.no_wa || '') + '" minlength="10" maxlength="14" oninput="App.sanitizePhoneInput(this)" class="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 border text-xs font-mono"/></div>'
        + '<div><label class="block font-jakarta text-xs font-bold mb-1">Ganti Foto Anggota (Super Admin Bebas Tanpa Batas)</label><input type="file" id="admEditFotoFile" accept="image/*" onchange="App.onAdmEditFoto(this)" class="text-xs"/></div>'
        + '<label class="flex items-center gap-2 text-xs font-semibold pt-1"><input type="checkbox" id="admResetFotoQuota" class="w-4 h-4"/><span>Reset kuota ganti foto mandiri anggota kembali ke 0/2x</span></label>'
        + '<div class="flex justify-end gap-2 pt-2"><button type="button" onclick="App.closeAllModals()" class="min-h-[40px] px-4 text-xs font-bold text-slate-500">Batal</button><button type="submit" class="min-h-[40px] px-5 rounded-full bg-primary-bright text-white font-jakarta text-xs font-bold">Simpan Perubahan</button></div>'
        + '</form>';
      showModal('genericDialogModal');
    },

    onAdmEditFoto: function (inp) {
      compressImage(inp.files[0], 1200, 0.94, function (b64) { STATE.editingMemberPhoto = b64; });
    },

    submitEditMemberAdmin: function (e, idAnggota) {
      e.preventDefault();
      var waEdit = el('admEditWa') ? el('admEditWa').value.trim() : '';
      if (waEdit && !/^(08|628)\d{8,12}$/.test(waEdit)) {
        toast('Nomor WhatsApp wajib angka 10-14 digit diawali 08 atau 628.', 'error');
        return;
      }
      var selCat = el('admEditRole') ? el('admEditRole').value : 'anggota';
      var mappedRole = selCat === 'pengawas' ? 'pengawas' : (selCat === 'bendahara' ? 'bendahara' : 'anggota');
      var jabTxt = el('admEditJabatan').value.trim();
      if (selCat === 'pengurus' && !jabTxt) jabTxt = 'Pengurus';
      var pl = {
        id_anggota: idAnggota,
        nama_lengkap: el('admEditNama').value.trim(),
        role: mappedRole,
        jabatan_struktural: jabTxt,
        no_wa: waEdit,
        reset_kuota_foto: !!(el('admResetFotoQuota') && el('admResetFotoQuota').checked)
      };
      if (STATE.editingMemberPhoto) pl.foto_url = STATE.editingMemberPhoto;
      T('members.updateAdmin', pl, { sesudah: [['members.list', {}]] }).then(function (d) {
        closeAllModals();
        loadViewData('anggota');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    reviewMemberName: function (idAnggota, disetujui) {
      T('members.reviewNameChange', { id_anggota: idAnggota, disetujui: disetujui }, { sesudah: [['members.list', {}]] }).then(function (d) {
        loadViewData('anggota');
        renderNavigationShell();
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    deleteMemberAdmin: function (idAnggota) {
      var m = (STATE.members || []).filter(function (x) { return x.id_anggota === idAnggota; })[0];
      var label = m ? (m.nama_lengkap + ' (' + idAnggota + ')') : idAnggota;
      if (!confirm('Hapus anggota ' + label + ' secara permanen dari sistem koperasi?')) return;
      T('members.delete', { id_anggota: idAnggota }, { sesudah: [['members.list', {}], ['dash.summary', {}], ['public.landing', {}]] }).then(function (d) {
        loadViewData('anggota');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    resetMemberPinAdmin: function (idAnggota) {
      if (!confirm('Reset Kata Sandi / PIN untuk anggota ' + idAnggota + '?')) return;
      T('admin.resetMemberPin', { id_anggota: idAnggota }).then(function (d) {
        el('waResNama').innerText = d.nama_lengkap;
        el('waResId').innerText = d.id_anggota;
        el('waResPin').innerText = d.pin_baru;
        if (el('btnSelfLoginNow')) { el('btnSelfLoginNow').classList.add('hidden'); el('btnSelfLoginNow').classList.remove('flex'); }
        if (el('waResLink')) {
          el('waResLink').href = d.wa_link || '#';
          el('waResLink').classList.toggle('hidden', !d.wa_link);
          if (d.wa_link) el('waResLink').classList.add('flex');
        }
        if (el('waResHeading')) el('waResHeading').innerText = 'PIN Anggota Berhasil Direset';
        showModal('waCredentialModal');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // Simpanan
    openSimpananModal: function () {
      if (!STATE.user || STATE.user.role !== 'bendahara') return;
      Q('members.list').then(function (list) {
        STATE.members = list || [];
        var sel = el('simpMemberSelect');
        sel.innerHTML = STATE.members.map(function (m) {
          return '<option value="' + esc(m.id_anggota) + '">' + esc(m.id_anggota) + ' - ' + esc(m.nama_lengkap) + '</option>';
        }).join('');
        App.switchSimpananTab('Simpanan Wajib');
        showModal('simpananModal');
      });
    },

    switchSimpananTab: function (jenis) {
      STATE.simpananJenis = jenis;
      ['Wajib', 'Pokok', 'Sukarela'].forEach(function (k) {
        var b = el('tabSimp' + k);
        var active = jenis.indexOf(k) > -1;
        if (b) b.className = 'min-h-[40px] rounded-xl font-jakarta text-xs font-bold ' + (active ? 'bg-navy-midnight text-white' : 'text-navy-midnight');
      });
      var isWajib = jenis === 'Simpanan Wajib';
      el('simpMultiMonthArea').classList.toggle('hidden', !isWajib);
      el('simpSingleNominalArea').classList.toggle('hidden', isWajib);
      if (!isWajib && jenis === 'Simpanan Pokok') {
        el('simpSingleNominal').value = Number(STATE.settings.tarif_pokok || 100000).toLocaleString('id-ID');
      }
      this.renderMonthGrid();
      this.updateSimpananTotal();
    },

    renderMonthGrid: function () {
      var g = el('simpMonthGrid');
      if (!g) return;
      g.innerHTML = BULAN_LIST.map(function (bln) {
        var on = STATE.selectedMonths.indexOf(bln) > -1;
        return '<button type="button" onclick="App.toggleSimpMonth(\'' + bln + '\')" class="min-h-[40px] px-2 rounded-xl border font-jakarta text-xs font-bold ' + (on ? 'bg-primary-bright text-white border-primary-bright' : 'bg-white text-navy-midnight border-slate-200') + '">' + bln + '</button>';
      }).join('');
    },

    toggleSimpMonth: function (bln) {
      var idx = STATE.selectedMonths.indexOf(bln);
      if (idx > -1) STATE.selectedMonths.splice(idx, 1);
      else STATE.selectedMonths.push(bln);
      this.renderMonthGrid();
      this.updateSimpananTotal();
    },

    updateSimpananTotal: function () {
      var tot = 0;
      if (STATE.simpananJenis === 'Simpanan Wajib') {
        tot = STATE.selectedMonths.length * (Number(STATE.settings.tarif_wajib) || 50000);
      } else {
        tot = Number((el('simpSingleNominal').value || '').replace(/\D/g, '')) || 0;
      }
      if (el('simpTotalDisplay')) el('simpTotalDisplay').innerText = rp(tot);
    },

    handleSavingsSubmit: function (e) {
      e.preventDefault();
      var pl = {
        id_anggota: el('simpMemberSelect').value,
        jenis_simpanan: STATE.simpananJenis,
        metode_bayar: el('simpMetode').value
      };
      if (STATE.simpananJenis === 'Simpanan Wajib') {
        pl.selected_months = STATE.selectedMonths;
        pl.nominal_per_bulan = Number(STATE.settings.tarif_wajib) || 50000;
      } else {
        pl.nominal = Number((el('simpSingleNominal').value || '').replace(/\D/g, '')) || 0;
      }
      T('finance.recordSavings', pl, { sesudah: [['dash.summary', {}], ['members.list', {}]] }).then(function (d) {
        closeAllModals();
        loadViewData(STATE.view);
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // Format Akunting Otomatis (10000 -> 10.000)
    formatAccounting: function (inp) {
      var d = String(inp.value || '').replace(/\D/g, '');
      inp.value = d ? Number(d).toLocaleString('id-ID') : '';
    },

    // UMKM (Input Langsung oleh Super Admin & Pengajuan oleh Anggota + Detail Klik Halal/BPOM/SOP di Landing Page)
    openUmkmModal: function () {
      if (!STATE.user || ['anggota', 'pengawas', 'bendahara'].indexOf(STATE.user.role) === -1) {
        toast('Penambahan produk UMKM hanya untuk akun Anggota, Pengawas, atau Super Admin.', 'error');
        return;
      }
      var isSuper = STATE.user.role === 'bendahara';
      STATE.tempUmkmPhoto = '';
      var frm = el('formUmkmProduct');
      if (frm && frm.reset) frm.reset();
      if (el('umkmPhotoPreview')) el('umkmPhotoPreview').src = (STATE.settings && STATE.settings.logo_url) || './assets/logos/logo-2.jpg';
      if (el('umkmPhotoStatus')) el('umkmPhotoStatus').innerText = 'Belum ada foto dipilih';

      if (el('umkmModalTitle')) {
        el('umkmModalTitle').innerText = isSuper
          ? 'Tambah Produk UMKM ke Etalase (Super Admin)'
          : 'Pengajuan Produk UMKM Anggota';
      }
      if (el('umkmInfoBanner')) {
        el('umkmInfoBanner').className = isSuper
          ? 'p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 font-semibold'
          : 'p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950';
        el('umkmInfoBanner').innerText = isSuper
          ? 'Mode Super Admin: Produk yang Anda tambahkan langsung tayang di Etalase Landing Page sesuai kategori yang dipilih.'
          : 'Produk Anda akan ditinjau oleh Pengurus Koperasi (Bendahara). Hasil verifikasi dikirimkan ke WhatsApp Anda.';
      }
      if (el('umkmAdminSellerBox')) {
        el('umkmAdminSellerBox').classList.toggle('hidden', !isSuper);
        if (isSuper) {
          if (el('umkmSellerNama')) el('umkmSellerNama').value = STATE.settings.nama_koperasi || STATE.user.nama_lengkap || 'Unit UMKM Kopdes';
          if (el('umkmSellerWa')) el('umkmSellerWa').value = String(STATE.user.no_wa || STATE.settings.wa_hotline || '081234567890').replace(/^62/, '0');
        }
      }
      if (el('umkmSubmitBtnLabel')) {
        el('umkmSubmitBtnLabel').innerText = isSuper ? 'Tayangkan ke Etalase' : 'Kirim untuk Ditinjau';
      }
      showModal('umkmModal');
    },

    handleUmkmPhotoSelect: function (inp) {
      compressImage(inp.files[0], 1000, 0.86, function (b64) {
        STATE.tempUmkmPhoto = b64;
        if (el('umkmPhotoPreview')) el('umkmPhotoPreview').src = b64;
        el('umkmPhotoStatus').innerText = 'Foto produk siap ditampilkan di Etalase';
      });
    },

    handleProductSubmit: function (e) {
      e.preventDefault();
      var isSuper = STATE.user && STATE.user.role === 'bendahara';
      var sopBase = el('umkmSopSelect') ? el('umkmSopSelect').value : '';
      var sopExtra = (el('umkmSopNotes') ? el('umkmSopNotes').value : '').trim();
      var sopFull = sopExtra ? (sopBase + ' | ' + sopExtra) : sopBase;

      var pl = {
        nama_produk: el('umkmNama').value.trim(),
        kategori: el('umkmKat').value,
        harga: el('umkmHarga').value,
        deskripsi: el('umkmDesc').value.trim(),
        no_nib: el('umkmNib').value.trim(),
        no_halal: el('umkmHalal').value.trim(),
        no_bpom: el('umkmBpom') ? el('umkmBpom').value.trim() : '',
        sop_produk: sopFull,
        foto_base64: STATE.tempUmkmPhoto
      };
      if (isSuper) {
        var waSell = (el('umkmSellerWa') ? el('umkmSellerWa').value : '').trim();
        if (waSell && !/^(08|628)\d{8,12}$/.test(waSell)) {
          toast('Nomor WhatsApp Penjual wajib angka 10-14 digit diawali 08 atau 628.', 'error');
          return;
        }
        pl.penjual_nama = (el('umkmSellerNama') ? el('umkmSellerNama').value : '').trim();
        pl.penjual_wa = waSell;
      }

      var afterCalls = isSuper
        ? [['products.list', {}], ['public.landing', {}], ['dash.summary', {}]]
        : [['dash.summary', {}]];

      T('products.submit', pl, { sesudah: afterCalls }).then(function (d) {
        e.target.reset();
        closeAllModals();
        if (isSuper) {
          Q('public.landing', {}, { paksa: true }).then(function (ld) {
            if (ld) {
              STATE.products = ld.produk || STATE.products;
              if (el('statTotalProduk') && ld.stats) el('statTotalProduk').innerText = ld.stats.total_produk + ' Produk';
              renderLandingProducts(STATE.activeProdCat);
            }
          });
          loadViewData(STATE.view === 'produk-admin' ? 'produk-admin' : STATE.view);
        } else {
          loadViewData('member-portal');
        }
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    openProductDetail: function (idProduk) {
      var p = (STATE.products || []).filter(function (x) { return String(x.id_produk) === String(idProduk); })[0];
      if (!p) return;
      var catLabelMap = {
        kuliner: 'Kuliner & Olahan Pangan',
        pertanian: 'Pertanian & Perkebunan',
        kerajinan: 'Kerajinan & Kriya Desa',
        peternakan: 'Peternakan & Perikanan',
        jasa: 'Jasa, Wisata & Niaga Desa'
      };
      var wa = String(p.whatsapp || STATE.settings.wa_hotline || '6281234567890').replace(/\D/g, '');
      if (wa.indexOf('0') === 0) wa = '62' + wa.slice(1);
      var waUrl = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Halo ' + (p.pengaju_nama || 'Penjual') + ', saya ingin memesan produk UMKM "' + p.nama_produk + '" seharga ' + rp(p.harga) + ' dari Etalase Koperasi Desa Merah Putih.');

      el('genericDialogBox').innerHTML = '<div class="max-h-[88vh] overflow-y-auto">'
        + '<div class="relative h-56 sm:h-64 bg-slate-100 flex items-center justify-center">'
        + '  <img src="' + esc(p.foto_url || './assets/logos/logo-2.jpg') + '" alt="' + esc(p.nama_produk) + '" width="640" height="360" class="w-full h-full object-contain"/>'
        + '  <button type="button" onclick="App.closeAllModals()" aria-label="Tutup" class="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center"><span class="material-symbols-outlined text-[18px]">close</span></button>'
        + '  <span class="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-navy-midnight/90 text-white font-jakarta text-[11px] font-bold">' + esc(catLabelMap[p.kategori] || p.kategori) + '</span>'
        + '</div>'
        + '<div class="p-5 sm:p-6 space-y-4">'
        + '  <div class="flex flex-wrap items-start justify-between gap-2">'
        + '    <div>'
        + '      <h3 class="font-jakarta text-xl font-extrabold text-navy-midnight">' + esc(p.nama_produk) + '</h3>'
        + '      <span class="text-xs text-slate-500">Pelaku Usaha: <strong>' + esc(p.pengaju_nama || 'Unit UMKM Koperasi') + '</strong></span>'
        + '    </div>'
        + '    <div class="px-3.5 py-1.5 rounded-2xl bg-red-50 border border-red-200 font-jakarta text-lg font-extrabold text-primary tabular-nums">' + rp(p.harga) + '</div>'
        + '  </div>'
        + '  <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">' + esc(p.deskripsi || '-') + '</p>'
        + '  <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">'
        + '    <strong class="font-jakarta text-[11px] uppercase tracking-wider text-primary block">Sertifikasi Legalitas &amp; Standar Kelayakan (SOP)</strong>'
        + '    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">'
        + '      <div class="p-2.5 rounded-xl bg-white border border-slate-200">'
        + '        <span class="text-[10px] font-bold uppercase text-emerald-700 block">Sertifikat Halal</span>'
        + '        <strong class="font-mono text-[11.5px] text-navy-midnight break-all">' + esc(p.no_halal || 'Dalam Pendampingan / Non-Pangan') + '</strong>'
        + '      </div>'
        + '      <div class="p-2.5 rounded-xl bg-white border border-slate-200">'
        + '        <span class="text-[10px] font-bold uppercase text-blue-700 block">BPOM / P-IRT</span>'
        + '        <strong class="font-mono text-[11.5px] text-navy-midnight break-all">' + esc(p.no_bpom || 'Terdaftar Internal Desa') + '</strong>'
        + '      </div>'
        + '      <div class="p-2.5 rounded-xl bg-white border border-slate-200">'
        + '        <span class="text-[10px] font-bold uppercase text-slate-600 block">Nomor NIB OSS</span>'
        + '        <strong class="font-mono text-[11.5px] text-navy-midnight break-all">' + esc(p.no_nib || 'UMKM Binaan Kopdes') + '</strong>'
        + '      </div>'
        + '    </div>'
        + '    <div class="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-950">'
        + '      <span class="text-[10px] font-jakarta font-extrabold uppercase text-emerald-800 block mb-0.5">SOP Mutu &amp; Pengolahan Koperasi</span>'
        + '      <span class="text-xs leading-relaxed">' + esc(p.sop_produk || 'Telah melewati verifikasi kualitas produk, kebersihan kemasan, dan kelayakan harga Etalase Koperasi Desa Merah Putih.') + '</span>'
        + '    </div>'
        + '  </div>'
        + '  <div class="pt-1 flex flex-col sm:flex-row gap-2.5">'
        + '    <a href="' + esc(waUrl) + '" target="_blank" rel="noopener" class="flex-1 min-h-[46px] px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-jakarta text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-md">'
        + '      <span class="material-symbols-outlined text-[19px]" aria-hidden="true">chat</span>'
        + '      <span>Pesan Sekarang via WhatsApp</span>'
        + '    </a>'
        + '    <button type="button" onclick="App.closeAllModals()" class="min-h-[44px] px-5 rounded-full bg-slate-100 text-slate-700 font-jakarta text-xs font-bold">Tutup</button>'
        + '  </div>'
        + '</div></div>';
      showModal('genericDialogModal');
    },

    reviewProduct: function (idProduk, status) {
      var catatan = '';
      if (status === 'rejected') {
        catatan = prompt('Catatan penolakan untuk anggota:', 'Mohon lengkapi deskripsi atau foto produk.');
        if (catatan === null) return;
      }
      T('products.review', { id_produk: idProduk, status: status, catatan: catatan }, { sesudah: [['products.list', {}], ['public.landing', {}]] }).then(function (d) {
        loadViewData('produk-admin');
        if (d.wa_link && !d.wa_terantre) window.open(d.wa_link, '_blank');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    deleteProduct: function (idProduk) {
      if (!confirm('Hapus produk ini secara permanen?')) return;
      T('products.delete', { id_produk: idProduk }, { sesudah: [['products.list', {}], ['public.landing', {}]] }).then(function (d) {
        loadViewData('produk-admin');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // Jurnal & Neraca
    openJournalModal: function () {
      Q('journals.list').then(function (res) {
        var akun = (res && res.akun) || [];
        var opts = akun.map(function (a) { return '<option value="' + esc(a.kode_akun) + '">' + esc(a.kode_akun) + ' - ' + esc(a.nama_akun) + '</option>'; }).join('');
        el('jrnDebitAkun').innerHTML = opts;
        el('jrnKreditAkun').innerHTML = opts;
        if (akun.length > 1) el('jrnKreditAkun').selectedIndex = 1;
        showModal('journalModal');
      });
    },

    handleAddJournalSubmit: function (e) {
      e.preventDefault();
      T('finance.addJournal', {
        deskripsi: el('jrnDesc').value.trim(),
        debit_akun: el('jrnDebitAkun').value,
        kredit_akun: el('jrnKreditAkun').value,
        nominal: Number((el('jrnNominal').value || '').replace(/\D/g, '')) || 0
      }, { sesudah: [['journals.list', {}], ['dash.summary', {}]] }).then(function (d) {
        e.target.reset();
        closeAllModals();
        loadViewData(STATE.view);
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    openNeracaModal: function () {
      Q('dash.summary').then(function (d) {
        if (d) { STATE.summary = d; renderDashboardAndPortal(); }
        showModal('neracaModal');
      });
    },

    // Potensi Detail
    openPotensiDetail: function (idx) {
      var p = (STATE.potensi || [])[idx];
      if (!p) return;
      var wa = String(STATE.settings.wa_hotline || '6281234567890').replace(/\D/g, '');
      el('genericDialogBox').innerHTML = '<div>'
        + '<div class="bg-slate-100 h-56 flex items-center justify-center"><img src="' + esc(p.gambar) + '" alt="' + esc(p.judul) + '" width="640" height="320" class="w-full h-full object-contain"/></div>'
        + '<div class="p-6 space-y-3">'
        + '  <span class="px-3 py-1 rounded-full bg-primary/10 text-primary font-jakarta text-[11px] font-bold">' + esc(p.kategori) + '</span>'
        + '  <h3 class="font-jakarta text-xl font-extrabold text-navy-midnight">' + esc(p.judul) + '</h3>'
        + '  <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">' + esc(p.deskripsi_lengkap || p.deskripsi_singkat) + '</p>'
        + '  <div class="pt-3 flex flex-wrap justify-between gap-2">'
        + '    <a href="https://wa.me/' + esc(wa) + '?text=' + encodeURIComponent('Halo Pengurus Koperasi, saya ingin bertanya mengenai program ' + p.judul) + '" target="_blank" rel="noopener" class="min-h-[42px] px-5 rounded-full bg-emerald-600 text-white font-jakarta text-xs font-bold inline-flex items-center">Tanya Pengurus via WA</a>'
        + '    <button type="button" onclick="App.closeAllModals()" class="min-h-[42px] px-4 font-jakarta text-xs font-bold text-slate-500">Tutup</button>'
        + '  </div></div></div>';
      showModal('genericDialogModal');
    },

    // WA CRM
    syncCrmContacts: function () {
      T('crm.sync', {}, { sesudah: [['crm.list', {}]] }).then(function (d) {
        loadViewData('crm');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    toggleCrmOptOut: function (id) {
      T('crm.toggleOptOut', { kontak_id: id }, { sesudah: [['crm.list', {}]] }).then(function (d) {
        loadViewData('crm');
        toast(d.pesan, 'info');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    handleBlastWaSubmit: function (e) {
      e.preventDefault();
      T('crm.blastWA', {
        judul: el('blastJudul').value.trim(),
        sasaran: el('blastSasaran').value,
        pesan: el('blastPesan').value.trim()
      }, { sesudah: [['crm.list', {}]] }).then(function (d) {
        e.target.reset();
        loadViewData('crm');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // Simulasi 6 Serangan Keamanan, Token Fonnte, & Migrasi Database
    runSecuritySimulation: function () {
      var box = el('securitySimResults');
      box.innerHTML = '<p class="font-jakarta font-bold text-navy-midnight">Menjalankan pengujian 6 vektor serangan keamanan...</p>';
      T('security.simulate', {}).then(function (d) {
        var cards = (d.hasil || []).map(function (s) {
          return '<div class="p-3.5 rounded-xl bg-slate-50 border ' + (s.terblokir ? 'border-emerald-300' : 'border-red-300') + ' space-y-1">'
            + '<div class="flex items-center justify-between gap-2">'
            + '  <strong class="font-jakarta text-navy-midnight">' + esc(s.kode) + ': ' + esc(s.nama) + '</strong>'
            + '  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ' + (s.terblokir ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800') + '">' + (s.terblokir ? 'DITANGKAL' : 'CELAH') + '</span>'
            + '</div>'
            + '<div class="text-[11px] text-slate-500 font-mono">Vektor: ' + esc(s.serangan) + '</div>'
            + '<div class="text-[11px] text-emerald-800 font-semibold">Mekanisme Pertahanan: ' + esc(s.pertahanan) + '</div>'
            + '</div>';
        }).join('');
        box.innerHTML = '<div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 font-jakarta font-extrabold mb-3 flex items-center justify-between">'
          + '<span>Hasil Audit Penetrasi (' + esc(d.waktu_uji) + ')</span><span>' + esc(d.skor) + '</span></div>'
          + '<div class="grid grid-cols-1 md:grid-cols-2 gap-3">' + cards + '</div>';
        toast('Simulasi keamanan selesai: ' + d.skor, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    handleSaveFonnteToken: function (e) {
      e.preventDefault();
      var val = el('inputFonnteToken').value.trim();
      if (!val) { toast('Masukkan token baru terlebih dahulu.', 'error'); return; }
      T('admin.saveSecret', { key: 'FONNTE_TOKEN', value: val }).then(function (d) {
        STATE.rahasia = { fonnte_terpasang: d.ada, fonnte_masked: d.masked };
        el('inputFonnteToken').value = '';
        renderFonnteVaultStatus();
        toast('Token Fonnte berhasil diamankan di Script Properties!', 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    removeFonnteToken: function () {
      if (!confirm('Hapus Token Fonnte dari Script Properties?')) return;
      T('admin.saveSecret', { key: 'FONNTE_TOKEN', value: '__HAPUS__' }).then(function () {
        STATE.rahasia = { fonnte_terpasang: false, fonnte_masked: '' };
        renderFonnteVaultStatus();
        toast('Token dihapus. Sistem kembali memakai mode wa.me.', 'info');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    runDatabaseMigration: function (dryRun) {
      var src = el('inputMigrateSourceId').value.trim();
      if (!src && API.isLiveGas()) { toast('Masukkan URL atau ID Spreadsheet lama.', 'error'); return; }
      T('admin.migrateDatabase', { source_spreadsheet: src || 'DEMO', dry_run: dryRun }).then(function (d) {
        var b = el('migrationResultBox');
        b.classList.remove('hidden');
        b.innerHTML = '<strong class="block text-navy-midnight mb-1">' + esc(d.pesan) + '</strong>'
          + (d.laporan || []).map(function (r) {
              return '<div>Tab <strong>' + esc(r.tab) + '</strong>: +' + r.ditambah + ' baru, ~' + r.diperbarui + ' diperbarui, ' + r.dilewati + ' dilewati</div>';
            }).join('');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // CMS, Icon Bar, Logo Preset, & Struktur Pengurus
    selectPresetLogo: function (path) {
      STATE.settings.logo_url = path;
      STATE.settings.favicon_url = path;
      applyBrandingAndLanding();
      renderDashboardAndPortal();
      toast('Konsep logo diterapkan ke aplikasi, kartu, & Icon Bar! Klik Simpan CMS untuk menyimpan.', 'success');
    },

    handleCmsImageFile: function (input, settingKey, previewId, maxDim) {
      compressImage(input.files[0], maxDim || 800, 0.86, function (b64) {
        STATE.settings[settingKey] = b64;
        if (el(previewId)) el(previewId).src = b64;
        applyBrandingAndLanding();
        renderDashboardAndPortal();
      });
    },

    updatePilarField: function (idx, field, val) {
      var p = (STATE.potensi || [])[idx];
      if (!p) return;
      p[field] = val;
      if (field === 'kategori' && PILAR_ICON_MAP[val]) p.icon = PILAR_ICON_MAP[val];
    },

    handlePilarImageFile: function (idx, input) {
      var file = input && input.files && input.files[0];
      if (!file) return;
      compressImage(file, 1000, 0.85, function (b64) {
        var p = (STATE.potensi || [])[idx];
        if (!p) return;
        p.gambar = b64;
        if (el('pilarImgPreview_' + idx)) el('pilarImgPreview_' + idx).src = b64;
        if (el('pilarImgStatus_' + idx)) {
          el('pilarImgStatus_' + idx).innerText = 'Foto baru siap! Klik "Simpan Pilar Desa" di atas untuk menyimpan.';
          el('pilarImgStatus_' + idx).className = 'block text-[10.5px] font-bold text-emerald-700 mt-1';
        }
        renderPotensiCards();
      });
    },

    addPilarDesaItem: function () {
      if (!Array.isArray(STATE.potensi)) STATE.potensi = [];
      var nextNo = STATE.potensi.length + 1;
      STATE.potensi.push({
        id: nextNo,
        kategori: 'Perkebunan',
        judul: 'Potensi Unggulan Desa #' + nextNo,
        subjudul: 'Program Kemitraan Koperasi',
        icon: 'forest',
        deskripsi_singkat: 'Deskripsikan komoditas atau layanan unggulan desa Anda di sini.',
        deskripsi_lengkap: 'Penjelasan lengkap mengenai potensi desa dan kemitraan bersama Koperasi Merah Putih.',
        gambar: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1000&q=80'
      });
      renderPilarDesaEditor();
      toast('Pilar baru ditambahkan. Lengkapi lalu klik Simpan Pilar Desa.', 'info');
    },

    removePilarDesaItem: function (idx) {
      if (!Array.isArray(STATE.potensi) || STATE.potensi.length <= 1) return;
      if (!confirm('Hapus Pilar ' + (idx + 1) + ' ini?')) return;
      STATE.potensi.splice(idx, 1);
      renderPilarDesaEditor();
    },

    savePilarDesa: function () {
      if (!Array.isArray(STATE.potensi) || STATE.potensi.length === 0) return;
      T('cms.save', {
        potensi: STATE.potensi
      }, { sesudah: [['public.landing', {}]] }).then(function (d) {
        if (d && Array.isArray(d.potensi)) STATE.potensi = d.potensi;
        renderPilarDesaEditor();
        renderPotensiCards();
        saveLandingSnapshot();
        toast('Seluruh Pilar Potensi Desa & foto berhasil disimpan permanen!', 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    togglePengurusInti: function (idx, on) {
      if (STATE.pengurus[idx]) STATE.pengurus[idx].tampil_semua = on ? 'true' : 'false';
    },

    setPengurusTheme: function (idx, theme) {
      if (STATE.pengurus[idx]) STATE.pengurus[idx].tema_pilar = theme;
    },

    movePengurus: function (idx, dir) {
      var target = idx + dir;
      if (target < 0 || target >= STATE.pengurus.length) return;
      var tmp = STATE.pengurus[idx];
      STATE.pengurus[idx] = STATE.pengurus[target];
      STATE.pengurus[target] = tmp;
      renderCmsPengurusList();
    },

    removePengurus: function (idx) {
      STATE.pengurus.splice(idx, 1);
      renderCmsPengurusList();
    },

    openAddPengurusModal: function () {
      STATE.tempNewPengurusPhoto = '';
      el('genericDialogBox').innerHTML = '<form onsubmit="App.submitAddPengurus(event)" class="p-6 space-y-3.5">'
        + '<h3 class="font-jakarta text-base font-extrabold text-navy-midnight">Tambah Jajaran Pengurus / Pengawas / Manager</h3>'
        + '<div><label class="block font-jakarta text-xs font-bold mb-1">Nama Lengkap</label><input type="text" id="newPgNama" required class="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border text-xs font-bold"/></div>'
        + '<div class="grid grid-cols-2 gap-3">'
        + '  <div><label class="block font-jakarta text-xs font-bold mb-1">Divisi</label><select id="newPgDivisi" class="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border text-xs font-bold"><option value="pengurus">Pengurus</option><option value="pengawas">Pengawas</option><option value="manager">Manager</option></select></div>'
        + '  <div><label class="block font-jakarta text-xs font-bold mb-1">Jabatan (Opsional)</label><input type="text" id="newPgJabatan" placeholder="Opsional (misal: Manager Operasional)" class="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border text-xs"/></div>'
        + '</div>'
        + '<div><label class="block font-jakarta text-xs font-bold mb-1">Foto Potret</label><input type="file" accept="image/*" onchange="App.onNewPengurusPhoto(this)" class="text-xs"/></div>'
        + '<div class="flex justify-end gap-2"><button type="button" onclick="App.closeAllModals()" class="px-4 text-xs font-bold text-slate-500">Batal</button><button type="submit" class="min-h-[42px] px-5 rounded-full bg-primary-bright text-white font-jakarta text-xs font-bold">Tambahkan</button></div>'
        + '</form>';
      showModal('genericDialogModal');
    },

    onNewPengurusPhoto: function (inp) {
      compressImage(inp.files[0], 800, 0.85, function (b64) { STATE.tempNewPengurusPhoto = b64; });
    },

    submitAddPengurus: function (e) {
      e.preventDefault();
      STATE.pengurus.push({
        id: 'P-' + Date.now().toString().slice(-4),
        nama: el('newPgNama').value.trim(),
        jabatan: el('newPgJabatan').value.trim(),
        divisi: el('newPgDivisi').value,
        foto_url: STATE.tempNewPengurusPhoto || '',
        urutan: STATE.pengurus.length + 1,
        tampil_semua: 'true',
        tema_pilar: 'rose'
      });
      closeAllModals();
      renderCmsPengurusList();
    },

    saveCmsAll: function () {
      Object.assign(STATE.settings, {
        nama_koperasi: el('cmsNamaKop').value.trim(),
        nama_desa: el('cmsNamaDesa').value.trim(),
        nomor_ahu: el('cmsNomorAhu').value.trim(),
        web_koperasi: el('cmsWebKop').value.trim(),
        hero_headline: el('cmsHeroHeadline').value.trim(),
        hero_subheadline: el('cmsHeroSub').value.trim(),
        tahun_aktif: String(el('cmsTahunAktif').value || new Date().getFullYear()),
        tarif_pokok: String(el('cmsTarifPokok').value || 100000),
        tarif_wajib: String(el('cmsTarifWajib').value || 50000),
        footer_alamat: el('cmsFooterAlamat').value.trim(),
        footer_email: el('cmsFooterEmail').value.trim(),
        footer_telepon: el('cmsFooterTelepon').value.trim(),
        footer_jam: el('cmsFooterJam').value.trim(),
        footer_copyright: el('cmsFooterCopy').value.trim()
      });

      T('cms.save', {
        settings: STATE.settings,
        pengurus: STATE.pengurus
      }, { sesudah: [['public.landing', {}]] }).then(function (d) {
        if (d && d.settings) STATE.settings = Object.assign({}, STATE.settings, d.settings);
        if (d && Array.isArray(d.pengurus)) STATE.pengurus = d.pengurus;
        applyBrandingAndLanding(true);
        saveLandingSnapshot();
        renderDashboardAndPortal();
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    // =========================================================
    // CETAK & EKSPOR (PDF & EXCEL)
    // =========================================================
    printModal: function (modalId) {
      var m = el(modalId);
      if (!m) return;
      document.body.classList.add('is-printing-target');
      m.classList.add('print-modal-wrapper');
      var cleanup = function () {
        document.body.classList.remove('is-printing-target');
        m.classList.remove('print-modal-wrapper');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      setTimeout(function () {
        window.print();
        setTimeout(cleanup, 900);
      }, 150);
    },

    exportActiveCardPDF: function () {
      if (typeof html2pdf === 'undefined') { toast('Pustaka PDF sedang dimuat, coba sesaat lagi.', 'error'); return; }
      var area = el('cardPrintArea');
      if (!area) return;

      var isOfficer = STATE.cardKind === 'officer';
      var faces = isOfficer
        ? [area.querySelector('.officer-id-frame')]
        : [area.querySelector('.kdmp-card-front'), area.querySelector('.kdmp-card-back')];
      faces = faces.filter(Boolean);
      if (!faces.length) { toast('Pratinjau kartu belum tersedia.', 'error'); return; }

      var wMm = isOfficer ? 54 : 85.6;
      var hMm = isOfficer ? 85.6 : 54;
      var orient = isOfficer ? 'portrait' : 'landscape';
      var pxW = isOfficer ? 256 : 368;
      var pxH = isOfficer ? 406 : 232;

      var activeId = (STATE.user && STATE.user.role === 'bendahara' && el('cardMemberSelect') && el('cardMemberSelect').value)
        ? el('cardMemberSelect').value
        : (STATE.user ? STATE.user.id_anggota : 'KMP');
      var fileName = (isOfficer ? 'ID_Card_Pengurus_' : 'Kartu_Anggota_CR80_') + activeId + '.pdf';

      toast('Menyiapkan PDF Kartu HD Full-Bleed tanpa border putih...', 'info');

      var stage = document.createElement('div');
      stage.style.cssText = 'position:fixed;left:-9999px;top:0;margin:0;padding:0;z-index:-1;pointer-events:none;background:transparent;';
      document.body.appendChild(stage);

      var clones = faces.map(function (node) {
        var c = node.cloneNode(true);
        c.style.width = pxW + 'px';
        c.style.height = pxH + 'px';
        c.style.maxWidth = 'none';
        c.style.minWidth = pxW + 'px';
        c.style.minHeight = pxH + 'px';
        c.style.borderRadius = '0px';
        c.style.border = 'none';
        c.style.boxShadow = 'none';
        c.style.margin = '0';
        stage.appendChild(c);
        return c;
      });

      var renderFaceCanvas = function (cloneNode, idx) {
        var bgFallback = isOfficer
          ? '#090B1A'
          : (idx === 1 ? ((STATE.settings && STATE.settings.card_member_accent) || '#8E081B') : '#FFFFFF');
        return html2pdf().set({
          margin: 0,
          html2canvas: {
            scale: 4,
            useCORS: true,
            allowTaint: true,
            backgroundColor: bgFallback,
            width: pxW,
            height: pxH,
            windowWidth: pxW,
            scrollX: 0,
            scrollY: 0
          }
        }).from(cloneNode).toCanvas().get('canvas');
      };

      var dummy = document.createElement('div');
      dummy.style.cssText = 'width:1px;height:1px;';
      stage.appendChild(dummy);

      Promise.all(clones.map(renderFaceCanvas)).then(function (canvases) {
        return html2pdf().set({
          margin: 0,
          html2canvas: { scale: 1, width: 1, height: 1 },
          jsPDF: { unit: 'mm', format: [wMm, hMm], orientation: orient }
        }).from(dummy).toPdf().get('pdf').then(function (pdf) {
          canvases.forEach(function (cv) {
            pdf.addPage([wMm, hMm], orient);
            var imgData = cv.toDataURL('image/png', 1.0);
            pdf.addImage(imgData, 'PNG', 0, 0, wMm, hMm, undefined, 'FAST');
          });
          pdf.deletePage(1);
          pdf.save(fileName);
        });
      }).then(function () {
        if (stage.parentNode) stage.parentNode.removeChild(stage);
        toast('PDF Kartu HD tanpa border putih berhasil diunduh!', 'success');
      }).catch(function (err) {
        if (stage.parentNode) stage.parentNode.removeChild(stage);
        toast('Gagal membuat PDF kartu: ' + (err && err.message ? err.message : 'Coba lagi'), 'error');
      });
    },

    exportMembersExcel: function () {
      if (typeof XLSX === 'undefined') { toast('Pustaka Excel sedang dimuat, coba sebentar lagi.', 'error'); return; }
      var isBend = STATE.user && STATE.user.role === 'bendahara';
      var clean = (STATE.members || []).filter(function (m) { return String(m.id_anggota || '').trim() && String(m.nama_lengkap || '').trim(); });
      var rows = clean.map(function (m, i) {
        var row = {
          No: i + 1,
          Nama: m.nama_lengkap,
          Jabatan: m.jabatan_struktural || (m.role === 'pengawas' ? 'Pengawas' : (m.role === 'bendahara' ? 'Bendahara' : 'Anggota'))
        };
        if (isBend) row['No. WA'] = m.no_wa || '-';
        row['Simpanan Pokok'] = Number(m.simpanan_pokok) || 0;
        row['Simpanan Wajib'] = Number(m.simpanan_wajib) || 0;
        return row;
      });
      var ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = isBend ? [{ wch: 5 }, { wch: 28 }, { wch: 20 }, { wch: 16 }, { wch: 16 }, { wch: 16 }] : [{ wch: 5 }, { wch: 28 }, { wch: 20 }, { wch: 16 }, { wch: 16 }];
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Data Anggota');
      XLSX.writeFile(wb, 'Data_Anggota_Koperasi.xlsx');
      toast('Excel Data Anggota berhasil diunduh.', 'success');
    },

    exportMembersPDF: function () {
      var isBend = STATE.user && STATE.user.role === 'bendahara';
      var clean = (STATE.members || []).filter(function (m) { return String(m.id_anggota || '').trim() && String(m.nama_lengkap || '').trim(); });
      var totPokok = 0, totWajib = 0;
      var bodyRows = clean.map(function (m, i) {
        var pk = Number(m.simpanan_pokok) || 0;
        var wj = Number(m.simpanan_wajib) || 0;
        totPokok += pk; totWajib += wj;
        return '<tr>'
          + '<td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;">' + (i + 1) + '</td>'
          + '<td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:600;">' + esc(m.nama_lengkap) + '</td>'
          + '<td style="border:1px solid #cbd5e1;padding:6px 8px;">' + esc(m.jabatan_struktural || (m.role === 'pengawas' ? 'Pengawas' : (m.role === 'bendahara' ? 'Bendahara' : 'Anggota'))) + '</td>'
          + (isBend ? '<td style="border:1px solid #cbd5e1;padding:6px 8px;font-family:monospace;">' + esc(m.no_wa || '-') + '</td>' : '')
          + '<td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">' + rp(pk) + '</td>'
          + '<td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">' + rp(wj) + '</td>'
          + '</tr>';
      }).join('');
      var namaKop = (STATE.settings && STATE.settings.nama_koperasi) || 'KOPERASI DESA MERAH PUTIH';
      var tglCetak = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
      var wrap = document.createElement('div');
      wrap.style.cssText = 'padding:20px;background:#ffffff;color:#0f172a;font-family:Arial,sans-serif;width:100%;';
      wrap.innerHTML = ''
        + '<div style="border-bottom:2px solid #243044;padding-bottom:10px;margin-bottom:14px;">'
        + '  <div style="font-size:16px;font-weight:700;color:#243044;">' + esc(namaKop) + '</div>'
        + '  <div style="font-size:12px;color:#475569;">LAPORAN DATA ANGGOTA &amp; SIMPANAN &bull; Dicetak: ' + tglCetak + ' &bull; Total: ' + clean.length + ' Anggota</div>'
        + '</div>'
        + '<table style="width:100%;border-collapse:collapse;font-size:11px;">'
        + '  <thead><tr style="background:#243044;color:#ffffff;">'
        + '    <th style="border:1px solid #243044;padding:7px 8px;width:36px;">No</th>'
        + '    <th style="border:1px solid #243044;padding:7px 8px;text-align:left;">Nama</th>'
        + '    <th style="border:1px solid #243044;padding:7px 8px;text-align:left;">Jabatan</th>'
        + (isBend ? '<th style="border:1px solid #243044;padding:7px 8px;text-align:left;">No. WA</th>' : '')
        + '    <th style="border:1px solid #243044;padding:7px 8px;text-align:right;">Simpanan Pokok</th>'
        + '    <th style="border:1px solid #243044;padding:7px 8px;text-align:right;">Simpanan Wajib</th>'
        + '  </tr></thead>'
        + '  <tbody>' + bodyRows + '</tbody>'
        + '  <tfoot><tr style="background:#f1f5f9;font-weight:700;">'
        + '    <td colspan="' + (isBend ? 4 : 3) + '" style="border:1px solid #cbd5e1;padding:7px 8px;text-align:right;">TOTAL KESELURUHAN</td>'
        + '    <td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:right;">' + rp(totPokok) + '</td>'
        + '    <td style="border:1px solid #cbd5e1;padding:7px 8px;text-align:right;">' + rp(totWajib) + '</td>'
        + '  </tr></tfoot>'
        + '</table>';

      if (typeof html2pdf !== 'undefined') {
        document.body.appendChild(wrap);
        html2pdf().set({
          margin: 10,
          filename: 'Data_Anggota_Koperasi.pdf',
          image: { type: 'jpeg', quality: 0.96 },
          html2canvas: { scale: 2, backgroundColor: '#ffffff', useCORS: true },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
        }).from(wrap).save().then(function () {
          document.body.removeChild(wrap);
          toast('PDF Data Anggota berhasil diunduh.', 'success');
        }).catch(function () {
          document.body.removeChild(wrap);
          toast('Gagal membuat PDF. Silakan gunakan tombol Cetak browser.', 'error');
        });
      } else {
        var w = window.open('', '_blank');
        if (w) { w.document.write('<html><head><title>Data Anggota</title></head><body>' + wrap.innerHTML + '<script>window.print();<\/script></body></html>'); w.document.close(); }
      }
    },

    syncFromSheet: function () {
      var btn = el('btnSyncSheet');
      if (btn) btn.disabled = true;
      try {
        if (window.Turbo && Turbo.Data && Turbo.Data.hapusSemua) Turbo.Data.hapusSemua();
        Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('swr_') === 0) sessionStorage.removeItem(k); });
      } catch (e) {}
      T('system.syncSheet', {}, { sesudah: [['members.list', {}], ['dash.summary', {}], ['journals.list', {}], ['public.landing', {}]] }).then(function (d) {
        loadViewData('anggota');
        toast((d && d.pesan) || 'Data berhasil disinkronkan dari Google Sheets.', 'success');
      }).catch(function (err) {
        toast(err.message || 'Gagal sinkronisasi dari Sheet.', 'error');
      }).finally(function () {
        if (btn) btn.disabled = false;
      });
    },

    toggleMemberSelectAll: function (checked) {
      document.querySelectorAll('.chk-member-row').forEach(function (c) { c.checked = !!checked; });
      this.updateSelectedMembersUI();
    },

    updateSelectedMembersUI: function () {
      var checked = document.querySelectorAll('.chk-member-row:checked').length;
      if (el('selectedMemberCount')) el('selectedMemberCount').innerText = checked;
      if (el('btnBulkDeleteMembers')) el('btnBulkDeleteMembers').classList.toggle('hidden', checked === 0);
    },

    bulkDeleteSelectedMembers: function () {
      var ids = Array.prototype.slice.call(document.querySelectorAll('.chk-member-row:checked')).map(function (c) { return c.value; });
      if (!ids.length) return;
      if (!confirm('Hapus ' + ids.length + ' anggota terpilih secara permanen dari sistem?')) return;
      T('members.bulkDelete', { ids: ids }, { sesudah: [['members.list', {}], ['dash.summary', {}], ['public.landing', {}]] }).then(function (d) {
        loadViewData('anggota');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    deleteAllMembersAdmin: function () {
      if (!confirm('PERINGATAN: Hapus SEMUA anggota (selain akun Super Admin / Bendahara)? Tindakan ini permanen!')) return;
      T('members.bulkDelete', { delete_all: true }, { sesudah: [['members.list', {}], ['dash.summary', {}], ['public.landing', {}]] }).then(function (d) {
        loadViewData('anggota');
        toast(d.pesan, 'success');
      }).catch(function (err) { toast(err.message, 'error'); });
    },

    _getFilteredJournals: function () {
      var list = STATE.journals || [];
      var ySel = el('repFilterYear');
      var mSel = el('repFilterMonth');
      if (ySel && ySel.options.length <= 1) {
        var years = {};
        years[String((STATE.settings && STATE.settings.tahun_aktif) || new Date().getFullYear())] = true;
        list.forEach(function (j) { var yr = String(j.tanggal || '').slice(0, 4); if (/^\d{4}$/.test(yr)) years[yr] = true; });
        Object.keys(years).sort().reverse().forEach(function (yr) {
          var o = document.createElement('option'); o.value = yr; o.textContent = yr; ySel.appendChild(o);
        });
      }
      var yv = ySel ? ySel.value : 'all';
      var mv = mSel ? mSel.value : 'all';
      return list.filter(function (j) {
        var t = String(j.tanggal || '');
        if (yv !== 'all' && t.slice(0, 4) !== yv) return false;
        if (mv !== 'all' && t.slice(5, 7) !== mv) return false;
        return true;
      });
    },

    renderJournalReportSummary: function () {
      var rows = this._getFilteredJournals();
      var kasMasuk = 0, kasKeluar = 0, pend = 0, beban = 0;
      rows.forEach(function (j) {
        var kode = String(j.kode_akun || '');
        var deb = Number(j.debit) || 0;
        var kre = Number(j.kredit) || 0;
        if (kode === '1-101' || kode === '1-102') { kasMasuk += deb; kasKeluar += kre; }
        if (kode.indexOf('4-') === 0) pend += (kre - deb);
        if (kode.indexOf('5-') === 0) beban += (deb - kre);
      });
      if (el('repKasMasuk')) el('repKasMasuk').innerText = rp(kasMasuk);
      if (el('repKasKeluar')) el('repKasKeluar').innerText = rp(kasKeluar);
      if (el('repSaldoBersih')) el('repSaldoBersih').innerText = rp(kasMasuk - kasKeluar);
      if (el('repShuPeriode')) el('repShuPeriode').innerText = rp(pend - beban);
    },

    exportCashflowExcel: function () {
      if (typeof XLSX === 'undefined') return;
      var rows = this._getFilteredJournals().map(function (j) {
        return { Jurnal: j.id_jurnal, Tanggal: j.tanggal, Akun: j.kode_akun + ' ' + j.nama_akun, Keterangan: j.deskripsi, Debit: Number(j.debit) || 0, Kredit: Number(j.kredit) || 0 };
      });
      var ws = XLSX.utils.json_to_sheet(rows);
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Laporan Kas');
      XLSX.writeFile(wb, 'Laporan_Kas_LabaRugi.xlsx');
    },

    exportCashflowPDF: function () {
      var rows = this._getFilteredJournals();
      var trs = rows.map(function (j) {
        return '<tr><td style="border:1px solid #cbd5e1;padding:5px;">' + esc(j.tanggal) + '</td><td style="border:1px solid #cbd5e1;padding:5px;">' + esc(j.kode_akun + ' ' + j.nama_akun) + '</td><td style="border:1px solid #cbd5e1;padding:5px;">' + esc(j.deskripsi) + '</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right;">' + rp(j.debit) + '</td><td style="border:1px solid #cbd5e1;padding:5px;text-align:right;">' + rp(j.kredit) + '</td></tr>';
      }).join('');
      var wrap = document.createElement('div');
      wrap.style.cssText = 'padding:18px;background:#fff;color:#0f172a;font-family:Arial,sans-serif;';
      wrap.innerHTML = '<h2 style="margin:0 0 8px;">Laporan Buku Kas &amp; Laba Rugi</h2><table style="width:100%;border-collapse:collapse;font-size:10.5px;"><thead><tr style="background:#243044;color:#fff;"><th style="border:1px solid #243044;padding:6px;">Tanggal</th><th style="border:1px solid #243044;padding:6px;">Akun</th><th style="border:1px solid #243044;padding:6px;">Keterangan</th><th style="border:1px solid #243044;padding:6px;text-align:right;">Debit</th><th style="border:1px solid #243044;padding:6px;text-align:right;">Kredit</th></tr></thead><tbody>' + trs + '</tbody></table>';
      if (typeof html2pdf !== 'undefined') {
        document.body.appendChild(wrap);
        html2pdf().set({ margin: 10, filename: 'Laporan_Kas_LabaRugi.pdf', html2canvas: { scale: 2, backgroundColor: '#fff' }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' } }).from(wrap).save().then(function () { document.body.removeChild(wrap); });
      }
    },

    renderShuView: function () {
      var totShu = Number(el('shuTotalInput') ? el('shuTotalInput').value : 0) || 0;
      var pSimp = Number(el('shuPctSimpanan') ? el('shuPctSimpanan').value : 25) || 0;
      var pUsaha = Number(el('shuPctUsaha') ? el('shuPctUsaha').value : 20) || 0;
      var pCad = Number(el('shuPctCadangan') ? el('shuPctCadangan').value : 25) || 0;
      var pPeng = Number(el('shuPctPengurus') ? el('shuPctPengurus').value : 15) || 0;
      var pSos = Number(el('shuPctSosial') ? el('shuPctSosial').value : 15) || 0;
      var sumPct = pSimp + pUsaha + pCad + pPeng + pSos;
      var poolAnggota = Math.round(totShu * ((pSimp + pUsaha) / 100));

      if (el('shuAllocationSummary')) {
        el('shuAllocationSummary').innerHTML = '<span>Total %: <strong class="' + (sumPct === 100 ? 'text-emerald-700' : 'text-red-600') + '">' + sumPct + '%</strong></span>'
          + '<span>Pool Anggota (Simpanan + Usaha): <strong>' + rp(poolAnggota) + '</strong></span>'
          + '<span>Cadangan: <strong>' + rp(Math.round(totShu * pCad / 100)) + '</strong></span>'
          + '<span>Pengurus: <strong>' + rp(Math.round(totShu * pPeng / 100)) + '</strong></span>'
          + '<span>Sosial: <strong>' + rp(Math.round(totShu * pSos / 100)) + '</strong></span>';
      }

      var members = (STATE.members || []).filter(function (m) { return String(m.id_anggota || '').trim() && String(m.nama_lengkap || '').trim(); });
      var grandSimp = members.reduce(function (a, m) { return a + (Number(m.simpanan_pokok) || 0) + (Number(m.simpanan_wajib) || 0) + (Number(m.simpanan_sukarela) || 0); }, 0);
      var rows = members.map(function (m, i) {
        var s = (Number(m.simpanan_pokok) || 0) + (Number(m.simpanan_wajib) || 0) + (Number(m.simpanan_sukarela) || 0);
        var share = grandSimp > 0 ? (s / grandSimp) : (members.length ? 1 / members.length : 0);
        var shuVal = Math.round(poolAnggota * share);
        return { no: i + 1, id: m.id_anggota, nama: m.nama_lengkap, simp: s, pct: (share * 100).toFixed(2), shu: shuVal };
      });
      STATE._lastShuRows = rows;
      if (el('shuTableBody')) {
        el('shuTableBody').innerHTML = rows.length === 0
          ? '<tr><td colspan="6" class="py-6 text-center text-slate-500">Belum ada data anggota.</td></tr>'
          : rows.map(function (r) {
              return '<tr><td class="py-2.5 px-4 tabular-nums">' + r.no + '</td><td class="py-2.5 px-4 font-mono text-primary">' + esc(r.id) + '</td><td class="py-2.5 px-4 font-semibold">' + esc(r.nama) + '</td><td class="py-2.5 px-4 text-right tabular-nums">' + rp(r.simp) + '</td><td class="py-2.5 px-4 text-right tabular-nums">' + r.pct + '%</td><td class="py-2.5 px-4 text-right font-bold text-emerald-700 tabular-nums">' + rp(r.shu) + '</td></tr>';
            }).join('');
      }
    },

    exportShuExcel: function () {
      if (typeof XLSX === 'undefined' || !STATE._lastShuRows) return;
      var ws = XLSX.utils.json_to_sheet(STATE._lastShuRows.map(function (r) {
        return { No: r.no, 'No. Anggota': r.id, Nama: r.nama, 'Total Simpanan': r.simp, 'Porsi (%)': r.pct, 'Estimasi SHU': r.shu };
      }));
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Pembagian SHU'); XLSX.writeFile(wb, 'Pembagian_SHU_RAT.xlsx');
    },

    exportShuPDF: function () {
      var rows = STATE._lastShuRows || [];
      var trs = rows.map(function (r) {
        return '<tr><td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">' + r.no + '</td><td style="border:1px solid #cbd5e1;padding:6px;">' + esc(r.nama) + '</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">' + rp(r.simp) + '</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">' + r.pct + '%</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:right;font-weight:700;">' + rp(r.shu) + '</td></tr>';
      }).join('');
      var wrap = document.createElement('div');
      wrap.style.cssText = 'padding:18px;background:#fff;color:#0f172a;font-family:Arial,sans-serif;';
      wrap.innerHTML = '<h2 style="margin:0 0 10px;">Estimasi Pembagian SHU Anggota (RAT)</h2><table style="width:100%;border-collapse:collapse;font-size:11px;"><thead><tr style="background:#243044;color:#fff;"><th style="border:1px solid #243044;padding:6px;">No</th><th style="border:1px solid #243044;padding:6px;text-align:left;">Nama</th><th style="border:1px solid #243044;padding:6px;text-align:right;">Total Simpanan</th><th style="border:1px solid #243044;padding:6px;text-align:right;">Porsi (%)</th><th style="border:1px solid #243044;padding:6px;text-align:right;">Estimasi SHU</th></tr></thead><tbody>' + trs + '</tbody></table>';
      if (typeof html2pdf !== 'undefined') {
        document.body.appendChild(wrap);
        html2pdf().set({ margin: 10, filename: 'Pembagian_SHU_RAT.pdf', html2canvas: { scale: 2, backgroundColor: '#fff' }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } }).from(wrap).save().then(function () { document.body.removeChild(wrap); });
      }
    },

    renderRekapWajibView: function () {
      var yrSel = el('rekapWajibYear');
      var curYr = String((STATE.settings && STATE.settings.tahun_aktif) || new Date().getFullYear());
      if (yrSel && yrSel.options.length === 0) {
        [String(Number(curYr) - 1), curYr, String(Number(curYr) + 1)].forEach(function (y) {
          var o = document.createElement('option'); o.value = y; o.textContent = 'Tahun ' + y; if (y === curYr) o.selected = true; yrSel.appendChild(o);
        });
      }
      var yr = yrSel ? yrSel.value : curYr;
      var curMonth = new Date().getMonth() + 1;
      var paidMap = {};
      (STATE.journals || []).forEach(function (j) {
        if (String(j.kode_akun) !== '2-102' || Number(j.kredit) <= 0) return;
        var dt = String(j.tanggal || '');
        if (dt.slice(0, 4) !== yr) return;
        var mNum = Number(dt.slice(5, 7));
        var desc = String(j.deskripsi || '').toLowerCase();
        (STATE.members || []).forEach(function (mb) {
          var nm = String(mb.nama_lengkap || '').toLowerCase();
          if (nm && desc.indexOf(nm) > -1) {
            paidMap[mb.id_anggota + '_' + mNum] = true;
          }
        });
      });

      var members = (STATE.members || []).filter(function (m) { return String(m.id_anggota || '').trim() && String(m.nama_lengkap || '').trim(); });
      var lunasBulanIni = 0;
      var rowsOut = [];
      if (el('rekapWajibBody')) {
        el('rekapWajibBody').innerHTML = members.map(function (m) {
          var cells = '';
          var excelObj = { Nama: m.nama_lengkap, 'No. Anggota': m.id_anggota };
          var mNames = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
          for (var b = 1; b <= 12; b++) {
            var ok = !!paidMap[m.id_anggota + '_' + b];
            if (b === curMonth && ok) lunasBulanIni++;
            excelObj[mNames[b - 1]] = ok ? 'Lunas' : '-';
            cells += '<td class="py-2 px-1.5 text-center">' + (ok ? '<span class="inline-block w-5 h-5 leading-5 rounded bg-emerald-100 text-emerald-800 font-bold">&#10003;</span>' : '<span class="text-slate-300">-</span>') + '</td>';
          }
          rowsOut.push(excelObj);
          var wa = String(m.no_wa || '').replace(/\D/g, '');
          if (wa.indexOf('0') === 0) wa = '62' + wa.slice(1);
          var msg = 'Halo ' + m.nama_lengkap + ', ini pengingat ramah untuk setoran Simpanan Wajib bulan ini di ' + ((STATE.settings && STATE.settings.nama_koperasi) || 'Koperasi Desa Merah Putih') + '. Terima kasih.';
          var waBtn = wa && STATE.user && STATE.user.role === 'bendahara'
            ? '<a href="https://wa.me/' + wa + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener" class="px-2 py-1 rounded bg-emerald-600 text-white text-[10.5px] font-bold">Ingatkan</a>'
            : '<span class="text-slate-400">-</span>';
          return '<tr><td class="py-2.5 px-3 font-semibold whitespace-nowrap sticky left-0 bg-white">' + esc(m.nama_lengkap) + '</td>' + cells + '<td class="py-2 px-3 text-center">' + waBtn + '</td></tr>';
        }).join('');
      }
      STATE._lastRekapWajibRows = rowsOut;
      if (el('rekapWajibStats')) {
        el('rekapWajibStats').innerHTML = ''
          + '<div class="ws-panel p-3.5 rounded-xl"><span class="text-slate-500 block">Total anggota</span><strong class="text-lg font-bold">' + members.length + ' Orang</strong></div>'
          + '<div class="ws-panel p-3.5 rounded-xl"><span class="text-slate-500 block">Lunas bulan ini</span><strong class="text-lg font-bold text-emerald-700">' + lunasBulanIni + ' Orang</strong></div>'
          + '<div class="ws-panel p-3.5 rounded-xl"><span class="text-slate-500 block">Belum setor bulan ini</span><strong class="text-lg font-bold text-kredit-flow">' + Math.max(0, members.length - lunasBulanIni) + ' Orang</strong></div>';
      }
    },

    exportRekapWajibExcel: function () {
      if (typeof XLSX === 'undefined' || !STATE._lastRekapWajibRows) return;
      var ws = XLSX.utils.json_to_sheet(STATE._lastRekapWajibRows);
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Rekap Wajib'); XLSX.writeFile(wb, 'Rekap_Simpanan_Wajib_12Bln.xlsx');
    },

    exportNeracaExcel: function () {
      if (typeof XLSX === 'undefined' || !STATE.summary) return;
      var k = STATE.summary.keuangan;
      var rows = [
        { Kelompok: 'AKTIVA', Akun: '1-101 Kas Utama Tunai', Nominal: k.kas_tunai },
        { Kelompok: 'AKTIVA', Akun: '1-102 Rekening Bank', Nominal: k.bank_operasional },
        { Kelompok: 'AKTIVA', Akun: '1-103 Piutang Anggota', Nominal: k.piutang_anggota },
        { Kelompok: 'TOTAL AKTIVA', Akun: '', Nominal: k.total_aktiva },
        { Kelompok: 'PASIVA', Akun: '2-101 Simpanan Pokok', Nominal: k.total_pokok },
        { Kelompok: 'PASIVA', Akun: '2-102 Simpanan Wajib', Nominal: k.total_wajib },
        { Kelompok: 'PASIVA', Akun: '2-103 Simpanan Sukarela', Nominal: k.total_sukarela },
        { Kelompok: 'PASIVA', Akun: '3-103 SHU Berjalan', Nominal: k.shu_berjalan },
        { Kelompok: 'TOTAL PASIVA', Akun: '', Nominal: k.total_pasiva }
      ];
      var ws = XLSX.utils.json_to_sheet(rows);
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Neraca');
      XLSX.writeFile(wb, 'Neraca_Saldo_SIPOKO_MP.xlsx');
    },

    exportNeracaPDF: function () {
      if (typeof html2pdf === 'undefined') return;
      html2pdf().set({ margin: 12, filename: 'Neraca_Saldo_SIPOKO_MP.pdf', html2canvas: { scale: 2 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' } }).from(el('neracaPrintArea')).save();
    }
  };

  function initScrollytellingEngine() {
    var landing = el('view-landing');
    if (!landing) return;
    var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1. Hero Slideshow Auto-Cycle (6s)
    if (!prefersReduced && !STATE._heroTimer) {
      STATE.heroSlideIdx = 0;
      STATE._heroTimer = setInterval(function () {
        if (landing.classList.contains('hidden')) return;
        App.setHeroSlide((STATE.heroSlideIdx || 0) + 1);
      }, 6000);
    }

    // 2. Fallback Top Progress Bar + SVG Trajectory Scrub + IntersectionObserver Reveal/Zoom
    var bar = el('landingScrollProgress');
    var svgPath = el('lpTrajectoryLine');
    var pathLen = 0;
    if (svgPath && typeof svgPath.getTotalLength === 'function') {
      try {
        pathLen = svgPath.getTotalLength();
        svgPath.style.strokeDasharray = String(pathLen);
        svgPath.style.strokeDashoffset = String(pathLen);
      } catch (e) {}
    }
    var steps = document.querySelectorAll('#alur-daftar .lp-step-item');
    var updateNativeScroll = function () {
      var doc = document.documentElement;
      var max = Math.max(1, doc.scrollHeight - window.innerHeight);
      var prog = Math.min(1, Math.max(0, window.scrollY / max));
      if (bar) bar.style.transform = 'scaleX(' + prog.toFixed(4) + ')';
      var wrap = el('lpTrajectoryWrap');
      if (wrap && svgPath && pathLen > 0) {
        var rect = wrap.getBoundingClientRect();
        var vh = window.innerHeight || 800;
        var p = Math.min(1, Math.max(0, (vh * 0.78 - rect.top) / Math.max(1, rect.height)));
        svgPath.style.strokeDashoffset = String(Math.round(pathLen * (1 - p)));
        steps.forEach(function (st, i) {
          var threshold = i / Math.max(1, steps.length - 0.5);
          st.classList.toggle('is-lit', p >= threshold - 0.05 || i === 0);
        });
      }
      var zoomBox = document.querySelector('#alur-daftar .lp-scroll-zoom img');
      if (zoomBox) {
        var zr = zoomBox.getBoundingClientRect();
        var zc = Math.min(1, Math.max(0, 1 - Math.abs(zr.top + zr.height * 0.5 - window.innerHeight * 0.5) / window.innerHeight));
        zoomBox.style.transform = 'scale(' + (1 + zc * 0.09).toFixed(3) + ')';
      }
    };
    window.addEventListener('scroll', updateNativeScroll, { passive: true });
    updateNativeScroll();

    if (!prefersReduced && typeof IntersectionObserver !== 'undefined') {
      var revealTargets = landing.querySelectorAll('#potensi h2, #potensiGrid, #pengurus h2, #umkm h2, footer h2, #alur-daftar h2');
      revealTargets.forEach(function (elNode) { elNode.classList.add('lp-reveal-item'); });
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) en.target.classList.add('is-visible');
        });
      }, { threshold: 0.14 });
      revealTargets.forEach(function (elNode) { io.observe(elNode); });
    }

    if (prefersReduced) {
      if (svgPath) svgPath.style.strokeDashoffset = '0';
      steps.forEach(function (s) { s.classList.add('is-lit'); });
      return;
    }

    // 3. Lenis Smooth Scroll + GSAP ScrollTrigger Sync (Iframe-Safe)
    try {
      if (typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined') {
        var gsap = window.gsap;
        var ScrollTrigger = window.ScrollTrigger;
        gsap.registerPlugin(ScrollTrigger);

        if (typeof window.Lenis !== 'undefined') {
          var lenis = new window.Lenis({
            duration: 1.05,
            easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
            smoothWheel: true,
            touchMultiplier: 1.4
          });
          lenis.on('scroll', function () {
            ScrollTrigger.update();
            updateNativeScroll();
          });
          gsap.ticker.add(function (time) {
            if (!landing.classList.contains('hidden')) lenis.raf(time * 1000);
          });
          gsap.ticker.lagSmoothing(0);
          STATE._lenis = lenis;
        }

        // Hero entrance stagger
        gsap.from('.lp-hero-enter > *', {
          y: 26,
          opacity: 0,
          duration: 0.85,
          stagger: 0.09,
          ease: 'power3.out',
          clearProps: 'transform,opacity'
        });

        // Hero subtle scroll parallax
        if (el('heroParallaxWrap')) {
          gsap.to('#heroParallaxWrap', {
            yPercent: 14,
            ease: 'none',
            scrollTrigger: { trigger: '#beranda', start: 'top top', end: 'bottom top', scrub: true }
          });
        }

        // Scroll-Linked SVG Trajectory Drawing + Waypoint Illumination
        if (svgPath && pathLen > 0) {
          gsap.to(svgPath, {
            strokeDashoffset: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: '#lpTrajectoryWrap',
              start: 'top 72%',
              end: 'bottom 68%',
              scrub: 0.8,
              onUpdate: function (self) {
                var p = self.progress;
                steps.forEach(function (st, i) {
                  var threshold = i / Math.max(1, steps.length - 0.6);
                  st.classList.toggle('is-lit', p >= threshold - 0.04 || i === 0);
                });
              }
            }
          });
        }

        // Staggered Scroll Reveal for Struktur & UMKM cards
        ['#teamPosterGrid', '#productsGrid'].forEach(function (sel) {
          var box = document.querySelector(sel);
          if (!box) return;
          ScrollTrigger.create({
            trigger: box,
            start: 'top 82%',
            once: true,
            onEnter: function () {
              var items = box.querySelectorAll('article');
              if (items.length) {
                gsap.fromTo(items, { y: 32, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.1, ease: 'power3.out', clearProps: 'transform,opacity' });
              }
            }
          });
        });
      }
    } catch (err) {
      if (svgPath) svgPath.style.strokeDashoffset = '0';
      steps.forEach(function (s) { s.classList.add('is-lit'); });
    }
  }

  window.App = App;
  document.addEventListener('DOMContentLoaded', function () {
    App.init();
    setTimeout(initScrollytellingEngine, 220);
  });
})(window);
