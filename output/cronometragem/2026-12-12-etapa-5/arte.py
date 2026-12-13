from final import *
import html,subprocess,math,sys
VH='--vitor' in sys.argv; SUF='-vitor-punido' if VH else ''
L,bp=etapa(('vitor-hugo',) if VH else ()); T=camp(L); e=html.escape
tm=lambda ms: f"{ms//60000}:{ms%60000/1000:06.3f}"
CSS='''@font-face{font-family:Archivo;src:url(archivo-100-900.woff2);font-weight:100 900;font-stretch:62%% 125%%}*{box-sizing:border-box}body{margin:0;background:#0b0b0b;color:#fff;font-family:Archivo,system-ui,sans-serif}.w{width:1900px;padding:64px 70px 54px}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:8px solid #d0142c;padding-bottom:34px}header img{height:118px}h1{font:italic 900 60px Archivo;margin:0;text-align:right}.sub{color:#c4c4c4;font-size:30px;text-align:right;margin-top:8px}
.camp{display:flex;gap:46px;margin-top:40px}.camp>div{flex:1;background:#d0142c;border-radius:14px;padding:24px 32px}.camp small{display:block;font-size:26px;font-weight:700}.camp b{font:italic 900 58px/1.1 Archivo;display:block;margin-top:4px}.camp span{font-size:32px;font-weight:800}
main{display:flex;gap:46px;margin-top:38px;align-items:flex-start}section{flex:1}h2{font:italic 900 44px Archivo;border-left:14px solid #d0142c;padding-left:20px;margin:0 0 12px}table{width:100%%;border-collapse:collapse;font-size:30px}
th{color:#ff5a6c;font-size:23px;padding:12px 8px;border-bottom:3px solid #333;font-weight:800}td{text-align:center;padding:%spx 8px;border-bottom:1px solid #2a2a2a;font-weight:600;font-variant-numeric:tabular-nums}.l{text-align:left}.t{font-weight:900;font-size:35px}td small{display:block;color:#ff5a6c;font-size:20px;font-weight:800}
.pd{background:#d0142c;border-radius:8px;padding:4px 15px}.dq td{color:#8d8d8d}.s{color:#b5b5b5;font-size:26px}footer{color:#b0b0b0;font-size:24px;line-height:1.55;margin-top:36px;border-top:2px solid #333;padding-top:24px}footer b{color:#fff}'''
def pag(nome,tit,sub,corpo,rod,pad):
  h=f'<!doctype html><meta charset=utf-8><style>{CSS%pad}</style><div class=w><header><img src=udk.svg><div><h1>{tit}</h1><div class=sub>{sub}</div></div></header>{corpo}<footer>{rod}</footer></div>'
  open(nome+'.html','w').write(h)
def et(c,t):
  X=[x for x in L if drv[x['slug']][1]==c]; s='';i=0
  for x in X:
    if not x['dsq']: i+=1
    tg=[y for y in x['tags']]
    s+=f"<tr class={'dq' if x['dsq'] else 'ok'}><td>{'DSQ' if x['dsq'] else f'<b class=pd>{i}</b>' if i<=5 else i}</td><td class=l>{e(drv[x['slug']][0])}</td><td class=s>{'—' if x['dsq'] else str(x['pos'])+'º'}</td><td class=s>{x['voltas']}</td><td class=s>{tm(x['mv'])}</td><td class=t>{x['pts']}{'<small>'+e(' · '.join(y for y in tg))+'</small>' if tg else ''}</td></tr>"
  return f'<section><h2>{t}</h2><table><tr><th>POS</th><th class=l>PILOTO</th><th>GERAL</th><th>VOLTAS</th><th>MELHOR</th><th>PONTOS</th></tr>{s}</table></section>'
MV=next(x for x in L if any(t.startswith('volta') for t in x['tags']))
pole=next(t['bestLapMs'] for t in tom['standings'] if slug(t['name'])=='guilherme-faria') if True else 0
pag('UDK-5a-etapa-resultado'+SUF,'5ª ETAPA · FINAL · ENDURANCE','Campeonato Ultras do Kart 2026 · 12/12/2026 · Kartódromo de Betim',f"<main>{et('insanos','ULTRAS INSANOS')}{et('rapidos','ULTRAS RÁPIDOS')}</main>",
 f"<b>PRÉVIA.</b> Resultado Oficial em até 3 dias (Art. 23). {'Inclui a bandeira preta de Vitor Hugo pela parada de 4:59.345, abaixo de 5 minutos (Art. 13).' if VH else 'Posições e punições conforme lançadas pela Direção de Prova até 13:11.'}<br>Pontos pela posição GERAL: 1º 150 · 2º 145 · 3º 142 · 4º 140 · 5º 138 · depois 1 a menos (Art. 18).<br>pole = Guilherme Faria, {tm(pole)} (+1) · volta = {drv[MV['slug']][0]}, {tm(MV['mv'])} (+1) · box = melhor parada, Anderson Silveira, 5:00.073 (+10) (Art. 19).<br>-10 = bandeira preta e branca, com +5 s · DSQ -20 = bandeira preta (Art. 22).",15)
def cl(c,t):
  s=''
  ant={k:i+1 for i,(k,_) in enumerate(rank(tabela(P),c))}
  for i,(k,v) in enumerate(rank(T,c)):
    hoje=next((x['pts'] for x in L if x['slug']==k),None)
    s+=f"<tr><td>{f'<b class=pd>{i+1}</b>' if i<5 else i+1}</td><td class=l>{e(v['nome'])}</td><td class=s>{tabela(P)[k]['net']}</td><td class=s>{'—' if hoje is None else hoje}</td><td class=t>{v['net']}</td></tr>"
  return f'<section><h2>{t}</h2><table><tr><th>POS</th><th class=l>PILOTO</th><th>ANTES</th><th>FINAL</th><th>TOTAL</th></tr>{s}</table></section>'
ci,cr=rank(T,'insanos')[0][1],rank(T,'rapidos')[0][1]
pag('UDK-2026-classificacao-final'+SUF,'CLASSIFICAÇÃO FINAL 2026','Campeonato Ultras do Kart · após as 5 etapas',f"<div class=camp><div><small>Campeão · Ultras Insanos</small><b>{e(ci['nome'])}</b><span>{ci['net']} pontos</span></div><div><small>Campeão · Ultras Rápidos</small><b>{e(cr['nome'])}</b><span>{cr['net']} pontos</span></div></div><main>{cl('insanos','ULTRAS INSANOS')}{cl('rapidos','ULTRAS RÁPIDOS')}</main>",
 "<b>PRÉVIA.</b> Resultado Oficial em até 3 dias (Art. 23), sujeito à conferência da Direção de Prova.<br>TOTAL já com o descarte dos 2 piores resultados em corridas regulares (Art. 20). Quem faltou a uma Endurance não tem descarte, por isso o TOTAL pode ser maior que ANTES + FINAL.",11)
C='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
from PIL import Image,ImageChops
for n in('UDK-5a-etapa-resultado','UDK-2026-classificacao-final'):
  n+=SUF
  subprocess.run([C,'--headless=new','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--window-size=1900,2900',f'--screenshot={n}.png',f'file://{D}{n}.html'],stderr=subprocess.DEVNULL)
  im=Image.open(n+'.png').convert('RGB'); bb=ImageChops.difference(im,Image.new('RGB',im.size,(11,11,11))).getbbox(); im.crop((0,0,1900,min(im.height,bb[3]+54))).save(n+'.png'); print(n,Image.open(n+'.png').size)
