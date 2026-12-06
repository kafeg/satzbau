#!/bin/sh
# Все сторожа satzbau перед коммитом: лог каждого — в $TMPDIR/satzbau-guards, итог — код выхода каждого.
cd "$(git rev-parse --show-toplevel)" || exit 2
L="${TMPDIR:-/tmp}/satzbau-guards"
mkdir -p "$L"
fail=0
run() {
  name=$1; shift
  "$@" > "$L/$name.log" 2>&1
  code=$?
  echo "$code  $name"
  [ "$code" -eq 0 ] || fail=1
}
run build .venv/bin/python -I tools/build.py
run verify .venv/bin/python -I tools/verify.py
run arch .venv/bin/python -I tools/tests/test_arch.py
for t in clozes verbs rules; do run "test_$t" .venv/bin/python -I "tools/tests/test_$t.py"; done
run ruff uvx ruff@0.17.6 check
run pyright uvx pyright@1.1.414 --pythonpath .venv/bin/python
run npm-check npm run check
echo "логи: $L"
exit $fail
