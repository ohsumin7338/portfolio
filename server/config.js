// 서비스 주소(origin)와 RP ID. 요청의 Host 헤더는 믿지 않고 서버 설정에서만 정한다.
// Vercel 에서는 운영 주소를 시스템 변수로 자동으로 받는다.
function origin() {
  if (process.env.ORIGIN) return new URL(process.env.ORIGIN).origin;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL) throw new Error('서비스 주소를 알 수 없습니다. ORIGIN 환경변수를 넣어 주세요.');
  return 'http://localhost:3008';
}
export const ORIGIN = origin();
export const RP_ID = new URL(ORIGIN).hostname;
export const RP_NAME = 'OH SUMIN Portfolio';

export const CHALLENGE_SECONDS = 120;
export const SESSION_SECONDS = 60 * 60;
export const ALGORITHMS = [-7, -257]; // ES256, RS256
