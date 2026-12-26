"""Create new, disposable Windows samples only. No bot, credentials or existing settings required."""
import argparse,os,json,shutil,subprocess,sys,uuid
from pathlib import Path
here=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument("root",type=Path)
parser.add_argument("--desktop",action="store_true")
a=parser.parse_args()
a.root.mkdir(parents=True,exist_ok=False)
def js(p):
    p.mkdir()
    shutil.copyfile(here/"index.js",p/"index.js")
    (p/"package.json").write_text(json.dumps(dict(name="echo-local",version="1.0.0",scripts=dict(start="node index.js",dev="node index.js hold"))),encoding="utf8")
if a.desktop:
    js(a.root/"Echo")
else:
    d=a.root/"한글 공백"
    js(d)
    shutil.copyfile(here/"bot.py",d/"bot.py")
    (d/".env").write_text("EXAMPLE_MASK_VALUE=split-SYNTHETIC-only\n",encoding="utf8")
    (d/"broken.exe").write_bytes(b"invalid test file")
    subprocess.run([sys.executable,"-I","-m","venv","--without-pip",str(d/".venv")],check=True)
    subprocess.run(["rustc","--edition","2024",str(here/"sample.rs"),"-o",str(d/"sample.exe")],check=True)
print("Prepared",a.root.name)
