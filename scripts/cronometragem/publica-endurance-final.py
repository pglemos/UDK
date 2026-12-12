#!/usr/bin/env python3
"""Monta docs/results/2026-12-12-stage-5.json e a migração da 5ª etapa (Final Endurance).

Uso: python3 scripts/cronometragem/publica-endurance-final.py <pasta>
A pasta precisa ter corrida.json e tomada.json (API /api/sessions/<id>) e raw.json e rawtom.json
(arquivos da sessão em data/timing/sessions, com as passagens).
"""
import hashlib
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

PASTA = Path(sys.argv[1])
REPO = Path(__file__).resolve().parents[2]
INSANOS = {
    "marcelo-augusto", "andre-felisberto", "anderson-silveira", "lucas-guimaraes", "lucas-rabelo", "saulo-vieira",
    "enzo-camara", "gegela", "renato-oliveira", "agenor-jr", "flavio-camara", "pablo-fonseca", "vitor-hugo", "rafael-soares",
}
ALIAS = {
    "saulo-chagas-vieira": "saulo-vieira", "arthur-ferreira": "arthur-henrique",
    "bernardo-ferreira-duarte-santos": "bernardo-ferreira-duarte", "enzo-neves-camara": "enzo-camara",
    "renato-de-oliveira-ribeiro": "renato-oliveira", "agenor-junior": "agenor-jr", "marcos-felipe-lomanto": "marcos-felipe",
    "gabriel-nogueira-fernandes": "gabriel-fernandes", "fael-werner": "raphael-werner", "wesley-almeida-cardoso": "wesley-cardoso",
    "marcelo-henrique-aguiar-marques": "marcelo-marques", "flavio-victor-camara": "flavio-camara",
    "toninho-da-prata-silveira": "toninho-da-prata", "pedro-guilherme-lemos-teixeira": "pedro-guilherme",
}
PARADA_MINIMA_MS = 300_000


def slug(nome: str) -> str:
    nome = re.sub(r"\s*-\s*I+$", "", nome.strip())
    base = unicodedata.normalize("NFD", nome).encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z]+", "-", base).strip("-")
    return ALIAS.get(base, base)


def tempo(ms: int) -> str:
    return f"{ms // 60000}:{ms % 60000 / 1000:06.3f}"


def iso(ms: int) -> str:
    return datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def passagens(sessao: dict) -> dict:
    return {
        c["kart"]: sorted((x for x in c["crossings"] if not x.get("deleted")), key=lambda x: x["wallMs"])
        for c in sessao["competitors"]
    }


def voltas(cruz: list, inicio: int) -> list:
    return [
        {"number": i, "time_ms": x["lapMs"], "elapsed_ms": x["wallMs"] - inicio, "valid": not x.get("invalid")}
        for i, x in enumerate((x for x in cruz if x.get("lapMs")), start=1)
    ]


corrida, tomada, raw, rawtom = (json.loads((PASTA / f"{n}.json").read_text()) for n in ("corrida", "tomada", "raw", "rawtom"))
ids = {c["kart"]: c.get("customerId") for c in raw["competitors"]}
cruz = passagens(raw)

# ---- tomada de tempo (Super Pole)
inicio_tom = rawtom.get("startedAt") or rawtom["greenAt"]
cruz_tom = passagens(rawtom)
quali = []
for s in tomada["standings"]:  # ordem oficial do sistema, com as posições manuais da cronometragem
    if s["name"].startswith("Kart ") or not s["bestLapMs"]:
        continue  # karts sem piloto identificado (64, 112 e 131) e o 109, que não rodou
    quali.append({"slug": slug(s["name"]), "position": len(quali) + 1, "kart": int(s["kart"]), "best": s["bestLapMs"], "laps": [
        {"n": v["number"], "ms": v["time_ms"], "elapsed": v["elapsed_ms"], "valid": v["valid"]}
        for v in voltas(cruz_tom[s["kart"]], inicio_tom)]})
    assert min(v["ms"] for v in quali[-1]["laps"] if v["valid"]) == s["bestLapMs"], s["name"]
assert quali[0]["best"] == min(q["best"] for q in quali)
pole = quali[0]["slug"]

# ---- corrida
inicio = corrida["startedAt"]
linhas = []
for s in corrida["standings"]:
    vs = voltas(cruz[s["kart"]], inicio)
    assert len(vs) == s["laps"] and all(v["valid"] for v in vs) and min(v["time_ms"] for v in vs) == s["bestLapMs"], s["name"]
    linhas.append({"s": s, "slug": slug(s["name"]), "laps": vs,
                   # totalMs do sistema começa na 1ª passagem de cada kart; na largada Le Mans isso inverte a ordem
                   "total": vs[-1]["elapsed_ms"] + s["penaltyMs"], "pits": [v["time_ms"] for v in vs if v["time_ms"] > 240_000]})
ok = [l for l in linhas if not l["s"]["desclassificado"]]
assert [l["s"]["position"] for l in linhas] == list(range(1, len(linhas) + 1)) and linhas[: len(ok)] == ok
assert ok == sorted(ok, key=lambda l: (-l["s"]["laps"], l["total"])), "ordem de chegada"
mv = min(ok, key=lambda l: l["s"]["bestLapMs"])
for l in ok:
    assert len([p for p in l["pits"] if p >= PARADA_MINIMA_MS]) == 2, l["slug"]
box_ms, box = min((p, l["slug"]) for l in ok for p in l["pits"])

entradas = []
for l in linhas:
    s, dsq = l["s"], l["s"]["desclassificado"]
    pos, notas, perda = s["position"], [], 0
    if dsq:
        perda = 20
        curtas = [tempo(p) for p in l["pits"] if p < PARADA_MINIMA_MS]
        motivo = []
        if curtas:
            motivo.append(f"parada de box abaixo do mínimo de 5:00.000 ({' e '.join(curtas)})")
        if len(l["pits"]) < 2:
            motivo.append("segunda parada obrigatória não realizada")
        notas.append(f"Bandeira preta: {'; '.join(motivo)} (Art. 13). Desclassificação da etapa e -20 pontos (Art. 22).")
    if s["advertencias"]:
        perda = 10
        notas.append("PEN +5 s: Kart 162 causou o incidente frente ao kart 132, na curva Rodomec, volta 12. "
                     "Bandeira preta e branca: -10 pontos (Art. 22); +5 s já incluídos no tempo oficial.")
    ehpole, ehmv, ehbox = (not dsq and l["slug"] == x for x in (pole, mv["slug"], box))
    if ehpole:
        notas.append(f"Pole geral da Super Pole: {tempo(quali[0]['best'])} (+1 ponto).")
    if ehmv:
        notas.append(f"Melhor volta entre os classificados: {tempo(s['bestLapMs'])} (+1 ponto).")
    if ehbox:
        notas.append(f"Melhor parada de box: {tempo(box_ms)} (+10 pontos).")
    base = 0 if dsq else {1: 150, 2: 145, 3: 142, 4: 140, 5: 138}.get(pos, 143 - pos)
    entradas.append({
        "slug": l["slug"], "category": "insanos" if l["slug"] in INSANOS else "rapidos", "position": pos,
        "status": "disqualified" if dsq else "classified", "kart_number": int(s["kart"]), "laps": s["laps"],
        "total_time_ms": l["total"], "best_lap_ms": s["bestLapMs"], "penalty_ms": s["penaltyMs"], "penalty_points": perda,
        "pole": ehpole, "fastest_lap": ehmv, "best_pit": ehbox,
        "expected_points": base + ehpole + ehmv + 10 * ehbox - perda, "sporting_note": " ".join(notas) or None,
        "external_competitor_id": ids.get(s["kart"]), "pit_stops_ms": l["pits"], "lap_times": l["laps"],
    })

doc = {
    "date": "2026-12-12",
    "source": "Kartódromo de Betim / ORBITS / data/timing/sessions",
    "sources": [{"filename": f"{x['id']}.json", "role": r} for x, r in ((rawtom, "tomada"), (raw, "corrida"))],
    "elapsed_time": "wallMs da passagem menos startedAt; total_time_ms é a última passagem mais a penalidade; lap_time_ms preserva o tempo do decoder",
    "track": corrida["track"]["name"],
    "started_at": iso(inicio),
    "notes": [
        "Punições conforme lançadas pela Direção de Prova na cronometragem (cinco bandeiras pretas e uma preta e branca).",
        "Melhor volta da prova foi de Vitor Hugo (1:05.983), desclassificado; o bônus fica com o melhor classificado.",
        "Tomada: Flavio Câmara sem registro no próprio nome; o kart 112, sem piloto identificado, ficou de fora.",
    ],
    "qualifying": {"started_at": iso(inicio_tom), "entries": quali},
    "entries": entradas,
}
texto = json.dumps(doc, ensure_ascii=False, indent=1) + "\n"
(REPO / "docs/results/2026-12-12-stage-5.json").write_text(texto)
h = hashlib.sha256(texto.encode()).hexdigest()

cols = ["slug", "category", "position", "status", "kart_number", "laps", "total_time_ms", "best_lap_ms", "penalty_ms", "penalty_points",
        "pole", "fastest_lap", "best_pit", "expected_points", "sporting_note", "external_competitor_id", "lap_times"]
mini = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
corpo = "[\n" + ",\n".join(mini({c: e[c] for c in cols}) for e in entradas) + "\n]"
qcorpo = "[\n" + ",\n".join(mini(q) for q in quali) + "\n]"
modelo = (Path(__file__).parent / "publica-endurance-final.sql").read_text()
sql = (modelo.replace("@@PAYLOAD@@", corpo).replace("@@QUALI@@", qcorpo).replace("@@HASH@@", h)
       .replace("@@INICIO@@", iso(inicio)).replace("@@INICIO_TOMADA@@", iso(inicio_tom))
       .replace("@@MV@@", str(mv["s"]["bestLapMs"])).replace("@@N@@", str(len(entradas)))
       .replace("@@VOLTAS@@", str(sum(e["laps"] for e in entradas))).replace("@@POLE@@", str(quali[0]["best"])))
assert "@@" not in sql
(REPO / "supabase/migrations/20261212170000_publish_5a_etapa_final_endurance.sql").write_text(sql)

for e in entradas:
    print(e["position"], e["slug"], e["category"], e["status"], e["laps"], e["expected_points"], [tempo(p) for p in e["pit_stops_ms"]],
          tempo(e["total_time_ms"]))
print("voltas", sum(e["laps"] for e in entradas), "| tomada", len(quali), "pilotos,", sum(len(q["laps"]) for q in quali), "voltas")
