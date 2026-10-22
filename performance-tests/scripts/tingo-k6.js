import http from "k6/http";
import { check, sleep } from "k6";

const TEST = __ENV.TEST || "baseline";
const BASE_URL = (__ENV.BASE_URL || "").replace(/\/$/, "");
const HOST = __ENV.HOST || "";
if (!/^https?:\/\/[^\s/?#]+(?::\d+)?$/.test(BASE_URL)) {
  throw new Error("Set BASE_URL explicitly to the authorized HTTP(S) origin.");
}

const scenarios = {
  baseline: {
    executor: "constant-vus",
    vus: 1,
    duration: "60s",
  },
  load: {
    executor: "ramping-vus",
    startVUs: 1,
    stages: [
      { duration: "1m", target: 5 },
      { duration: "1m", target: 10 },
      { duration: "1m", target: 20 },
      { duration: "2m", target: 20 },
      { duration: "30s", target: 0 },
    ],
  },
  stress: {
    executor: "ramping-vus",
    startVUs: 1,
    stages: [
      { duration: "1m", target: 10 },
      { duration: "1m", target: 20 },
      { duration: "1m", target: 30 },
      { duration: "1m", target: 40 },
      { duration: "30s", target: 0 },
    ],
  },
};

export const options = {
  scenarios: {
    [TEST]: scenarios[TEST],
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<800"],
  },
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
};

if (!Object.hasOwn(scenarios, TEST)) {
  throw new Error("TEST must be baseline, load or stress.");
}

export default function () {
  const paths = ["/", "/catalog.json", "/es/places/sample-01/"];

  for (const path of paths) {
    const response = http.get(`${BASE_URL}${path}`, {
      headers: HOST ? { Host: HOST } : {},
      timeout: "10s",
    });

    check(response, {
      "HTTP 200": (r) => r.status === 200,
      "Response body received": (r) => typeof r.body === "string" && r.body.length > 0,
    });

    sleep(1);
  }
}
