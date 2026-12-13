import json,re,unicodedata,datetime
from calc import *
norm=lambda s: re.sub(r' +',' ',re.sub(r'[^a-z ]',' ',unicodedata.normalize('NFD',re.sub(r'\s*-\s*I+$','',s.strip())).encode('ascii','ignore').decode().lower())).strip()
ALIAS={'saulo chagas vieira':'saulo-vieira','arthur ferreira':'arthur-henrique','bernardo ferreira duarte santos':'bernardo-ferreira-duarte','enzo neves camara':'enzo-camara','renato de oliveira ribeiro':'renato-oliveira','agenor junior':'agenor-jr','marcos felipe lomanto':'marcos-felipe','gabriel nogueira fernandes':'gabriel-fernandes','fael werner':'raphael-werner','wesley almeida cardoso':'wesley-cardoso','marcelo henrique aguiar marques':'marcelo-marques','flavio victor camara':'flavio-camara','toninho da prata silveira':'toninho-da-prata','pedro guilherme lemos teixeira':'pedro-guilherme'}
byn={norm(v[0]):k for k,v in drv.items()}
def slug(n): n=norm(n); return ALIAS.get(n) or byn[n]
cross={c['kart']:sorted([x for x in c['crossings'] if not x.get('deleted')],key=lambda x:x['wallMs']) for c in raw['competitors']}
def pits(k): return [x['lapMs'] for x in cross[k] if x.get('lapMs') and x['lapMs']>240000]
R=[]
for r in race['standings']:
  R.append(dict(slug=slug(r['name']),kart=r['kart'],pos=r['position'],voltas=r['laps'],mv=r['bestLapMs'],dsq=r['desclassificado'],adv=r['advertencias'],pen=r['penaltyMs'],pits=pits(r['kart']),gapMs=r['gapMs'],gapL=r['gapLaps']))
pole=slug(min([t for t in tom['standings'] if t['bestLapMs'] and not t['name'].startswith('Kart ')],key=lambda t:t['bestLapMs'])['name'])
pt=lambda p: {1:150,2:145,3:142,4:140,5:138}.get(p,143-p)
def etapa(extra=(),perda=20):
  L=[dict(x) for x in R]
  for x in L:
    if x['slug'] in extra: x['dsq']=True
  ok=[x for x in L if not x['dsq']]; nd=[x for x in L if x['dsq']]
  for i,x in enumerate(ok): x['pos']=i+1
  for i,x in enumerate(nd): x['pos']=len(ok)+i+1
  mv=min(ok,key=lambda x:x['mv'])['slug']; bp=min((p,x['slug']) for x in ok for p in x['pits'] if p>=300000 and len([q for q in x['pits'] if q>=300000])>=2)
  for x in ok+nd:
    t=[];p=0 if x['dsq'] else pt(x['pos'])
    if x['dsq']: p-=perda; t.append('DSQ'+(f' -{perda}' if perda else ''))
    else:
      if x['slug']==pole: p+=1;t.append('pole +1')
      if x['slug']==mv: p+=1;t.append('volta +1')
      if x['slug']==bp[1]: p+=10;t.append('box +10')
      if x['adv']==1: p-=10;t.append('-10')
    x['pts']=p;x['tags']=t
  return ok+nd,bp
def camp(L):
  P5=P+[('5a','E',{x['slug']:(x['pts'],x['pos'],'') for x in L})]
  return tabela([(a,bool(b),c) for a,b,c in P5])
if __name__=='__main__':
  # ordem bruta: voltas e hora da última passagem (+5 s do Bráulio)
  b=sorted([(-(len(v)-1),v[-1]['wallMs']+next(x['pen'] for x in R if x['kart']==k),k) for k,v in cross.items() if not next(x['dsq'] for x in R if x['kart']==k)])
  print('ordem pelo decoder igual a do sistema:',[k for *_,k in b]==[x['kart'] for x in R if not x['dsq']])
  print('diferenca lapMs x decoder >5ms:',sum(1 for v in cross.values() for a,c in zip(v,v[1:]) if c.get('lapMs') and abs((c['decoderTimeMs']-a['decoderTimeMs'])-c['lapMs'])>5))
  val=sorted([(p,x['slug']) for x in R for p in x['pits'] if p>=300000])[:6]; print('pole',pole,'| paradas mais proximas',val)
  print('irregulares:',[(x['slug'],[round(p/1000,3) for p in x['pits']],'DSQ' if x['dsq'] else 'SEM PUNICAO') for x in R if len([p for p in x['pits'] if p>=300000])<2])
  for tit,ex,per in (('A) como lançado, preta -20',(),20),('B) como lançado, preta 0',(),0),('C) Vitor também preta -20',('vitor-hugo',),20)):
    L,bp=etapa(ex,per);T=camp(L);print('\n###',tit,'| box',bp)
    if tit[0]!='B':
      for x in L: print(x['pos'],drv[x['slug']][0],drv[x['slug']][1][:3],x['pts'],x['tags'])
    for c in ('insanos','rapidos'): print(c.upper(),' · '.join(f"{i+1} {v['nome']} {v['net']}" for i,(k,v) in enumerate(rank(T,c))[:14] if True) if False else ' · '.join(f"{i+1} {kv[1]['nome']} {kv[1]['net']}" for i,kv in list(enumerate(rank(T,c)))[:24]))
