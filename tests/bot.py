import sys,os,json,time
from pathlib import Path
Path('observed.json').write_text(json.dumps({'cwd':os.getcwd(),'args':sys.argv[1:],'exe':sys.executable,'pid':os.getpid()}),encoding='utf8')
assert "EXAMPLE_MASK_VALUE" not in os.environ
sys.stdout.buffer.write(b'READY split-SYN')
sys.stdout.buffer.flush()
time.sleep(.14)
sys.stdout.buffer.write(b'THETIC-only\n')
sys.stdout.buffer.flush()
print('stderr opened',file=sys.stderr,flush=True)
sys.stdin.read()
print('input ended', flush=True)
