begin;
alter table items add column if not exists priority text not null default 'normal' check (priority in ('normal','important'));
alter table items add column if not exists note varchar(300);

create or replace function duplicate_trip(source uuid) returns uuid language plpgsql security invoker as $$
declare new_trip uuid; new_cat uuid; c record;
begin
  insert into trips (name, destination, description)
    select left(name, 140) || ' (salinan)', destination, description from trips where id = source returning id into new_trip;
  if new_trip is null then raise exception 'Perjalanan tidak ditemukan'; end if;
  for c in select * from categories where trip_id = source loop
    insert into categories (trip_id, name, position) values (new_trip, c.name, c.position) returning id into new_cat;
    insert into items (category_id, name, quantity, unit, position, created_at, priority, note)
      select new_cat, name, quantity, unit, position, created_at, priority, note from items where category_id = c.id;
  end loop;
  return new_trip;
end $$;

-- Hanya menambah data; satu transaksi, gagal satu berarti batal semua
create or replace function import_backup(payload jsonb) returns void language plpgsql security invoker as $$
declare t jsonb; c jsonb; i jsonb; tid uuid; cid uuid;
begin
  for t in select * from jsonb_array_elements(payload) loop
    insert into trips (name, destination, departure_date, return_date, description, status)
    values (t->>'name', t->>'destination', (t->>'departure_date')::date, (t->>'return_date')::date, t->>'description', t->>'status')
    returning id into tid;
    for c in select * from jsonb_array_elements(t->'categories') loop
      insert into categories (trip_id, name, position) values (tid, c->>'name', coalesce((c->>'position')::int, 0)) returning id into cid;
      for i in select * from jsonb_array_elements(c->'items') loop
        insert into items (category_id, name, quantity, unit, is_prepared, priority, note)
        values (cid, i->>'name', (i->>'quantity')::numeric, i->>'unit', coalesce((i->>'is_prepared')::boolean, false), coalesce(i->>'priority', 'normal'), i->>'note');
      end loop;
    end loop;
  end loop;
end $$;
commit;
