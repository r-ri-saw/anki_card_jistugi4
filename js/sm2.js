// sm2.js — SM-2スペースド・リペティション アルゴリズム
// 評価: 0=わからない, 3=もう少し, 5=覚えた

export function defaultSR(id) {
  return {
    id,
    easeFactor: 2.5,
    interval: 0,
    repetitions: 0,
    nextDate: today(),
    lastStudied: null,
  };
}

export function today() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

export function isDue(sr) {
  return sr.nextDate <= today();
}

/**
 * @param {object} sr  現在のSRデータ
 * @param {number} grade  0=わからない / 3=もう少し / 5=覚えた
 * @returns {object}  更新後のSRデータ
 */
export function updateSM2(sr, grade) {
  let { easeFactor, interval, repetitions } = sr;

  if (grade < 3) {
    // わからない → 即日再出題
    repetitions = 0;
    interval = 0;
  } else {
    // もう少し or 覚えた
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easeFactor);
    }
    repetitions += 1;
    // EF更新
    easeFactor = Math.max(1.3, easeFactor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
  }

  const nextDate = addDays(today(), interval);

  return {
    ...sr,
    easeFactor: Math.round(easeFactor * 1000) / 1000,
    interval,
    repetitions,
    nextDate,
    lastStudied: today(),
  };
}

function addDays(dateStr, days) {
  if (days === 0) return dateStr;
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
