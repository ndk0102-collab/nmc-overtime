# 홈페이지판 만들기: 관리 프로그램의 도면 화면(sketchbook/index.html)에서 로그인 · 저장 서버 · 공사 · 물량 산출 · 3D 링크를 빼고, 홈페이지의 프로젝트 등록 문을 답니다.
# 쓰임: python3 mkpub.py 원본.html 나갈.html [--raw]     (--raw = 줄이지 않은 것도 .raw.html 로 남김)
import re, sys, os, subprocess, json
HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = sys.argv[1], sys.argv[2]
s = open(SRC, encoding='utf-8').read()
def rd(f): return open(os.path.join(HERE, 'src', f), encoding='utf-8').read()
def hist():   # 작업 기록: 이 브라우저에만 남기는 판. hist.js 가 없으면 원본 토막에서 달라진 곳만 적은 hist.json 으로 되살림
    p = os.path.join(HERE, 'src', 'hist.js')
    if os.path.exists(p): return open(p, encoding='utf-8').read()
    A = s[s.index('var NMCH = (() => {'):s.index('// ── 화면 끌기:')].split('\n'); o = []
    for q in json.loads(rd('hist.json')): o += A[q[0]:q[1]] if isinstance(q, list) else q.split('\n')
    return '\n'.join(o)
def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, ('바꿀 자리 수가 다름', c, n, a[:120])
    s = s.replace(a, b)
def cut(a, b, put='', keep_b=True):   # a 부터 b 앞까지 들어냄
    global s
    assert s.count(a) == 1, ('시작', s.count(a), a[:100])
    i = s.index(a); j = s.index(b, i + len(a)) + (0 if keep_b else len(b))
    s = s[:i] + put + s[j:]
def rex(p, b, n=1, f=re.S):
    global s
    s, c = re.subn(p, b, s, flags=f)
    assert c == n, ('정규식', c, n, p[:120])
def fn(name):   # 함수 글 그대로
    i = s.index('function ' + name + '(')
    if s[i-6:i] == 'async ': i -= 6
    j = s.index('{', s.index(')', i)); d = 0; q = None; st = []; k = j
    while True:
        c = s[k]
        if q:
            if c == '\\': k += 2; continue
            if q == '`' and c == '$' and s[k+1] == '{': st.append(d); d += 1; q = None; k += 2; continue
            if c == q: q = None
        elif c in '"\'`': q = c
        elif c == '{': d += 1
        elif c == '}':
            d -= 1
            if st and st[-1] == d: st.pop(); q = '`'
            elif d == 0: return s[i:k+1]
        k += 1

# ───────────────────────── 1. 머리
rep('<meta name="robots" content="noindex, nofollow">\n', '')
rep('<title>NMC 도면</title>', '<title>NMC 스케치북</title>')
rep('<meta name="description" content="설계 도면(DXF) 위에 놀이터·산책로 바닥 색을 직접 깔아 보고, 문양과 놀이기구를 놓고, 구역별·색상별 면적을 바로 뽑는 (주)남명 스케치북입니다.">',
    '<meta name="description" content="설계 도면(DWG·DXF·PDF·그림) 위에 놀이터·산책로 바닥 색을 직접 깔아 보고, 문양과 놀이기구를 놓고, 구역별·색상별 면적과 시공 치수도를 바로 뽑는 (주)남명 스케치북입니다.">')
rep('<meta property="og:description" content="DXF 도면을 열어 불필요한 선을 정리하고, 구역마다 22색 배합을 깔고, 문양·놀이기구를 놓고, 면적표까지 한 번에.">',
    '<meta property="og:description" content="DWG·PDF 도면을 열어 불필요한 선을 정리하고, 구역마다 22색 배합을 깔고, 문양·놀이기구를 놓고, 면적표와 치수도까지 한 번에.">')
cut('<script src="../nav.js"></script>', '</head>')

rep('</style>\n</head>', '#gateDlg { max-width: min(94vw, 590px); }\n</style>\n</head>')

# ───────────────────────── 2. 위쪽 줄
rep('<header id="top" data-nmc-slot data-nmc-hub="../pj.html" data-nmc-hub-name="프로젝트" data-nmc-cls="btn">', '<header id="top">')
rex(r'<a class="brand" href="\.\./manage\.html".*?<span class="nm">NMC</span> 도면</a>', '<div class="brand"><span class="nm">NMC</span> 스케치북</div>')
cut('    <button class="dwchip" id="dwChip"', '    <div class="tb">')
rep('title="프로그램에 저장한 도면 목록을 엽니다"', 'title="저장해 둔 스케치 파일(.nmc.json)을 엽니다"')
rep('title="프로그램에 저장합니다 (Ctrl+S) · 파일로 받으려면 Shift 를 누른 채 누르십시오"', 'title="스케치 파일(.nmc.json)로 저장합니다 (Ctrl+S). 「열기」로 다시 열어 이어서 하실 수 있습니다"')
rex(r'      <button class="btn" id="bSaveAs".*?</button>\n', '')
rex(r'      <button class="btn" id="bLink3d".*?</button>\n', '')
rep('A3 가로. 1쪽 도면과 구역별 배합 · 실 소요수량, 이어서 시공 치수도와 문양 치수도(길이 · 지름 · 모눈), 칼라칩 발주 포대수, 면별 면적', 'A3 가로. 1쪽 도면과 구역별 배합 · 면적, 이어서 시공 치수도와 문양 치수도(길이 · 지름 · 모눈), 면별 면적')
rep('    <div id="siBar" role="group" aria-label="저장한 시안" hidden></div>\n', '')
rep('밖으로 나간 부분은 흐리게 보입니다. 칼라칩 포 수의 기준값은 공사 화면 「물량 산출 기준」에서 읽어 옵니다.', '밖으로 나간 부분은 흐리게 보입니다. 시공 소요량은 현장 두께와 기준에 따라 산정해 주십시오.')

# ───────────────────────── 3. 시작 창
rep('<small>회사 · 집 어느 컴퓨터에서 열어도 같은 작업이 보입니다</small><small class="wsync" id="wSync"></small>', '<small>이 컴퓨터의 이 브라우저에서 하시던 작업입니다</small>')
rep('      <small id="wPv" role="status"></small>\n', '')
rep('<button class="btn" id="wSaved" type="button">저장한 도면 열기</button>', '<button class="btn" id="wSaved" type="button">저장한 스케치 파일 열기</button>')
rep('수정하는 즉시 면적표가 바로 나옵니다.</p>', '수정하는 즉시 면적표가 바로 나옵니다. 도면은 이 창(내 컴퓨터) 안에서만 읽습니다.</p>')

# ───────────────────────── 4. 서버에 저장하는 창들
cut('  <dialog id="dwSave" class="dwd">', '  <dialog id="histDlg">')
cut('  <dialog id="syDlg">', '  <dialog id="dxfDlg">')
rep('placeholder="단계 이름 (예: 1차 시안, 거래처 보내기 전)"', 'placeholder="단계 이름 (예: 1차 시안, 색 바꾸기 전)"')
rex(r'<label class="hdev".*?</label>', '')

# ───────────────────────── 5. 상상 펼치기
rep('그림을 누르면 크게 보면서 색과 배치를 바꿀 수 있습니다. 마음에 드는 도안은 「담기」를 눌러 두었다가 한 번에 시안으로 저장하십시오.', '그림을 누르면 크게 보면서 색과 배치를 바꿀 수 있습니다.')
rep('              <button class="btn" id="imPickB" type="button" aria-pressed="false">시안으로 담기</button>\n', '')
rex(r'        <div id="imPk" hidden>.*?\n        </div>\n', '')

# ───────────────────────── 6. 사용 설명서
rep('줄인 만큼 면적과 발주 수량도 다시 계산됩니다.', '줄인 만큼 면적도 다시 계산됩니다.')
rep('인쇄 · PDF · 그림 · 3D · 3D 링크에는', '인쇄 · PDF · 그림 · 3D 에는')
rex(r'            <li><b>시안 여러 개를 링크 하나로 보내기</b>.*?(?=          </ol>)', '')
cut('            <li>「면적」 탭: 면별 · 구역별 · 색상별 면적이 바로 계산됩니다.', '          </ol>\n', '''            <li>「면적」 탭: 면별 · 구역별 · 색상별 면적과 비율이 바로 계산됩니다. <span class="ui">표 복사</span>를 누르고 엑셀에 붙여 넣으십시오.</li>
            <li><span class="ui">작업 기록</span> 수정하는 즉시 이 컴퓨터의 이 브라우저에 자동 저장됩니다. 시작할 때 · 2분마다 · 큰 변경 전 · 다른 단계를 불러오기 전에 중간 단계가 남고, 원하는 때 이름을 붙여 남길 수도 있습니다. 단계를 선택해 <span class="ui">이 단계 불러와 수정</span>을 누르면 그 상태에서 이어서 수정합니다(뒤의 단계는 그대로 남음). 다음에 스케치북을 열면 시작 화면 「이어서 하기」에 나옵니다. 브라우저의 방문 기록을 지우면 함께 지워지므로, 오래 두실 것은 <span class="ui">저장</span>으로 파일을 받아 두십시오.</li>
            <li><span class="ui"><svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4"/><path d="M8 20v-6h8v6"/></svg>저장</span>(<kbd class="kk">Ctrl</kbd>+<kbd class="kk">S</kbd>) 스케치 파일(.nmc.json)이 내 컴퓨터(다운로드 폴더)에 저장됩니다. 다음에 <span class="ui">열기</span>로 그 파일을 열어 이어서 고칩니다. 파일을 메일로 보내면 받은 분도 스케치북에서 열어 보실 수 있습니다.</li>
            <li><span class="ui">그림</span> PNG 그림 파일 · <span class="ui">PDF</span> 선명한 A3 PDF 파일(1쪽 도면과 구역별 배합 · 면적, 이어서 현장에서 보고 그릴 수 있는 시공 치수도 — 전체 가로 · 세로, 면마다의 길이, 원의 지름 · 반지름, 1 m 모눈 — 와 문양을 하나씩 확대한 문양 치수도, 면별 면적)을 바로 내려받습니다 · <span class="ui">인쇄</span> 도면과 면적표, 시공 치수도 · 문양 치수도를 인쇄합니다.</li>
''')
rep('<div class="tip"><span>면적은 평면 넓이이며 겹친 부분은 위에 있는 것만 셉니다. 칼라칩 무게(밀도) · 포대 기준은 공사 화면의 「물량 산출 기준」에서 바꿉니다.</span></div>',
    '<div class="tip"><span>면적은 평면 넓이이며 겹친 부분은 위에 있는 것만 셉니다. 시공 소요량은 현장 두께와 기준에 따라 산정해 주십시오.</span></div>')
rep('<dd>프로그램(서버)에 저장됩니다. 위쪽 「열기」를 누르면 저장한 도면이 모두 나옵니다. 저장 창에서 「컴퓨터에 파일로 받기」를 고르면 다운로드 폴더에 「이름.nmc.json」으로 받습니다.</dd>',
    '<dd>브라우저의 다운로드 폴더에 「이름.nmc.json」으로 저장됩니다. 위쪽 「열기」로 다시 엽니다.</dd>')
rep('<dd>「저장」을 누른 도면은 회사 프로그램(관리자 로그인)의 「저장한 도면」에 들어갑니다. 저장을 누르지 않은 작업도 「작업 기록」에 자동으로 남아, 다른 컴퓨터에서 이어서 하실 수 있습니다.</dd>',
    '<dd>아닙니다. 도면은 이 창 안에서만 읽히고, 저장과 작업 기록도 내 컴퓨터에만 남습니다.</dd>')
rep('도면 파일을 읽는 일은 이 창(내 컴퓨터) 안에서 하고, 저장한 도면과 작업 기록만 회사 프로그램(서버)에 들어갑니다.', '도면은 이 창(내 컴퓨터) 안에서만 읽히고 어디에도 올라가지 않습니다.')

# ───────────────────────── 7. 여는 문(프로젝트 등록 · 인증번호) — 홈페이지에 있던 그대로
cut('<dialog id="gateDlg">', '<script>(()=>{', rd('gate.html'))

# ───────────────────────── 8. 스크립트: 서버를 쓰는 토막을 들어내고 빈 이름만 남김
j0 = s.index('<script>(()=>{')
keep = fn('nmcRoom') + '\n' + fn('nmcNoBox') + '\n'
cut('/* ── 2026-12-26 3D 링크 ── 보내는 것은', '/* 도안 만들기. 따로 도는 계산 창')
cut('/* ── 2026-12-25 13:36 지시:', '/* ── 그림 도면에서 선 따기 ──', rd('stub.js') + keep)
cut('/* ── 2026-12-26 시안 링크 ──', 'var NMC_PDF_K=')
cut('/* NMC 도면 · 공사 프로젝트 연결 2판', 'window.NMC.hist=NMCH;window.NMC.pj=NMCP;', 'window.NMC.hist=NMCH;')
rep('window.NMC.hist=NMCH;window.NMC.pj=NMCP;', 'window.NMC.hist=NMCH;')
cut('/* NMC 스케치북 · 작업 기록 (NMC 통합', '// ── 화면 끌기:', hist())
q0 = s.index('/* ── 2026-12-25 23:52 ──'); assert 'var nmcQD=null' in s[q0:q0+1200]
cut('/* ── 2026-12-25 23:52 ──', '/* ── 2026-12-26 PDF 1쪽:', rd('qty.js'))

# 본체에서 부르던 자리
rep('nmcDwSet(null),nmcLs.pts=[]', 'nmcLs.pts=[]')
rep('p.qt=nmcQIn(t.qt),p.sh=nmcShIn(t.sh),', 'p.qt=null,p.sh=null,')
rep('let s=nmcQHtml(e)+nmcPcHtml(e)+', 'let s=nmcPcHtml(e)+')
rep('e.push(...nmcQTxt(t),...nmcPcTxt(t));', 'e.push(...nmcPcTxt(t));')
rep('t.altKey?nmcSiAs():nmcDwBtn(t.shiftKey);', 'nmcSaveF();')
rep('P("bSave").addEventListener("click",t=>nmcDwBtn(t.shiftKey));', 'P("bOpen").addEventListener("click",()=>P("fJson").click());P("wSaved").addEventListener("click",()=>P("fJson").click());P("bSave").addEventListener("click",nmcSaveF);')
rep(',P("bLink3d").addEventListener("click",nmcShOpen);', ';')
rep('for(let b of["areaBox","qtForm"])for(let k of["click","change"])P(b).addEventListener(k,nmcQTap);P("qtX").addEventListener("click",()=>P("qtDlg").close());P("qtGo").addEventListener("click",nmcQGo);', '')
rex(r'if\(nmcDw&&p\.dirty&&!window\.confirm\(`「\$\{nmcDw\.name\}」[^`]*`\)\)return!1;', '')
rep('(!(NMCH&&NMCH.safe())||nmcDw)&&(t.preventDefault()', '!(NMCH&&NMCH.safe())&&(t.preventDefault()')
rep('nmcQOk()||!(Zo().total>0)||(ft("발주 수량 기준을 불러오는 중입니다…"),await nmcQReady(6e3));', '')
rep('넣기 전에는 면적과 발주 수량이 정해지지 않습니다', '넣기 전에는 구역마다의 면적이 정해지지 않습니다')
rep('${nmcGzHtml(e)}${nmcQPrint(e)}${nmcPcPrint(e)}', '${nmcGzHtml(e)}${nmcPcPrint(e)}')
rep('전체 면적을 넣으시면 구역마다의 ㎡와 칼라칩 발주 수량이 나옵니다.', '전체 면적을 넣으시면 구역마다의 ㎡가 나옵니다.')
rex(r',\{ko:"배합 시뮬레이션",title:"[^"]*",fn:\(\)=>window\.open\("\.\./mix\.html\?m="\+.*?"_blank","noopener"\)\}', '')
rep('d:"면별 · 구역별 면적과 칼라칩 발주 수량(색별 포 수, 구역별 배합과 포 수)이 바로 계산됩니다. 「표 복사」로 엑셀에 붙일 수 있습니다."', 'd:"면별 · 구역별 · 색상별 면적과 비율이 바로 계산됩니다. 「표 복사」로 엑셀에 붙일 수 있습니다."')
rep('d:"「저장」은 프로그램에 저장하고, 「다른 이름으로 저장」은 시안 2 · 시안 3처럼 따로 남깁니다. 어느 컴퓨터에서나 「열기」로 다시 엽니다. 「인쇄·PDF」는 도면과 발주 수량을 뽑습니다."', 'd:"「저장」은 내 컴퓨터에 스케치 파일로 받습니다. 다음에 「열기」로 이어서 고칩니다. 「인쇄」 · 「PDF」는 도면과 면적표, 시공 치수도를 뽑습니다."')
rep('"(주)남명 · NMC 도면"', '"(주)남명 · NMC 스케치북"')
rep('nmcSiMark(s);let t=c.querySelector(".t");', 'let t=c.querySelector(".t");')
rex(r'let wr=at\("div","propw"\),ck=at\("button","prck",`.*?`\);ck\.type="button";ck\.title="[^"]*";ck\.hidden=!0;ck\.addEventListener\("click",\(\)=>nmcSiPick\(s\)\);wr\.appendChild\(c\);wr\.appendChild\(ck\);box\.appendChild\(wr\);s\.el=c;s\.ck=ck;', 'let wr=at("div","propw");wr.appendChild(c);box.appendChild(wr);s.el=c;')
rep('nmcImFacts(s);nmcSiPkBar();P("imShuf")', 'nmcImFacts(s);P("imShuf")')
rep('nmcSi.done=nmcSi.err="";nmcSi.nm=!1;nmcIm.pkf!==nmcIm.fk&&(nmcIm.pk=[]);nmcIm.pkf=nmcIm.fk;', '')
rep('nmcImCards();nmcSiPkBar()}', 'nmcImCards()}')

# 문: 홈페이지 서버(/api/sketch-gate)에 묻는 예전 것
for n in ('nmcAuthTok', 'nmcGateUi'):
    f = fn(n); rep(f, '')
rex(r'var NMCA=window\.NMC_API\|\|"[^"]*";', '')
for n in ('nmcPost', 'nmcTok', 'nmcSetTok', 'nmcDev'): rep(fn(n), '')
gj = json.loads(rd('gate.json'))
for n in ('wc', 'ih', 'm0', 'g0', 'y0'): rep(fn(n), gj[n])
rex(r'wi=\{revoked:"[^}]*"\}', lambda m: 'wi=' + gj['wi'])
rep('NMCP?NMCP.open():nmcDwStart()}NMC_SHOT&&nmcTok()?x0():kc()?', '}kc()?')
rep('dw:()=>nmcDw,', ''); rep('qt:()=>nmcQCalc(Zo()),qcf:()=>nmcQCf(),qset:nmcQSet,qload:nmcQReady,qr:nmcQr,se:nmcSe,pv:nmcPv,seAdd:nmcSeAdd,seOg:nmcSeOg,', '')

# 시작 창에서 연 파일이면 창을 닫음
rep('Vt("select"),oe(),cn(),ft(`「${p.name}」을(를) 열었습니다`)', 'Vt("select"),oe(),P("welcome").open&&P("welcome").close(),cn(),ft(`「${p.name}」을(를) 열었습니다`)')

# 물량이 들어가던 표: 물량 없이
rex(r'\bQ=nmcQCalc\(A\)', 'Q=null', 3)
rep('${(Q=>Q?` · ${Q.c.top} 칼라칩 ${nmcQi(Q.bags)}포`:"")(nmcQCalc(p.areas))}', '')
rep('/* ── 2쪽: 칼라칩 발주 포대수 ── */\n' + fn('nmcPgTb') + '\n' + fn('nmcPdfOrder') + '\n/* 낱말 단위로 줄 바꿈 */\n' + fn('nmcGzWrap') + '\n', '')
rep('Q=Y.Q', 'Q=null', 2)
i = s.index('function nmcGzList(A,Q){'); rep(s[i:s.index('/* 그림에 쓸 글자의 글꼴을 먼저', i)], rd('gzlist.js'))
rep('nmcGzList(A,Q)', 'nmcGzList(A)', 3)
rep('async function nmcGzFont(A,Q){let t=', 'async function nmcGzFont(A){const Q=null;let t=')
rep('nmcGzFont(A,Q)', 'nmcGzFont(A)')
rep('function nmcGzPlan(A,Q){let{W,H', 'function nmcGzPlan(A){const Q=null;let{W,H')
rep('nmcGzPlan(A,Q)', 'nmcGzPlan(A)', 2)
rep('let c=Y.Q&&Y.Q.c;g.textBaseline', 'const c=null;g.textBaseline')
rep('function nmcPdfFaces(K,A,pg,pn2,R,st,Q){let{c,g', 'function nmcPdfFaces(K,A,pg,pn2,R,st){const Q=null;let{c,g')
rex(r'if\(D\.qw\)\{g\.fillText\("실 소요수량".*?g\.globalAlpha=1;g\.font=nmcF\(700,f\*\.96\)\}', '')
rep('D.qw=q?Math.max(Math.min(q,f*24),W("실 소요수량",1)+f*5.6):0;', 'D.qw=0;')
rep('qp&&mk.push(()=>nmcPdfOrder(K,A,Q,2+dp+mp,pn));', '')

rep('nmcDwAny()', 'nmcHas()', 2)
rep('NMC_GEN&&(nmcPdfPg=pages);', '')
rep('shScene:nmcShSc,', '')

js = s[j0:]
bad = [w for w in ('script.google', 'nmc_pay_token', 'manage.html', 'pj.html', 'login.html', 'mix.html', 'NMC_API', 'nmcPost', 'NMCP', 'nmcDw', 'nmcSe.', 'apiPj', 'stock.call') if w in s]
print('남은 이름:', bad)
if '--raw' in sys.argv: open(OUT.replace('.html', '.raw.html'), 'w', encoding='utf-8').write(s)
# ───────────────────────── 9. 줄이기: 설명 글과 쓰지 않는 함수를 덜어 냄(이름은 바꾸지 않음 — 따로 도는 계산 창에 함수 글을 그대로 넘기는 곳이 있음)
j = s.index('<script>(()=>{') + 8; e = s.index('</script>', j)
code = subprocess.run(['node', os.path.join(HERE, 'min.cjs')], input=s[j:e].encode(), capture_output=True)
if code.returncode: print(code.stderr.decode()[:3000]); sys.exit(1)
m = code.stdout.decode()
assert '</script' not in m
head, tail = s[:j], s[e:]
head = re.sub(r'/\*.*?\*/', '', head[:head.index('</style>')], flags=re.S) + head[head.index('</style>'):]
head = re.sub(r'\n\s*\n+', '\n', head)
s = head + m + tail
bad = [w for w in ('script.google', 'nmc_pay_token', 'manage.html', 'pj.html', 'login.html', 'mix.html', 'NMC_API', 'nmcPost', 'NMCP', 'nmcDw', 'nmcSe.', 'apiPj', 'stock.call', '관리자', '로그인', '발주 포대', '공사 화면', '거래처', '통합 관리') if w in s]
print('줄인 뒤 남은 말:', [(w, s.count(w)) for w in bad])
open(OUT, 'w', encoding='utf-8').write(s)
print('글자 수', len(s))
