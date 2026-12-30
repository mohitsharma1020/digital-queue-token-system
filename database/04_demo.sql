begin;
insert into public.services(name, prefix, default_service_minutes) values
  ('Fees','F',4), ('Certificates','C',5), ('Enquiry','E',3);

insert into public.counters(name, service_id)
select 'Counter ' || n, id from public.services
join (values (1,'F'), (2,'F'), (3,'C'), (4,'E')) as desks(n, code) on prefix = code;

-- Seven complete IST days. Simulate each counter separately so service intervals
-- never overlap. Fees has two desks and therefore two streams of arrivals.
do $$
declare
  desk record;
  day_start timestamptz;
  arrival timestamptz;
  available timestamptz;
  called timestamptz;
  started timestamptz;
  ticket uuid;
  serial_no integer;
  missed boolean;
begin
  for days_ago in 1..7 loop
    day_start := (((now() at time zone 'Asia/Kolkata')::date - days_ago)
      + time '09:00') at time zone 'Asia/Kolkata';
    for desk in select c.id, c.service_id, s.prefix, s.default_service_minutes as minutes,
        c.name from public.counters c join public.services s on s.id = c.service_id
    loop
      available := day_start;
      serial_no := case when desk.name = 'Counter 2' then 2 else 1 end;
      for slot in 0..79 loop
        -- Stagger Fees arrivals so both desks share a single numbered sequence.
        arrival := day_start + slot * interval '6 minutes'
          + case when desk.name = 'Counter 2' then interval '3 minutes' else interval '0' end
          + random() * interval '150 seconds';
        called := greatest(available, arrival + random() * interval '4 minutes');
        started := called + interval '10 seconds' + random() * interval '40 seconds';
        missed := random() < 0.06;

        insert into public.tokens(service_id, number, created_at, queue_date, is_demo)
          values (desk.service_id, serial_no, arrival, (arrival at time zone 'Asia/Kolkata')::date, true)
          returning id into ticket;
        update public.tokens set status = 'called', called_at = called, counter_id = desk.id
          where id = ticket;
        if missed then
          available := called + interval '2 minutes';
          update public.tokens set status = 'no_show', finished_at = available where id = ticket;
        else
          available := started + desk.minutes * (0.5 + random()) * interval '1 minute';
          update public.tokens set status = 'serving', started_at = started where id = ticket;
          update public.tokens set status = 'completed', finished_at = available where id = ticket;
        end if;
        serial_no := serial_no + case when desk.prefix = 'F' then 2 else 1 end;
      end loop;
    end loop;
  end loop;
end;
$$;
commit;
