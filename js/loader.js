// loader.js — データ取得（DataSource抽象レイヤー、Excel/JSON切替可能）
// SheetJS (xlsx) を CDN から利用

/**
 * DataSource インターフェース
 * load(url) → Promise<{ etag, questions: Question[] }>
 *
 * Question: { id, subject, unit, question, answer }
 */

// ---- Excel DataSource ----
class ExcelDataSource {
  async load(url) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const etag = res.headers.get('ETag') || res.headers.get('Last-Modified') || '';
    const buf = await res.arrayBuffer();

    // SheetJS がグローバルにある前提
    const wb = XLSX.read(buf, { type: 'array' });
    const questions = [];

    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      // 1行目はヘッダー（No,単元,問題,答え,重要度,メモ）
      // 列インデックス: 0=No, 1=単元, 2=問題, 3=答え
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const id = String(row[0] || '').trim();
        const unit = String(row[1] || '').trim();
        const question = String(row[2] || '').trim();
        const answer = String(row[3] || '').trim();
        if (!id || !question || !answer) continue;
        questions.push({
          id: `${sheetName}_${id}`,
          subject: sheetName,
          unit,
          question,
          answer,
        });
      }
    }
    return { etag, questions };
  }
}

// ---- JSON DataSource（差し替え用テンプレート） ----
// class JsonDataSource {
//   async load(url) {
//     const res = await fetch(url, { cache: 'no-store' });
//     const etag = res.headers.get('ETag') || '';
//     const data = await res.json();
//     return { etag, questions: data.questions };
//   }
// }

// ---- ETag チェック付きロード ----
/**
 * @param {string} url
 * @param {string|null} lastEtag  IndexedDBに保存済みのETag
 * @returns {{ changed: boolean, etag?: string, questions?: Question[] }}
 */
export async function checkAndLoad(url, lastEtag) {
  const ds = new ExcelDataSource(); // ← JSON に差し替える場合はここだけ変更

  // HEAD リクエストで ETag を確認（CORS許可の場合のみ有効）
  // GitHub Pages では同一オリジンなので HEAD も使える
  try {
    const headRes = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (headRes.ok) {
      const serverEtag = headRes.headers.get('ETag') || headRes.headers.get('Last-Modified') || '';
      if (serverEtag && serverEtag === lastEtag) {
        return { changed: false };
      }
    }
  } catch (_) {
    // HEAD が使えない環境では素通り
  }

  const { etag, questions } = await ds.load(url);
  return { changed: true, etag, questions };
}
