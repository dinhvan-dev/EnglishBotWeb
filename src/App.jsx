import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import Lesson from "./Lesson";
import { dayKey, readDaily, readHistory, readVocabulary, studyStats, latestResults, clearVocabularyCache } from "./study";
import "./App.css";

const modes = [
  { id: "overview", label: "Tổng quan", icon: "⌂" },
  { id: "daily", label: "Bài học hôm nay", icon: "▤" },
  { id: "random", label: "Luyện ngẫu nhiên", icon: "✧" },
  { id: "review", label: "Ôn từ sai", icon: "↻" },
  { id: "grammar", label: "Ngữ pháp", icon: "Aa", soon: true },
  { id: "context", label: "Ngữ cảnh", icon: "“ ”", soon: true },
];
const cards = [
  {
    id: "daily",
    tag: "BÀI TELEGRAM",
    title: "Học bài hôm nay",
    description: "Ôn đúng các từ được gửi lúc 7 giờ sáng.",
    icon: "▤",
  },
  {
    id: "random",
    tag: "KHÁM PHÁ",
    title: "10 từ ngẫu nhiên",
    description: "Mỗi lần học là một bộ từ khác từ kho IT.",
    icon: "✧",
  },
  {
    id: "review",
    tag: "CỦNG CỐ",
    title: "Ôn từ chưa thuộc",
    description: "Tập trung vào những từ vừa trả lời sai.",
    icon: "↻",
  },
];
const plan = [
  {
    id: "grammar",
    title: "Ngữ pháp nền tảng",
    description: "Số ít / số nhiều, s/es, ing/ed và các thì.",
  },
  {
    id: "context",
    title: "Tiếng Anh trong ngữ cảnh",
    description: "Điền từ và luyện câu ví dụ chuyên ngành IT.",
  },
];
export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [loginError, setLoginError] = useState("");
  const [logging, setLogging] = useState(false);
  const [page, setPage] = useState("overview");
  const [revision, setRevision] = useState(0);
  const [stats, setStats] = useState(null);
  const [dashboardError, setDashboardError] = useState("");
  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (alive) {
          setSession(data?.session ?? null);
          setChecking(false);
          if (error) setLoginError(error.message);
        }
      })
      .catch(() => {
        if (alive) {
          setChecking(false);
          setLoginError("Không thể kết nối. Thử lại nhé.");
        }
      });
    const {
  data: { subscription },
} = supabase.auth.onAuthStateChange((_event, newSession) => {
  setSession(newSession);
  setChecking(false);
  if (!newSession) {
    clearVocabularyCache();
    setStats(null);
    setPage("overview");
  }
});
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);
  const userId = session?.user?.id;
useEffect(() => {
  if (!userId) return;
  let alive = true;
  Promise.all([readHistory(userId), readDaily(), readVocabulary()])
    .then(([history, daily, vocab]) => {
      if (!alive) return;
      setDashboardError("");
      const latest = latestResults(history);
        const byId = new Map(vocab.map((v) => [v.id, v]));
        setStats({
          ...studyStats(history),
          total: vocab.length,
          daily: daily.length,
          mistakes: [...latest.values()]
            .filter((x) => !x.is_correct)
            .slice(0, 5)
            .map((x) => byId.get(x.vocabulary_id))
            .filter(Boolean),
        });
      })
      .catch((err) => {
        if (alive) setDashboardError(err.message || "Không tải được tiến độ.");
      });
    return () => {
      alive = false;
    };
  }, [userId, revision]);
  async function login(e) {
    e.preventDefault();
    setLogging(true);
    setLoginError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      setPassword("");
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLogging(false);
    }
  }
  if (checking) return <div className="loading-page">Đang mở EnglishBot…</div>;
  if (!session)
    return (
      <div className="login-shell">
        <div className="login-side">
          <div className="brand">
            <span className="brand-icon">E</span>
            <span>
              EnglishBot<small>IT ENGLISH STUDIO</small>
            </span>
          </div>
          <div>
            <p className="small-label">MỖI NGÀY TỐT HƠN 1%</p>
            <h1>
              Build your
              <br />
              English skills.
            </h1>
            <p>
              Học từ vựng lập trình, luyện câu thật và tiến bộ từng ngày với một không gian học tập
              riêng.
            </p>
          </div>
          <div className="login-illustration">
            <span>01</span>
            <strong>1000</strong>
            <p>từ vựng chuyên ngành IT</p>
            <div className="tiny-rule" />
          </div>
        </div>
        <form className="login-form" onSubmit={login}>
          <div className="login-inner">
            <p className="small-label">BẮT ĐẦU HỌC</p>
            <h2>Chào mừng trở lại</h2>
            <p>Đăng nhập để tiếp tục lộ trình riêng của bạn.</p>
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="Email của bạn"
              />
            </label>
            <label>
              Mật khẩu
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="Mật khẩu"
              />
            </label>
            {loginError && (
              <p className="error-box" role="alert">
                {loginError}
              </p>
            )}
            <button className="primary full" disabled={logging}>
              {logging ? "Đang đăng nhập…" : "Đăng nhập →"}
            </button>
            <p className="form-note">Tài khoản cá nhân · Dữ liệu học được bảo vệ</p>
          </div>
        </form>
      </div>
    );
  const current = modes.find((x) => x.id === page);
  const open = (p) => setPage(p);
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">
            E<span>.</span>
          </span>
          <span>
            EnglishBot<small>STUDY SMARTER</small>
          </span>
        </div>
        <div className="side-label">KHÔNG GIAN HỌC</div>
        <nav aria-label="Điều hướng chính">
          {modes.map((n) => (
            <button
              key={n.id}
              className={"nav-button " + (page === n.id ? "active" : "")}
              onClick={() => open(n.id)}
            >
              <span className="nav-icon">{n.icon}</span>
              <span>{n.label}</span>
              {n.soon && <em>Sắp có</em>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="side-tip">
            <strong>10 từ mỗi ngày.</strong>
            <p>Một bước nhỏ, một tiến bộ lớn.</p>
            <span>▧ Telegram · 07:00</span>
          </div>
          <button className="nav-button signout" onClick={() => supabase.auth.signOut()}>
            ↪ <span>Đăng xuất</span>
          </button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div>
            <span className="breadcrumb">EnglishBot / {current.label}</span>
            <h2>{current.label}</h2>
          </div>
          <span className="date-chip">◷ {dayKey()}</span>
        </header>
        {page === "overview" ? (
          <>
            <div className="hero">
              <div>
                <span className="pill light">LỘ TRÌNH TIẾNG ANH IT</span>
                <h1>
                  Chào Văn!
                  <br />
                  Hôm nay học gì?
                </h1>
                <p>Mỗi buổi học là một bước tiến trên hành trình làm chủ tiếng Anh chuyên ngành.</p>
                <button className="white-button" onClick={() => open("daily")}>
                  Bắt đầu bài hôm nay <span>→</span>
                </button>
              </div>
              <div className="hero-art" aria-hidden="true">
                <span>EN</span>
                <div className="orb orb-1" />
                <div className="orb orb-2" />
                <div className="hero-mini">LEARN · PRACTICE · GROW</div>
              </div>
            </div>
            {dashboardError && (
              <p className="error-box">Không tải được tiến độ: {dashboardError}</p>
            )}
            <section className="stats-grid">
              <article className="stat">
                <span>Đã trả lời đúng gần nhất</span>
                <strong>
                  {stats ? stats.learned : "—"} <small>/ {stats ? stats.total : "—"}</small>
                </strong>
                <div className="progress">
                  <div
                    style={{
                      width: stats?.total ? (100 * stats.learned) / stats.total + "%" : "0%",
                    }}
                  />
                </div>
              </article>
              <article className="stat">
                <span>Tỷ lệ đúng</span>
                <strong>{stats?.accuracy == null ? "—" : stats.accuracy + "%"}</strong>
                <small>Từ các lượt làm bài đã lưu</small>
              </article>
              <article className="stat">
                <span>Chuỗi ngày học</span>
                <strong>
                  {stats ? stats.streak : "—"} <small>ngày</small>
                </strong>
                <small>Giữ thói quen mỗi ngày</small>
              </article>
              <article className="stat">
                <span>Từ cần ôn lại</span>
                <strong>{stats ? stats.wrong : "—"}</strong>
                <button className="text-link" onClick={() => open("review")}>
                  Ôn ngay →
                </button>
              </article>
            </section>
            <div className="section-title">
              <div>
                <p className="small-label">CHỌN CHẾ ĐỘ</p>
                <h2>Không gian học của bạn</h2>
              </div>
              <span>{stats?.daily ?? "—"} từ trong bài hôm nay</span>
            </div>
            <div className="learning-grid">
              {cards.map((c) => (
                <button className="learning-card" key={c.id} onClick={() => open(c.id)}>
                  <div className="card-icon">{c.icon}</div>
                  <span className="small-label">{c.tag}</span>
                  <h3>{c.title}</h3>
                  <p>{c.description}</p>
                  <span className="card-arrow">Học ngay →</span>
                </button>
              ))}
            </div>
            <div className="section-title">
              <div>
                <p className="small-label">PHÁT TRIỂN</p>
                <h2>Hành trình tiếp theo</h2>
              </div>
              <span className="pill neutral">Đang chuẩn bị</span>
            </div>
            <div className="roadmap">
              {plan.map((p) => (
                <button key={p.id} onClick={() => open(p.id)}>
                  <strong>{p.title}</strong>
                  <p>{p.description}</p>
                  <span>↗</span>
                </button>
              ))}
            </div>
            {stats?.mistakes?.length > 0 && (
              <div className="mistake-box">
                <h3>Từ cần ôn gần đây</h3>
                {stats.mistakes.map((w) => (
                  <div key={w.id}>
                    <strong>{w.word}</strong>
                    <span>{w.meaning}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : current.soon ? (
          <section className="empty-state">
            <div className="card-icon">{current.icon}</div>
            <span className="pill neutral">Đang chuẩn bị</span>
            <h2>{current.label}</h2>
            <p>{plan.find((x) => x.id === page)?.description}</p>
            <p>Chức năng này dự kiến được xây sau khi hoàn thành phần từ vựng.</p>
            <button className="primary" onClick={() => open("overview")}>
              Về tổng quan
            </button>
          </section>
        ) : (
          <Lesson
            key={page + "-" + userId}
            userId={userId}
            mode={page}
            onHome={() => open("overview")}
            onComplete={() => setRevision((r) => r + 1)}
          />
        )}
        <footer>
          ENGLISHBOT <span>·</span> Học mỗi ngày, tiến bộ mỗi ngày.
        </footer>
      </main>
    </div>
  );
}
