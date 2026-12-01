# Programming Gym demos

Source for the demos that run inside `methynix.com/gym`. Each folder is a self-contained
web page. The built `.wasm` files are not committed: they are rebuilt with `build.sh` and uploaded
to the public R2 bucket under `gym/<entry-slug>/`, then attached to the entry's "Runs on the page" demo
from the dashboard (Gym → entry → Live demo).

## nerddb-web

NerdDB (github.com/methynix/nerddb) compiled to WebAssembly: append-only checksummed log, hash index,
tombstones, replay and compaction, with the log in memory instead of a file. Freestanding C, no libc.

```
pip install ziglang          # any clang with wasm32 + wasm-ld also works
CC="python3 -m ziglang cc" ./build.sh
```

Open `index.html` through any static server (modules and `.wasm` need http, not `file://`).
It reads and writes the same record format as the C program: load a real `data.ndb` with the
"load a data.ndb…" button.
