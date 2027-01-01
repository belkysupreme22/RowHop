-- A blank database must never pass by comparing equal to a blank backup.
do $$
begin
  if (select count(*) from ticket) <> 4
    or (select count(*) from ticket where state='revoked') <> 2
    or (select count(*) from ticket where state='redeemed') <> 1
    or (select count(*) from payment_attempt where state='verified') <> 2
    or (select count(*) from refund_case where state='succeeded') <> 1
    or (select count(*) from venue_action where result='admit') <> 1
    or (select count(*) from venue_action where result='duplicate') <> 1
  then raise exception 'Expected two completed bookings and their gate decisions';
  end if;
end $$;

-- Compare every row, independent of physical order. Exclude transient worker state.
select format('select %L,count(*),md5(string_agg(md5(to_jsonb(t)::text),'''' order by md5(to_jsonb(t)::text))) from %I t',name,name)
from unnest(array['performance_seat','booking_order','payment_attempt','sandbox_result',
  'refund_case','sandbox_refund','ticket','cancellation','venue_action','participant','plan','seat_hold','quote']) as name
order by name
\gexec
