// session.js — 学習セッション管理
import { getAllQuestions, getQuestionsBySubject, getSR, saveSR, getAllSR } from './db.js';
import { defaultSR, isDue, updateSM2, today } from './sm2.js';

/**
 * 学習モード
 * - 'review'  : 今日の復習（SM-2 期限が来たカード）
 * - 'weak'    : 苦手問題（easeFactor 低い順）
 * - 'random'  : ランダム（最大20問）
 */

export class Session {
  constructor() {
    this.cards = [];      // Question[]
    this.srMap = {};      // id → srObj
    this.current = 0;
    this.mode = null;
    this.subject = null;
    this.units = [];      // 選択中の単元フィルタ
  }

  get currentCard() {
    return this.cards[this.current] || null;
  }
  get total() { return this.cards.length; }
  get done()  { return this.current; }
  get finished() { return this.current >= this.cards.length; }

  /**
   * セッションを準備する
   * @param {string} mode
   * @param {string} subject
   * @param {string[]} units  選択中の単元名リスト（空なら全単元）
   */
  async prepare(mode, subject, units) {
    this.mode = mode;
    this.subject = subject;
    this.units = units;

    let questions = await getQuestionsBySubject(subject);

    // 単元フィルタ
    if (units && units.length > 0) {
      questions = questions.filter(q => units.includes(q.unit));
    }

    // SR データを一括取得
    const allSR = await getAllSR();
    this.srMap = {};
    for (const sr of allSR) {
      this.srMap[sr.id] = sr;
    }
    // 存在しないカードはデフォルト
    for (const q of questions) {
      if (!this.srMap[q.id]) {
        this.srMap[q.id] = defaultSR(q.id);
      }
    }

    if (mode === 'review') {
      this.cards = questions.filter(q => isDue(this.srMap[q.id]));
      // 復習日の古い順
      this.cards.sort((a, b) =>
        this.srMap[a.id].nextDate.localeCompare(this.srMap[b.id].nextDate)
      );
    } else if (mode === 'weak') {
      // easeFactor 低い順（学習済みのみ）
      const studied = questions.filter(q => this.srMap[q.id].lastStudied !== null);
      studied.sort((a, b) => this.srMap[a.id].easeFactor - this.srMap[b.id].easeFactor);
      // 未学習も末尾に追加
      const unstudied = questions.filter(q => this.srMap[q.id].lastStudied === null);
      this.cards = [...studied, ...unstudied];
    } else if (mode === 'random') {
      const shuffled = [...questions].sort(() => Math.random() - 0.5);
      this.cards = shuffled.slice(0, 20);
    }

    this.current = 0;
  }

  /**
   * 現在のカードに回答を記録して次へ進む
   * @param {number} grade  0=わからない / 3=もう少し / 5=覚えた
   */
  async answer(grade) {
    const card = this.currentCard;
    if (!card) return;

    const sr = this.srMap[card.id];
    const updated = updateSM2(sr, grade);
    this.srMap[card.id] = updated;
    await saveSR(updated);

    this.current++;
  }
}

// --- ホーム画面用統計 ---
export async function getSubjectStats(subject) {
  const questions = await getQuestionsBySubject(subject);
  const allSR = await getAllSR();
  const srMap = {};
  for (const sr of allSR) srMap[sr.id] = sr;

  let reviewDue = 0;   // 今日の復習
  let newCards = 0;    // 未学習
  let studied = 0;     // 学習済み
  let mastered = 0;    // マスター（interval >= 21）

  for (const q of questions) {
    const sr = srMap[q.id] || defaultSR(q.id);
    if (!sr.lastStudied) {
      newCards++;
    } else {
      studied++;
      if (sr.interval >= 21) mastered++;
      if (isDue(sr)) reviewDue++;
    }
  }

  return {
    total: questions.length,
    reviewDue,
    newCards,
    studied,
    mastered,
  };
}

// 単元一覧を順序付きで返す（Excelの行順を維持）
export async function getUnitsForSubject(subject) {
  const questions = await getQuestionsBySubject(subject);
  const seen = new Set();
  const units = [];
  for (const q of questions) {
    if (!seen.has(q.unit)) {
      seen.add(q.unit);
      units.push(q.unit);
    }
  }
  return units;
}
