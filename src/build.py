# Rebuild index.html from src: markup.html + app.js (template) and engine.js + xltpl.json + xlexport.js (bundled asset).
# Usage: python3 src/build.py   (rewrites index.html in the repo root, using the current index.html as the runtime shell)
import re,json,base64,gzip,sys
import os
SRC=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(SRC); base=open(os.path.join(ROOT,'index.html'),encoding='utf-8').read()
out=sys.argv[1] if len(sys.argv)>1 else os.path.join(ROOT,'index.html')
T=json.loads(re.search(r'<script type="__bundler/template">(.*?)</script>',base,re.S).group(1))
OPEN='<script type="text/x-dc" data-dc-script="">'; i=T.find(OPEN); j=T.find('</script>',i); k=T.find('</helmet>')
T2=T[:k]+open(SRC+'/markup.html').read()+OPEN+open(SRC+'/app.js').read()+T[j:]
s=base
m=re.search(r'(<script type="__bundler/template">)(.*?)(</script>)',s,re.S)
enc=json.dumps(T2).replace('</','<\\u002F')
g=m.group(2); lead=g[:len(g)-len(g.lstrip())]; trail=g[len(g.rstrip()):]
s=s[:m.start(2)]+lead+enc+trail+s[m.end(2):]
mm=re.search(r'(<script type="__bundler/manifest">)(.*?)(</script>)',s,re.S); man=json.loads(mm.group(2))
eng=open(SRC+'/engine.js','rb').read()+b'\n;window.MarsonsXLT='+open(SRC+'/xltpl.json','rb').read()+b';\n'+open(SRC+'/xlexport.js','rb').read()
man['270ad567-34c8-4dba-9d7c-5dc6245ad149']['data']=base64.b64encode(gzip.compress(eng,mtime=0)).decode()
s=s[:mm.start(2)]+json.dumps(man,separators=(',',':'))+s[mm.end(2):]
import os; os.makedirs(os.path.dirname(out),exist_ok=True); open(out,'w',encoding='utf-8').write(s); print('built',out,len(s))
