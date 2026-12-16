/* js/turbo-client.js — Mesin Klien Scale Turbo 2 (POST text/plain tanpa CORS Preflight, SWR Cache 30s, Batcher, _sesudah, & SessionStorage) */
(function (window) {
  'use strict';

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, ms);
    };
  }

  function hashData(d) {
    var s = JSON.stringify(d || {});
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h;
  }

  function jeda(ms) {
    return new Promise(function (ok) { setTimeout(ok, ms); });
  }

  var BACA = {
    'public.landing': 1,
    'auth.boot': 1,
    'dash.summary': 1,
    'members.list': 1,
    'journals.list': 1,
    'products.list': 1,
    'crm.list': 1
  };

  function ApiError(code, message) {
    this.code = code || 'SERVER';
    this.message = message || 'Terjadi kesalahan pemrosesan.';
  }
  ApiError.prototype = Object.create(Error.prototype);

  // Indikator pemuatan tipis di puncak layar (hanya muncul bila > 90ms agar cache instan bebas kedip)
  var Muat = {
    n: 0,
    timer: null,
    mulai: function () {
      this.n++;
      if (this.n === 1) {
        this.timer = setTimeout(function () {
          var bar = document.getElementById('topProgressBar');
          if (bar) bar.classList.remove('opacity-0');
        }, 90);
      }
    },
    selesai: function () {
      this.n = Math.max(0, this.n - 1);
      if (this.n === 0) {
        clearTimeout(this.timer);
        var bar = document.getElementById('topProgressBar');
        if (bar) bar.classList.add('opacity-0');
      }
    }
  };

  var Sesi = {
    KEY: 'sipoko_mp_sesi_v26',
    IDLE_MS: 3 * 60 * 60 * 1000,
    uid: 'publik',
    _setRaw: function (val) {
      try { localStorage.setItem(this.KEY, val); } catch (e) {}
      try { sessionStorage.setItem(this.KEY, val); } catch (e) {}
    },
    _getRaw: function () {
      try { return localStorage.getItem(this.KEY) || sessionStorage.getItem(this.KEY); } catch (e) { return null; }
    },
    _delRaw: function () {
      try { localStorage.removeItem(this.KEY); } catch (e) {}
      try { sessionStorage.removeItem(this.KEY); } catch (e) {}
    },
    simpan: function (token, user, viewName) {
      if (!user) return;
      this.uid = user.id_anggota || 'user';
      this._setRaw(JSON.stringify({
        token: token || API.token || '',
        user: {
          id_anggota: user.id_anggota,
          nama_lengkap: user.nama_lengkap,
          role: user.role,
          jabatan_struktural: user.jabatan_struktural || '',
          alamat: user.alamat || '',
          foto_url: user.foto_url || '',
          tanggal_gabung: user.tanggal_gabung || '',
          no_wa: user.no_wa || '',
          nik_masked: user.nik_masked || ''
        },
        view: viewName || 'dashboard',
        lastActivity: Date.now()
      }));
    },
    perbaruiAktivitas: function (viewName) {
      try {
        var raw = this._getRaw();
        if (!raw) return;
        var s = JSON.parse(raw);
        s.lastActivity = Date.now();
        if (viewName) s.view = viewName;
        this._setRaw(JSON.stringify(s));
      } catch (e) {}
    },
    simpanToken: function (tokenBaru) {
      try {
        var raw = this._getRaw();
        if (!raw) return;
        var s = JSON.parse(raw);
        s.token = tokenBaru;
        s.lastActivity = Date.now();
        this._setRaw(JSON.stringify(s));
      } catch (e) {}
    },
    baca: function () {
      try {
        var raw = this._getRaw();
        if (!raw) return null;
        var s = JSON.parse(raw);
        if (!s || !s.user || !s.lastActivity) return null;
        if (Date.now() - s.lastActivity > this.IDLE_MS) {
          this.hapus();
          return null;
        }
        this.uid = s.user.id_anggota || 'user';
        return s;
      } catch (e) {
        return null;
      }
    },
    hapus: function () {
      var oldUid = this.uid;
      this.uid = 'publik';
      API.token = '';
      this._delRaw();
      try { sessionStorage.removeItem('swr_' + oldUid); } catch (e) {}
      Data.hapusSemua();
    }
  };

  var API = {
    token: '',
    lastMs: 0,
    lastCached: false,
    versiServer: '2.5.0',
    isLiveGas: function () {
      var url = (window.CONFIG && window.CONFIG.GAS_API_URL || '').trim();
      return url.indexOf('https://script.google.com/macros/s/') === 0;
    },
    panggil: function (action, payload, o) {
      o = o || {};
      var self = this;
      var req = { action: action, token: this.token, payload: Object.assign({}, payload || {}) };
      if (o.sesudah) req.payload._sesudah = o.sesudah;
      if (!o.diam) Muat.mulai();

      var eksekutor = this.isLiveGas()
        ? this._kirimGas(req, o, 0)
        : window.DemoAdapter.handleRequest(req);

      return eksekutor.then(function (res) {
        if (!o.diam) Muat.selesai();
        if (res.tokenBaru) {
          self.token = res.tokenBaru;
          Sesi.simpanToken(res.tokenBaru);
        }
        if (res.ms != null) self.lastMs = res.ms;
        self.lastCached = !!res.cached;
        if (res.v) self.versiServer = res.v;
        if (res.nq > 0) kurasNotif();

        if (!res.ok) {
          var er = res.error || {};
          if (er.code === 'AUTH_REQUIRED' && action !== 'auth.login' && window.App && window.App.onSessionExpired) {
            window.App.onSessionExpired(er.message);
          }
          throw new ApiError(er.code, er.message);
        }
        if (!BACA[action] && action !== 'batch') {
          Data.setelahTulis(o.sesudah, res.sesudah);
        }
        return o.lengkap ? res : res.data;
      }, function (err) {
        if (!o.diam) Muat.selesai();
        throw (err instanceof ApiError) ? err : new ApiError('JARINGAN', (err && err.message) || 'Gagal terhubung ke server.');
      });
    },
    _kirimGas: function (req, o, coba) {
      var self = this;
      var url = window.CONFIG.GAS_API_URL.trim();
      var ctrl = window.AbortController ? new AbortController() : null;
      var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000);
      var bolehUlang = !!BACA[req.action] || req.action === 'batch';

      return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // WAJIB text/plain bebas CORS preflight
        body: JSON.stringify(req),
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(function (r) {
          clearTimeout(batas);
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(function (txt) {
          try { return JSON.parse(txt); }
          catch (e) { throw new Error('Respons server bukan JSON valid. Pastikan deploy akses "Siapa saja (Anyone)".'); }
        })
        .then(function (res) {
          if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) {
            return jeda(650 * (coba + 1)).then(function () { return self._kirimGas(req, o, coba + 1); });
          }
          return res;
        }, function (err) {
          clearTimeout(batas);
          if (bolehUlang && coba < 2) {
            return jeda(550 * (coba + 1)).then(function () { return self._kirimGas(req, o, coba + 1); });
          }
          throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Batas waktu koneksi habis.' : 'Koneksi jaringan terputus.');
        });
    },
    hangatkan: function (lingkup) {
      if (!this.isLiveGas()) return;
      try {
        var k = 'warm_' + lingkup;
        var t = Number(sessionStorage.getItem(k) || 0);
        if (Date.now() - t < 240000) return;
        sessionStorage.setItem(k, String(Date.now()));
        fetch(window.CONFIG.GAS_API_URL.trim() + '?w=' + encodeURIComponent(lingkup), { mode: 'no-cors' }).catch(function () {});
      } catch (e) {}
    }
  };

  var kurasNotif = debounce(function () {
    if (API.token) API.panggil('notif.kuras', {}, { diam: true }).catch(function () {});
  }, 700);

  var Data = {
    c: {},
    inflight: {},
    epoch: 0,
    antre: null,
    SEGAR: 30000,
    kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
    ambil: function (a, p, o) {
      o = o || {};
      var k = this.kunci(a, p);
      var e = this.c[k];
      var ttl = o.ttl == null ? this.SEGAR : o.ttl;
      if (e && !o.paksa && !e.tulis) {
        if (e.basi || (Date.now() - e.t > ttl)) {
          this._jaringan(a, p, k, true);
        }
        return Promise.resolve(e.d);
      }
      return this._jaringan(a, p, k, false);
    },
    _jaringan: function (a, p, k, latar) {
      var self = this, ep = this.epoch;
      if (this.inflight[k]) return this.inflight[k];
      var pr = this._antre(a, p, latar).then(function (d) {
        delete self.inflight[k];
        if (ep !== self.epoch && latar) return d;
        var lama = self.c[k];
        var h = hashData(d);
        self.c[k] = { d: d, t: Date.now(), h: h };
        self.simpanSesi();
        if (latar && lama && lama.h !== h && window.App && window.App.onSilentRefresh) {
          window.App.onSilentRefresh(a, d);
        }
        return d;
      }, function (er) {
        delete self.inflight[k];
        if (latar) return null;
        throw er;
      });
      this.inflight[k] = pr;
      return pr;
    },
    _antre: function (a, p, diam) {
      var self = this;
      return new Promise(function (ok, gagal) {
        if (!self.antre) {
          self.antre = [];
          setTimeout(function () { self._kirimAntre(); }, 0);
        }
        self.antre.push({ a: a, p: p || {}, ok: ok, gagal: gagal, diam: !!diam });
      });
    },
    _kirimAntre: function () {
      var q = this.antre;
      this.antre = null;
      while (q && q.length > 0) {
        var paket = q.splice(0, 10);
        if (paket.length === 1) {
          var tunggal = paket[0];
          API.panggil(tunggal.a, tunggal.p, { diam: tunggal.diam }).then(tunggal.ok, tunggal.gagal);
          continue;
        }
        (function (pkt) {
          API.panggil('batch', {
            calls: pkt.map(function (j) { return { action: j.a, payload: j.p }; })
          }, { diam: pkt.every(function (j) { return j.diam; }) })
            .then(function (hasil) {
              pkt.forEach(function (j, idx) {
                var r = (hasil && hasil[idx]) || {};
                if (r.ok) j.ok(r.data);
                else j.gagal(new ApiError((r.error || {}).code, (r.error || {}).message));
              });
            }, function (er) {
              pkt.forEach(function (j) { j.gagal(er); });
            });
        })(paket);
      }
    },
    setelahTulis: function (minta, hasil) {
      this.epoch++;
      var c = this.c, self = this;
      Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
      (hasil || []).forEach(function (r, i) {
        var q = minta && minta[i];
        if (r && r.ok && q) {
          self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) };
        }
      });
      this.simpanSesi();
    },
    hapusSemua: function () {
      this.c = {};
      this.inflight = {};
      this.epoch++;
    },
    prefetch: function (daftar, segera) {
      var self = this;
      var fn = function () {
        (daftar || []).forEach(function (x) {
          var k = self.kunci(x[0], x[1]);
          if (!self.c[k] && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true);
        });
      };
      if (segera) fn();
      else if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 2000 });
      else setTimeout(fn, 600);
    },
    simpanSesi: debounce(function () {
      try {
        var o = {};
        Object.keys(Data.c).slice(0, 25).forEach(function (k) { o[k] = Data.c[k]; });
        sessionStorage.setItem('swr_' + Sesi.uid, JSON.stringify(o));
      } catch (e) {}
    }, 800),
    pulihkanSesi: function () {
      try {
        var o = JSON.parse(sessionStorage.getItem('swr_' + Sesi.uid) || '{}');
        Object.keys(o).forEach(function (k) {
          o[k].basi = true;
          Data.c[k] = o[k];
        });
      } catch (e) {}
    }
  };

  window.Turbo = {
    API: API,
    Data: Data,
    Sesi: Sesi,
    Q: function (a, p, o) { return Data.ambil(a, p, o); },
    T: function (a, p, o) { return API.panggil(a, p, o); }
  };
})(window);
