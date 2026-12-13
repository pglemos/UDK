from arte import *
f=lambda ms: f"{ms//60000}:{ms%60000/1000:06.3f}"
s=''
for x in sorted(R,key=lambda x:(len([p for p in x['pits'] if p>=300000])>=2,x['pos'])):
  ruim=len([p for p in x['pits'] if p>=300000])<2; c=[(f(p)+('' if p>=300000 else f' ({(p-300000)/1000:.3f} s)'.replace('.',','))) for p in x['pits']]+['não fez']*(2-len(x['pits']))
  g=lambda t: f"<td style='color:{'#ff5a6c' if '(' in t or t=='não fez' else '#fff'};font-weight:800'>{t}</td>"
  s+=f"<tr><td>{x['kart']}</td><td class=l>{e(drv[x['slug']][0])}</td><td class=s>{x['voltas']}</td>{g(c[0])}{g(c[1])}<td class=l>{('Bandeira preta' if x['dsq'] else '<b style=color:#ff5a6c>SEM PUNIÇÃO</b>') if ruim else 'Regular'}</td></tr>"
pag('UDK-5a-etapa-paradas-de-box','PARADAS DE BOX · 5ª ETAPA','Endurance 12/12/2026 · tempos do decoder · mínimo de 5:00.000 por parada (Art. 13)',f"<main><section><table><tr><th>KART</th><th class=l>PILOTO</th><th>VOLTAS</th><th>1ª PARADA</th><th>2ª PARADA</th><th class=l>SITUAÇÃO LANÇADA</th></tr>{s}</table></section></main>","Tempo entre duas passagens na linha, medido pelo relógio do decoder. Registro bruto conferido: nenhuma passagem perdida na numeração e sistema igual ao bruto nos 27 karts.",9)
subprocess.run([C,'--headless=new','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--window-size=1900,2400',f'--screenshot=UDK-5a-etapa-paradas-de-box.png',f'file://{D}UDK-5a-etapa-paradas-de-box.html'],stderr=subprocess.DEVNULL)
im=Image.open('UDK-5a-etapa-paradas-de-box.png').convert('RGB'); bb=ImageChops.difference(im,Image.new('RGB',im.size,(11,11,11))).getbbox(); im.crop((0,0,1900,bb[3]+50)).save('UDK-5a-etapa-paradas-de-box.png')
