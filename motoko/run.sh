#!/bin/sh
# Usage: ./run.sh program.jbbj [input-text]   (needs a deployed canister and python3)
esc() { python3 -c 'import sys; s = sys.stdin.read(); print("\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\t", "\\t").replace("\r", "") + "\"")'; }
code=$(esc < "$1") || exit 1
input=$(printf %s "$2" | esc)
icp canister call --query jbbj runWith "($code, $input)"
