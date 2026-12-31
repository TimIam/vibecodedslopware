#!/bin/bash
# Builds gem.wasm with the clang that comes in any Android NDK (r27 here). Runs in Git Bash, in WSL and on a Mac; NDK= points to it when it is somewhere else.
cd "$(dirname "$0")" || exit 1
for n in "$NDK" /usr/lib/android-sdk/ndk/27.1.12297006 "$LOCALAPPDATA/Android/Sdk/ndk/27.1.12297006" "$HOME/Library/Android/sdk/ndk/27.1.12297006"; do for t in "${n//\\//}"/toolchains/llvm/prebuilt/*; do [ -n "$n" ] && [ -d "$t/sysroot" ] && T=$t && break 2; done; done; [ -n "$T" ] || { echo "no Android NDK found: set NDK"; exit 1; }
F="--target=wasm32 -std=c++17 -O2 -DNDEBUG -fno-exceptions -fno-rtti -fno-threadsafe-statics -nostdinc -nostdinc++ -D__BIONIC__ -D__ANDROID_API__=35 -D__ANDROID_MIN_SDK_VERSION__=35
 -D__i386__ -isystem config -isystem $T/sysroot/usr/include/c++/v1 -isystem $T/lib/clang/18/include -isystem $T/sysroot/usr/include -isystem $T/sysroot/usr/include/i686-linux-android -Wno-macro-redefined -Wno-builtin-requires-header"
O=$(mktemp -d); trap 'rm -rf "$O"' EXIT
$T/bin/clang++ $F -c bridge.cpp -o $O/bridge.o & a=$!; $T/bin/clang++ $F -c runtime.cpp -o $O/runtime.o & b=$!; wait $a && wait $b || exit 1
$T/bin/wasm-ld --no-entry --gc-sections --strip-all -z stack-size=1048576 --export=__wasm_call_ctors $O/bridge.o $O/runtime.o -o ../gem.wasm && ls -l ../gem.wasm
