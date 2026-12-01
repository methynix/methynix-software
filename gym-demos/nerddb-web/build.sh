#!/bin/sh
# Compile the engine to WebAssembly. Needs Zig (pip install ziglang) or any
# clang with the wasm32 target and wasm-ld.
set -e
CC="${CC:-python3 -m ziglang cc}"
$CC -target wasm32-freestanding -O2 -nostdlib -fno-builtin \
  -Wall -Wextra -Werror \
  -Wl,--no-entry -Wl,--export-memory \
  -o nerddb.wasm nerddb_web.c
ls -l nerddb.wasm
