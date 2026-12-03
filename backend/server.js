const express = require("express");
const cors = require("cors");
const crypto = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");
const { promisify } = require("node:util");
const Database = require("better-sqlite3");

const ROOT = path.join(__dirname, "..");
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || __dirname;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) throw new Error("Missing ADMIN_PASSWORD environment variable");

// ── Database ──────────────────────────────────────────────────────────────────
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, "data.db"));
db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 5000");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id           TEXT PRIMARY KEY,
    username     TEXT UNIQUE NOT NULL COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    display_name TEXT DEFAULT '',
    role         TEXT DEFAULT 'user',
    active       INTEGER DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS catalogs (
    owner_id      TEXT PRIMARY KEY,
    questions_json TEXT DEFAULT '[]',
    tests_json    TEXT DEFAULT '[]'
  );
  CREATE TABLE IF NOT EXISTS rooms (
    id                   TEXT PRIMARY KEY,
    code                 TEXT UNIQUE NOT NULL,
    title                TEXT NOT NULL,
    owner_id             TEXT NOT NULL,
    status               TEXT DEFAULT 'waiting',
    started              INTEGER DEFAULT 0,
    question_json        TEXT,
    question_number      INTEGER DEFAULT 0,
    question_started_at  INTEGER,
    question_history_json TEXT DEFAULT '[]',
    ranking_settings_json TEXT DEFAULT '{"roundTop":10,"finalTop":3}',
    created_at           INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS participants (
    id                  TEXT PRIMARY KEY,
    room_id             TEXT NOT NULL,
    name                TEXT NOT NULL,
    score               INTEGER DEFAULT 0,
    correct             INTEGER DEFAULT 0,
    answers             INTEGER DEFAULT 0,
    last_question       INTEGER DEFAULT 0,
    last_answer         INTEGER,
    last_answer_at      INTEGER,
    last_correct        INTEGER DEFAULT 0,
    answers_history_json TEXT DEFAULT '[]',
    joined_at           INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS results (
    id                   TEXT PRIMARY KEY,
    room_code            TEXT NOT NULL,
    room_title           TEXT NOT NULL,
    owner_id             TEXT NOT NULL,
    completed_at         INTEGER NOT NULL,
    participants_json    TEXT NOT NULL,
    question_history_json TEXT NOT NULL
  );
`);

// ── Password helpers ──────────────────────────────────────────────────────────
const scryptAsync = promisify(crypto.scrypt);
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(pw, salt, 64)).toString("hex");
  return `${salt}:${derived}`;
}
async function verifyPassword(pw, stored) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = (await scryptAsync(pw, salt, 64)).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(derived, "hex"), Buffer.from(hash, "hex"));
}

// ── Express ───────────────────────────────────────────────────────────────────
const app = express();
const origins = (process.env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json({ limit: "1mb" }));

// ── Sessions ──────────────────────────────────────────────────────────────────
const sessions = new Map(); // token → {exp, userId, role, username, displayName}

function auth(req, res, next) {
  const raw = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const s = sessions.get(raw);
  if (!s || s.exp < Date.now()) return res.status(401).json({ error: "Phiên đăng nhập hết hạn" });
  req.session = s;
  next();
}
function adminOnly(req, res, next) {
  if (req.session.role !== "admin") return res.status(403).json({ error: "Chỉ quản trị viên có quyền này" });
  next();
}

// ── Health ────────────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => res.json({ ok: true, service: "hpdq-quiz-api" }));

// ── Auth ──────────────────────────────────────────────────────────────────────
app.post("/api/quiz/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const user = db.prepare("SELECT * FROM users WHERE username = ? AND active = 1").get(username);
    if (!user) return res.status(401).json({ error: "Tên đăng nhập hoặc mật khẩu không đúng" });
    const ok = await verifyPassword(String(password || ""), user.password_hash);
    if (!ok) return res.status(401).json({ error: "Tên đăng nhập hoặc mật khẩu không đúng" });
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { exp: Date.now() + 8 * 60 * 60 * 1000, userId: user.id, role: user.role, username: user.username, displayName: user.display_name });
    res.json({ token, expiresIn: 28800, role: user.role, user: { id: user.id, username: user.username, displayName: user.display_name } });
  } catch (e) { res.status(500).json({ error: "Lỗi đăng nhập" }); }
});

app.post("/api/quiz/admin/logout", auth, (req, res) => {
  for (const [k, v] of sessions) if (v === req.session) { sessions.delete(k); break; }
  res.json({ ok: true });
});

// ── Users ─────────────────────────────────────────────────────────────────────
app.get("/api/quiz/admin/users", auth, adminOnly, (_req, res) => {
  const users = db.prepare("SELECT id, username, display_name, role, active FROM users ORDER BY username").all();
  res.json({ users: users.map(u => ({ id: u.id, username: u.username, displayName: u.display_name, role: u.role, active: !!u.active })) });
});

app.post("/api/quiz/admin/users", auth, adminOnly, async (req, res) => {
  try {
    const { username, password, displayName } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: "Thiếu thông tin bắt buộc" });
    if (db.prepare("SELECT id FROM users WHERE username = ?").get(username)) return res.status(409).json({ error: "Tên đăng nhập đã tồn tại" });
    const id = crypto.randomUUID();
    db.prepare("INSERT INTO users (id,username,password_hash,display_name,role,active) VALUES (?,?,?,?,?,1)").run(id, username, await hashPassword(password), displayName || "", "user");
    res.json({ ok: true, user: { id, username, displayName: displayName || "", role: "user", active: true } });
  } catch (e) { res.status(500).json({ error: "Không thể tạo tài khoản" }); }
});

app.patch("/api/quiz/admin/users/:id", auth, adminOnly, async (req, res) => {
  try {
    if (!db.prepare("SELECT id FROM users WHERE id = ?").get(req.params.id)) return res.status(404).json({ error: "Không tìm thấy tài khoản" });
    const { active, password, displayName } = req.body || {};
    if (active !== undefined) db.prepare("UPDATE users SET active = ? WHERE id = ?").run(active ? 1 : 0, req.params.id);
    if (displayName !== undefined) db.prepare("UPDATE users SET display_name = ? WHERE id = ?").run(displayName, req.params.id);
    if (password) db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(await hashPassword(password), req.params.id);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: "Không thể cập nhật tài khoản" }); }
});

// ── Catalog ───────────────────────────────────────────────────────────────────
app.get("/api/quiz/admin/catalog", auth, (req, res) => {
  const ownerId = req.query.ownerId || req.session.userId;
  if (ownerId !== req.session.userId && req.session.role !== "admin") return res.status(403).json({ error: "Không có quyền truy cập" });
  const row = db.prepare("SELECT questions_json, tests_json FROM catalogs WHERE owner_id = ?").get(ownerId);
  res.json({ questions: JSON.parse(row?.questions_json || "[]"), tests: JSON.parse(row?.tests_json || "[]"), ownerId });
});

app.put("/api/quiz/admin/catalog", auth, (req, res) => {
  const ownerId = req.query.ownerId || req.session.userId;
  if (ownerId !== req.session.userId && req.session.role !== "admin") return res.status(403).json({ error: "Không có quyền truy cập" });
  const { questions, tests } = req.body || {};
  db.prepare("INSERT OR REPLACE INTO catalogs (owner_id, questions_json, tests_json) VALUES (?,?,?)").run(ownerId, JSON.stringify(questions || []), JSON.stringify(tests || []));
  res.json({ ok: true });
});

// ── Rooms (admin) ─────────────────────────────────────────────────────────────
function genCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

app.post("/api/quiz/admin/rooms", auth, (req, res) => {
  const { title, name, rankingSettings } = req.body || {};
  const roomTitle = String(title || name || "").trim().slice(0, 150);
  if (!roomTitle) return res.status(400).json({ error: "Thiếu tên phòng thi" });
  let code, tries = 0;
  do {
    code = genCode();
    if (++tries > 20) return res.status(500).json({ error: "Không thể tạo mã phòng" });
  } while (db.prepare("SELECT id FROM rooms WHERE code = ?").get(code));
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO rooms (id,code,title,owner_id,status,ranking_settings_json,created_at) VALUES (?,?,?,?,?,?,?)").run(id, code, roomTitle, req.session.userId, "waiting", JSON.stringify(rankingSettings || { roundTop: 10, finalTop: 3 }), Date.now());
  res.json({ ok: true, room: { id, code, title: roomTitle } });
});

app.get("/api/quiz/admin/rooms", auth, (req, res) => {
  const rows = db.prepare("SELECT id, code, title, status, created_at FROM rooms WHERE owner_id = ? ORDER BY created_at DESC").all(req.session.userId);
  res.json({ rooms: rows.map(r => ({ id: r.id, code: r.code, title: r.title, name: r.title, status: r.status, createdAt: r.created_at })) });
});

app.get("/api/quiz/admin/rooms/:id", auth, (req, res) => {
  const room = db.prepare("SELECT * FROM rooms WHERE id = ? AND owner_id = ?").get(req.params.id, req.session.userId);
  if (!room) return res.status(404).json({ error: "Không tìm thấy phòng thi" });
  const participants = db.prepare("SELECT * FROM participants WHERE room_id = ? ORDER BY score DESC, last_answer_at ASC").all(room.id);
  res.json({
    room: {
      id: room.id, code: room.code, title: room.title, name: room.title,
      status: room.status,
      question: room.question_json ? JSON.parse(room.question_json) : null,
      questionStartedAt: room.question_started_at,
      questionHistory: JSON.parse(room.question_history_json || "[]"),
      rankingSettings: JSON.parse(room.ranking_settings_json || "{}"),
      createdAt: room.created_at
    },
    participants: participants.map(p => ({
      id: p.id, name: p.name, score: p.score, correct: p.correct, answers: p.answers,
      lastQuestion: p.last_question, lastAnswer: p.last_answer,
      lastAnswerAt: p.last_answer_at, lastCorrect: !!p.last_correct,
      answersHistory: JSON.parse(p.answers_history_json || "[]"),
      joinedAt: p.joined_at
    }))
  });
});

app.post("/api/quiz/admin/rooms/:id/start-question", auth, (req, res) => {
  const room = db.prepare("SELECT * FROM rooms WHERE id = ? AND owner_id = ?").get(req.params.id, req.session.userId);
  if (!room) return res.status(404).json({ error: "Không tìm thấy phòng thi" });
  const question = req.body || {};
  if (!question.text) return res.status(400).json({ error: "Thiếu nội dung câu hỏi" });
  // Lưu câu hỏi trước vào lịch sử
  const history = JSON.parse(room.question_history_json || "[]");
  if (room.question_json) {
    const prev = JSON.parse(room.question_json);
    if (!history.find(q => q.number === prev.number)) history.push(prev);
  }
  const qNum = question.number || (room.question_number + 1);
  db.prepare("UPDATE rooms SET status='question', started=1, question_json=?, question_started_at=?, question_number=?, question_history_json=? WHERE id=?")
    .run(JSON.stringify({ ...question, number: qNum }), Date.now(), qNum, JSON.stringify(history), room.id);
  res.json({ ok: true });
});

app.post("/api/quiz/admin/rooms/:id/question", auth, (req, res) => {
  const room = db.prepare("SELECT id, owner_id FROM rooms WHERE id = ? AND owner_id = ?").get(req.params.id, req.session.userId);
  if (!room) return res.status(404).json({ error: "Không tìm thấy phòng thi" });
  db.prepare("UPDATE rooms SET question_json=?, question_started_at=? WHERE id=?").run(JSON.stringify(req.body || {}), Date.now(), room.id);
  res.json({ ok: true });
});

app.post("/api/quiz/admin/rooms/:id/action", auth, (req, res) => {
  const room = db.prepare("SELECT * FROM rooms WHERE id = ? AND owner_id = ?").get(req.params.id, req.session.userId);
  if (!room) return res.status(404).json({ error: "Không tìm thấy phòng thi" });
  const { action } = req.body || {};

  if (action === "start") {
    db.prepare("UPDATE rooms SET started=1 WHERE id=?").run(room.id);
    return res.json({ ok: true });
  }

  if (action === "reveal") {
    const q = room.question_json ? JSON.parse(room.question_json) : null;
    if (q && room.question_started_at) {
      const qNum = q.number ?? room.question_number;
      const answered = db.prepare("SELECT * FROM participants WHERE room_id=? AND last_question=?").all(room.id, qNum);
      const scoreUp = db.prepare("UPDATE participants SET score=score+?, correct=correct+?, last_correct=1 WHERE id=?");
      const markWrong = db.prepare("UPDATE participants SET last_correct=0 WHERE id=?");
      for (const p of answered) {
        if (p.last_answer === q.correctIndex) {
          const taken = (p.last_answer_at || Date.now()) - room.question_started_at;
          const pts = Math.max(50, Math.round(1000 * (1 - taken / ((q.seconds || 20) * 1000))));
          scoreUp.run(pts, 1, p.id);
        } else {
          markWrong.run(p.id);
        }
      }
    }
    db.prepare("UPDATE rooms SET status='revealed' WHERE id=?").run(room.id);
    return res.json({ ok: true });
  }

  if (action === "stop") {
    const history = JSON.parse(room.question_history_json || "[]");
    // Thêm câu hỏi đang hiện tại vào lịch sử nếu chưa có
    if (room.question_json) {
      const cur = JSON.parse(room.question_json);
      if (!history.find(q => q.number === cur.number)) history.push(cur);
    }
    const parts = db.prepare("SELECT * FROM participants WHERE room_id=? ORDER BY score DESC, last_answer_at ASC").all(room.id);
    db.prepare("INSERT INTO results (id,room_code,room_title,owner_id,completed_at,participants_json,question_history_json) VALUES (?,?,?,?,?,?,?)").run(
      crypto.randomUUID(), room.code, room.title, room.owner_id, Date.now(),
      JSON.stringify(parts.map(p => ({ id: p.id, name: p.name, score: p.score, correct: p.correct, answers: p.answers }))),
      JSON.stringify(history)
    );
    db.prepare("UPDATE rooms SET status='closed' WHERE id=?").run(room.id);
    return res.json({ ok: true });
  }

  res.status(400).json({ error: "Hành động không hợp lệ" });
});

// ── Results ───────────────────────────────────────────────────────────────────
app.get("/api/quiz/admin/results", auth, (req, res) => {
  const rows = db.prepare("SELECT * FROM results WHERE owner_id=? ORDER BY completed_at DESC").all(req.session.userId);
  res.json({
    results: rows.map(r => ({
      id: r.id, roomCode: r.room_code, roomTitle: r.room_title,
      completedAt: r.completed_at,
      participants: JSON.parse(r.participants_json),
      questionHistory: JSON.parse(r.question_history_json)
    }))
  });
});

// ── Guest routes ──────────────────────────────────────────────────────────────
app.get("/api/quiz/rooms/:code", (req, res) => {
  const { code } = req.params;
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: "Mã phòng không hợp lệ" });
  const room = db.prepare("SELECT id, title, status, started FROM rooms WHERE code=?").get(code);
  if (!room) return res.status(404).json({ error: "Không tìm thấy phòng" });
  const participants = db.prepare("SELECT name, joined_at FROM participants WHERE room_id=?").all(room.id);
  res.json({ name: room.title, started: !!room.started, participants: participants.map(p => ({ name: p.name, joinedAt: p.joined_at })) });
});

const doJoin = db.transaction((code, name) => {
  const room = db.prepare("SELECT * FROM rooms WHERE code=?").get(code);
  if (!room) return { status: 404, error: "Mã phòng không tồn tại" };
  if (room.started || room.status !== "waiting") return { status: 409, error: "Cuộc thi đã bắt đầu" };
  const { n } = db.prepare("SELECT COUNT(*) as n FROM participants WHERE room_id=?").get(room.id);
  if (n >= 500) return { status: 409, error: "Phòng đã đủ 500 người" };
  const participantId = crypto.randomUUID();
  db.prepare("INSERT INTO participants (id,room_id,name,joined_at) VALUES (?,?,?,?)").run(participantId, room.id, name, Date.now());
  return { status: 200, participantId, name };
});

app.post("/api/quiz/rooms/:code/join", (req, res) => {
  const { code } = req.params;
  const name = String(req.body?.name || "").trim();
  if (!/^\d{6}$/.test(code) || !name || name.length > 100) return res.status(400).json({ error: "Mã phòng hoặc họ tên không hợp lệ" });
  try {
    const result = doJoin(code, name);
    if (result.status !== 200) return res.status(result.status).json({ error: result.error });
    res.json({ ok: true, participantId: result.participantId, name: result.name });
  } catch (e) {
    res.status(503).json({ error: "Máy chủ đang quá tải, vui lòng thử lại." });
  }
});

app.get("/api/quiz/room/:code/participant/:participantId", (req, res) => {
  const { code, participantId } = req.params;
  const room = db.prepare("SELECT * FROM rooms WHERE code=?").get(code);
  if (!room) return res.status(404).json({ error: "Không tìm thấy phòng" });
  const p = db.prepare("SELECT * FROM participants WHERE id=? AND room_id=?").get(participantId, room.id);
  if (!p) return res.status(404).json({ error: "Không tìm thấy người tham gia" });
  res.json({
    room: { status: room.status, questionStartedAt: room.question_started_at, code: room.code, title: room.title },
    question: room.question_json ? JSON.parse(room.question_json) : null,
    participant: {
      id: p.id, name: p.name, score: p.score, correct: p.correct, answers: p.answers,
      lastAnswer: p.last_answer, lastCorrect: !!p.last_correct,
      lastAnswerAt: p.last_answer_at, lastQuestion: p.last_question
    }
  });
});

app.post("/api/quiz/room/:code/participant/:participantId/answer", (req, res) => {
  const { code, participantId } = req.params;
  const answerIndex = Number(req.body?.answerIndex);
  if (isNaN(answerIndex) || answerIndex < 0 || answerIndex > 3) return res.status(400).json({ error: "Câu trả lời không hợp lệ" });
  const room = db.prepare("SELECT * FROM rooms WHERE code=?").get(code);
  if (!room || room.status !== "question") return res.status(409).json({ error: "Không trong trạng thái nhận câu trả lời" });
  const p = db.prepare("SELECT * FROM participants WHERE id=? AND room_id=?").get(participantId, room.id);
  if (!p) return res.status(404).json({ error: "Không tìm thấy người tham gia" });
  const q = JSON.parse(room.question_json || "{}");
  const qNum = q.number ?? room.question_number;
  if (p.last_question === qNum) return res.status(409).json({ error: "Đã nộp câu trả lời" });
  const history = JSON.parse(p.answers_history_json || "[]");
  history.push({ questionNumber: qNum, answerIndex, timestamp: Date.now() });
  db.prepare("UPDATE participants SET last_question=?, last_answer=?, last_answer_at=?, answers=answers+1, answers_history_json=? WHERE id=?")
    .run(qNum, answerIndex, Date.now(), JSON.stringify(history), participantId);
  res.json({ ok: true });
});

// ── Static files (serve frontend từ thư mục gốc) ──────────────────────────────
app.use(express.static(process.env.STATIC_DIR || ROOT));

// ── Start ─────────────────────────────────────────────────────────────────────
async function start() {
  const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(ADMIN_USERNAME);
  if (!existing) {
    db.prepare("INSERT INTO users (id,username,password_hash,display_name,role,active) VALUES (?,?,?,?,?,1)")
      .run(crypto.randomUUID(), ADMIN_USERNAME, await hashPassword(ADMIN_PASSWORD), "Quản trị viên", "admin");
    console.log(`Đã tạo tài khoản admin: ${ADMIN_USERNAME}`);
  }
  app.listen(PORT, "0.0.0.0", () => console.log(`HPDQ Quiz đang chạy tại http://localhost:${PORT}`));
}
start();
