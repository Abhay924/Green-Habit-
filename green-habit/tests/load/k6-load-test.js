import http from 'k6/http';
import { check, sleep } from 'k6';

// Production SLO Gate: p95 < 500ms, failure rate < 1%
export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 150 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:5000/api/v1';

export default function () {
  const health = http.get(`${BASE_URL}/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const env = http.get(`${BASE_URL}/environment/overview?city=Kanpur`);
  check(env, { 'env 200': (r) => r.status === 200 });

  const rewards = http.get(`${BASE_URL}/rewards`);
  check(rewards, { 'rewards 200': (r) => r.status === 200 });

  sleep(1);
}
