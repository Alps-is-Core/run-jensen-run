#!/bin/sh
# How many people opened and played the live game (anonymous counters, no personal data).
NS=run-jensen-run-alps
for k in opens visitors plays players tutorials; do
  v=$(curl -s "https://abacus.jasoncameron.dev/get/$NS/$k" | sed -E 's/.*"value":(-?[0-9]+).*/\1/')
  [ "$v" = "-1" ] || [ -z "$v" ] && v=0
  printf "%-10s %s\n" "$k" "$v"
done
