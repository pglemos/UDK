import json,re,datetime,sys
S=json.load(open('/private/tmp/claude-501/s/632699432138/scratchpad/e3/site.json'))
D='/Users/pedroguilherme/PROJETOS/UDK/output/cronometragem/2026-12-12-etapa-5/'
race=json.load(open(D+'corrida.json'));raw=json.load(open(D+'raw-2026-12-12-307e8c41.json'));tom=json.load(open(D+'tomada.json'))
drv={x['slug']:(x['nome'],c) for c in S['st'] for x in S['st'][c]}
P=[] # provas [(rotulo, endurance, {slug:(pts,pos)})]
for p in S['provas']:
  r={}
  for x in p['rows']:
    c=x['t'].split('|');i=c.index('Volta a volta') if 'Volta a volta' in c else len(c)
    q=c[i-1].replace('−','-'); pts=int(q) if re.fullmatch(r'-?\d+',q) else 0
    pos=int(c[0]) if c[0].isdigit() else 999
    r[x['slug']]=(pts,pos,x['t'])
  P.append((p['cap'],'Endurance' in p['cap'],r))
def tabela(P):
  out={}
  for sl,(nome,cat) in drv.items():
    reg=[];end=0;falta=False;v=0;pod=0;gross=0
    for rot,e,r in P:
      x=r.get(sl)
      pts=x[0] if x else 0
      if e:
        end+=pts; falta=falta or x is None
      else: reg.append(pts)
      gross+=pts
      if x and x[1]==1: v+=1
      if x and x[1]<=3: pod+=1
    reg.sort(); net=end+(sum(reg) if falta else sum(reg[2:]))
    out[sl]=dict(nome=nome,cat=cat,net=net,gross=gross,v=v,pod=pod)
  return out
def rank(T,cat): return sorted([(k,x) for k,x in T.items() if x['cat']==cat],key=lambda k:(-k[1]['net'],-k[1]['v'],-k[1]['pod'],-k[1]['gross'],k[1]['nome']))
if __name__=='__main__':
  T=tabela(P);bad=0
  for c in S['st']:
    for x in S['st'][c]:
      t=T[x['slug']]
      if x['valido']==x['valido'] and x['valido'] is not None and (t['net']!=x['valido'] or t['gross']!=x['bruto']): bad+=1; print('DIF',x['slug'],t['net'],t['gross'],'site',x['valido'],x['bruto'],[ (r.get(x['slug']) or (None,))[0] for _,_,r in P])
  print('negativos no site:',[(k,v['net'],v['gross']) for k,v in T.items() if v['net']<0])
  print('conferidos',sum(len(S['st'][c]) for c in S['st']),'diferencas',bad)
