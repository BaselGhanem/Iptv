"""Create a small regional and international logo fallback from IPTV-org public API snapshots."""
from collections import defaultdict
import json, re, sys, unicodedata
from pathlib import Path
from urllib.parse import urlsplit

channels=json.loads(Path(sys.argv[1]).read_text())
logos=json.loads(Path(sys.argv[2]).read_text())
region=set("JO PS LB SY IQ SA AE QA KW OM BH YE EG SD MA DZ TN LY MR SO GB UK IE US CA FR DE IT ES TR".split())
widely_known=re.compile(r"^(?:bbc|cnn|al jazeera|al arabiya|mbc|bein|discovery|national geographic|eurosport|sky sports|sky news|espn|cartoon network|nickelodeon|disney|fox news|france 24|arte|rt|cgtn|dw|trt|nhk|nbc|abc news|cbs news)(?:\b|\d)",re.I)
recognised={"upload.wikimedia.org":0,"i.imgur.com":1,"images.pluto.tv":2}
best={}
for l in logos:
    url=l.get("url","");u=urlsplit(url)
    if not l.get("in_use") or l.get("format") not in ("PNG","JPEG","JPG","WEBP","GIF") or u.scheme!="https" or u.hostname not in recognised or len(url)>250: continue
    if u.hostname=="i.imgur.com" and re.fullmatch(r"/[\w]+\.(?:png|jpe?g|webp|gif)",u.path):
        # The source raster is used directly to avoid divergent crop variants.
        url="https://i.imgur.com"+u.path
    score=(l.get("feed") is not None, recognised[u.hostname], abs((l.get("width") or 300)-400),len(url))
    if l["channel"] not in best or score<best[l["channel"]][0]:
        best[l["channel"]]=(score,url)
def normal(name):
    n=unicodedata.normalize("NFKC",name.lower())
    n=re.sub(r"[\u064b-\u065f\u0640]","",n)
    n=re.sub("[أإآٱ]","ا",n)
    n=re.sub(r"[^a-z0-9\u0621-\u064a\u0660-\u0669\u06f0-\u06f9]","",n)
    return n.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹","01234567890123456789"))
aliases={"JordanTV.jo":["الأردن","التلفزيون الأردني","الأردنية","Jordan 1"],"AlMamlakaTV.jo":["المملكة","قناة المملكة"],"RoyaTV.jo":["رؤيا","رويا"],"AlJazeera.qa":["الجزيرة الإخبارية"],"AlArabiya.sa":["العربية","العربية الإخبارية"]}
out=defaultdict(set)
for c in channels:
    if c.get("is_nsfw") or c.get("closed") or c["id"] not in best: continue
    names=[c["name"],*(c.get("alt_names") or []),*aliases.get(c["id"],[])]
    if c["country"] not in region and not any(widely_known.search(n) or re.search(r"[\u0621-\u064a]",n) for n in names): continue
    url=best[c["id"]][1]
    for name in names:
        alias=normal(name)
        if 4<=len(alias)<=75:out[alias].add(url)
out={k:next(iter(v)) for k,v in out.items() if len(v)==1}
doc={"source":"https://github.com/iptv-org/api","version":1,"logos":dict(sorted(out.items()))}
Path(sys.argv[3]).write_text(json.dumps(doc,ensure_ascii=False,separators=(",",":"))+"\n")
print(len(out))
