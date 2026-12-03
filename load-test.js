import http from "k6/http";
import { check, sleep } from "k6";
import { randomString } from "https://jslib.k6.io/k6-utils/1.4.0/index.js";

const BASE_URL = __ENV.BASE_URL || "https://gw.hoaphatdungquat.vn/hpdq/quiz";
const ROOM_CODE = __ENV.ROOM_CODE || "";
const VUS = Number(__ENV.VUS || 150);

export const options = {
  scenarios: {
    static_assets: {
      executor: "ramping-vus",
      exec: "testStatic",
      stages: [
        { duration: "30s", target: Math.ceil(VUS * 0.2) },
        { duration: "1m",  target: Math.ceil(VUS * 0.5) },
        { duration: "1m",  target: VUS },
        { duration: "1m",  target: Math.ceil(VUS * 1.5) },
        { duration: "1m",  target: VUS * 2 },
        { duration: "30s", target: 0 },
      ],
    },
    quiz_participants: {
      executor: "ramping-vus",
      exec: "testQuizJoin",
      startTime: "30s",
      stages: [
        { duration: "30s", target: Math.ceil(VUS * 0.3) },
        { duration: "1m",  target: VUS },
        { duration: "1m",  target: Math.ceil(VUS * 1.5) },
        { duration: "1m",  target: VUS * 2 },
        { duration: "30s", target: 0 },
      ],
    },
  },
  thresholds: {
    "http_req_failed{scenario:static_assets}":    ["rate<0.02"],
    "http_req_failed{scenario:quiz_participants}": ["rate<0.05"],
    "http_req_duration{scenario:static_assets}":  ["p(95)<1500"],
    "http_req_duration{scenario:quiz_participants}": ["p(95)<3000"],
  },
};

// Scenario 1: static assets
export function testStatic() {
  for (const path of ["/", "/app.js", "/styles.css"]) {
    const res = http.get(BASE_URL + path);
    check(res, { "static 200": (r) => r.status === 200 });
  }
  sleep(1);
}

// Scenario 2: simulate quiz participant
export function testQuizJoin() {
  if (!ROOM_CODE) {
    // Không có phòng → chỉ test health endpoint
    const res = http.get(BASE_URL + "/api/quiz/health", { tags: { type: "health" } });
    check(res, { "health ok": (r) => r.status === 200 || r.status === 404 });
    sleep(3);
    return;
  }

  // 1. Kiểm tra phòng có tồn tại
  const roomRes = http.get(`${BASE_URL}/api/quiz/rooms/${ROOM_CODE}`);
  const roomOk = check(roomRes, { "room exists": (r) => r.status === 200 });
  if (!roomOk) { sleep(2); return; }

  // 2. Join phòng
  const name = "TestUser_" + randomString(5);
  const joinRes = http.post(
    `${BASE_URL}/api/quiz/rooms/${ROOM_CODE}/join`,
    JSON.stringify({ name }),
    { headers: { "Content-Type": "application/json" } }
  );
  const joined = check(joinRes, { "joined room": (r) => r.status === 200 });
  if (!joined) { sleep(2); return; }

  const { participantId } = joinRes.json();

  // 3. Poll trạng thái 5 lần (mô phỏng 15 giây chờ câu hỏi)
  for (let i = 0; i < 5; i++) {
    const pollRes = http.get(
      `${BASE_URL}/api/quiz/room/${ROOM_CODE}/participant/${participantId}`
    );
    check(pollRes, { "poll ok": (r) => r.status === 200 });
    sleep(3);
  }
}
