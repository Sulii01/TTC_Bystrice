# Dočasný průzkum: co STIS vrací skriptu z GitHub Actions (spouští GitHub Actions).
import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import aktualizovat_data as a
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ukazky"); os.makedirs(OUT, exist_ok=True)
op = a.make_opener()
paths = {
    "tabulka": f"/tabulka/svaz-{a.SVAZ}/rocnik-{a.ROCNIK}/soutez-6722",
    "los": f"/los-vse/svaz-{a.SVAZ}/rocnik-{a.ROCNIK}/soutez-6722/druzstvo-66623",
}
report = []
for name, path in paths.items():
    for variant in ["", "?nuser=1"]:
        try:
            req = a.Request(a.BASE + path + variant, headers={"User-Agent": a.UA})
            with op.open(req, timeout=25) as r:
                raw = r.read(); code = r.status; final = r.geturl(); hdr = dict(r.headers)
        except Exception as e:
            raw = repr(e).encode(); code = "ERR"; final = ""; hdr = {}
        fn = f"{name}{variant.replace('?','_').replace('=','')}.html"
        open(os.path.join(OUT, fn), "wb").write(raw)
        txt = a.decode_mixed(raw) if isinstance(raw, bytes) else str(raw)
        report.append(f"{fn}: HTTP {code}, {len(raw)} B, final={final}, title={re.search(r'<title>(.*?)</title>', txt, re.S).group(1).strip() if '<title>' in txt else '-'}"
                      f", initTabData={'initTabData' in txt}, table_los={'table los' in txt}, headers={ {k:v for k,v in hdr.items() if k.lower() in ('server','set-cookie','cf-ray','location','content-type')} }")
# a ještě přes fetch() ze skriptu
for name, path in paths.items():
    txt = a.fetch(a.make_opener(), path)
    report.append(f"fetch({name}): {len(txt)} znaků, initTabData={'initTabData' in txt}, table_los={'table los' in txt}")
open(os.path.join(OUT, "report.txt"), "w").write("\n".join(report) + "\n")
print("\n".join(report))
