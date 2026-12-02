# -*- coding: utf-8 -*-
"""실제 크롬으로 사이트를 검사한다. 준비: pip install playwright
사용: python tools/check.py <사이트 폴더> <캡처를 저장할 폴더>
서버를 띄우지 않고 http://localhost:8765 요청에 폴더의 파일을 바로 돌려준다."""
import sys,os,mimetypes
from urllib.parse import urlparse,unquote
from playwright.sync_api import sync_playwright
root,out=sys.argv[1:3]
live=root.startswith('https://')
url=root if live else 'http://localhost:8765/'
FONTS=('https://fonts.googleapis.com/','https://fonts.gstatic.com/','https://cdn.jsdelivr.net/')
TABS=['forecasting','analytics','visualization','security','leadership','license']
sent=[0]
mimetypes.add_type('image/webp','.webp')
def serve(r):
    f=os.path.join(root,unquote(urlparse(r.request.url).path).lstrip('/') or 'index.html')
    if not os.path.isfile(f): return r.fulfill(status=404,body='')
    d=open(f,'rb').read(); sent[0]+=len(d); r.fulfill(body=d,content_type=mimetypes.guess_type(f)[0])
R=[]
def ok(n,c,d=''): R.append((n,bool(c),d)); print('PASS' if c else 'FAIL',n,d)
CON='''()=>{const L=c=>{const a=c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]};
const P=s=>s.match(/[\\d.]+/g).map(Number);const bad=[];let n=0,min=99;
for(const e of document.querySelectorAll('body *')){ if(![...e.childNodes].some(t=>t.nodeType==3&&t.textContent.trim()))continue; if(!e.checkVisibility()||e.closest('dialog,.skip,.sr,[disabled]'))continue;
let b=e,bg=[255,255,255];if(e.matches('.ic b'))bg=[158,185,218];else while(b){const c=P(getComputedStyle(b).backgroundColor);if(c.length<4||c[3]==1){bg=c;break}b=b.parentElement}
const s=getComputedStyle(e);let f=P(s.color);if(f.length>3)f=f.slice(0,3).map((v,i)=>v*f[3]+bg[i]*(1-f[3]));const x=L(f),y=L(bg.slice(0,3)),r=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);n++;min=Math.min(min,r);
const big=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&s.fontWeight>=700);if(r<(big?3:4.5))bad.push([e.textContent.trim().slice(0,20),r.toFixed(2)])}return{n,min:min.toFixed(2),bad}}'''
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome')
    def page(**k):
        c=b.new_context(**k); live or c.route(url+'**',serve); return c,c.new_page()
    for w,h in [(1366,768),(1920,1080),(1024,768),(820,1180),(390,844),(320,640)]:
        c,g=page(viewport={'width':w,'height':h}); logs=[];fails=[];ext=[]
        g.on('console',lambda m:logs.append(m.text) if m.type in('error','warning') else 0); g.on('pageerror',lambda e:logs.append(str(e)))
        g.on('response',lambda r:fails.append(r.url) if r.status>=400 else 0); g.on('request',lambda r:ext.append(r.url) if not r.url.startswith((url,'data:')+FONTS) else 0)
        g.goto(url); g.wait_for_timeout(900); g.screenshot(path=f'{out}/v{w}.png')
        if w>=1366:
            vis=g.evaluate("['.display','.lead','.purpose','.evi li:first-child a','.evi li:last-child a','.cutout','.fold:last-child .nm'].map(s=>[s,Math.round(document.querySelector(s).getBoundingClientRect().bottom)])")
            ok(f'{w}x{h} 첫 화면에 소개·활동·근거가 모두 보임',all(v<=h for _,v in vis),str(vis))
        bad=[]
        for t in TABS:
            g.evaluate(f"document.querySelector('#tab-{t}').click();document.querySelectorAll('details').forEach(d=>d.open=true)"); g.wait_for_timeout(350)
            if g.evaluate("document.documentElement.scrollWidth>innerWidth"): bad.append(t)
            cut=g.evaluate("[...document.querySelectorAll('main *')].filter(e=>e.checkVisibility()&&!e.closest('.sr,svg,.cutout,.deck ol,.tw')&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1)).map(e=>e.className||e.tagName)")
            if cut: bad.append((t,cut[:4]))
            if w in(1366,390):
                r=g.evaluate(CON); ok(f'{w} 탭 {t} 글자 대비',not r['bad'],f"{r['n']}개 요소, 최저 {r['min']} {r['bad']}")
        ok(f'{w}px 가로 넘침 0(탭 6개, 모두 펼침)',not bad,str(bad))
        g.evaluate("document.querySelectorAll('[loading]').forEach(i=>i.loading='eager')"); g.wait_for_timeout(900)
        for _ in range(60):
            if g.evaluate("[...document.images].filter(i=>!i.closest('dialog')).every(i=>i.complete)"): break
            g.wait_for_timeout(500)
        br=g.evaluate("[...document.images].filter(i=>!i.closest('dialog')&&!(i.complete&&i.naturalWidth)).map(i=>i.src)")
        rt=g.evaluate("[...document.images].filter(i=>i.hasAttribute('width')&&Math.abs(i.naturalWidth/i.naturalHeight-i.getAttribute('width')/i.getAttribute('height'))>.01).map(i=>i.src)")
        ok(f'{w} 이미지 깨짐 0, 비율 일치',not br and not rt,str(br+rt)); ok(f'{w} 콘솔 오류·경고 0, 실패 요청 0, 글꼴 외 외부 요청 0',not logs+fails+ext,str(logs+fails+ext))
        c.close()
    c,g=page(viewport={'width':1366,'height':768},permissions=['clipboard-read','clipboard-write']); g.goto(url); g.wait_for_timeout(500)
    H="[...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].map(h=>+(h.getAttribute('aria-level')||h.tagName[1]))"
    hs=g.evaluate(H); ok('제목 순서(h1 하나, 단계 건너뜀 없음)',hs.count(1)==1 and all(y-x<=1 for x,y in zip(hs,hs[1:])),f'{len(hs)}개')
    ids=g.evaluate("[...document.querySelectorAll('a[href^=\"#\"]')].filter(a=>!document.getElementById(a.hash.slice(1))).map(a=>a.hash)"); ok('페이지 안 링크 대상 존재',not ids,str(ids))
    ok('id 중복 없음, 모든 이미지 alt 속성',g.evaluate("new Set([...document.querySelectorAll('[id]')].map(e=>e.id)).size==document.querySelectorAll('[id]').length&&[...document.images].every(i=>i.hasAttribute('alt'))"))
    seq=[];nofocus=[]
    for i in range(150):
        g.keyboard.press('Tab'); r=g.evaluate("(()=>{const e=document.activeElement;if(e==document.body)return null;const s=getComputedStyle(e);return[(e.getAttribute('aria-label')||e.innerText||'').replace(/\\s+/g,' ').slice(0,16),s.outlineStyle!='none'&&parseFloat(s.outlineWidth)>=2]})()")
        if r is None: break
        seq.append(r[0])
        if not r[1]: nofocus.append(r[0])
    ok('Tab으로 끝까지 이동, 초점 표시 항상 보임',seq[0].startswith('프로젝트로') and seq[-1].upper().startswith('BACK') and not nofocus,f'{len(seq)}곳, 처음 {seq[:3]}, 끝 {seq[-1]}, 초점없음 {nofocus}')
    g.focus('#tab-forecasting'); g.keyboard.press('ArrowRight'); ok('탭: 화살표 이동',g.evaluate("document.querySelector('#p-analytics').checkVisibility()&&document.activeElement.id=='tab-analytics'&&document.activeElement.getAttribute('aria-selected')=='true'"))
    g.keyboard.press('End'); a=g.is_visible('#p-license'); g.keyboard.press('Home'); ok('탭: End와 Home',a and g.is_visible('#p-forecasting'))
    ok('모든 사진에 보이는 설명이 있고 같은 사진이 두 번 나오지 않음',*g.evaluate('''()=>{const f=[...document.querySelectorAll('figure.fig')],s=f.map(x=>x.querySelector('img').getAttribute('src'));
      const bad=f.filter(x=>!x.querySelector('figcaption')?.textContent.trim()||getComputedStyle(x.querySelector('figcaption')).opacity!=1).map((x,i)=>s[i]),dup=s.filter((x,i)=>s.indexOf(x)!==i);return [!bad.length&&!dup.length,f.length+'장 '+bad.concat(dup)]}'''))
    ok('그래프와 화면 이미지는 잘리지 않음(object-fit: contain)',g.evaluate("[...document.querySelectorAll('.zoom img')].every(i=>getComputedStyle(i).objectFit=='contain')"))
    bad=[]
    for t in TABS:
        g.click('#tab-'+t)
        for i in range(g.locator(f'#p-{t} summary').count()):
            s=g.locator(f'#p-{t} summary').nth(i); st=lambda: s.evaluate('e=>e.parentElement.open')
            s.focus(); g.keyboard.press('Enter'); x=st(); g.keyboard.press('Space'); y=st(); s.click(); z=st()
            if (x,y,z)!=(True,False,True): bad.append((t,i,x,y,z))
            s.click()
    ok('펼치기 전부: Enter로 열고 Space로 닫고 클릭으로 열기',not bad,f"{g.locator('summary').count()}개 {bad}")
    g.click('#tab-visualization'); d=g.locator('#c-heat .deck'); d.scroll_into_view_if_needed(); nx=d.locator('[data-d="1"]')
    n=[]
    for i in range(3): nx.focus(); g.keyboard.press('Enter'); g.wait_for_timeout(700); n.append(d.locator('.n').inner_text())
    ok('자료 넘기기: 쪽수 표시, 마지막에서 멈춤, 초점 유지',n==['2 / 4','3 / 4','4 / 4'] and nx.is_disabled() and g.evaluate("document.activeElement.matches('.deck-bar button')"),str(n))
    ok('자료 넘기기: 마지막 장이 실제로 보임',g.evaluate("(()=>{const o=document.querySelector('#c-heat .deck ol').getBoundingClientRect(),l=document.querySelector('#c-heat .deck li:last-child').getBoundingClientRect();return Math.abs(o.left-l.left)<10})()"))
    z=d.locator('.zoom').last; z.focus(); g.keyboard.press('Enter'); g.wait_for_timeout(300); o=g.evaluate("lb.open&&lb.contains(document.activeElement)"); t1=g.inner_text('#lb p'); g.keyboard.press('ArrowLeft'); t2=g.inner_text('#lb p'); g.screenshot(path=f'{out}/lb.png'); g.keyboard.press('Escape'); ok('크게 보기: Enter 열기, 화살표 넘기기, Esc 닫기, 초점 복귀',o and t1!=t2 and g.evaluate("!lb.open&&document.activeElement.matches('#c-heat .zoom')"),t1+' → '+t2)
    for hsh,q in [('#p-security',"#p-security"),('#c-credit',"#c-credit .body"),('#c-dorm','#c-dorm .body')]:
        g.goto('about:blank'); g.goto(url+hsh); g.wait_for_timeout(1500); ok(f'주소 {hsh}로 바로 열기',g.is_visible(q) and g.evaluate("scrollY>500"))
    bad=[]
    for i,t in enumerate(TABS):
        g.goto('about:blank'); g.goto(url); g.locator('#desk .fold').nth(i).click(); g.wait_for_timeout(1300)
        y=g.evaluate("Math.round(document.querySelector('.panels').getBoundingClientRect().top-document.querySelector('.tabs-wrap').getBoundingClientRect().bottom)")
        if not g.is_visible('#p-'+t) or abs(y)>3: bad.append((t,y))
    ok('첫 화면 폴더 여섯 개 → 해당 탭',not bad,str(bad))
    g.click('#copy'); g.wait_for_timeout(200); ok('이메일 복사',g.evaluate("navigator.clipboard.readText()")=='ohsumin7338@naver.com' and '복사했습니다' in g.inner_text('#copied'))
    c.close()
    c,g=page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True); g.goto(url); g.tap('.burger'); g.wait_for_timeout(300); a=g.is_visible('#nav a'); g.screenshot(path=f'{out}/menu.png'); g.keyboard.press('Escape'); g.wait_for_timeout(400); ok('모바일 메뉴: 열기, Esc 닫기, 초점 복귀',a and not g.is_visible('#nav a') and g.evaluate("document.activeElement.className=='burger'"))
    sm=g.evaluate("[...document.querySelectorAll('button,.tab,.select,summary,.fold')].filter(e=>e.checkVisibility()).map(e=>[e.className,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<40)"); ok('모바일 버튼 높이 40px 이상',not sm,str(sm)); c.close()
    c,g=page(reduced_motion='reduce',viewport={'width':1366,'height':768}); g.goto(url); g.wait_for_timeout(400)
    ok('움직임 줄이기: CSS',g.evaluate("getComputedStyle(document.documentElement).scrollBehavior=='auto'&&getComputedStyle(document.querySelector('.fold')).transitionDuration=='0s'&&getComputedStyle(document.querySelector('#contact .reveal')).opacity==1"))
    y=g.evaluate("(()=>{document.querySelector('#desk .fold').click();return [scrollY,Math.round(document.querySelector('.panels').getBoundingClientRect().top)]})()"); ok('움직임 줄이기: JS 스크롤도 즉시 이동',y[0]>300,str(y)); c.close()
    c,g=page(java_script_enabled=False,viewport={'width':390,'height':844}); g.goto(url); ok('스크립트 꺼짐: 여섯 분야와 메뉴가 모두 보임',all(g.is_visible(x) for x in ['#p-'+t for t in TABS]+['#nav','#contact .c-card'])); c.close()
    c,g=page(viewport={'width':1366,'height':768}); sent[0]=0; g.goto(url); g.wait_for_timeout(1000); live or print('INFO 첫 화면에서 불러온 용량 KB(글꼴 제외)',sent[0]//1024); c.close()
    b.close()
print(sum(x[1] for x in R),'/',len(R))
sys.exit(not all(x[1] for x in R))
