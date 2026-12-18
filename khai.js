// Trang khai hồ sơ: đăng nhập bằng MSSV, mã hóa ngay trên trình duyệt rồi mới gửi.
// CAU_HINH (địa chỉ kho, khóa công khai) nằm ở cau_hinh.js. Không có thông tin cá nhân hay mật khẩu nào trong mã nguồn.
(() => {
  'use strict';
  const SO_VONG = 600000, MUOI = 'chibo-khai-v1:', NGHI_PHUT = 30;   // khớp dong_bo_khai.py
  const $ = id => document.getElementById(id);
  if (window.top !== window.self) { document.body.textContent = 'Không mở trang này trong khung của trang khác.'; return; }

  const ma = s => new TextEncoder().encode(s);
  const b64 = b => { let s = ''; new Uint8Array(b).forEach(x => s += String.fromCharCode(x)); return btoa(s); };
  const tuB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const S = crypto.subtle;
  let phien = null;   // {mssv, token, refresh, het, loai, khoa, tho}
  let daCo = false;   // đã có bản khai trên kho

  // Giữ phiên trong sessionStorage để F5 không phải đăng nhập lại: chỉ thẻ này đọc được, đóng thẻ là trình duyệt xóa.
  // Không giữ mật khẩu. Quá NGHI_PHUT không dùng thì bỏ.
  const CHO = 'khai-phien';
  function nhoPhien() {
    if (!phien) return;
    const { khoa, ...giu } = phien;
    try { sessionStorage.setItem(CHO, JSON.stringify({ ...giu, luc: Date.now() })); } catch {}
  }
  function quenPhien() { phien = null; try { sessionStorage.removeItem(CHO); } catch {} }
  const taoKhoa = tho => S.importKey('raw', tho, 'AES-GCM', false, ['encrypt', 'decrypt']);

  async function tuMatKhau(mssv, mk) {
    const goc = await S.importKey('raw', ma(mk.replace(/[\s-]/g, '').toLowerCase()), 'PBKDF2', false, ['deriveBits']);
    const k = new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: ma(MUOI + mssv), iterations: SO_VONG }, goc, 512));
    return {
      dangNhap: [...k.slice(0, 32)].map(x => x.toString(16).padStart(2, '0')).join(''),
      khoa: await taoKhoa(k.slice(32)), tho: b64(k.slice(32)),
    };
  }
  async function dongGoi(duLieu) {
    const ck = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12)), ivNd = crypto.getRandomValues(new Uint8Array(12));
    const aad = ma(phien.mssv);
    const khoaNd = await S.importKey('raw', ck, 'AES-GCM', false, ['encrypt']);
    const khoaQl = await S.importKey('spki', tuB64(CAU_HINH.khoaMaHoa), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
    return {
      v: 1, iv: b64(iv), iv_nd: b64(ivNd),
      du_lieu: b64(await S.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, khoaNd, ma(JSON.stringify(duLieu)))),
      khoa_ql: b64(await S.encrypt({ name: 'RSA-OAEP' }, khoaQl, ck)),
      khoa_nd: b64(await S.encrypt({ name: 'AES-GCM', iv: ivNd, additionalData: aad }, phien.khoa, ck)),
    };
  }
  async function moGoi(goi) {
    const aad = ma(phien.mssv);
    const ck = await S.decrypt({ name: 'AES-GCM', iv: tuB64(goi.iv_nd), additionalData: aad }, phien.khoa, tuB64(goi.khoa_nd));
    const k = await S.importKey('raw', ck, 'AES-GCM', false, ['decrypt']);
    return JSON.parse(new TextDecoder().decode(await S.decrypt({ name: 'AES-GCM', iv: tuB64(goi.iv), additionalData: aad }, k, tuB64(goi.du_lieu))));
  }

  // ----- kho trung gian -----
  async function xin(loai, than) {
    const r = await fetch(`${CAU_HINH.url}/auth/v1/token?grant_type=${loai}`, {
      method: 'POST', headers: { apikey: CAU_HINH.khoaTruyCap, 'Content-Type': 'application/json' }, body: JSON.stringify(than) });
    if (r.status === 429) throw new Error('Thử quá nhiều lần, đợi vài phút rồi đăng nhập lại.');
    if (r.status === 400 || r.status === 401) throw new Error(loai === 'password' ? 'Sai MSSV hoặc mật khẩu.' : 'Phiên đăng nhập đã hết, hãy đăng nhập lại.');
    if (!r.ok) throw new Error('Máy chủ báo lỗi ' + r.status);
    const j = await r.json();
    return { token: j.access_token, refresh: j.refresh_token, het: Date.now() + j.expires_in * 1000, loai: j.user?.app_metadata?.loai };
  }
  async function kho(cach, duong, than) {
    if (phien.het - Date.now() < 60000) Object.assign(phien, await xin('refresh_token', { refresh_token: phien.refresh })), nhoPhien();
    const r = await fetch(CAU_HINH.url + '/rest/v1/ho_so_nop' + duong, {
      method: cach, body: than && JSON.stringify(than),
      headers: { apikey: CAU_HINH.khoaTruyCap, Authorization: 'Bearer ' + phien.token, 'Content-Type': 'application/json', Prefer: 'return=representation' } });
    if (!r.ok) throw new Error('máy chủ báo lỗi ' + r.status);
    return r.json();
  }

  // ----- form <-> dữ liệu -----
  const TEN_LOAI = { ket_nap: 'Khai hồ sơ kết nạp Đảng', chuyen_chinh_thuc: 'Khai hồ sơ chuyển Đảng chính thức' };
  let form = null;   // form theo loại hồ sơ của tài khoản, dựng sau khi đăng nhập
  function dungForm(loai) {
    if (!TEN_LOAI[loai]) loai = 'ket_nap';
    $('cho-form').replaceChildren($('form-' + loai).content.cloneNode(true));
    form = $('f');
    $('ten-trang').textContent = document.title = TEN_LOAI[loai];
  }
  function docForm() {
    const kq = {}, ds = {};
    for (const [ten, v] of new FormData(form)) {
      const i = ten.indexOf('__');
      if (i < 0) { kq[ten] = v.trim(); continue; }
      const t = ten.slice(0, i), c = ten.slice(i + 2);
      ((ds[t] ||= {})[c] ||= []).push(v.trim());
    }
    for (const t in ds) {
      const cot = Object.keys(ds[t]), n = Math.max(...cot.map(c => ds[t][c].length));
      kq[t] = Array.from({ length: n }, (_, i) => Object.fromEntries(cot.map(c => [c, ds[t][c][i] || ''])))
        .filter(d => Object.values(d).some(Boolean));
    }
    kq.ma_sv = phien.mssv;
    return kq;
  }
  function dienForm(d) {
    form.querySelectorAll('.ds').forEach(khung => {
      const dong = d[khung.dataset.ten], t = khung.dataset.ten;
      if (!Array.isArray(dong) || !dong.length) return;
      const cac = [...khung.querySelectorAll('.ds-dong')], mau = cac[0].cloneNode(true), nut = khung.querySelector('.ds-them');
      cac.forEach(x => x.remove());
      dong.forEach(g => {
        const m = mau.cloneNode(true);
        m.querySelectorAll('[name]').forEach(o => o.value = g[o.name.slice(t.length + 2)] || '');
        m.querySelectorAll('.ds-co').forEach(c => {
          const co = g[c.dataset.co] === '1';
          c.checked = co;
          m.querySelectorAll(`[data-hien-khi-co="${c.dataset.co}"]`).forEach(o => o.hidden = !co);
          if (c.dataset.co === 'da_mat') m.querySelectorAll('[data-nhan-mat]').forEach(s => s.textContent = co ? s.dataset.nhanMat : s.dataset.nhan);
        });
        khung.insertBefore(m, nut);
      });
    });
    for (const ten in d) {
      const o = form.elements[ten];
      if (Array.isArray(d[ten]) || !o || !('value' in o)) continue;
      o.value = d[ten];
      if (o instanceof RadioNodeList) continue;
      if (o.classList.contains('goi-y') && d[ten]) o.dataset.tu = '0';
      if (o.classList.contains('kh-nhap')) o.parentElement.querySelector('.kh-chu').textContent = o.value;
      const dem = o.closest('.dem-dong');
      if (dem) {   // khen thưởng: "Không" hoặc mỗi dòng một mục
        const muc = d[ten].split('\n').map(x => x.trim()).filter(x => x && x !== 'Không');
        dem.querySelector('.dd-khong').checked = d[ten].trim() === 'Không';
        dem.querySelector('.dd-so').value = muc.length || '';
        const ds = dem.querySelector('.dd-ds'); ds.textContent = '';
        muc.forEach(x => {
          const h = document.createElement('div'), b = document.createElement('b'), i = document.createElement('input');
          h.className = 'dd-dong'; b.textContent = '+'; i.type = 'text'; i.className = 'dd-o'; i.value = x; h.append(b, i); ds.append(h);
        });
      }
    }
  }

  // form.js (script chung với web quản lý) gọi hàm này khi bấm nút lưu
  window.guiHoSo = async () => {
    const goi = await dongGoi(docForm());
    let kq = daCo ? await kho('PATCH', '?mssv=eq.' + phien.mssv, { goi }) : [];
    if (!kq.length) kq = await kho('POST', '', { mssv: phien.mssv, goi });
    if (!kq.length) throw new Error('chưa ghi được hồ sơ');
    daCo = true;
    $('lan-gui').textContent = 'Đã gửi lần gần nhất: ' + new Date(kq[0].cap_nhat).toLocaleString('vi-VN');
    return { ok: true, json: async () => ({ ok: true }) };
  };

  async function moTrang() {   // đã có phiên: tải hồ sơ của mình, mở form
    const mssv = phien.mssv;
    const [cu] = await kho('GET', '?select=goi,cap_nhat&mssv=eq.' + mssv);
    dungForm(phien.loai);
    if (cu) {
      dienForm(await moGoi(cu.goi));
      daCo = true;
      $('lan-gui').textContent = cu.goi.dien_san ? 'Chi bộ đã điền sẵn một phần. Hãy kiểm tra, bổ sung rồi bấm Lưu và gửi.'
        : (cu.goi.duyet ? 'Chi bộ đã kiểm tra và cập nhật: ' : 'Đã gửi lần gần nhất: ') + new Date(cu.cap_nhat).toLocaleString('vi-VN');
    }
    form.elements.ma_sv.value = mssv;
    $('mk').value = '';
    $('khung-dang-nhap').hidden = true; $('khung-khai').hidden = false; $('dang-xuat').hidden = false;
    $('ten-tk').textContent = mssv;
    const s = document.createElement('script'); s.src = 'form.js?v=' + CAU_HINH.phienBan; document.body.append(s);   // chạy sau khi đã điền dữ liệu
    demNghi();
  }
  const loiHien = err => err instanceof TypeError ? 'Không kết nối được máy chủ, kiểm tra mạng.'
    : err.name === 'OperationError' ? 'Không mở được hồ sơ đã gửi. Hãy báo người quản lý cấp lại mật khẩu.' : err.message;

  $('dang-nhap').addEventListener('submit', async e => {
    e.preventDefault();
    const nut = e.target.querySelector('button'), loi = $('loi'), mssv = $('mssv').value.trim();
    loi.textContent = '';
    if (!/^[0-9]{6,12}$/.test(mssv)) { loi.textContent = 'MSSV chỉ gồm chữ số.'; return; }
    nut.disabled = true; nut.textContent = 'Đang đăng nhập…';
    try {
      const k = await tuMatKhau(mssv, $('mk').value);
      phien = { mssv, khoa: k.khoa, tho: k.tho, ...await xin('password', { email: `${mssv}@${CAU_HINH.tenMien}`, password: k.dangNhap }) };
      await moTrang();
    } catch (err) {
      quenPhien();
      loi.textContent = loiHien(err);
    } finally { nut.disabled = false; nut.textContent = 'Đăng nhập'; }
  });

  // ----- đăng xuất, tự đăng xuất khi không dùng -----
  const chuaLuu = () => typeof coThayDoi !== 'undefined' && coThayDoi;
  let boQua = false, hen;
  function thoat() {
    boQua = true;
    if (phien) fetch(CAU_HINH.url + '/auth/v1/logout?scope=local', { method: 'POST', keepalive: true,
      headers: { apikey: CAU_HINH.khoaTruyCap, Authorization: 'Bearer ' + phien.token } }).catch(() => {});
    quenPhien(); form?.reset(); location.reload();
  }
  $('dang-xuat').addEventListener('click', () => { if (!chuaLuu() || confirm('Có thay đổi chưa gửi. Vẫn đăng xuất?')) thoat(); });
  addEventListener('beforeunload', e => { if (!boQua && phien && chuaLuu()) e.preventDefault(); });
  function demNghi() {
    clearTimeout(hen); nhoPhien();
    if (phien) hen = setTimeout(async () => { try { if (chuaLuu()) await window.guiHoSo(); } catch {} thoat(); }, NGHI_PHUT * 60000);
  }
  ['input', 'click', 'keydown'].forEach(s => document.addEventListener(s, demNghi));

  // ----- F5: mở lại phiên đang dùng của thẻ này -----
  (async () => {
    let cu = null;
    try { cu = JSON.parse(sessionStorage.getItem(CHO)); } catch {}
    if (!cu) return;
    if (Date.now() - cu.luc > NGHI_PHUT * 60000) { quenPhien(); $('loi').textContent = 'Đã tự đăng xuất do lâu không dùng.'; return; }
    $('khung-dang-nhap').hidden = true;
    try {
      const { luc, ...giu } = cu;
      phien = { ...giu, khoa: await taoKhoa(tuB64(cu.tho)) };
      await moTrang();
    } catch (err) {
      if (!(err instanceof TypeError)) quenPhien(); else phien = null;   // mất mạng: giữ phiên, F5 lại khi có mạng
      $('khung-dang-nhap').hidden = false;
      $('loi').textContent = err instanceof TypeError ? loiHien(err) + ' Có mạng thì tải lại trang.' : 'Hãy đăng nhập lại.';
    }
  })();
})();
