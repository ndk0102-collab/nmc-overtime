# 홈페이지판 3D 놀이터 화면: 관리 프로그램의 「뒤로」 단추와 메뉴 스크립트만 빼고 그대로
import re, sys
s = open(sys.argv[1], encoding='utf-8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:90]); s = s.replace(a, b)
rep('<script src="../../nav.js"></script>\n', '')
rep('<meta name="robots" content="noindex, nofollow">\n', '')
rep('<div id="tools" data-nmc-slot data-nmc-hub="../" data-nmc-hub-name="스케치북">', '<div id="tools">')
s, c = re.subn(r'      <button class="ib glass" type="button" data-nmc-back.*?</button>\n', '', s, flags=re.S); assert c == 1
rep('href="https://nmckorea.higgsfield.app/playground/" target="_blank" rel="noopener"', 'href="/playground/"')
assert 'nav.js' not in s and 'data-nmc' not in s
open(sys.argv[2], 'w', encoding='utf-8').write(s); print('3D', len(s))
