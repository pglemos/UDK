import json,datetime,collections,statistics as st
from aud1 import W,B,race,h
from final import R,drv,slug
def campos(raw):
  b=bytes.fromhex(raw);i=0;o={}
  while i+1<len(b):
    t,l=b[i],b[i+1]; o.setdefault(t,int.from_bytes(b[i+2:i+2+l],'little')); i+=2+l
  return o
print('\n=== 1. integridade do registro bruto')
print('linha sem transponder:',[ {k:(v if k!='raw' else v[:60]) for k,v in b.items()}|{'hora':h(b['wallMs'])} for b in W if not b.get('transponder')])
print('fora da bateria:',[(h(b['wallMs']),b['kart'],b['result']) for b in W if b.get('result')=='sem-bateria'])
V=[b for b in W if b.get('transponder')]; num=[(b['seq'],b) for b in V]; g=[(h(a['wallMs']),a['seq'],c['seq']) for a,c in zip(V,V[1:]) if c['seq']-a['seq']!=1]
# numero de passagem do proprio decoder
ids=[]
for b in V:
  f=campos(b['raw'][18:])
  ids.append(f.get(1))
gaps=[(h(a['wallMs']),h(c['wallMs']),y-x) for a,c,x,y in zip(V,V[1:],ids,ids[1:]) if x and y and y-x!=1]
print('seq com salto:',len(g),g[:6],'| numeracao do decoder com salto:',len(gaps),gaps[:10])
print('=== 2. decoder x relogio do computador'); dd=[]
bk=collections.defaultdict(list)
for b in V:
  if b['result']=='counted' and b['sessionId']==race['id']: bk[b['kart']].append(b)
for k,v in bk.items():
  for a,c in zip(v,v[1:]): dd.append((abs((c['decoderTimeMs']-a['decoderTimeMs'])-(c['wallMs']-a['wallMs'])),k,h(c['wallMs'])))
print('maior diferenca (ms):',sorted(dd)[-3:],'| media',round(st.mean(x[0] for x in dd),1))
print('=== 3. sistema x bruto')
for c in race['competitors']:
  x=[y['decoderTimeMs'] for y in c['crossings'] if not y.get('deleted')]; r=[y['decoderTimeMs'] for y in bk[c['kart']]]
  if x!=r: print('  DIFERENTE',c['kart'],c['name'],len(x),len(r),[h(y['wallMs'])+'/'+str(y.get('source')) for y in c['crossings'] if y['decoderTimeMs'] not in r][:5])
print('  (so aparecem diferencas)')
print('=== 4. volta a volta')
for x in R:
  v=bk[x['kart']]; L=[(i+1,(c['decoderTimeMs']-a['decoderTimeMs'])/1000,h(c['wallMs'])) for i,(a,c) in enumerate(zip(v,v[1:]))]
  norm=[t for _,t,_ in L if t<90]; m=st.median(norm); P=[(n,t) for n,t,_ in L if t>240]; pn={n for n,_ in P}
  od=[(n,round(t,3),hh,'antes do box' if n+1 in pn else 'apos box' if n-1 in pn else '') for n,t,hh in L if (t>m+6 and t<240) or t<m-3]
  t0=(v[0]['decoderTimeMs']-0); print(f"{x['pos']:>2} {x['kart']:>3} {drv[x['slug']][0]:<26} voltas {len(L)} mediana {m:.3f} box {[f'{int(t//60)}:{t%60:06.3f} (v{n})' for n,t in P]} {'DSQ' if x['dsq'] else ''} | fora do padrao: {od}")
