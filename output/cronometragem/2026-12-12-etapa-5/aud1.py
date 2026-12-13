import json,datetime,collections
D='/Users/pedroguilherme/PROJETOS/UDK/output/cronometragem/2026-12-12-etapa-5/'
h=lambda ms: datetime.datetime.fromtimestamp(ms/1000).strftime('%H:%M:%S.%f')[:-3]
race=json.load(open(D+'raw-2026-12-12-307e8c41.json')); B=[json.loads(l) for l in open(D+'raw-2026-12-12.jsonl') if l.strip()]
print('chaves',B[-1].keys()); ini=race['greenAt']-60000; fim=race['finishedAt']+60000
W=[b for b in B if ini<=b.get('wallMs',b.get('at',0))<=fim]; print('passagens brutas na janela',len(W),collections.Counter(str(b.get('result') or b.get('resultado') or b.get('status')) for b in W))
k=collections.Counter((b.get('transponder'),b.get('kart')) for b in W); print(len(k),k.most_common(50))
v=[b for b in W if b.get('kart')=='115']; print('VITOR kart 115:',len(v))
for a,b in zip(v,v[1:]):
  d=b['decoderTimeMs']-a['decoderTimeMs']
  if d>90000 or d<60000: print('  ',h(a['wallMs']),'->',h(b['wallMs']),'decoder',round(d/1000,3),'relogio',round((b['wallMs']-a['wallMs'])/1000,3),{x:b.get(x) for x in b if x not in('wallMs','decoderTimeMs')})
