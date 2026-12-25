import { supabase } from './supabase';

const CACHE_TTL = 15 * 60 * 1000;
const HISTORY_TTL = 2 * 60 * 1000;

let vocabularyCache = null;
let cacheExpiresAt = 0;
const dailyCache = new Map();
const historyCache = new Map();

export const learningDate = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date).filter(p => p.type !== 'literal')
    .reduce((v, p) => ({ ...v, [p.type]: p.value }), {});

export function dayKey(date = new Date()) {
  const p = learningDate(date);
  return p.year + '-' + p.month + '-' + p.day;
}

export function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function allRows(query) {
  const rows = [];
  for (let i = 0; ; i += 500) {
    const { data, error } = await query().range(i, i + 499);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 500) return rows;
  }
}

async function fetchVocabulary() {
  return allRows(() => supabase.from('vocabularies')
    .select('id,word,meaning,pronunciation,example').order('id'));
}

export function clearHistoryCache(userId) {
  if (userId) historyCache.delete(userId);
  else historyCache.clear();
}

export function clearVocabularyCache() {
  vocabularyCache = null;
  cacheExpiresAt = 0;
  dailyCache.clear();
  clearHistoryCache();
}

export async function readVocabulary() {
  if (vocabularyCache && Date.now() < cacheExpiresAt) {
    return vocabularyCache;
  }

  const request = fetchVocabulary();
  vocabularyCache = request;
  cacheExpiresAt = Date.now() + CACHE_TTL;

  try {
    return await request;
  } catch (error) {
    if (vocabularyCache === request) {
      vocabularyCache = null;
      cacheExpiresAt = 0;
    }
    throw error;
  }
}

export async function readDaily(date = dayKey()) {
  const cached = dailyCache.get(date);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.request;
  }

  const request = (async () => {
    const { data, error } = await supabase
      .from('lesson_words')
      .select('vocabulary_id,is_review,vocabularies(id,word,meaning,pronunciation,example)')
      .eq('lesson_date', date)
      .order('vocabulary_id');
    if (error) throw error;
    return (data || []).filter(item => item.vocabularies);
  })();

  dailyCache.set(date, {
    request,
    expiresAt: Date.now() + CACHE_TTL,
  });

  try {
    const result = await request;
    if (!result.length && dailyCache.get(date)?.request === request) {
      dailyCache.delete(date);
    }
    return result;
  } catch (error) {
    if (dailyCache.get(date)?.request === request) {
      dailyCache.delete(date);
    }
    throw error;
  }
}

async function fetchHistory(userId) {
  const [daily, practice] = await Promise.all([
    allRows(() => supabase.from('quiz_results')
      .select('vocabulary_id,is_correct,answered_at')
      .eq('user_id', userId).order('answered_at').order('vocabulary_id')),
    allRows(() => supabase.from('practice_results')
      .select('vocabulary_id,is_correct,answered_at')
      .eq('user_id', userId).order('answered_at').order('vocabulary_id'))
  ]);
  return [...daily, ...practice].sort(
    (a, b) => new Date(b.answered_at) - new Date(a.answered_at)
  );
}

export async function readHistory(userId) {
  if (!userId) return [];
  const cached = historyCache.get(userId);

  if (cached && Date.now() < cached.expiresAt) {
    return cached.request;
  }

  const request = fetchHistory(userId);
  historyCache.set(userId, {
    request,
    expiresAt: Date.now() + HISTORY_TTL,
  });

  try {
    return await request;
  } catch (error) {
    if (historyCache.get(userId)?.request === request) {
      clearHistoryCache(userId);
    }
    throw error;
  }
}

export function latestResults(history) {
  const result = new Map();
  for (const item of history) {
    if (!result.has(item.vocabulary_id)) {
      result.set(item.vocabulary_id, item);
    }
  }
  return result;
}

export function studyStats(history) {
  const latest = [...latestResults(history).values()];
  const dates = new Set(history.map(row => dayKey(new Date(row.answered_at))));
  let streak = 0;
  const start = new Date(dayKey() + 'T12:00:00Z');
  if (!dates.has(dayKey(start))) start.setUTCDate(start.getUTCDate() - 1);
  while (dates.has(dayKey(start))) {
    streak++;
    start.setUTCDate(start.getUTCDate() - 1);
  }
  return {
    learned: latest.filter(x => x.is_correct).length,
    attempted: latest.length,
    wrong: latest.filter(x => !x.is_correct).length,
    accuracy: history.length
      ? Math.round(history.filter(x => x.is_correct).length / history.length * 100)
      : null,
    streak,
  };
}