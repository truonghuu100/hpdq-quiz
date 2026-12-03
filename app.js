import { HPDQFirebase } from "./firebase-live.js?v=20261201-gw-fix";
const $ = (s) => document.querySelector(s);
const app = $("#content");
const S = {
  tab: "home",
  user: null,
  users: [],
  usersLoaded: false,
  catalogOwnerId: null,
  loadUsers: 150,
  questions: [
    {
      id: 1,
      text: "Trước khi sửa chữa thiết bị, người lao động cần thực hiện bước nào?",
      cat: "An toàn lao động",
      opts: [
        "Thực hiện LOTO và xác nhận hết năng lượng",
        "Chỉ thông báo cho đồng nghiệp",
        "Bắt đầu khi thiết bị dừng",
        "Chỉ cần đeo găng tay",
      ],
      correct: 0,
      sec: 20,
    },
    {
      id: 2,
      text: "Mục tiêu chính của hoạt động 5S là gì?",
      cat: "5S",
      opts: [
        "Tăng số lượng biểu mẫu",
        "Sàng lọc, sắp xếp, sạch sẽ, chuẩn hóa và duy trì",
        "Chỉ vệ sinh cuối ca",
        "Thay toàn bộ quy trình",
      ],
      correct: 1,
      sec: 20,
    },
  ],
  tests: [
    { id: 1, name: "Kiểm tra kiến thức an toàn – Demo", questionIds: [1, 2] },
  ],
  activeQuestions: [],
  activeTestId: null,
  room: null,
  started: false,
  people: [],
  liveData: null,
  currentQuestionIndex: 0,
  showLeaderboard: false,
  hideLobbyBanner: false,
  connection: "Đang kết nối máy chủ",
  reportResults: [],
  reportLoaded: false,
  reportLoading: false,
  reportError: null,
};
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const notify = (t) => {
  let x = $("#toast");
  x.textContent = t;
  x.classList.add("show");
  setTimeout(() => x.classList.remove("show"), 2400);
};
function heading(k, t, d, button = "") {
  return (
    '<div class="head"><div><div class="eyebrow">' +
    k +
    "</div><h1>" +
    t +
    "</h1><p>" +
    d +
    "</p></div>" +
    button +
    "</div>"
  );
}
function loadReportResults(force = false) {
  if (S.reportLoading || (!force && (S.reportLoaded || S.reportError))) return;
  if (force) S.reportError = null;
  S.reportLoading = true;
  HPDQFirebase.getResults()
    .then((data) => {
      S.reportResults = data.results || [];
      S.reportLoaded = true;
      S.reportError = null;
    })
    .catch((e) => {
      console.error("Quiz reports load:", e);
      S.reportError = e.message || "Không thể tải dữ liệu.";
      notify("Không tải được kết quả: " + S.reportError);
    })
    .finally(() => {
      S.reportLoading = false;
      if (S.tab === "reports") render();
    });
}
function render() {
  try {
    if (!app) throw new Error("Không tìm thấy vùng hiển thị #content.");
    if (
      S.tab === "reports" &&
      !S.reportLoaded &&
      !S.reportLoading &&
      !S.reportError
    )
      loadReportResults();
    document
      .querySelectorAll("nav button")
      .forEach((b) => b.classList.toggle("active", b.dataset.tab === S.tab));
    $("#crumb").textContent =
      {
        home: "Tổng quan",
        users: "Quản lý tài khoản",
        questions: "Ngân hàng câu hỏi",
        tests: "Bộ đề thi",
        live: "Tổ chức cuộc thi",
        reports: "Kết quả & báo cáo",
        loadtest: "Kiểm thử hệ thống",
      }[S.tab] || "Quản trị";
    const view = {
      home: home,
      users: users,
      questions: questions,
      tests: tests,
      live: live,
      reports: reports,
      loadtest: loadtest,
    }[S.tab];
    if (typeof view !== "function")
      throw new Error("Không tìm thấy chức năng: " + S.tab);
    app.innerHTML = view();
    app
      .querySelectorAll("[data-act]")
      .forEach((b) => (b.onclick = () => act(b.dataset.act, b.dataset.id)));
    app.querySelectorAll("[data-tab]").forEach(
      (b) =>
        (b.onclick = () => {
          const nextTab = b.dataset.tab;
          if (nextTab === "reports" && S.tab !== "reports") {
            S.reportLoaded = false;
            S.reportError = null;
          }
          S.tab = nextTab;
          render();
        }),
    );
    app.querySelectorAll("[data-vus]").forEach(
      (b) =>
        (b.onclick = () => {
          S.loadUsers = Number(b.dataset.vus);
          render();
        }),
    );
    let qr = $("#qr");
    if (qr && S.room) {
      let im = document.createElement("img");
      im.className = "qr";
      im.alt = "QR tham gia";
      im.src =
        "https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=" +
        encodeURIComponent(
          location.origin +
            location.pathname.replace(/\/[^\/]*$/, "") +
            "/join.html?room=" +
            S.room.code,
        );
      qr.append(im);
    }
  } catch (e) {
    console.error("HPDQ Quiz render error:", e);
    if (app)
      app.innerHTML =
        '<div style="max-width:900px;margin:40px auto;padding:24px;background:#fff1f0;border:1px solid #f2b8b5;border-radius:12px;color:#9f241d"><h2>Không tải được nội dung quản trị</h2><p>' +
        String((e && e.message) || e).replace(
          /[&<>]/g,
          (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c],
        ) +
        "</p><p>Vui lòng chụp thông báo này gửi bộ phận hỗ trợ.</p></div>";
  }
}
function home() {
  return (
    heading(
      "TRUNG TÂM ĐIỀU KHIỂN",
      "Tổng quan",
      "Xin chào " +
        esc(S.user?.displayName || S.user?.username || "người dùng") +
        ". Quản lý ngân hàng câu hỏi và tổ chức thi HPDQ Quiz.",
      '<button class="btn green" data-act="new-room">＋ Tạo cuộc thi mới</button>',
    ) +
    '<div class="stats"><div class="stat"><label>NGÂN HÀNG CÂU HỎI</label><b>' +
    S.questions.length +
    '</b><small>Câu hỏi mẫu</small></div><div class="stat"><label>BỘ ĐỀ THI</label><b>' +
    S.tests.length +
    '</b><small>Bộ đề sẵn sàng</small></div><div class="stat"><label>PHÒNG ĐANG MỞ</label><b>' +
    (S.room ? 1 : 0) +
    '</b><small>Live Quiz</small></div><div class="stat"><label>SỨC CHỨA MỖI PHÒNG</label><b>300</b><small>Học viên tối đa</small></div></div><div class="cols"><div class="panel"><h3>Hoạt động gần đây</h3><div class="empty"><b>' +
    (S.room ? "Đã tạo phòng thi" : "Chưa có cuộc thi nào") +
    "</b>" +
    (S.room
      ? "Phòng " + S.room.code + " · " + esc(S.room.name)
      : "Tạo phòng đầu tiên để mời học viên qua QR Code.") +
    '</div></div><div class="panel"><h3>Quy trình tổ chức Live Quiz</h3><div class="steps"><div><b>1. Chuẩn bị bộ đề</b><small>Chọn câu hỏi, đáp án và thời gian trả lời.</small></div><div><b>2. Mở phòng & chiếu QR</b><small>Học viên nhập họ tên rồi chờ Admin.</small></div><div><b>3. Admin bắt đầu</b><small>Câu hỏi được phát đồng bộ tới mọi người.</small></div><div><b>4. Công bố & xếp hạng</b><small>Đúng và nhanh được ưu tiên.</small></div></div></div></div>'
  );
}
function users() {
  if (S.user?.role !== "admin")
    return heading(
      "TÀI KHOẢN",
      "Không có quyền truy cập",
      "Chức năng này chỉ dành cho Admin.",
    );
  if (!S.usersLoaded) {
    S.usersLoaded = true;
    HPDQFirebase.listUsers()
      .then((x) => {
        S.users = x.users || [];
        render();
      })
      .catch((e) => {
        S.usersLoaded = false;
        notify("Không tải được danh sách User: " + e.message);
      });
  }
  return (
    heading(
      "QUẢN TRỊ HỆ THỐNG",
      "Quản lý tài khoản User",
      "Tạo và quản lý tài khoản; mỗi User có ngân hàng câu hỏi và bộ đề riêng.",
      '<button class="btn green" data-act="new-user">＋ Tạo User</button>',
    ) +
    '<div class="panel"><p>Chọn “Mở dữ liệu” để Admin xem và quản lý ngân hàng câu hỏi, bộ đề của từng User. Dữ liệu vẫn được phân tách theo chủ sở hữu.</p><div class="tablewrap"><table><thead><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>' +
    S.users
      .map(
        (u) =>
          "<tr><td><b>" +
          esc(u.displayName) +
          "</b></td><td>" +
          esc(u.username) +
          "</td><td>" +
          (u.active
            ? '<span class="tag">Đang hoạt động</span>'
            : '<span class="tag">Đã khóa</span>') +
          '</td><td><button class="btn ghost" data-act="open-user" data-id="' +
          u.id +
          '">Mở dữ liệu</button> <button class="btn ghost" data-act="toggle-user" data-id="' +
          u.id +
          '">' +
          (u.active ? "Khóa" : "Mở khóa") +
          '</button> <button class="btn ghost" data-act="reset-user" data-id="' +
          u.id +
          '">Đặt mật khẩu</button></td></tr>',
      )
      .join("") +
    "</tbody></table></div></div>"
  );
}
function questions() {
  return (
    heading(
      "NỘI DUNG ĐÀO TẠO",
      "Ngân hàng câu hỏi",
      S.user?.role === "admin" && S.catalogOwnerId
        ? "Đang quản lý dữ liệu User: " +
            esc(
              S.users.find((u) => u.id === S.catalogOwnerId)?.displayName || "",
            )
        : "Quản lý câu hỏi riêng của tài khoản đang đăng nhập.",
      (S.user?.role === "admin" && S.catalogOwnerId
        ? '<button class="btn ghost" data-act="admin-catalog">← Ngân hàng Admin</button> '
        : "") +
        '<button class="btn green" data-act="new-q">＋ Thêm câu hỏi</button>',
    ) +
    '<div class="tablewrap"><table><thead><tr><th>Nội dung câu hỏi</th><th>Lĩnh vực</th><th>Thời gian</th><th>Đáp án</th><th>Thao tác</th></tr></thead><tbody>' +
    S.questions
      .map(
        (q) =>
          "<tr><td><b>" +
          esc(q.text) +
          "</b></td><td>" +
          esc(q.cat) +
          "</td><td>" +
          q.sec +
          " giây</td><td>" +
          "ABCD"[q.correct] +
          '</td><td><button class="btn ghost" data-act="edit-q" data-id="' +
          q.id +
          '">Sửa</button></td></tr>',
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function tests() {
  return (
    heading(
      "THƯ VIỆN ĐỀ THI",
      "Bộ đề thi",
      "Bộ đề chỉ sử dụng câu hỏi thuộc ngân hàng của tài khoản đang đăng nhập.",
      '<button class="btn green" data-act="new-test">＋ Tạo bộ đề</button>',
    ) +
    '<div class="tablewrap"><table><thead><tr><th>Tên bộ đề</th><th>Số câu hỏi</th><th>Trạng thái</th><th></th></tr></thead><tbody>' +
    S.tests
      .map(
        (t) =>
          "<tr><td><b>" +
          esc(t.name) +
          "</b></td><td>" +
          (t.questionIds || []).length +
          '</td><td><span class="tag">Sẵn sàng</span></td><td><button class="btn ghost" data-act="edit-test" data-id="' +
          t.id +
          '">Sửa bộ đề</button> <button class="btn ghost" data-act="new-room" data-id="' +
          t.id +
          '">Tổ chức thi</button></td></tr>',
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function live() {
  if (!S.room)
    return (
      heading(
        "LIVE QUIZ",
        "Tổ chức cuộc thi",
        "Tạo phòng trực tiếp và mời học viên bằng mã QR.",
        '<button class="btn green" data-act="new-room">＋ Tạo phòng thi</button>',
      ) +
      '<div class="panel empty"><b>Chưa có phòng thi đang mở</b>Chọn “Tạo phòng thi” để bắt đầu.</div>'
    );
  const d = S.liveData || {},
    people = Object.values(d.participants || {}),
    count = people.length,
    q = d.question || null,
    status = d.status || "waiting";
  const answered = people.filter(
    (p) => q && Number(p.lastQuestion) === Number(q.number),
  ).length;
  const counts = (q?.options || []).map(
    (_, i) =>
      people.filter(
        (p) =>
          Number(p.lastQuestion) === Number(q.number) &&
          Number(p.lastAnswer) === i,
      ).length,
  );
  const remain =
    q && d.questionStartedAt
      ? Math.max(
          0,
          Number(q.seconds || 20) -
            Math.floor((Date.now() - Number(d.questionStartedAt)) / 1000),
        )
      : Number(q?.seconds || 20);
  const totalSeconds = Math.max(1, Number(q?.seconds || 20));
  const timeProgress = Math.max(
    0,
    Math.min(100, (remain / totalSeconds) * 100),
  );
  const ranking = [...people].sort(
    (x, y) =>
      (Number(y.score) || 0) - (Number(x.score) || 0) ||
      (Number(x.lastAnswerAt) || Infinity) -
        (Number(y.lastAnswerAt) || Infinity),
  );
  const bars = counts
    .map(
      (n, i) =>
        '<div class="answer-stat"><div class="answer-stat-head"><b>' +
        "ABCD"[i] +
        "</b><span>" +
        n +
        " lượt · " +
        (answered ? Math.round((n / answered) * 100) : 0) +
        '%</span></div><div class="answer-stat-track"><i style="width:' +
        (answered ? (n / answered) * 100 : 0) +
        '%"></i></div></div>',
    )
    .join("");
  const active = q
    ? '<section class="panel live-question"><div class="live-question-head"><div><div class="eyebrow">CÂU HỎI ' +
      (q.number || 1) +
      " / " +
      (S.activeQuestions.length || S.questions.length) +
      "</div><h2>" +
      esc(q.text) +
      '</h2></div><div class="countdown-ring ' +
      (remain <= 5 ? "urgent" : "") +
      '" style="--time-progress:' +
      timeProgress +
      '%"><div class="countdown-ring-inner">' +
      (remain <= 0
        ? '<b class="time-over">Hết giờ</b>'
        : '<b class="countdown-number">' + remain + "</b>") +
      '</div></div></div><div class="question-options">' +
      (q.options || [])
        .map(
          (o, i) =>
            '<div class="question-option ' +
            (status === "revealed" && i === q.correctIndex
              ? "is-correct"
              : "") +
            '"><b>' +
            "ABCD"[i] +
            "</b><span>" +
            esc(o) +
            "</span>" +
            (status === "revealed" && i === q.correctIndex
              ? "<strong>ĐÁP ÁN ĐÚNG</strong>"
              : "") +
            "</div>",
        )
        .join("") +
      '</div><div class="progress-summary"><b>' +
      answered +
      "</b> / " +
      count +
      " người đã trả lời <span>· " +
      Math.max(0, count - answered) +
      " đang chờ</span></div>" +
      (status === "revealed"
        ? '<div class="answer-bars">' + bars + "</div>"
        : "") +
      '<div class="live-actions">' +
      (status === "question"
        ? '<button class="btn green" data-act="reveal">◉ Công bố đáp án</button>'
        : S.currentQuestionIndex >= S.activeQuestions.length - 1
          ? '<button class="btn green" data-act="final-ranking">🏆 Công bố kết quả chung cuộc</button>'
          : '<button class="btn green" data-act="next">Câu tiếp theo →</button>') +
      (status === "revealed"
        ? '<button class="btn ghost" data-act="leaderboard">🏆 Hiển thị bảng xếp hạng</button>'
        : "") +
      "</div>" +
      "</section>"
    : '<section class="panel live-question"><div class="eyebrow">ĐIỀU KHIỂN CUỘC THI</div><h2>Phòng thi đang chờ bắt đầu</h2><p>Đã có ' +
      count +
      ' học viên tham gia. Nhấn bắt đầu để phát câu hỏi đầu tiên.</p><button class="btn green" data-act="start">▶ Bắt đầu câu hỏi 1</button></section>';
  if (S.finalResults && status === "revealed") {
    const perPrize = Math.max(1, Math.floor((Number(S.room?.rankingSettings?.finalTop) || 3) / 3));
    const awardGroups = [
      {
        label: "GIẢI NHẤT",
        medal: "🥇",
        className: "winner-1",
        people: ranking.slice(0, perPrize),
      },
      {
        label: "GIẢI NHÌ",
        medal: "🥈",
        className: "winner-2",
        people: ranking.slice(perPrize, perPrize * 2),
      },
      {
        label: "GIẢI BA",
        medal: "🥉",
        className: "winner-3",
        people: ranking.slice(perPrize * 2, perPrize * 3),
      },
    ].filter((g) => g.people.length);
    return (
      '<div class="live-top final-live-top"><div><h1>' +
      esc(S.room.name) +
      '</h1></div><div class="live-top-actions"><button class="btn ghost" data-act="end">Đóng phòng</button></div></div><section class="final-awards"><div class="final-awards-glow"></div><div class="final-awards-heading"><div class="final-cup">🏆</div><h1>KẾT QUẢ CHUNG CUỘC</h1><p>Chúc mừng những gương mặt xuất sắc nhất!</p></div>' +
      (ranking.length
        ? '<div class="final-podium">' +
          awardGroups
            .map(
              (g) =>
                '<div class="final-winner ' +
                g.className +
                '"><div class="final-medal">' +
                g.medal +
                '</div><div class="final-place">' +
                g.label +
                '</div><div class="final-award-recipients">' +
                g.people
                  .map(
                    (p, i) =>
                      '<div class="final-award-recipient"><div class="final-name">' +
                      esc(p.name || "Học viên") +
                      '</div><div class="final-score">' +
                      Number(p.score || 0).toLocaleString("vi-VN") +
                      ' <small>điểm</small></div><div class="final-correct">' +
                      (Number(p.correct) || 0) +
                      " câu đúng</div></div>",
                  )
                  .join("") +
                "</div></div>",
            )
            .join("") +
          "</div>"
        : '<div class="final-empty">Chưa có học viên tham gia cuộc thi.</div>') +
      "</section>"
    );
  }
  return (
    '<div class="live-top"><div><h1>' +
    esc(S.room.name) +
    '</h1><div class="live-meta"><span class="live-dot"></span> ' +
    (status === "question"
      ? "Đang làm bài"
      : status === "revealed"
        ? "Đã công bố đáp án"
        : status === "finished"
          ? "Đã kết thúc"
          : "Đang chờ người tham gia") +
    " <span>·</span> Mã phòng " +
    S.room.code +
    '</div></div><div class="live-top-actions"><button class="btn ghost lobby-toggle" data-act="toggle-lobby">' +
    (S.hideLobbyBanner ? "⌄ Hiện mã tham gia" : "⌃ Ẩn mã tham gia") +
    '</button><button class="btn ghost" data-act="end">Đóng phòng</button></div></div>' +
    (S.hideLobbyBanner
      ? ""
      : '<div class="lobby-hero lobby-qr-stage"><div class="lobby-qr"><span class="lobby-kicker">QUÉT MÃ QR ĐỂ THAM GIA CUỘC THI</span><div id="qr"></div></div><section class="lobby-attendees"><div class="lobby-attendee-head"><div><span class="lobby-kicker">THEO DÕI TRỰC TIẾP</span><h2>Người tham gia</h2></div><div class="lobby-attendee-count"><b>' +
        count +
        '</b><span> người</span></div></div><div class="lobby-progress"><i style="width:' +
        Math.min(100, count / 3) +
        '%"></i></div><div class="lobby-sync"><span class="live-dot"></span>' +
        esc(S.connection) +
        ' · Tự động cập nhật</div><div class="lobby-attendee-list">' +
        (people.length
          ? people
              .map(
                (p) =>
                  '<div class="lobby-attendee"><span class="lobby-avatar">' +
                  esc((p.name || "?").trim()[0].toUpperCase()) +
                  '</span><span class="lobby-attendee-name">' +
                  esc(p.name || "") +
                  '</span><span class="lobby-attendee-status">Đã tham gia</span></div>',
              )
              .join("")
          : '<div class="lobby-attendee-empty">Chưa có học viên tham gia</div>') +
        "</div></section></div>") +
    '<div class="live-admin-grid ' +
    (S.showLeaderboard ? "ranking-open" : "") +
    '">' +
    active +
    (S.showLeaderboard
      ? '<aside class="panel live-ranking"><div class="eyebrow">VINH DANH THÀNH TÍCH</div><h2>🏆 BẢNG XẾP HẠNG</h2><p class="ranking-sub">Kết quả cập nhật theo điểm số và tốc độ trả lời</p>' +
        (ranking.length
          ? ranking
              .slice(
                0,
                Math.max(1, Number(S.room?.rankingSettings?.roundTop) || 10),
              )
              .map(
                (p, i) =>
                  '<div class="rank-card rank-' +
                  (i < 3 ? i + 1 : "other") +
                  '"><div class="rank-medal">' +
                  (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1) +
                  '</div><div class="rank-person"><b>' +
                  esc(p.name || "Học viên") +
                  "</b><small>" +
                  (Number(p.correct) || 0) +
                  " câu đúng</small></div><strong>" +
                  Number(p.score || 0).toLocaleString("vi-VN") +
                  " <small>điểm</small></strong></div>",
              )
              .join("")
          : '<div class="ranking-empty">Chưa có học viên tham gia.</div>') +
        "</aside>"
      : '<aside class="ranking-placeholder"><button class="btn blue rank-open-btn" data-act="leaderboard">🏆 Hiển thị bảng xếp hạng</button></aside>') +
    "</div>"
  );
}
function reports() {
  const rows = S.reportResults || [];
  const cards = rows
    .map((r) => {
      const room = r.room || {};
      const people = r.participants || [];
      const questions = room.questionHistory || [];
      const totalAnswers = people.reduce(
        (n, p) => n + Number(p.answers || 0),
        0,
      );
      const totalCorrect = people.reduce(
        (n, p) => n + Number(p.correct || 0),
        0,
      );
      const participants = people
        .slice()
        .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))
        .map(
          (p) =>
            "<tr><td>" +
            esc(p.name || "") +
            "</td><td>" +
            Number(p.answers || 0) +
            "</td><td>" +
            Number(p.correct || 0) +
            "</td><td>" +
            Number(p.score || 0).toLocaleString("vi-VN") +
            "</td></tr>",
        )
        .join("");
      const questionStats = questions
        .slice()
        .sort((a, b) => Number(a.number) - Number(b.number))
        .map((q) => {
          const answers = people
            .flatMap((p) => p.answersHistory || [])
            .filter((a) => Number(a.questionNumber) === Number(q.number));
          const total = answers.length;
          const options = (q.options || [])
            .map((option, i) => {
              const count = answers.filter(
                (a) => Number(a.answerIndex) === i,
              ).length;
              const percent = total ? Math.round((count / total) * 100) : 0;
              const correct = i === Number(q.correctIndex);
              return (
                '<div style="margin:6px 0;font-size:12px"><div style="display:flex;justify-content:space-between"><span>' +
                "ABCD"[i] +
                ". " +
                esc(option) +
                (correct ? " ✓" : "") +
                "</span><b>" +
                count +
                " lượt · " +
                percent +
                '%</b></div><div style="height:7px;background:#edf2ee;border-radius:8px;overflow:hidden"><div style="height:100%;width:' +
                percent +
                "%;background:" +
                (correct ? "#22985a" : "#8ba7bd") +
                '"></div></div></div>'
              );
            })
            .join("");
          return (
            '<div style="padding:12px 0;border-top:1px solid #e5ece7"><b>Câu ' +
            q.number +
            ": " +
            esc(q.text) +
            '</b><small style="display:block;color:#718477;margin:5px 0">' +
            total +
            " lượt trả lời · Đáp án đúng: " +
            ("ABCD"[Number(q.correctIndex)] || "—") +
            "</small>" +
            options +
            "</div>"
          );
        })
        .join("");
      return (
        '<div class="panel" style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><h3>' +
        esc(room.title || "Cuộc thi") +
        " · Mã phòng " +
        esc(room.code || "") +
        "</h3><p>" +
        esc(room.status || "") +
        " · " +
        people.length +
        " học viên · " +
        questions.length +
        " câu hỏi</p></div><div><b>" +
        new Date(
          room.completedAt || room.createdAt || Date.now(),
        ).toLocaleString("vi-VN") +
        '</b><small style="display:block;color:#718477">Thời điểm chốt / tạo phòng</small></div></div><div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:12px 0"><div class="stat"><label>NGƯỜI THAM GIA</label><b>' +
        people.length +
        '</b></div><div class="stat"><label>LƯỢT TRẢ LỜI</label><b>' +
        totalAnswers +
        '</b></div><div class="stat"><label>TỔNG CÂU ĐÚNG</label><b>' +
        totalCorrect +
        '</b></div></div><h4>Chi tiết học viên</h4><div class="tablewrap"><table><thead><tr><th>Học viên</th><th>Số câu trả lời</th><th>Số câu đúng</th><th>Điểm</th></tr></thead><tbody>' +
        participants +
        '</tbody></table></div><h4 style="margin-top:18px">Thống kê lựa chọn theo từng câu hỏi</h4>' +
        (questionStats ||
          '<p style="color:#9a6d32">Chưa có lịch sử câu hỏi chi tiết.</p>') +
        "</div>"
      );
    })
    .join("");
  return (
    heading(
      "PHÂN TÍCH & ĐÁNH GIÁ",
      "Kết quả & báo cáo",
      "Lịch sử các cuộc thi, kết quả từng học viên và thống kê đáp án được lưu trên Firestore.",
      '<button class="btn green" data-act="refresh-results">↻ Tải kết quả</button>',
    ) +
    (S.reportLoading
      ? '<div class="panel empty">Đang tải dữ liệu kết quả từ máy chủ...</div>'
      : S.reportError
        ? '<div class="panel empty"><b>Chưa thể tải dữ liệu kết quả</b>' +
          esc(S.reportError) +
          '<br><button class="btn green" data-act="refresh-results" style="margin-top:12px">↻ Thử tải lại</button></div>'
        : cards ||
          '<div class="panel empty"><b>Chưa có dữ liệu cuộc thi</b>Kết quả sẽ tự động xuất hiện tại đây sau khi Admin chốt phòng thi. Có thể nhấn “Tải kết quả” để đồng bộ lại.</div>')
  );
}
function loadtest() {
  let opts = [50, 100, 150, 200, 300];
  return (
    heading(
      "ADMIN TOOLS",
      "Kiểm thử hệ thống",
      "Cấu hình bài kiểm tra tải website HPDQ Quiz.",
    ) +
    '<div class="stats"><div class="stat"><label>MỤC TIÊU HIỆN TẠI</label><b>' +
    S.loadUsers +
    '</b><small>Người dùng ảo đồng thời</small></div><div class="stat"><label>SỨC CHỨA THIẾT KẾ</label><b>300</b><small>Người/phòng</small></div><div class="stat"><label>CÔNG CỤ</label><b>k6</b><small>Load testing</small></div><div class="stat"><label>KẾT QUẢ</label><b>—</b><small>Chưa chạy kiểm thử</small></div></div><div class="cols"><div class="panel"><h3>① Chọn số người giả lập</h3><div class="toolbar">' +
    opts
      .map(
        (n) =>
          '<button class="btn ' +
          (S.loadUsers === n ? "green" : "ghost") +
          '" data-vus="' +
          n +
          '">' +
          n +
          " người</button>",
      )
      .join("") +
    '</div><p style="font-size:10px;color:#7e8d83">Kịch bản tăng tải trong 2 phút 30 giây, duy trì mức tải đã chọn trong 2 phút.</p><h3 style="margin-top:22px">② Lệnh chạy kiểm thử</h3><div style="background:#f3f7f4;padding:14px;border-radius:8px;font:11px monospace;overflow-wrap:anywhere">k6 run -e VUS=' +
    S.loadUsers +
    ' load-test.js</div><button class="btn green" style="margin-top:12px" data-act="copy-test">Sao chép lệnh</button> <button class="btn ghost" data-act="download-test">Tải kịch bản k6</button></div><div class="panel"><h3>③ Quy trình thực hiện</h3><div class="steps"><div><b>Cài đặt k6 trên máy tính</b><small>Windows: winget install k6 --source winget</small></div><div><b>Tải load-test.js</b><small>Đặt file trong thư mục làm việc.</small></div><div><b>Mở PowerShell tại thư mục đó</b><small>Chạy lệnh tương ứng với số người muốn giả lập.</small></div><div><b>Đọc kết quả</b><small>Kiểm tra tỷ lệ lỗi, p95, số request/giây và lỗi HTTP.</small></div></div></div></div><div class="panel" style="margin-top:15px"><h3>Phạm vi và giới hạn kiểm thử</h3><p style="font-size:11px;line-height:1.8;color:#64766a">Kịch bản hiện tại tạo tải lên các tài nguyên tĩnh (trang HTML, app.js, styles.css) của website. Nó KHÔNG mô phỏng đầy đủ 150 học viên tham gia phòng, đồng bộ câu hỏi, gửi đáp án hoặc bảng xếp hạng vì backend thời gian thực chưa được tích hợp. Chạy k6 từ máy tính có đường truyền đủ tốt; không chạy kiểm thử khi đang có kỳ thi thật.</p><span class="tag">Chưa có kết quả kiểm thử · Không phải xác nhận chịu tải</span></div>'
  );
}
function celebrateRanking() {
  const layer = document.createElement("div");
  layer.className = "quiz-fireworks";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 84; i++) {
    const p = document.createElement("i");
    p.className = "firework-piece";
    p.style.setProperty("--x", Math.random() * 100 + "vw");
    p.style.setProperty("--y", Math.random() * 75 + "vh");
    p.style.setProperty("--delay", Math.random() * 0.8 + "s");
    p.style.setProperty("--hue", Math.floor(Math.random() * 360));
    layer.append(p);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 5200);
  // Phát nhạc kết quả do Ban tổ chức tải lên; thao tác bấm bảng xếp hạng là tương tác người dùng.
  try {
    if (window.hpdqQuizResultAudio) {
      window.hpdqQuizResultAudio.pause();
      window.hpdqQuizResultAudio.currentTime = 0;
    }
    const audio = new Audio(new URL("./ketqua.mp3", import.meta.url).href);
    window.hpdqQuizResultAudio = audio;
    audio.volume = 0.85;
    const play = audio.play();
    if (play && typeof play.catch === "function")
      play.catch((e) => console.warn("Không phát được nhạc kết quả:", e));
  } catch (e) {
    console.warn("Không thể khởi tạo nhạc kết quả:", e);
  }
}
function modal(title, html, save) {
  $("#dlgTitle").textContent = title;
  $("#dlgBody").innerHTML = html;
  $("#dlgSave").style.display = save ? "inline-block" : "none";
  $("#dlgSave").onclick = (e) => {
    if (save) {
      e.preventDefault();
      save();
    }
  };
  $("#dlg").showModal();
}
function act(a, id) {
  if (a === "admin-catalog") {
    S.catalogOwnerId = null;
    showAdmin();
  }
  if (a === "new-user") {
    modal(
      "Tạo tài khoản User",
      '<div class="formrow"><label>Họ và tên</label><input id="u-display" required></div><div class="formrow"><label>Tên đăng nhập</label><input id="u-name" required placeholder="vd: nguyenvana"></div><div class="formrow"><label>Mật khẩu (tối thiểu 8 ký tự)</label><input id="u-pass" type="password" required></div>',
      async () => {
        try {
          await HPDQFirebase.createUser({
            displayName: $("#u-display").value.trim(),
            username: $("#u-name").value.trim(),
            password: $("#u-pass").value,
          });
          S.users = (await HPDQFirebase.listUsers()).users || [];
          S.usersLoaded = true;
          $("#dlg").close();
          render();
          notify("Đã tạo tài khoản User.");
        } catch (e) {
          notify(e.message);
        }
      },
    );
  }
  if (a === "open-user") {
    S.catalogOwnerId = id;
    S.questions = [];
    S.tests = [];
    S.tab = "questions";
    showAdmin();
  }
  if (a === "toggle-user") {
    const u = S.users.find((x) => x.id === id);
    if (u)
      HPDQFirebase.updateUser(id, { active: !u.active })
        .then(async () => {
          S.users = (await HPDQFirebase.listUsers()).users || [];
          S.usersLoaded = true;
          render();
          notify("Đã cập nhật trạng thái tài khoản.");
        })
        .catch((e) => notify(e.message));
  }
  if (a === "reset-user") {
    modal(
      "Đặt lại mật khẩu",
      '<div class="formrow"><label>Mật khẩu mới (tối thiểu 8 ký tự)</label><input id="u-pass" type="password"></div>',
      async () => {
        try {
          await HPDQFirebase.updateUser(id, { password: $("#u-pass").value });
          $("#dlg").close();
          notify("Đã đặt lại mật khẩu.");
        } catch (e) {
          notify(e.message);
        }
      },
    );
  }
  if (a === "leaderboard") {
    S.showLeaderboard = !S.showLeaderboard;
    if (S.showLeaderboard) celebrateRanking();
    render();
  }
  if (a === "toggle-lobby") {
    S.hideLobbyBanner = !S.hideLobbyBanner;
    render();
  }
  if (a === "copy-join") {
    navigator.clipboard
      .writeText(
        location.origin +
          location.pathname.replace(/\/[^\/]*$/, "") +
          "/join.html?room=" +
          S.room.code,
      )
      .then(() => notify("Đã sao chép liên kết tham gia"))
      .catch(() => notify("Không thể sao chép liên kết"));
  }
  if (a === "refresh-results") {
    S.reportLoaded = false;
    S.reportError = null;
    loadReportResults(true);
    notify("Đang đồng bộ kết quả từ Firestore...");
  }
  if (a === "copy-test") {
    navigator.clipboard
      .writeText("k6 run -e VUS=" + S.loadUsers + " load-test.js")
      .then(() => notify("Đã sao chép lệnh kiểm thử"))
      .catch(() => notify("Không thể sao chép tự động"));
  }
  if (a === "download-test") {
    location.href = "load-test.js";
  }
  if (a === "new-room") {
    if (!S.tests.length) {
      notify("Vui lòng tạo ít nhất một bộ đề thi trước khi tạo phòng.");
      return;
    }
    let t = S.tests.find((x) => x.id === Number(id)) || S.tests[0];
    modal(
      "Tạo phòng thi",
      '<div class="formrow"><label>Tên cuộc thi</label><input id="rname" value="' +
        esc(t.name) +
        '"></div><div class="formrow"><label>Bộ đề</label><select id="rtest">' +
        S.tests
          .map(
            (x) =>
              '<option value="' +
              x.id +
              '" ' +
              (x.id === t.id ? "selected" : "") +
              ">" +
              esc(x.name) +
              " (" +
              (x.questionIds || []).length +
              " câu)</option>",
          )
          .join("") +
        '</select></div><div class="formrow"><label>Số lượng vinh danh – Top vòng bảng</label><input id="rroundtop" type="number" min="1" max="300" step="1" value="10" inputmode="numeric" placeholder="Nhập số lượng Top vòng bảng"><small>Số học viên hiển thị trên bảng xếp hạng trong từng câu hỏi/vòng thi.</small></div><div class="formrow"><label>Số lượng vinh danh – Top chung cuộc</label><input id="rfinaltop" type="number" min="1" max="300" step="1" value="3" inputmode="numeric" placeholder="Nhập số lượng Top chung cuộc"><small>Số học viên được vinh danh tại kết quả cuối cùng.</small></div><div class="formrow"><label>Thời gian trả lời mỗi câu hỏi</label><input id="rseconds" type="number" min="5" max="300" step="1" value="20" inputmode="numeric" placeholder="Nhập số giây (5–300)"><small>Áp dụng đồng nhất cho tất cả câu hỏi trong cuộc thi.</small></div><div class="formrow"><label>Sức chứa</label><input value="300 học viên" disabled></div>',
      async () => {
        const selectedTest = S.tests.find(
          (x) => x.id === Number($("#rtest").value),
        );
        if (!selectedTest) throw new Error("Vui lòng chọn bộ đề thi.");
        const selectedQuestions = (selectedTest.questionIds || [])
          .map((qid) => S.questions.find((q) => q.id === qid))
          .filter(Boolean);
        if (!selectedQuestions.length)
          throw new Error(
            "Bộ đề này chưa có câu hỏi. Hãy thêm câu hỏi vào bộ đề trước.",
          );
        const roundTop = Number($("#rroundtop").value);
        const finalTop = Number($("#rfinaltop").value);
        if (!Number.isInteger(roundTop) || roundTop < 1 || roundTop > 300) {
          notify("Top vòng bảng phải là số nguyên từ 1 đến 300.");
          return;
        }
        if (!Number.isInteger(finalTop) || finalTop < 1 || finalTop > 300) {
          notify("Top chung cuộc phải là số nguyên từ 1 đến 300.");
          return;
        }
        const answerSeconds = Number($("#rseconds").value);
        if (
          !Number.isInteger(answerSeconds) ||
          answerSeconds < 5 ||
          answerSeconds > 300
        ) {
          notify("Thời gian trả lời phải là số nguyên từ 5 đến 300 giây.");
          return;
        }
        S.activeTestId = selectedTest.id;
        S.activeQuestions = selectedQuestions.map((q) => ({
          ...q,
          sec: answerSeconds,
        }));
        const room = {
          name: $("#rname").value.trim(),
          code: String(Math.floor(100000 + Math.random() * 900000)),
          rankingSettings: { roundTop, finalTop },
        };
        try {
          const created = await HPDQFirebase.createRoom(room);
          S.room = { ...room, ...created };
          S.started = false;
          S.people = [];
          S.liveData = null;
          S.currentQuestionIndex = 0;
          S.connection = "Đang kết nối máy chủ";
          if (S.clockTimer) clearInterval(S.clockTimer);
          S.clockTimer = setInterval(() => {
            if (!S.room || S.tab !== "live" || !S.started) return;
            const ring = document.querySelector(".countdown-ring");
            if (!ring) return;
            const q = S.liveData?.question,
              d = S.liveData;
            if (!q || !d?.questionStartedAt) return;
            const total = Math.max(1, Number(q.seconds || 20)),
              remain = Math.max(
                0,
                total -
                  Math.floor((Date.now() - Number(d.questionStartedAt)) / 1000),
              );
            ring.style.setProperty(
              "--time-progress",
              Math.max(0, Math.min(100, (remain / total) * 100)) + "%",
            );
            ring.classList.toggle("urgent", remain <= 5);
            const number = ring.querySelector(".countdown-number");
            if (remain > 0 && number && number.textContent !== String(remain))
              number.textContent = String(remain);
            if (remain <= 0 && !ring.querySelector(".time-over"))
              ring.querySelector(".countdown-ring-inner").innerHTML =
                '<b class="time-over">Hết giờ</b>';
          }, 250);
          $("#dlg").close();
          S.tab = "live";
          render();
          HPDQFirebase.watchRoom(
            S.room.code,
            (data) => {
              const changed =
                JSON.stringify(S.liveData) !== JSON.stringify(data);
              S.liveData = data;
              S.people = Object.values(data.participants || {})
                .map((p) => p.name)
                .filter(Boolean);
              S.started = !!data.started;
              S.connection = "Đã đồng bộ trực tiếp";
              if (changed && S.tab === "live") render();
            },
            (err) => {
              S.connection = "Lỗi đồng bộ: " + (err?.message || "Không rõ lỗi");
              console.error("HPDQ Quiz admin participant sync:", err);
            },
          );
          notify("Đã tạo phòng và kết nối Firebase");
        } catch (err) {
          console.error(err);
          notify("Không tạo được phòng: " + (err.message || err));
        }
      },
    );
  }
  if (a === "start") {
    S.finalResults = false;
    S.showLeaderboard = false;
    render();
    (async () => {
      try {
        S.currentQuestionIndex = 0;
        const q = S.activeQuestions[0];
        if (!q) throw new Error("Bộ đề chưa có câu hỏi.");
        await HPDQFirebase.startQuestion(S.room.code, {
          text: q.text,
          options: q.opts,
          correctIndex: q.correct,
          seconds: q.sec || 20,
          number: 1,
        });
        notify("Đã phát câu hỏi 1.");
      } catch (err) {
        notify("Không thể bắt đầu: " + (err.message || err));
        console.error(err);
      }
    })();
  }
  if (a === "final-ranking") {
    S.finalResults = true;
    S.showLeaderboard = false;
    render();
    return;
  }
  if (a === "reveal") {
    S.showLeaderboard = false;
    HPDQFirebase.setAction(S.room.code, "reveal")
      .then(() => notify("Đã công bố đáp án đúng."))
      .catch((e) => notify("Lỗi: " + e.message));
  }
  if (a === "next") {
    S.finalResults = false;
    S.showLeaderboard = false;
    render();
    (async () => {
      try {
        S.currentQuestionIndex++;
        const q = S.activeQuestions[S.currentQuestionIndex];
        if (!q) throw new Error("Đã hết câu hỏi trong bộ đề.");
        await HPDQFirebase.startQuestion(S.room.code, {
          text: q.text,
          options: q.opts,
          correctIndex: q.correct,
          seconds: q.sec || 20,
          number: S.currentQuestionIndex + 1,
        });
        notify("Đã phát câu hỏi " + (S.currentQuestionIndex + 1));
      } catch (e) {
        notify(e.message);
        S.currentQuestionIndex = Math.max(0, S.currentQuestionIndex - 1);
      }
    })();
  }
  if (a === "end") {
    (async () => {
      try {
        await HPDQFirebase.setAction(S.room.code, "stop");
        S.reportLoaded = false;
        notify("Đã chốt và lưu kết quả cuộc thi.");
      } catch (e) {
        notify("Không chốt được phòng trên máy chủ: " + e.message);
        return;
      }
      if (S.clockTimer) clearInterval(S.clockTimer);
      S.room = null;
      S.started = false;
      S.liveData = null;
      S.tab = "reports";
      loadReportResults(true);
      render();
    })();
  }
  if (a === "edit-q") {
    const q = S.questions.find((x) => String(x.id) === String(id));
    if (!q) return notify("Không tìm thấy câu hỏi.");
    modal(
      "Chỉnh sửa câu hỏi",
      '<div class="formrow"><label>Nội dung</label><textarea id="qtext">' +
        esc(q.text) +
        '</textarea></div><div class="formrow"><label>Lĩnh vực</label><input id="qcat" value="' +
        esc(q.cat || "") +
        '"></div>' +
        ["A", "B", "C", "D"]
          .map(
            (x, i) =>
              '<div class="formrow"><label>Phương án ' +
              x +
              '</label><input class="opt" value="' +
              esc(q.opts?.[i] || "") +
              '"></div>',
          )
          .join("") +
        '<div class="formrow"><label>Đáp án đúng</label><select id="correct">' +
        ["A", "B", "C", "D"]
          .map(
            (x, i) =>
              '<option value="' +
              i +
              '" ' +
              (Number(q.correct) === i ? "selected" : "") +
              '">' +
              x +
              "</option>",
          )
          .join("") +
        '</select></div><div class="formrow"><label>Thời gian (giây)</label><input id="qsec" type="number" value="' +
        Number(q.sec || 20) +
        '"></div>',
      async () => {
        const opts = [...document.querySelectorAll(".opt")].map((x) =>
          x.value.trim(),
        );
        const text = $("#qtext").value.trim();
        const sec = Number($("#qsec").value);
        if (
          !text ||
          opts.some((x) => !x) ||
          !Number.isInteger(sec) ||
          sec < 5 ||
          sec > 300
        )
          return notify("Kiểm tra nội dung, 4 phương án và thời gian.");
        const old = { ...q, opts: [...q.opts] };
        Object.assign(q, {
          text,
          cat: $("#qcat").value.trim(),
          opts,
          correct: Number($("#correct").value),
          sec,
        });
        try {
          await HPDQFirebase.saveCatalog(
            S.questions,
            S.tests,
            S.catalogOwnerId,
          );
          $("#dlg").close();
          render();
          notify("Đã cập nhật câu hỏi.");
        } catch (e) {
          Object.assign(q, old);
          notify("Lỗi lưu câu hỏi: " + e.message);
        }
      },
    );
  }
  if (a === "edit-test") {
    const t = S.tests.find((x) => String(x.id) === String(id));
    if (!t) return notify("Không tìm thấy bộ đề.");
    modal(
      "Chỉnh sửa bộ đề",
      '<div class="formrow"><label>Tên bộ đề</label><input id="tname" value="' +
        esc(t.name) +
        '"></div><div class="formrow"><label>Câu hỏi trong bộ đề</label><div class="test-question-picker">' +
        S.questions
          .map(
            (q) =>
              '<label><input class="test-q" type="checkbox" value="' +
              q.id +
              '" ' +
              ((t.questionIds || []).some((x) => String(x) === String(q.id))
                ? "checked"
                : "") +
              "><span>" +
              esc(q.text) +
              "</span></label>",
          )
          .join("") +
        "</div></div>",
      async () => {
        const name = $("#tname").value.trim();
        const questionIds = [
          ...document.querySelectorAll(".test-q:checked"),
        ].map((x) => Number(x.value));
        if (!name || !questionIds.length)
          return notify("Nhập tên và chọn ít nhất một câu hỏi.");
        const old = { ...t, questionIds: [...(t.questionIds || [])] };
        Object.assign(t, { name, questionIds });
        try {
          await HPDQFirebase.saveCatalog(
            S.questions,
            S.tests,
            S.catalogOwnerId,
          );
          $("#dlg").close();
          render();
          notify("Đã cập nhật bộ đề.");
        } catch (e) {
          Object.assign(t, old);
          notify("Lỗi lưu bộ đề: " + e.message);
        }
      },
    );
  }
  if (a === "new-test")
    modal(
      "Tạo bộ đề",
      '<div class="formrow"><label>Tên bộ đề</label><input id="tname" placeholder="Tên bộ đề"></div><div class="formrow"><label>Chọn câu hỏi đưa vào bộ đề</label><div class="test-question-picker">' +
        S.questions
          .map(
            (q) =>
              '<label><input class="test-q" type="checkbox" value="' +
              q.id +
              '"> <span>' +
              esc(q.text) +
              "</span></label>",
          )
          .join("") +
        "</div></div>",
      async () => {
        if (!$("#tname").value.trim()) {
          notify("Vui lòng nhập tên bộ đề.");
          return;
        }
        const selectedIds = [
          ...document.querySelectorAll(".test-q:checked"),
        ].map((x) => Number(x.value));
        S.tests.push({
          id: Date.now(),
          name: $("#tname").value.trim(),
          questionIds: selectedIds,
        });
        try {
          await HPDQFirebase.saveCatalog(
            S.questions,
            S.tests,
            S.catalogOwnerId,
          );
          $("#dlg").close();
          render();
          notify("Đã lưu bộ đề lên Firestore.");
        } catch (e) {
          S.tests.pop();
          notify("Không lưu được bộ đề: " + e.message);
        }
      },
    );
  if (a === "new-q")
    modal(
      "Thêm câu hỏi",
      '<div class="formrow"><label>Nội dung</label><textarea id="qtext" rows="3"></textarea></div><div class="formrow"><label>Lĩnh vực</label><input id="qcat" value="An toàn lao động"></div>' +
        ["A", "B", "C", "D"]
          .map(
            (x) =>
              '<div class="formrow"><label>Phương án ' +
              x +
              '</label><input class="opt"></div>',
          )
          .join("") +
        '<div class="formrow"><label>Đáp án đúng</label><select id="correct"><option value="0">A</option><option value="1">B</option><option value="2">C</option><option value="3">D</option></select></div><div class="formrow"><label>Đưa câu hỏi vào bộ đề</label><select id="qtest" multiple size="4">' +
        S.tests
          .map(
            (t) => '<option value="' + t.id + '">' + esc(t.name) + "</option>",
          )
          .join("") +
        "</select><small>Có thể chọn nhiều bộ đề (giữ Ctrl để chọn nhiều).</small></div>",
      async () => {
        let opts = [...document.querySelectorAll(".opt")].map((x) =>
          x.value.trim(),
        );
        if (!$("#qtext").value.trim() || opts.some((x) => !x)) {
          notify("Nhập đầy đủ nội dung và 4 phương án");
          return;
        }
        const qid = Date.now(),
          testIds = [...$("#qtest").selectedOptions].map((x) =>
            Number(x.value),
          );
        S.questions.push({
          id: qid,
          text: $("#qtext").value.trim(),
          cat: $("#qcat").value.trim(),
          opts,
          correct: +$("#correct").value,
          sec: 20,
        });
        testIds.forEach((tid) => {
          const t = S.tests.find((x) => x.id === tid);
          if (t && !t.questionIds.includes(qid)) t.questionIds.push(qid);
        });
        try {
          await HPDQFirebase.saveCatalog(
            S.questions,
            S.tests,
            S.catalogOwnerId,
          );
          $("#dlg").close();
          render();
          notify("Đã lưu câu hỏi lên Firestore.");
        } catch (e) {
          S.questions.pop();
          testIds.forEach((tid) => {
            const t = S.tests.find((x) => x.id === tid);
            if (t) t.questionIds = t.questionIds.filter((x) => x !== qid);
          });
          notify("Không lưu được câu hỏi: " + e.message);
        }
      },
    );
}
const gate = $("#admin-gate"),
  layout = $("#admin-layout"),
  loginForm = $("#admin-login-form"),
  authMessage = $("#admin-auth-message"),
  uidBox = $("#admin-uid-box");
async function showAdmin() {
  gate.hidden = true;
  layout.hidden = false;
  uidBox.hidden = true;
  const nav = document.querySelector("nav");
  let userNav = nav.querySelector('[data-tab="users"]');
  if (S.user?.role === "admin") {
    if (!userNav) {
      userNav = document.createElement("button");
      userNav.dataset.tab = "users";
      userNav.textContent = "♙ Quản lý tài khoản";
      nav.insertBefore(userNav, nav.firstChild.nextSibling);
      userNav.onclick = () => {
        S.tab = "users";
        render();
      };
    }
  } else if (userNav) userNav.remove();
  const label = document.querySelector(".side-admin-label");
  if (label)
    label.textContent =
      S.user?.role === "admin"
        ? "● Quản trị viên"
        : "● " + (S.user?.displayName || S.user?.username || "Người dùng");
  try {
    const data = await HPDQFirebase.loadCatalog(S.catalogOwnerId);
    S.questions = data.questions || [];
    S.tests = data.tests || [];
    if (
      S.user?.role === "admin" &&
      data.ownerId === "admin" &&
      !S.questions.length &&
      !S.tests.length
    ) {
      /* no demo data is copied into an empty owner catalog */
    }
  } catch (e) {
    console.error("Không tải được ngân hàng Quiz:", e);
    notify("Không tải được dữ liệu Firestore: " + e.message);
  }
  render();
}
function showLogin(message = "", uid = "") {
  S.user = null;
  S.catalogOwnerId = null;
  layout.hidden = true;
  gate.hidden = false;
  authMessage.textContent = message;
  if (uid) {
    uidBox.hidden = false;
    $("#admin-uid").textContent = uid;
  }
}

$("#admin-logout").addEventListener("click", async () => {
  await HPDQFirebase.logoutAdmin();
  showLogin("Đã đăng xuất.");
});
HPDQFirebase.watchAdminAuth(({ user, isAdmin, role, uid, error }) => {
  if (user) {
    S.user = { ...user, role: role || (isAdmin ? "admin" : "user") };
    S.catalogOwnerId = null;
    showAdmin();
  } else showLogin(error?.message || "", uid);
});
document.querySelectorAll("nav button").forEach(
  (b) =>
    (b.onclick = () => {
      const nextTab = b.dataset.tab;
      if (nextTab === "reports" && S.tab !== "reports") {
        S.reportLoaded = false;
        S.reportError = null;
      }
      S.tab = nextTab;
      render();
    }),
);
const sideToggle = document.getElementById("sidebar-toggle");
if (sideToggle)
  sideToggle.onclick = () => {
    document.querySelector(".layout").classList.toggle("sidebar-collapsed");
    sideToggle.textContent = document
      .querySelector(".layout")
      .classList.contains("sidebar-collapsed")
      ? "☰"
      : "❮";
  };
const p = new URLSearchParams(location.search);
if (p.has("join")) {
  document.querySelector(".layout").style.display = "none";
  document.body.innerHTML =
    '<div style="max-width:420px;margin:10vh auto;background:white;padding:28px;border-radius:15px;text-align:center"><h1 style="color:#176b3b">HPDQ QUIZ</h1><p>Tham gia phòng ' +
    esc(p.get("join")) +
    '</p><form id="join"><input id="pname" required placeholder="Nhập họ và tên" style="margin:14px 0"><button class="btn green">Tham gia phòng thi</button></form><p id="waiting" style="font-size:11px;color:#829188">Sau khi tham gia, vui lòng chờ Admin bắt đầu.</p></div>';
  $("#join").onsubmit = async (e) => {
    e.preventDefault();
    let n = $("#pname").value.trim();
    if (!n) return;
    try {
      await HPDQFirebase.joinRoom(p.get("join"), n);
      $("#join").style.display = "none";
      $("#waiting").textContent =
        "Xin chào " + n + ". Bạn đã vào phòng. Vui lòng chờ Admin bắt đầu.";
      HPDQFirebase.watchGuestRoom(p.get("join"), (data) => {
        if (data.started)
          $("#waiting").textContent =
            "Cuộc thi đã bắt đầu. Vui lòng theo dõi màn hình trình chiếu.";
      });
    } catch (err) {
      console.error(err);
      $("#waiting").textContent = "Không thể tham gia: " + (err.message || err);
    }
  };
} else if (p.has("projector")) {
  document.body.innerHTML =
    '<div style="min-height:100vh;background:#103e2a;color:white;display:grid;place-items:center;text-align:center"><div><h2 style="color:#deef7b">HPDQ QUIZ · LIVE</h2><h1 style="font-size:clamp(35px,7vw,76px)">CHỜ ADMIN BẮT ĐẦU</h1><p>Mã phòng: ' +
    esc(p.get("projector")) +
    "</p></div></div>";
} else render();
