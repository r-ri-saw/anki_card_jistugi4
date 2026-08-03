// ui.js — UIヘルパー（画面遷移・トースト・確認モーダル）

// --- 画面一覧 ---
const SCREENS = ['screen-home', 'screen-subject', 'screen-study', 'screen-result'];

export function showScreen(id) {
  for (const s of SCREENS) {
    const el = document.getElementById(s);
    if (el) el.classList.toggle('active', s === id);
  }
  window.scrollTo(0, 0);
}

// --- トースト通知 ---
let toastTimer = null;
export function showToast(msg, duration = 3000) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
}

// --- 確認モーダル ---
export function showConfirm(msg) {
  return new Promise(resolve => {
    const overlay = document.getElementById('modal-overlay');
    const msgEl = document.getElementById('modal-msg');
    const btnOk = document.getElementById('modal-ok');
    const btnCancel = document.getElementById('modal-cancel');
    if (!overlay) { resolve(false); return; }

    msgEl.textContent = msg;
    overlay.classList.add('show');

    function cleanup(result) {
      overlay.classList.remove('show');
      btnOk.removeEventListener('click', onOk);
      btnCancel.removeEventListener('click', onCancel);
      resolve(result);
    }
    function onOk() { cleanup(true); }
    function onCancel() { cleanup(false); }
    btnOk.addEventListener('click', onOk);
    btnCancel.addEventListener('click', onCancel);
  });
}

// --- ローディング表示 ---
export function showLoading(show) {
  const el = document.getElementById('loading-overlay');
  if (el) el.classList.toggle('show', show);
}

// --- ボタン disabled 制御 ---
export function setAnswerButtonsDisabled(disabled) {
  const btns = document.querySelectorAll('.answer-btn');
  btns.forEach(b => b.disabled = disabled);
}
