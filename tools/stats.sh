#!/bin/sh
# How many people opened and played the live game (anonymous counters, no personal data).
NS=run-jensen-run-alps
for k in opens visitors plays players tutorials xshares; do
  v=$(curl -s "https://abacus.jasoncameron.dev/get/$NS/$k" | sed -nE 's/.*"value":(-?[0-9]+).*/\1/p')
  case "$v" in ''|-1) v=0 ;; esac
  printf "%-10s %s\n" "$k" "$v"
done
