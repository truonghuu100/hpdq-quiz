import http from "k6/http";
import { check, sleep } from "k6";

const BASE_URL = (
  __ENV.BASE_URL || "https://gw.hoaphatdungquat.vn/hpdq/quiz"
).replace(/\/$/, "");
const ROOM_CODE = __ENV.ROOM_CODE || "";
const ANSWER_SEQUENCE = (__ENV.ANSWER_SEQUENCE || "")
  .split(",")
  .filter((value) => value !== "")
  .map(Number);
if (!ROOM_CODE)
  throw new Error("Set ROOM_CODE to an empty, waiting quiz room.");

// One VU is one learner. Each learner joins once, then polls every ~3 seconds.
export const options = {
  scenarios: {
    quiz_300_learners: {
      executor: "ramping-vus",
      exec: "quizParticipant",
      startVUs: 0,
      stages: [
        { duration: "30s", target: 10 },
        { duration: "1m", target: 50 },
        { duration: "2m", target: 150 },
        { duration: "3m", target: 300 },
        { duration: "10m", target: 300 },
        { duration: "1m", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    checks: ["rate>0.99"],
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<1500"],
  },
};

let joinAttempted = false;
let participantId = "";

export function quizParticipant() {
  if (!joinAttempted) {
    joinAttempted = true;
    for (const asset of ["/", "/app.js", "/styles.css"]) {
      const response = http.get(`${BASE_URL}${asset}`, {
        tags: { type: "static" },
      });
      check(response, {
        [`static ${asset} is 200`]: (res) => res.status === 200,
      });
    }

    const roomResponse = http.get(`${BASE_URL}/api/quiz/rooms/${ROOM_CODE}`, {
      tags: { type: "room_lookup" },
    });
    const roomExists = check(roomResponse, {
      "room exists": (res) => res.status === 200,
    });
    if (!roomExists) {
      sleep(3);
      return;
    }

    const suffix = Math.random().toString(36).slice(2, 8);
    const joinResponse = http.post(
      `${BASE_URL}/api/quiz/rooms/${ROOM_CODE}/join`,
      JSON.stringify({ name: `k6_${__VU}_${suffix}` }),
      {
        headers: { "Content-Type": "application/json" },
        tags: { type: "join" },
      },
    );
    const joined = check(joinResponse, {
      "learner joined once": (res) => res.status === 200,
    });
    if (!joined) {
      sleep(3);
      return;
    }
    participantId = joinResponse.json("participantId");
  }

  if (participantId) {
    const response = http.get(
      `${BASE_URL}/api/quiz/room/${ROOM_CODE}/participant/${participantId}`,
      { tags: { type: "participant_poll" } },
    );
    const pollOk = check(response, { "participant poll is 200": (res) => res.status === 200 });
    if (pollOk) {
      const state = response.json();
      const questionNumber = Number(state.question?.number);
      const answerIndex = ANSWER_SEQUENCE[questionNumber - 1];
      const canAnswer = state.room?.status === "question"
        && Number.isInteger(questionNumber)
        && Number.isInteger(answerIndex)
        && answerIndex >= 0 && answerIndex <= 3
        && state.participant?.lastQuestion !== questionNumber;
      if (canAnswer) {
        const answerResponse = http.post(
          `${BASE_URL}/api/quiz/room/${ROOM_CODE}/participant/${participantId}/answer`,
          JSON.stringify({ answerIndex }),
          { headers: { "Content-Type": "application/json" }, tags: { type: "answer" } },
        );
        check(answerResponse, { "answer submitted": (res) => res.status === 200 });
      }
    }
  }
  sleep(3);
}
