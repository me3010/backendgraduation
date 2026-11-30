import http from 'k6/http';
import { check, sleep } from 'k6';

const PORT = __ENV.PORT || '5000';
const PATH = __ENV.PATH || '/';
const BASE_URL = `http://localhost:${PORT}${PATH}`;

export const options = {
  vus: 5,
  duration: '10s',
};

export default function () {
  const res = http.get(BASE_URL);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'status is 429 (rate limited)': (r) => r.status === 429,
  });

  sleep(2);
}
// k6 run -e PORT=5000 -e PATH=/api/v1/health load-test.js