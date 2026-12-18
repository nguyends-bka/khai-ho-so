

// Ô có data-tinh="a+b" / "a-b": tự tính khi các ô nguồn đã có số.
const f = document.getElementById('f');
function tinhLai() {
  for (let k = 0; k < 3; k++) {  // lặp vài lượt vì ô tính có thể phụ thuộc ô tính khác
    f.querySelectorAll('[data-tinh]').forEach(o => {
      const [a, op, b] = o.dataset.tinh.split(/([+-])/);
      if (!f.elements[a] || !f.elements[b]) return;
      const va = f.elements[a].value, vb = f.elements[b].value;
      if (va === '' || vb === '') return;
      o.value = op === '+' ? +va + +vb : +va - +vb;
    });
  }
}
f.addEventListener('input', e => { if (!e.target.dataset.tinh) tinhLai(); });
tinhLai();  // tính lại ngay khi mở trang (sửa số cũ nhập sai)

// Danh sách nhiều dòng: thêm / xóa dòng
f.addEventListener('click', e => {
  if (e.target.classList.contains('ds-them')) {
    const ds = e.target.closest('.ds'), mau = ds.querySelector('.ds-dong');
    const moi = mau.cloneNode(true);
    moi.querySelectorAll('input, textarea').forEach(o => o.value = '');
    moi.querySelectorAll('details.mau-cau').forEach(k => k.open = false);
    moi.querySelectorAll('.mc-tich input[type=checkbox]').forEach(c => c.checked = false);
    ds.insertBefore(moi, e.target);
    moi.querySelectorAll('.ds-co').forEach(c => { c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); });
    moi.querySelector('input, textarea').focus();
  } else if (e.target.classList.contains('ds-xoa')) {
    const ds = e.target.closest('.ds'), dong = e.target.closest('.ds-dong');
    if (ds.querySelectorAll('.ds-dong').length > 1) dong.remove();
    else { dong.querySelectorAll('input, textarea').forEach(o => o.value = ''); dong.querySelectorAll('.mc-tich input[type=checkbox]').forEach(c => c.checked = false);
      dong.querySelectorAll('.ds-co').forEach(c => { c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); }); }
  }
});

// Lưu tại chỗ: nút có data-luu lưu mà không tải lại trang (giữ nguyên vị trí đang sửa). Ctrl+S cũng lưu.
const nutLuu = document.querySelector('[data-luu]');
const trangThai = document.getElementById('trang-thai-luu');
function thongBao(chu, loi) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = chu; t.className = loi ? 'hien loi' : 'hien';
  clearTimeout(t._h); t._h = setTimeout(() => t.className = '', loi ? 5000 : 2000);
}
function datTrangThai(chu, canh) {
  if (trangThai) { trangThai.textContent = chu; trangThai.classList.toggle('canh', !!canh); }
}
let coThayDoi = false;
f.addEventListener('input', () => { if (!coThayDoi) { coThayDoi = true; datTrangThai('● Có thay đổi chưa lưu', true); } });
f.addEventListener('click', e => { if (e.target.closest('.ds-them, .ds-xoa')) { coThayDoi = true; datTrangThai('● Có thay đổi chưa lưu', true); } });
async function luuNhanh(e) {
  if (e) e.preventDefault();
  if (!f.reportValidity()) return;
  nutLuu.disabled = true;
  try {
    // trang khai trên mạng: mã hóa rồi mới gửi (khai.js đặt sẵn window.guiHoSo)
    const r = window.guiHoSo ? await window.guiHoSo() : await fetch(nutLuu.getAttribute('formaction') || f.action,
                          { method: 'POST', body: new FormData(f), headers: { 'X-Luu-Nhanh': '1' } });
    const j = await r.json();
    if (!r.ok || !j.ok) throw new Error('máy chủ báo lỗi ' + r.status);
    if (j.tai_lai) { location.href = j.url; return; }
    const id = f.querySelector('input[name="ma"], input[name="bh"]');
    if (id && !id.value) { id.value = j.ma; history.replaceState(null, '', j.url); }
    coThayDoi = false;
    const gio = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
    datTrangThai('✓ Đã lưu lúc ' + gio);
    thongBao('Đã lưu');
  } catch (err) {
    thongBao('Lưu không được: ' + err.message + '. Kiểm tra web còn chạy không.', true);
  } finally {
    nutLuu.disabled = false;
  }
}
// Ô chỉ hiển thị (vd tên chi đoàn = "Chi Đoàn " + lớp): cập nhật ngay khi gõ
function capNhatHienThi() {
  f.querySelectorAll('output.hien-thi[data-mau]').forEach(o => {
    let thieu = false;
    const chu = o.dataset.mau.replace(/\{(\w+)\}/g, (_, ten) => {
      let v = f.elements[ten] ? f.elements[ten].value.trim() : '';
      const n = v.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (n) v = `${n[3]}/${n[2]}/${n[1]}`;   // ngày -> dd/mm/yyyy
      if (!v) thieu = true;
      return v;
    });
    // bỏ chữ lặp khi đã gõ sẵn tiền tố, vd "Chi bộ Chi bộ X" -> "Chi bộ X"
    o.textContent = thieu ? '(chưa nhập đủ)' : chu.replace(/(\S+ \S+) (?=\1)/giu, '');
  });
  f.querySelectorAll('output.hien-thi[data-tu]').forEach(o => {
    const nguon = f.elements[o.dataset.tu], v = nguon ? nguon.value.trim() : '';
    o.textContent = !v ? '(chưa nhập Lớp / đơn vị)'
      : v.toLowerCase().startsWith('chi đoàn') ? v : o.dataset.tienTo + v;
  });
}
f.addEventListener('input', capNhatHienThi);
capNhatHienThi();

// Ô chỉ hiện khi trường khác có giá trị nhất định: data-hien-khi="truong=gia tri"
// Ô ẩn khi trường khác có giá trị nhất định: data-an-khi="truong=gia tri" (vd ĐRL ẩn khi "Không xét")
function capNhatHienKhi() {
  f.querySelectorAll('[data-an-khi]').forEach(o => {
    const i = o.dataset.anKhi.indexOf('='), ten = o.dataset.anKhi.slice(0, i), gt = o.dataset.anKhi.slice(i + 1);
    o.hidden = !!f.elements[ten] && f.elements[ten].value === gt;
  });
  f.querySelectorAll('[data-hien-khi]').forEach(o => {
    const [ten, gt] = o.dataset.hienKhi.split('=');
    const chon = f.querySelector(`input[name="${ten}"]:checked`) || f.elements[ten];
    o.hidden = !chon || chon.value !== gt;
  });
}
f.addEventListener('change', capNhatHienKhi);
capNhatHienKhi();

// Xếp loại chung: tự gợi ý theo điểm (CPA / trung bình ĐRL các kỳ) nếu chưa chọn tay; chọn tay thì giữ nguyên
f.querySelectorAll('select.goi-y').forEach(xl => {
  const nguon = xl.dataset.tuTruong.split(',').map(t => f.elements[t]).filter(Boolean);
  const nguong = xl.dataset.nguong.split(',').map(Number);
  const goiY = () => {
    if (xl.dataset.tu !== '1') return;
    const so = nguon.map(o => parseFloat(o.value.replace(',', '.'))).filter(v => !isNaN(v));
    if (!so.length) { xl.value = ''; return; }
    const tb = so.reduce((a, b) => a + b, 0) / so.length, i = nguong.findIndex(m => tb >= m);
    xl.selectedIndex = i < 0 ? 0 : i + 1;
  };
  nguon.forEach(o => o.addEventListener('input', goiY));
  xl.addEventListener('change', () => { xl.dataset.tu = xl.value ? '0' : '1'; goiY(); });
  goiY();
});

// Số văn bản + ký hiệu: bấm "sửa" để đổi ký hiệu (BNX/CĐ...), bấm "xong" / Enter / rời ô để chốt
function chotKyHieu(o) {
  const nhap = o.querySelector('.kh-nhap');
  if (nhap.hidden) return;
  nhap.value = nhap.value.trim().replace(/^-+/, '') || nhap.dataset.macDinh;
  o.querySelector('.kh-chu').textContent = nhap.value;
  nhap.hidden = true; o.querySelector('.kh-chu').hidden = false;
  o.querySelector('.kh-sua').textContent = 'sửa';
}
f.querySelectorAll('.o-so-vb').forEach(o => {
  const nhap = o.querySelector('.kh-nhap');
  o.querySelector('.kh-sua').addEventListener('click', e => {
    e.preventDefault();
    if (!nhap.hidden) return chotKyHieu(o);
    nhap.hidden = false; o.querySelector('.kh-chu').hidden = true;
    e.target.textContent = 'xong'; nhap.focus(); nhap.select();
  });
  nhap.addEventListener('keydown', e => { if (e.key === 'Enter') chotKyHieu(o); });
  nhap.addEventListener('blur', e => { if (!o.contains(e.relatedTarget)) chotKyHieu(o); });
});

// Nhắc ô chưa nhập: viền đỏ ô trống, đếm số ô trống ở tab / khung, nút "Đến ô chưa nhập".
// Không bắt buộc: vẫn lưu và xuất được bình thường.
function oTrong(o) {
  if (o.hidden || o.closest('[data-hien-khi][hidden], [data-an-khi][hidden]')) return false;   // ô đang ẩn (vd giải trình "Khác")
  const diem = o.querySelector('.cap-diem');                              // ô học kỳ : điểm -> thiếu khi chưa có điểm
  if (diem) return !diem.value.trim();
  const radio = o.querySelectorAll('input[type=radio]');
  if (radio.length) return ![...radio].some(r => r.checked);
  const cac = o.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([readonly]):not([hidden]), textarea, select');
  if (!cac.length) return false;                                          // ô chỉ hiển thị / tự tính
  return [...cac].every(x => !x.value.trim());
}
function datDem(cho, n) {
  let b = cho.querySelector(':scope > .dem-trong');
  if (!n) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('span'); b.className = 'dem-trong'; cho.appendChild(b); }
  b.textContent = n;
  b.title = n + ' ô chưa nhập';
}
function capNhatTrong() {
  let tong = 0;
  f.querySelectorAll('.grid > .o').forEach(o => {
    const t = oTrong(o);
    o.classList.toggle('trong', t);
    if (t) tong++;
  });
  f.querySelectorAll('fieldset').forEach(fs =>
    datDem(fs.querySelector('legend'), fs.querySelectorAll('.o.trong').length));
  document.querySelectorAll('.tabs .tab').forEach(b => {
    const k = f.querySelector(`.tab-noi-dung[data-tab="${b.dataset.tab}"]`);
    datDem(b, k ? k.querySelectorAll('.o.trong').length : 0);
  });
  document.querySelectorAll('.nhac-trong').forEach(n => {
    n.hidden = !tong;
    n.innerHTML = tong ? `⚠ Còn <b>${tong}</b> ô chưa nhập <button type="button" class="den-o-trong">Đến ô chưa nhập ›</button>` : '';
  });
}
let oTrongDaDen = -1;
document.addEventListener('click', e => {
  if (!e.target.classList.contains('den-o-trong')) return;
  const ds = [...f.querySelectorAll('.o.trong')];
  if (!ds.length) return;
  oTrongDaDen = (oTrongDaDen + 1) % ds.length;                            // bấm tiếp -> ô trống kế tiếp
  const o = ds[oTrongDaDen], k = o.closest('.tab-noi-dung');
  if (k && k.hidden) document.querySelector(`.tabs .tab[data-tab="${k.dataset.tab}"]`).click();
  setTimeout(() => {
    o.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const x = o.querySelector('input:not([type=hidden]):not([hidden]), textarea, select');
    if (x) x.focus({ preventScroll: true });
  }, 0);
});
f.addEventListener('input', capNhatTrong);
f.addEventListener('change', capNhatTrong);
f.addEventListener('click', e => { if (e.target.closest('.ds-them, .ds-xoa')) capNhatTrong(); });
capNhatTrong();

// Enter trong ô nhập (không phải ô nhiều dòng) không gửi form
f.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();
});
if (nutLuu) {
  nutLuu.addEventListener('click', luuNhanh);
  // mẫu câu nhận xét: bấm = thay nội dung, Shift+bấm = thêm vào cuối; lưu / xóa mẫu riêng
  // "............" trong mẫu câu = họ tên đảng viên của hồ sơ đang mở
  const oHoTen = f.querySelector('[name="ho_ten"]');
  const layTen = () => (oHoTen?.value || '').trim();
  const dienTen = c => c.split('............').join(layTen() || '............');
  oHoTen?.addEventListener('input', () =>
    document.querySelectorAll('.mc-chon[data-mau]').forEach(b => { if (!b.closest('[data-nhieu]')) b.textContent = dienTen(b.dataset.mau); }));
  function veMauCau(khung, ds) {
    const nhieu = khung.hasAttribute('data-nhieu');
    if (!nhieu) khung.querySelector('summary').textContent = `Chọn mẫu câu (${ds.length})`;
    const ul = khung.querySelector('ul'); ul.innerHTML = '';
    ds.forEach(m => {
      const li = document.createElement('li');
      let b;
      if (nhieu) {
        b = document.createElement('label'); b.className = 'mc-chon'; b.dataset.mau = m.noi_dung;
        b.innerHTML = '<input type="checkbox"><span class="mc-noi"></span>'; dungTich(b);
      } else {
        b = document.createElement('button'); b.type = 'button'; b.className = 'mc-chon'; b.dataset.mau = m.noi_dung; b.textContent = dienTen(m.noi_dung);
      }
      li.appendChild(b);
      if (m.rieng) { const x = document.createElement('button'); x.type = 'button'; x.className = 'mc-xoa'; x.title = 'Xóa mẫu tự lưu'; x.textContent = '✕'; li.appendChild(x); }
      ul.appendChild(li);
    });
  }
  async function guiMauCau(khung, noi_dung, xoa) {
    const r = await fetch('', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nhom: khung.dataset.nhom, noi_dung, xoa }) });
    const j = await r.json();
    if (!j.ok) { thongBao('Không lưu được mẫu câu', true); return; }
    document.querySelectorAll(`.mau-cau[data-nhom="${khung.dataset.nhom}"]`).forEach(k => { veMauCau(k, j.ds); if (k.hasAttribute('data-nhieu')) tachTich(k); });
    thongBao(xoa ? 'Đã xóa mẫu câu' : 'Đã lưu mẫu câu');
  }
  // Ô đếm dòng (vd khen thưởng): tích "Không" hoặc nhập số -> đúng bấy nhiêu dòng "+" để nhập
  function ghepDemDong(k) {
    const o = k.querySelector('textarea');
    o.value = k.querySelector('.dd-khong').checked ? 'Không'
      : [...k.querySelectorAll('.dd-o')].map(x => x.value.trim()).filter(Boolean).join('\n');
    o.dispatchEvent(new Event('input', { bubbles: true }));
  }
  f.addEventListener('input', e => {
    const k = e.target.closest('.dem-dong'); if (!k || e.target.tagName === 'TEXTAREA') return;
    if (e.target.classList.contains('dd-so')) {
      const n = Math.min(30, Math.max(0, parseInt(e.target.value) || 0)), ds = k.querySelector('.dd-ds');
      while (ds.children.length > n) ds.lastElementChild.remove();
      while (ds.children.length < n) {
        const d = document.createElement('div'); d.className = 'dd-dong';
        d.innerHTML = '<b>+</b><input type="text" class="dd-o">'; ds.appendChild(d);
      }
      if (n) k.querySelector('.dd-khong').checked = false;
    }
    ghepDemDong(k);
  });
  f.addEventListener('change', e => {
    if (!e.target.classList.contains('dd-khong')) return;
    const k = e.target.closest('.dem-dong');
    if (e.target.checked) { k.querySelector('.dd-so').value = ''; k.querySelector('.dd-ds').innerHTML = ''; }
    else k.querySelector('.dd-so').focus();
    ghepDemDong(k);
  });
  // Ô tích trong dòng (vd "Đã mất"): ghi giá trị vào ô ẩn, hiện / ẩn ô phụ thuộc (Mất năm),
  // đổi nhãn "... trước khi mất" (khớp với cách ghi trong văn bản)
  f.addEventListener('change', e => {
    if (!e.target.classList.contains('ds-co')) return;
    const dong = e.target.closest('.ds-dong'), co = e.target.checked;
    e.target.previousElementSibling.value = co ? '1' : '';
    dong.querySelectorAll(`[data-hien-khi-co="${e.target.dataset.co}"]`).forEach(o => {
      o.hidden = !co;
      if (co) o.querySelector('input')?.focus(); else o.querySelectorAll('input').forEach(x => x.value = '');
    });
    if (e.target.dataset.co === 'da_mat')
      dong.querySelectorAll('[data-nhan-mat]').forEach(s => s.textContent = co ? s.dataset.nhanMat : s.dataset.nhan);
  });
  // Chọn nhiều (vd thái độ chính trị): ô nhập gốc bị ẩn, người dùng chỉ tích câu + điền ô trống trong câu.
  // Nội dung ô gốc (được lưu / xuất Word) = các câu đã tích theo thứ tự + ô "Khác".
  const CHO_NHAP = '.....';
  const thoat = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mauRegex = c => new RegExp(c.split(CHO_NHAP).map(thoat).join('([^\\n]*?)'));
  const oCua = khung => khung.parentElement.querySelector('textarea');
  function dungTich(nhan) {                      // vẽ câu: đoạn chữ + ô nhập ở mỗi chỗ "....."
    const sp = nhan.querySelector('.mc-noi'); sp.textContent = '';
    dienTen(nhan.dataset.mau).split(CHO_NHAP).forEach((t, i) => {
      if (i) { const x = document.createElement('input'); x.type = 'text'; x.className = 'mc-o'; sp.appendChild(x); }
      if (t) sp.appendChild(document.createTextNode(t));
    });
  }
  function ghepTich(khung) {                     // tích + ô nhập -> ô gốc
    const o = oCua(khung);
    const cau = [...khung.querySelectorAll('.mc-chon')].filter(n => n.querySelector('input[type=checkbox]').checked).map(n => {
      const vao = [...n.querySelectorAll('.mc-o')];
      return dienTen(n.dataset.mau).split(CHO_NHAP).map((t, i) => i ? (vao[i - 1].value.trim() || CHO_NHAP) + t : t).join('');
    });
    const khac = khung.querySelector('.mc-khac').value.trim();
    if (khac) cau.push(khac);
    o.value = cau.join(' ');
    o.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function tachTich(khung) {                     // ô gốc -> tích + ô nhập (khi mở trang)
    let con = oCua(khung).value;
    khung.querySelectorAll('.mc-chon').forEach(n => {
      const m = con.match(mauRegex(dienTen(n.dataset.mau)));
      n.querySelector('input[type=checkbox]').checked = !!m;
      n.querySelectorAll('.mc-o').forEach((x, i) => x.value = m && m[i + 1].trim() !== CHO_NHAP ? m[i + 1].trim() : '');
      if (m) con = con.replace(m[0], ' ');
    });
    khung.querySelector('.mc-khac').value = con.replace(/\s+/g, ' ').trim();
  }
  document.querySelectorAll('.mau-cau[data-nhieu]').forEach(k => {
    oCua(k).style.display = 'none';
    k.querySelectorAll('.mc-chon').forEach(dungTich);
    tachTich(k);
  });
  f.addEventListener('change', e => {
    if (e.target.type !== 'checkbox' || !e.target.closest('.mc-tich .mc-chon')) return;
    const n = e.target.closest('.mc-chon');
    ghepTich(n.closest('.mau-cau'));
    if (e.target.checked) [...n.querySelectorAll('.mc-o')].find(x => !x.value)?.focus();   // tích xong -> con trỏ vào ô trống đầu
  });
  f.addEventListener('input', e => {
    if (!e.target.matches('.mc-tich .mc-o, .mc-tich .mc-khac')) return;
    const n = e.target.closest('.mc-chon');
    if (n && e.target.value.trim()) n.querySelector('input[type=checkbox]').checked = true;   // gõ vào ô của câu -> tự tích
    ghepTich(e.target.closest('.mau-cau'));
  });
  f.addEventListener('click', e => {
    const khung = e.target.closest('.mau-cau'); if (!khung) return;
    const o = khung.parentElement.querySelector('textarea');
    const hoTen = layTen();
    if (e.target.classList.contains('mc-chon') && !khung.hasAttribute('data-nhieu')) {
      const c = dienTen(e.target.dataset.mau || e.target.textContent.trim());
      o.value = e.shiftKey && o.value.trim() ? o.value.trimEnd() + ' ' + c : c;
      o.dispatchEvent(new Event('input', { bubbles: true }));
      khung.open = false;
    } else if (e.target.classList.contains('mc-xoa')) {
      const c = e.target.previousElementSibling.dataset.mau;
      e.preventDefault();
      if (confirm('Xóa mẫu câu này?\n\n' + c)) guiMauCau(khung, c, true);
    } else if (e.target.classList.contains('mc-luu')) {
      const nguon = khung.hasAttribute('data-nhieu') ? khung.querySelector('.mc-khac') : o;
      if (!nguon.value.trim()) { thongBao(khung.hasAttribute('data-nhieu') ? 'Ô "Khác" đang trống' : 'Ô đang trống', true); return; }
      // lưu thành mẫu dùng chung: họ tên của người đang xét -> "............"
      let nd = nguon.value.trim();
      if (hoTen) nd = nd.split(hoTen).join('............');
      guiMauCau(khung, nd, false);
    }
  });
  // nút hồ sơ trước / tiếp: có thay đổi chưa lưu thì tự lưu rồi mới chuyển (lưu lỗi thì ở lại)
  async function chuyenHoSo(href) {
    if (coThayDoi) { await luuNhanh(); if (coThayDoi) return; }
    location.href = href;
  }
  document.querySelectorAll('a[data-chuyen]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); chuyenHoSo(a.href);
  }));
  document.addEventListener('keydown', e => {
    if (!e.altKey || !['PageUp', 'PageDown'].includes(e.key)) return;
    const ds = [...document.querySelectorAll('a[data-chuyen]')];
    const a = ds.find(x => x.textContent.trim()[e.key === 'PageUp' ? 'startsWith' : 'endsWith'](e.key === 'PageUp' ? '←' : '→'));
    if (a) { e.preventDefault(); chuyenHoSo(a.href); }
  });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') luuNhanh(e);
  });
}

// Ô giờ 24h: gõ 1430 -> 14:30, 9 -> 09:00
f.querySelectorAll('input.gio').forEach(o => {
  o.addEventListener('input', () => {
    const so = o.value.replace(/\D/g, '').slice(0, 4);
    o.value = so.length > 2 ? so.slice(0, 2) + ':' + so.slice(2) : so;
  });
  o.addEventListener('blur', () => {
    const so = o.value.replace(/\D/g, '');
    if (!so) return;
    const [h, m] = so.length <= 2 ? [so, '0'] : [so.slice(0, so.length - 2), so.slice(-2)];
    if (+h < 24 && +m < 60) o.value = h.padStart(2, '0') + ':' + m.padStart(2, '0');
  });
});

