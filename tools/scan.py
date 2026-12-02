# -*- coding: utf-8 -*-
"""공개 파일에 개인정보나 비밀값이 남아 있는지 찾는다. 준비: pip install pillow
사용: python tools/scan.py <사이트 폴더>
이미지 안에 글자로 적힌 정보는 찾지 못하므로 이미지는 눈으로 확인해야 한다."""
import sys, os, re
from PIL import Image

root = sys.argv[1]
ALLOWED_MAIL = {'ohsumin7338@naver.com', 'noreply@anthropic.com'}
RULES = {
    '전화번호': r'01[016789][-. ]?\d{3,4}[-. ]?\d{4}',
    '주민등록번호 형태': r'\b\d{6}-[1-4]\d{6}\b',
    '생년월일 형태': r'(?:19|20)\d\d[.년-] ?\d{1,2}[.월-] ?\d{1,2}일? ?생',
    '학번 형태': r'\b20[12]\d{6}\b',
    'API 키·토큰': r'(sk-[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|xox[bap]-|-----BEGIN|eyJ[A-Za-z0-9_-]{20,}\.)',
    '비밀번호 값': r'(?i)(password|passwd|secret|api_?key)\s*[:=]\s*[\'"][^\'"]+',
    '내 컴퓨터 경로': r'(?i)[A-Z]:[\\/]Users[\\/]|OneDrive[\\/]',
}
bad, texts, images = [], 0, 0
for d, dirs, files in os.walk(root):
    dirs[:] = [x for x in dirs if x != '.git']
    for f in files:
        p = os.path.join(d, f)
        rel = os.path.relpath(p, root)
        ext = os.path.splitext(f)[1].lower()
        if ext in ('.webp', '.png', '.jpg', '.jpeg'):
            images += 1
            im = Image.open(p)
            meta = [k for k in ('exif', 'xmp', 'icc_profile') if im.info.get(k)]
            if set(meta) & {'exif', 'xmp'} or len(im.getexif()):
                bad.append((rel, '이미지 메타데이터', meta))
        elif ext in ('.zip', '.pdf', '.csv', '.xlsx', '.env'):
            bad.append((rel, '공개하면 안 되는 형식', ext))
        elif ext != '.woff2' and rel != os.path.join('tools', 'scan.py'):
            texts += 1
            t = open(p, encoding='utf8').read()
            for name, rx in RULES.items():
                bad += [(rel, name, m.group(0)) for m in re.finditer(rx, t)]
            bad += [(rel, '허용하지 않은 이메일', m) for m in re.findall(r'[\w.+-]+@[\w-]+\.[a-z.]+', t) if m not in ALLOWED_MAIL]
print(f'글 파일 {texts}개, 이미지 {images}개 검사, 발견 {len(bad)}건')
for b in bad:
    print(*b)
sys.exit(bool(bad))
