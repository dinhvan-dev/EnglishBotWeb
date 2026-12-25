import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { dayKey, readDaily, readVocabulary, readHistory, latestResults, shuffle, clearHistoryCache } from "./study";
const names = { daily: "Bài học hôm nay", random: "10 từ ngẫu nhiên", review: "Ôn từ chưa thuộc" };
const captions = {
  daily: "Danh sách từ Telegram đã gửi cho bạn hôm nay.",
  random: "Học một bộ từ mới từ toàn bộ kho từ vựng IT.",
  review: "Các từ có lần trả lời gần nhất chưa đúng.",
};
export default function Lesson({ mode, userId, onHome, onComplete }) {
  const [words, setWords] = useState([]);
  const [vocab, setVocab] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState("study");
  const [cursor, setCursor] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [listView, setListView] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [attemptId, setAttemptId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const today = dayKey();
 useEffect(() => {
  let alive = true;
  async function load() {
    await Promise.resolve();
    if (!alive) return;
    setLoading(true);
    setError("");
    try {
        const pool = await readVocabulary();
        let selected;
        if (mode === "daily") selected = await readDaily(today);
        else if (mode === "random")
          selected = shuffle(pool)
            .slice(0, 10)
            .map((v) => ({ vocabulary_id: v.id, vocabularies: v }));
        else {
          const results = latestResults(await readHistory(userId));
          const byId = new Map(pool.map((v) => [v.id, v]));
          selected = [...results.values()]
            .filter((r) => !r.is_correct)
            .slice(0, 10)
            .map((r) => byId.get(r.vocabulary_id))
            .filter(Boolean)
            .map((v) => ({ vocabulary_id: v.id, vocabularies: v, is_review: true }));
        }
        if (!alive) return;
        setVocab(pool);
        setWords(selected);
        setCursor(0);
        setRevealed(false);
        setPhase("study");
      } catch (err) {
        if (alive) setError(err.message || "Không thể tải bài học.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [mode, userId, today, revision]);
  function changeCard(n) {
    setCursor(n);
    setRevealed(false);
  }
  function startQuiz() {
    setQuestions(
      shuffle(words).map((item) => {
        const correct = item.vocabularies.meaning;
        const all = [...new Set(vocab.map((w) => w.meaning))].filter((m) => m && m !== correct);
        const distractors = shuffle(all).slice(0, 3);
        return { ...item, options: shuffle([correct, ...distractors]) };
      }),
    );
    setAnswers([]);
    setIndex(0);
    setAttemptId(crypto.randomUUID());
    setPhase("quiz");
    setError("");
  }
  function choose(option) {
    if (answers[index]) return;
    const q = questions[index];
    const record = {
      vocabulary_id: q.vocabulary_id,
      selected: option,
      is_correct: option === q.vocabularies.meaning,
    };
    setAnswers((previous) => (previous[index] ? previous : [...previous, record]));
  }
  async function finish() {
    if (saving || answers.length !== questions.length) return;
    setSaving(true);
    setError("");
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user || user.id !== userId) throw new Error("Bạn cần đăng nhập lại.");
      const rows = answers.map((a) => ({
        user_id: user.id,
        vocabulary_id: a.vocabulary_id,
        is_correct: a.is_correct,
        answered_at: new Date().toISOString(),
        ...(mode === "daily" ? { lesson_date: today } : { attempt_id: attemptId }),
      }));
      const table = mode === "daily" ? "quiz_results" : "practice_results";
      const conflict =
        mode === "daily" ? "user_id,lesson_date,vocabulary_id" : "user_id,attempt_id,vocabulary_id";
      const { error } = await supabase.from(table).upsert(rows, { onConflict: conflict });
      if (error) throw error;
      clearHistoryCache(userId);
      setPhase("result");
      onComplete?.();
    } catch (err) {
      setError(err.message || "Chưa lưu được kết quả. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }
  if (loading)
    return (
      <section className="empty-state" aria-live="polite">
        <div className="spinner" />
        <h2>Đang chuẩn bị bài học…</h2>
        <p>Đọc dữ liệu từ Supabase.</p>
      </section>
    );
  if (error && !words.length)
    return (
      <section className="empty-state">
        <h2>Chưa tải được bài học</h2>
        <p className="error-box">{error}</p>
        <button className="primary" onClick={() => setRevision((r) => r + 1)}>
          Thử lại
        </button>
        <button className="secondary" onClick={onHome}>
          Về tổng quan
        </button>
      </section>
    );
  if (!words.length)
    return (
      <section className="empty-state">
        <div className="card-icon">✓</div>
        <h2>{mode === "review" ? "Không có từ cần ôn" : "Chưa có bài học hôm nay"}</h2>
        <p>
          {mode === "review"
            ? "Bạn chưa có lỗi sai trong các bài đã lưu."
            : "Bot sẽ tạo bài học khi gửi từ qua Telegram."}
        </p>
        <button className="primary" onClick={onHome}>
          Về tổng quan
        </button>
      </section>
    );
  if (phase === "study") {
    const v = words[cursor].vocabularies;
    return (
      <div className="study-layout">
        <div className="study-header">
          <div>
            <p className="small-label">CHẾ ĐỘ HỌC</p>
            <h2>{names[mode]}</h2>
            <p>{captions[mode]}</p>
          </div>
          <button className="secondary" onClick={() => setListView(!listView)}>
            {listView ? "▣ Flashcard" : "☰ Danh sách"}
          </button>
        </div>
        <div className="study-progress">
          <span>
            {words.length} từ ·{" "}
            {mode === "daily"
              ? words.filter((w) => !w.is_review).length + " từ mới"
              : mode === "review"
                ? "Ôn lại"
                : "Ngẫu nhiên"}
          </span>
          <span>
            {cursor + 1}/{words.length}
          </span>
          <div className="progress">
            <div style={{ width: ((cursor + 1) / words.length) * 100 + "%" }} />
          </div>
        </div>
        {error && <p className="error-box">{error}</p>}
        {listView ? (
          <div className="word-grid">
            {words.map((w, i) => (
              <button
                className="word-tile"
                key={w.vocabulary_id}
                onClick={() => {
                  setListView(false);
                  changeCard(i);
                }}
              >
                <span className="word-number">{String(i + 1).padStart(2, "0")}</span>
                <strong>{w.vocabularies.word}</strong>
                <p>{w.vocabularies.meaning}</p>
                <small>{w.vocabularies.pronunciation}</small>
                <span>Học thẻ →</span>
              </button>
            ))}
          </div>
        ) : (
          <div className={"flashcard " + (revealed ? "revealed" : "")}>
            <div className="flashcard-top">
              <span className="pill neutral">TỪ {String(cursor + 1).padStart(2, "0")}</span>
              <span>{words[cursor].is_review ? "Ôn tập" : "Từ vựng IT"}</span>
            </div>
            <p className="small-label">ENGLISH</p>
            <h1>{v.word}</h1>
            {revealed ? (
              <div className="flashcard-answer">
                <div>
                  <p className="small-label">NGHĨA TIẾNG VIỆT</p>
                  <h3>{v.meaning}</h3>
                </div>
                <p>{v.pronunciation}</p>
                <div className="example">
                  <span>VÍ DỤ</span>
                  <p>{v.example}</p>
                </div>
              </div>
            ) : (
              <div className="flip-hint">
                <p>Bạn có nhớ nghĩa của từ này không?</p>
                <button className="primary" onClick={() => setRevealed(true)}>
                  Lật thẻ · Xem nghĩa ↺
                </button>
              </div>
            )}
            {revealed && (
              <button className="text-link" onClick={() => setRevealed(false)}>
                Ẩn đáp án
              </button>
            )}
          </div>
        )}
        <div className="study-actions">
          <div className="button-group">
            <button
              className="secondary"
              disabled={cursor === 0}
              onClick={() => changeCard(cursor - 1)}
            >
              ← Trước
            </button>
            <button
              className="secondary"
              disabled={cursor === words.length - 1}
              onClick={() => changeCard(cursor + 1)}
            >
              Tiếp theo →
            </button>
          </div>
          {mode === "random" && (
            <button className="secondary" onClick={() => setRevision((r) => r + 1)}>
              ↻ Bộ từ khác
            </button>
          )}
          <button className="primary" onClick={startQuiz}>
            Bắt đầu kiểm tra →
          </button>
        </div>
      </div>
    );
  }
  if (phase === "quiz") {
    const q = questions[index],
      answer = answers[index];
    return (
      <section className="quiz-panel">
        <header className="quiz-header">
          <div>
            <p className="small-label">KIỂM TRA TỪ VỰNG</p>
            <h2>
              Câu {index + 1} / {questions.length}
            </h2>
          </div>
          <span className="pill neutral">
            {answers.filter((a) => a.is_correct).length} câu đúng
          </span>
        </header>
        <div className="progress">
          <div style={{ width: (answers.length / questions.length) * 100 + "%" }} />
        </div>
        <div className="question">
          <span>CHỌN NGHĨA TIẾNG VIỆT</span>
          <h1>{q.vocabularies.word}</h1>
        </div>
        <div className="choices">
          {q.options.map((option, i) => {
            const cls = answer
              ? option === q.vocabularies.meaning
                ? " correct"
                : answer.selected === option
                  ? " incorrect"
                  : " muted"
              : "";
            return (
              <button
                key={option}
                className={"choice" + cls}
                disabled={!!answer || saving}
                onClick={() => choose(option)}
              >
                <span className="choice-key">{String.fromCharCode(65 + i)}</span>
                <span>{option}</span>
                {answer && option === q.vocabularies.meaning ? (
                  <b>✓</b>
                ) : answer?.selected === option ? (
                  <b>✕</b>
                ) : null}
              </button>
            );
          })}
        </div>
        {answer && (
          <div className={"feedback " + (answer.is_correct ? "success" : "wrong")} role="status">
            <strong>{answer.is_correct ? "✓ Chính xác!" : "Chưa đúng — cùng ghi nhớ nhé."}</strong>
            <p>
              <b>{q.vocabularies.word}</b> = {q.vocabularies.meaning}
            </p>
            <p>{q.vocabularies.example}</p>
          </div>
        )}
        {error && (
          <p className="error-box" role="alert">
            {error}
          </p>
        )}
        <div className="study-actions">
          <button
            className="secondary"
            disabled={saving}
            onClick={() => {
              setPhase("study");
              setError("");
            }}
          >
            ← Về thẻ học
          </button>
          <button
            className="primary"
            disabled={!answer || saving}
            onClick={() => (index === questions.length - 1 ? finish() : setIndex((i) => i + 1))}
          >
            {saving
              ? "Đang lưu…"
              : index === questions.length - 1
                ? "Nộp bài ✓"
                : "Câu tiếp theo →"}
          </button>
        </div>
      </section>
    );
  }
  const correct = answers.filter((a) => a.is_correct).length;
  const mistakes = answers.filter((a) => !a.is_correct);
  return (
    <section className="result-panel">
      <div className="result-hero">
        <span className="pill light">ĐÃ HOÀN THÀNH</span>
        <h1>
          {correct}
          <span>/{questions.length}</span>
        </h1>
        <h2>{correct === questions.length ? "Tuyệt vời!" : "Tiến bộ mỗi ngày!"}</h2>
        <p>Kết quả đã lưu vào Supabase.</p>
      </div>
      <div className="result-rows">
        <h3>Từ cần ôn lại ({mistakes.length})</h3>
        {!mistakes.length && <p>Bạn đã trả lời đúng toàn bộ câu hỏi.</p>}
        {mistakes.map((a) => {
          const v = questions.find((q) => q.vocabulary_id === a.vocabulary_id).vocabularies;
          return (
            <article key={a.vocabulary_id}>
              <strong>{v.word}</strong>
              <span>{v.meaning}</span>
              <small>{v.example}</small>
            </article>
          );
        })}
      </div>
      <div className="study-actions">
        <button className="secondary" onClick={startQuiz}>
          Làm lại
        </button>
        {mode !== "daily" && (
          <button className="secondary" onClick={() => setRevision((r) => r + 1)}>
            Luyện bộ khác
          </button>
        )}
        <button className="primary" onClick={onHome}>
          Về tổng quan →
        </button>
      </div>
    </section>
  );
}
