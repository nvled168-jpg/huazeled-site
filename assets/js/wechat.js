// 微信联系弹窗：点击悬浮「微信」按钮 → 显示微信号并一键复制
(function () {
  var open = document.getElementById('wcOpen');
  var modal = document.getElementById('wcModal');
  var close = document.getElementById('wcClose');
  var copy = document.getElementById('wcCopy');
  var idEl = document.getElementById('wcId');
  var toast = document.getElementById('toast');
  if (!modal) return;
  var wid = idEl ? idEl.textContent.trim() : '';
  var timer;

  function toastMsg(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(function () { toast.classList.remove('show'); }, 2200);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyId() {
    if (!wid) return;
    var fail = function () {
      toastMsg(fallbackCopy(wid) ? '已复制微信号 ' + wid : '请长按上方号码手动复制');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(wid).then(function () { toastMsg('已复制微信号 ' + wid); }).catch(fail);
    } else {
      fail();
    }
  }

  function show() {
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    if (close) close.focus();
  }
  function hide() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  if (open) open.addEventListener('click', function (e) { e.preventDefault(); show(); });
  if (close) close.addEventListener('click', hide);
  modal.addEventListener('click', function (e) { if (e.target === modal) hide(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('open')) hide(); });
  if (copy) copy.addEventListener('click', copyId);
  if (idEl) idEl.addEventListener('click', copyId);
})();


// 百度统计事件：微信弹窗、复制微信号、点击电话
(function () {
  function track(cat, act, label) {
    if (window._hmt) { try { _hmt.push(['_trackEvent', cat, act, label || '']); } catch (e) {} }
  }
  var openBtn = document.getElementById('wcOpen');
  if (openBtn) openBtn.addEventListener('click', function () { track('联系', '打开微信弹窗', '悬浮按钮'); });
  var copyBtn = document.getElementById('wcCopy');
  if (copyBtn) copyBtn.addEventListener('click', function () { track('联系', '复制微信号', '弹窗'); });
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="tel:"]') : null;
    if (a) track('联系', '点击电话', a.getAttribute('href'));
  }, true);
})();
