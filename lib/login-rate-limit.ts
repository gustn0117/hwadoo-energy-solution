/**
 * 관리자 로그인 실패 횟수 제한 — 방문자 IP별.
 *
 * 사이트가 Cloudflare 터널 뒤에 있어 소켓 IP나 x-forwarded-for로는 방문자를 구분할 수 없다
 * (모두 같은 IP로 보이거나, 요청자가 마음대로 적어 보낼 수 있다).
 * Cloudflare가 넣어 주는 CF-Connecting-IP로 구분한다.
 * IP별로만 막고 전체 잠금은 하지 않는다 — 공격자 때문에 관리자까지 잠기면 안 된다.
 */
const WINDOW_MS = 15 * 60 * 1000; // 15분
const MAX_FAILURES = 10; // 15분 안에 이만큼 틀리면 그 IP만 잠시 막는다

type Entry = { count: number; resetAt: number };

// 모듈이 번들마다 따로 로드돼도 한 프로세스 안에서는 같은 기록을 쓰도록 globalThis에 둔다.
const holder = globalThis as typeof globalThis & {
  __adminLoginFailures?: Map<string, Entry>;
};
const failures: Map<string, Entry> =
  holder.__adminLoginFailures ?? (holder.__adminLoginFailures = new Map());

export const LOGIN_BLOCKED_MESSAGE =
  "로그인 시도가 너무 많습니다. 15분 뒤에 다시 시도해 주세요.";

export function clientIp(headers: Headers): string {
  return headers.get("cf-connecting-ip")?.trim() || "unknown";
}

export function isLoginBlocked(ip: string): boolean {
  const entry = failures.get(ip);
  if (!entry) return false;
  if (entry.resetAt <= Date.now()) {
    failures.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

export function recordLoginFailure(ip: string): void {
  const now = Date.now();
  const entry = failures.get(ip);
  if (!entry || entry.resetAt <= now) {
    failures.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
  if (failures.size > 5000) {
    failures.forEach((value, key) => {
      if (value.resetAt <= now) failures.delete(key);
    });
  }
}

export function clearLoginFailures(ip: string): void {
  failures.delete(ip);
}
