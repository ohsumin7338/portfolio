// Vercel 함수 입구. vercel.json 이 /api/* 요청을 모두 여기로 보낸다.
export { handle as default } from '../server/app.js';
