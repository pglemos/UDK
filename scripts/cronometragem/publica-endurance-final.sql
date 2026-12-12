-- 5ª etapa · Final Endurance de 12/12/2026: pilotos, paradas, bônus, punições e volta a volta.
-- Fonte e observações: docs/results/2026-12-12-stage-5.json (gerado por scripts/cronometragem/publica-endurance-final.py).
-- Também corrige recalculate_standings: bandeira preta zerava a etapa, mas o desconto do Art. 22 não chegava à classificação.

-- Art. 22: desclassificado não soma posição nem bônus, mas a perda de pontos vale para o campeonato.
do $fix$
declare
  definicao text := pg_get_functiondef('public.recalculate_standings(uuid,uuid)'::regprocedure);
  antes constant text := 'case when entry.status = ''disqualified'' then 0 else coalesce(entry.points, 0) end';
  depois constant text := 'case when entry.status = ''disqualified'' then least(coalesce(entry.points, 0), 0) else coalesce(entry.points, 0) end';
begin
  if position(depois in definicao) > 0 then return; end if;
  if position(antes in definicao) = 0 then raise exception 'recalculate_standings mudou: trecho do desclassificado não encontrado'; end if;
  execute replace(definicao, antes, depois);
end
$fix$;

do $migration$
declare
  payload jsonb := $payload$@@PAYLOAD@@$payload$::jsonb;
  quali jsonb := $quali$@@QUALI@@$quali$::jsonb;
  target_season uuid;
  target_stage uuid;
  target_session uuid;
  target_result uuid;
  target_driver uuid;
  target_entry uuid;
  target_category uuid;
  source_row jsonb;
  result_points numeric;
  imported_count integer;
begin
  select season.id into target_season
  from public.seasons season join public.championships championship on championship.id=season.championship_id
  where championship.slug='udk' and season.year=2026 and season.deleted_at is null;
  select stage.id into target_stage from public.stages stage
  where stage.season_id=target_season and stage.deleted_at is null and stage.format='endurance'
    and (stage.starts_at at time zone 'America/Sao_Paulo')::date=date '2026-12-12';

  -- A importação só se aplica ao roster de produção; o replay de CI não o contém.
  if target_stage is null or exists (
    select 1 from jsonb_array_elements(payload) item
    where not exists (select 1 from public.drivers driver join public.categories category on category.id=driver.category_id
      where driver.season_id=target_season and driver.slug=item->>'slug' and driver.deleted_at is null
        and category.slug=item->>'category')
  ) then return; end if;

  perform 1 from public.stages where id=target_stage for update;

  -- Corrida
  select id into strict target_session from public.sessions
  where stage_id=target_stage and deleted_at is null and kind='endurance';
  select id into target_result from public.results where stage_id=target_stage and session_id=target_session
    and category_id is null and source_system='kartodromo_timing' and external_racing_id=2026121201 and deleted_at is null;
  if target_result is null then
    insert into public.results(stage_id,session_id,category_id,title,status,version,fastest_lap_ms,published_at,source_system,external_racing_id,external_imported_at)
    values(target_stage,target_session,null,'Resultado oficial - 5a etapa - Endurance - Geral','published',1,@@MV@@,now(),'kartodromo_timing',2026121201,now())
    returning id into target_result;
  end if;

  update public.result_entries set position=position+10000 where result_id=target_result and deleted_at is null;
  for source_row in select item from jsonb_array_elements(payload) item loop
    select id into strict target_driver from public.drivers
    where season_id=target_season and slug=source_row->>'slug' and deleted_at is null;
    insert into public.result_entries(result_id,driver_id,position,kart_number,laps,total_time_ms,best_lap_ms,
      penalty_ms,status,pole,fastest_lap,best_pit,penalty_points,sporting_note,external_competitor_id)
    values(target_result,target_driver,(source_row->>'position')::integer,(source_row->>'kart_number')::integer,
      (source_row->>'laps')::integer,(source_row->>'total_time_ms')::bigint,(source_row->>'best_lap_ms')::integer,
      (source_row->>'penalty_ms')::integer,source_row->>'status',(source_row->>'pole')::boolean,(source_row->>'fastest_lap')::boolean,
      (source_row->>'best_pit')::boolean,(source_row->>'penalty_points')::numeric,source_row->>'sporting_note',
      (source_row->>'external_competitor_id')::bigint)
    on conflict(result_id,driver_id) where deleted_at is null do update set
      position=excluded.position,kart_number=excluded.kart_number,laps=excluded.laps,total_time_ms=excluded.total_time_ms,
      best_lap_ms=excluded.best_lap_ms,penalty_ms=excluded.penalty_ms,status=excluded.status,pole=excluded.pole,
      fastest_lap=excluded.fastest_lap,best_pit=excluded.best_pit,penalty_points=excluded.penalty_points,
      sporting_note=excluded.sporting_note,external_competitor_id=excluded.external_competitor_id
    returning id,points into target_entry,result_points;
    if result_points<>(source_row->>'expected_points')::numeric then
      raise exception 'Stage 5 points mismatch: driver %, got %',source_row->>'slug',result_points;
    end if;

    insert into public.laps(result_id,result_entry_id,driver_id,lap_number,lap_time_ms,elapsed_time_ms,valid)
    select target_result,target_entry,target_driver,(lap->>'number')::integer,(lap->>'time_ms')::integer,(lap->>'elapsed_ms')::bigint,true
    from jsonb_array_elements(source_row->'lap_times') lap
    on conflict(result_entry_id,lap_number) where deleted_at is null do update set
      lap_time_ms=excluded.lap_time_ms,elapsed_time_ms=excluded.elapsed_time_ms,valid=excluded.valid;
  end loop;

  select count(*) into imported_count from public.result_entries where result_id=target_result and deleted_at is null;
  if imported_count<>@@N@@ then raise exception 'Stage 5 must have @@N@@ entries, got %',imported_count; end if;
  select count(*) into imported_count from public.laps where result_id=target_result and deleted_at is null;
  if imported_count<>@@VOLTAS@@ then raise exception 'Stage 5 must have @@VOLTAS@@ laps, got %',imported_count; end if;
  update public.sessions set status='homologated',starts_at='@@INICIO@@',updated_at=now() where id=target_session;

  -- Tomada de tempo (Super Pole): não pontua e fica fora das visões públicas; serve ao painel.
  select id into target_session from public.sessions
  where stage_id=target_stage and name='Tomada de tempo - Endurance' and deleted_at is null;
  if target_session is null then
    insert into public.sessions(stage_id,name,kind,starts_at,status)
    values(target_stage,'Tomada de tempo - Endurance','qualifying','@@INICIO_TOMADA@@','homologated') returning id into target_session;
  end if;
  select id into target_result from public.results where session_id=target_session and category_id is null and deleted_at is null;
  if target_result is null then
    insert into public.results(stage_id,session_id,category_id,title,status,version,fastest_lap_ms,published_at,source_system,external_racing_id,external_imported_at)
    values(target_stage,target_session,null,'Tomada de tempo - 5a etapa - Endurance','published',1,@@POLE@@,now(),'kartodromo_timing',2026121291,now())
    returning id into target_result;
  end if;
  for source_row in select item from jsonb_array_elements(quali) item loop
    select id into strict target_driver from public.drivers
    where season_id=target_season and slug=source_row->>'slug' and deleted_at is null;
    insert into public.result_entries(result_id,driver_id,position,kart_number,laps,best_lap_ms,status,pole,fastest_lap,penalty_points)
    values(target_result,target_driver,(source_row->>'position')::integer,(source_row->>'kart')::integer,
      jsonb_array_length(source_row->'laps'),(source_row->>'best')::integer,'classified',false,false,0)
    on conflict(result_id,driver_id) where deleted_at is null do update set
      position=excluded.position,kart_number=excluded.kart_number,laps=excluded.laps,best_lap_ms=excluded.best_lap_ms
    returning id into target_entry;
    insert into public.laps(result_id,result_entry_id,driver_id,lap_number,lap_time_ms,elapsed_time_ms,valid,invalid_reason)
    select target_result,target_entry,target_driver,(lap->>'n')::integer,(lap->>'ms')::integer,(lap->>'elapsed')::bigint,
      (lap->>'valid')::boolean,case when (lap->>'valid')::boolean then null else 'Invalidada pela cronometragem' end
    from jsonb_array_elements(source_row->'laps') lap
    on conflict(result_entry_id,lap_number) where deleted_at is null do update set
      lap_time_ms=excluded.lap_time_ms,elapsed_time_ms=excluded.elapsed_time_ms;
  end loop;
  update public.result_entries set points=0 where result_id=target_result;

  insert into public.import_batches(stage_id,source,original_filename,content_hash,status,confidence,diagnostics)
  values(target_stage,'manual_csv','2026-12-12-stage-5.json','@@HASH@@','imported',100,
    jsonb_build_object('drivers',@@N@@,'entries',@@N@@,'laps',@@VOLTAS@@,'source','kartodromo_timing'))
  on conflict(content_hash) where content_hash is not null and deleted_at is null do nothing;

  -- Traçado usado na prova, conforme a cronometragem (o calendário previa o sentido normal).
  update public.stages set status='homologated',track='Traçado 01 invertido com chicane',updated_at=now() where id=target_stage;
  perform set_config('udk.migration_context','standings_rebuild',true);
  for target_category in select id from public.categories where season_id=target_season and slug in ('insanos','rapidos') and deleted_at is null loop
    perform public.recalculate_standings(target_season,target_category);
  end loop;
end
$migration$;
