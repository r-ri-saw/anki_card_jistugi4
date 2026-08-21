// app.js — アプリ全体制御
import { saveQuestions, getAllQuestions, getMeta, setMeta } from './db.js';
import { checkAndLoad } from './loader.js';
import { Session, getSubjectStats, getUnitsForSubject } from './session.js';
import { showScreen, showToast, showConfirm, showLoading, setAnswerButtonsDisabled } from './ui.js';

const DATA_URL = 'data/cards.xlsx';

// 科目の表示名・絵文字マッピング
const SUBJECT_ICONS = {
  '音楽': '🎵',
  '美術': '🎨',
  '保健': '🏥',
  '体育': '🏃',
  '技術': '🔧',
  '家庭': '🏠',
};

let session = new Session();
let currentSubject = null;
let selectedUnits = [];

// ===== 単元選択の永続化（localStorage） =====
function unitStorageKey(subject) {
  return `jitsugi_units_${subject}`;
}
function saveUnitSelection(subject, units) {
  try {
    localStorage.setItem(unitStorageKey(subject), JSON.stringify(units));
  } catch (_) {}
}
function loadUnitSelection(subject) {
  try {
    const raw = localStorage.getItem(unitStorageKey(subject));
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

// ===== 起動時処理 =====
async function init() {
  // Service Worker 登録
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(console.warn);
  }

  showLoading(true);
  try {
    await loadData(false);
  } finally {
    showLoading(false);
  }

  await renderHome();
  showScreen('screen-home');
  bindEvents();
}

// ===== データロード =====
async function loadData(force = false) {
  const lastEtag = await getMeta('etag');
  const existingQs = await getAllQuestions();

  if (!navigator.onLine) {
    if (existingQs.length === 0) {
      showToast('問題データを取得してください。');
    }
    return;
  }

  try {
    const etagToCheck = force ? null : lastEtag;
    const result = await checkAndLoad(DATA_URL, etagToCheck);
    if (!result.changed) return; // 変更なし

    await saveQuestions(result.questions);
    await setMeta('etag', result.etag);
    if (force) showToast('問題データを更新しました。');
  } catch (err) {
    console.warn('データ取得エラー:', err);
    if (existingQs.length > 0) {
      showToast('最新データを取得できませんでした。保存済みデータを使用します。');
    } else {
      showToast('問題データを取得してください。');
    }
  }
}

// ===== ホーム画面 =====
async function renderHome() {
  const questions = await getAllQuestions();

  // 科目一覧を取得（ExcelのシートName順を維持するためDBから）
  const subjects = [...new Set(questions.map(q => q.subject))];

  const container = document.getElementById('subject-cards');
  container.innerHTML = '';

  if (subjects.length === 0) {
    container.innerHTML = '<p class="no-data">問題データがありません。<br>更新ボタンを押してデータを取得してください。</p>';
    return;
  }

  for (const subject of subjects) {
    const stats = await getSubjectStats(subject);
    const pct = stats.total > 0 ? Math.round((stats.mastered / stats.total) * 100) : 0;
    const icon = SUBJECT_ICONS[subject] || '📚';

    const card = document.createElement('div');
    card.className = 'subject-card';
    card.dataset.subject = subject;
    card.innerHTML = `
      <div class="subject-header">
        <span class="subject-icon">${icon}</span>
        <span class="subject-name">${subject}</span>
        <span class="subject-total">${stats.total}問</span>
      </div>
      <div class="subject-stats">
        <span class="stat-item review">📅 ${stats.reviewDue}</span>
        <span class="stat-item new">🆕 ${stats.newCards}</span>
        <span class="stat-item studied">✅ ${stats.studied}</span>
        <span class="stat-item master">⭐ ${stats.mastered}</span>
      </div>
      <div class="progress-bar-wrap">
        <div class="progress-bar" style="width:${pct}%"></div>
      </div>
      <div class="progress-label">マスター ${pct}%</div>
    `;
    card.addEventListener('click', () => openSubject(subject));
    container.appendChild(card);
  }
}

// ===== 科目選択画面 =====
async function openSubject(subject) {
  currentSubject = subject;
  selectedUnits = [];

  document.getElementById('subject-title').textContent =
    `${SUBJECT_ICONS[subject] || '📚'} ${subject}`;

  // 単元リストを描画
  const units = await getUnitsForSubject(subject);
  const unitList = document.getElementById('unit-list');
  unitList.innerHTML = '';

  // 前回の選択を復元（存在するユニットのみ有効）
  const savedUnits = loadUnitSelection(subject);
  const savedSet = savedUnits ? new Set(savedUnits) : null;

  for (const unit of units) {
    const label = document.createElement('label');
    label.className = 'unit-checkbox';
    // 保存済みがあればそれを復元、なければ全チェックなし（仕様通りデフォルト選択なし）
    const checked = savedSet ? savedSet.has(unit) : false;
    label.innerHTML = `
      <input type="checkbox" value="${escHtml(unit)}" class="unit-cb"${checked ? ' checked' : ''}>
      <span>${escHtml(unit)}</span>
    `;
    unitList.appendChild(label);
  }

  // チェック変更時に学習開始ボタン更新 & 選択を保存
  unitList.addEventListener('change', updateStartButtons);
  updateStartButtons();

  showScreen('screen-subject');
}

function getCheckedUnits() {
  return [...document.querySelectorAll('.unit-cb:checked')].map(cb => cb.value);
}

function updateStartButtons() {
  const units = getCheckedUnits();
  const disabled = units.length === 0;
  document.querySelectorAll('.start-mode-btn').forEach(b => b.disabled = disabled);
  if (currentSubject) saveUnitSelection(currentSubject, units);
}

// ===== 学習開始 =====
async function startSession(mode) {
  selectedUnits = getCheckedUnits();
  if (selectedUnits.length === 0) {
    showToast('単元を1つ以上選択してください。');
    return;
  }

  showLoading(true);
  try {
    await session.prepare(mode, currentSubject, selectedUnits);
  } finally {
    showLoading(false);
  }

  if (session.total === 0) {
    const modeLabel = { review: '今日の復習', weak: '苦手問題', random: 'ランダム' }[mode];
    showToast(`${modeLabel}に該当するカードがありません。`);
    return;
  }

  showScreen('screen-study');
  renderCard();
}

// ===== 学習画面 =====
function renderCard() {
  const card = session.currentCard;
  if (!card) return;

  // 進捗
  document.getElementById('study-progress').textContent =
    `${session.done + 1} / ${session.total}`;
  document.getElementById('progress-fill').style.width =
    `${((session.done) / session.total) * 100}%`;

  // 単元
  document.getElementById('card-subject').textContent =
    `${SUBJECT_ICONS[card.subject] || ''} ${card.subject} ▸ ${card.unit}`;

  // 問題
  document.getElementById('card-question').textContent = card.question;

  // 答えを隠す
  document.getElementById('card-answer').textContent = card.answer;
  const answerWrap = document.getElementById('answer-wrap');
  answerWrap.classList.remove('revealed');

  // ボタンリセット（連打防止解除）
  setAnswerButtonsDisabled(false);
  document.getElementById('btn-reveal').style.display = 'block';
  document.getElementById('answer-buttons').style.display = 'none';
}

function revealAnswer() {
  document.getElementById('answer-wrap').classList.add('revealed');
  document.getElementById('btn-reveal').style.display = 'none';
  document.getElementById('answer-buttons').style.display = 'flex';
}

async function answer(grade) {
  // 連打防止
  setAnswerButtonsDisabled(true);

  await session.answer(grade);

  if (session.finished) {
    showResult();
    return;
  }

  renderCard();
}

function showResult() {
  const total = session.total;
  document.getElementById('result-total').textContent = total;
  document.getElementById('result-subject').textContent =
    `${SUBJECT_ICONS[currentSubject] || ''} ${currentSubject}`;
  showScreen('screen-result');
}

// ===== イベントバインド =====
function bindEvents() {
  // ホーム：データ更新ボタン
  document.getElementById('btn-update-data').addEventListener('click', async () => {
    showLoading(true);
    try {
      await loadData(true);
      await renderHome();
    } finally {
      showLoading(false);
    }
  });

  // 科目画面：戻る
  document.getElementById('btn-back-home').addEventListener('click', () => {
    showScreen('screen-home');
  });

  // 全選択・解除
  document.getElementById('btn-select-all').addEventListener('click', () => {
    document.querySelectorAll('.unit-cb').forEach(cb => cb.checked = true);
    updateStartButtons();
  });
  document.getElementById('btn-deselect').addEventListener('click', () => {
    document.querySelectorAll('.unit-cb').forEach(cb => cb.checked = false);
    updateStartButtons();
  });

  // 学習モードボタン
  document.getElementById('btn-mode-review').addEventListener('click', () => startSession('review'));
  document.getElementById('btn-mode-weak').addEventListener('click', () => startSession('weak'));
  document.getElementById('btn-mode-random').addEventListener('click', () => startSession('random'));

  // 学習画面：戻る
  document.getElementById('btn-back-subject').addEventListener('click', async () => {
    if (session.done > 0 && !session.finished) {
      const ok = await showConfirm('学習を中断しますか？（学習済み分は保存されます）');
      if (!ok) return;
    }
    showScreen('screen-subject');
  });

  // 答えを見る
  document.getElementById('btn-reveal').addEventListener('click', revealAnswer);

  // 判定ボタン
  document.getElementById('btn-wrong').addEventListener('click', () => answer(0));
  document.getElementById('btn-unsure').addEventListener('click', () => answer(3));
  document.getElementById('btn-correct').addEventListener('click', () => answer(5));

  // 結果画面
  document.getElementById('btn-result-back-subject').addEventListener('click', async () => {
    await openSubject(currentSubject);
  });
  document.getElementById('btn-result-back-home').addEventListener('click', async () => {
    await renderHome();
    showScreen('screen-home');
  });
}

function escHtml(str) {
  return String(str).replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])
  );
}

// ===== 起動 =====
document.addEventListener('DOMContentLoaded', init);
