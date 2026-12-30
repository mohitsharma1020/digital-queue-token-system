#!/bin/sh
# Run once in a disposable PostgreSQL container after 01-04 and local_only.sql.
set -eu
sql() { psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -c "$1"; }

fees=$(sql "select id from services where prefix='F'")
a=$(sql "insert into auth.users values (gen_random_uuid()) returning id")
b=$(sql "insert into auth.users values (gen_random_uuid()) returning id")
sql "insert into staff select '$a','staff',id from counters where name='Counter 1';
     insert into staff select '$b','staff',id from counters where name='Counter 2'"

# Start request two while the first session still holds its row locks.
overlap() {
  sql "begin; $1; select pg_sleep(2); commit" >/dev/null &
  pid=$!
  tries=0
  until [ "$(sql "select count(*) from pg_stat_activity where wait_event='PgSleep'")" = 1 ]; do
    tries=$((tries + 1))
    [ "$tries" -lt 50 ] || exit 1
    sleep 0.05
  done
  sql "$2" >/dev/null
  wait "$pid"
}

join="set role anon; select number from issue_token('$fees',gen_random_uuid())"
overlap "$join" "$join"
[ "$(sql "select array_agg(number order by number) from tokens where not is_demo")" = "{1,2}" ]
echo 'PASS - concurrent joins issued 1 and 2'

overlap "set role authenticated; set request.jwt.claim.sub='$a'; select call_next()" \
        "set role authenticated; set request.jwt.claim.sub='$b'; select call_next()"
[ "$(sql "select string_agg(c.name, ',' order by t.number) from tokens t join counters c
  on c.id=t.counter_id where not t.is_demo and t.status='called'")" = "Counter 1,Counter 2" ]
echo 'PASS - two counters called separate tokens in order'
exit 0
