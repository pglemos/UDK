from aud2 import *
import io
print('@@@')
def sinal(b): f=campos(b['raw'][18:]); return f.get(5),f.get(6)
for k,n0 in (('144',18),('128',1)):
  v=bk[k]; print('KART',k,'(volta, tempo, hora, forca, leituras)')
  for i in range(n0,n0+9): print('   v',i,round((v[i]['decoderTimeMs']-v[i-1]['decoderTimeMs'])/1000,3),h(v[i]['wallMs']),*sinal(v[i]))
  q=[sinal(b)[1] for b in v]; print('   leituras por passagem min/mediana',min(q),st.median(q))
al=[(sinal(b)[1],b['kart'],h(b['wallMs'])) for x in bk.values() for b in x]; print('passagens mais fracas da prova:',sorted(al)[:8])
# ritmo: quem estava em volta do Lucca entre 12:26 e 12:31
print('--- fim da prova')
lid=bk['110']; ult=lid[-1]['decoderTimeMs']; t60=bk['106'][0]['decoderTimeMs']; t60=min(v[0]['decoderTimeMs'] for v in bk.values())+3600000
print('lider: passagens apos 60:00 ->',[round((b['decoderTimeMs']-t60)/1000,3) for b in lid if b['decoderTimeMs']>t60])
for k,v in bk.items():
  n=[b for b in v if b['decoderTimeMs']>=ult]
  if len(n)!=1: print('  kart',k,'passagens depois da chegada do lider:',len(n),[h(b['wallMs']) for b in v[-3:]])
print('--- melhores voltas'); ml=sorted(((c['decoderTimeMs']-a['decoderTimeMs'])/1000,k,i+1,h(c['wallMs'])) for k,v in bk.items() for i,(a,c) in enumerate(zip(v,v[1:])))[:4]; print(ml)
print('--- advertencia: chegada do 108 e do 162', (bk['162'][-1]['decoderTimeMs']-bk['108'][-1]['decoderTimeMs'])/1000,'s; com +5 =',(bk['162'][-1]['decoderTimeMs']-bk['108'][-1]['decoderTimeMs'])/1000+5)
print('--- tomada'); tj=json.load(open(D0+'raw-2026-12-12-6d06edd1.json')) if False else json.load(open('raw-2026-12-12-6d06edd1.json')); tb=collections.defaultdict(list)
for b in B:
  if b.get('sessionId')==tj['id'] and b.get('result')=='counted': tb[b['kart']].append(b)
q=sorted(((c['decoderTimeMs']-a['decoderTimeMs'])/1000,k,h(c['wallMs'])) for k,v in tb.items() for a,c in zip(v,v[1:])); print(q[:6]); print('112 na tomada',[(round((c['decoderTimeMs']-a['decoderTimeMs'])/1000,3)) for a,c in zip(tb['112'],tb['112'][1:])],'109',len(tb['109']),'131',len(tb['131']),'64',len(tb['64']))
sysb=sorted((r['bestLapMs']/1000,r['kart']) for r in json.load(open('tomada.json'))['standings'] if r['bestLapMs'])[:4]; print('sistema',sysb)
# cenario Lucca com 1 volta a mais
fim={k:(len(v)-1,v[-1]['decoderTimeMs']) for k,v in bk.items()}; alt=dict(fim); alt['144']=(47,fim['144'][1]); ordm=lambda d: [k for k in sorted(d,key=lambda k:(-d[k][0],d[k][1]+(5000 if k=='162' else 0))) if k not in('124','139','132','141')]
print('ordem 17+ atual',ordm(fim)[16:],'| se a volta do Lucca fossem duas',ordm(alt)[16:])
