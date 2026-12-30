# Rebuild the included contact solver with ziglang 0.13.0.
import os,subprocess
from pathlib import Path
env=dict(os.environ,ZIG_LOCAL_CACHE_DIR=str(Path('.cache/zig-local').resolve()),ZIG_GLOBAL_CACHE_DIR=str(Path('.cache/zig-global').resolve()))
import sys
subprocess.run([sys.executable,'-m','ziglang','cc','-g0','-O3','-target','wasm32-freestanding','-nostdlib','-ffreestanding','-fno-builtin','-fno-math-errno','-fvisibility=hidden','-Wall','-Wextra','-Wl,--export-memory','-Wl,--export=setup','-Wl,--export=addr','-Wl,--export=reset','-Wl,--export=measure','-Wl,--export=advance','-Wl,--no-entry','-Wl,-z,stack-size=1048576','lab/field/field.c','-o','lab/field/field.wasm'],env=env,check=True)
