import os,json
D=os.path.dirname(os.path.abspath(__file__))
src=open(os.path.join(D,'build.py')).read().split('BASE_CSS')[0]
g={'__file__':os.path.join(D,'build.py')};exec(src,g)
t=open(os.path.join(D,'orbit2.tpl.html')).read()
t=t.replace('__FONTS__',g['FONTS']).replace('__DATA__',json.dumps(g['DATA'])).replace('__FAV__',json.dumps(g['FAV']))
open(os.path.join(D,'orbit2.html'),'w').write(t);print('ok',len(t))
