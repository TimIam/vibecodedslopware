#!/bin/bash
# Builds a test for this PC with the same clang that builds gem.wasm.   host.sh file.cpp out [flags]
# It has to be the same compiler: C++ leaves the order of function arguments open, g++ and clang differ, and the stones are drawn from a seed.
NDK=${NDK:-/usr/lib/android-sdk/ndk/27.1.12297006}; T=$NDK/toolchains/llvm/prebuilt/linux-x86_64
$T/bin/clang++ --target=x86_64-linux-gnu --sysroot=/ -std=c++17 -O2 -w -fuse-ld=bfd "$1" -o "$2" ${@:3}
