-- Aisle of the Damned: rivers and lakes can be swum (docs/SWIMMING.md, js/swim.js).
-- The low rows of aotd.terrain and aotd.terrain_box (js/water.js walls) stop nobody any more, walking or shooting.
-- segment_clear is 20261221190000_aotd_water.sql's with "not b.low" for "(body or not b.low)"; houses, trees, city walls
-- and the edge of the zone stop a body as before, and swimming is slower than walking, so the speed rules hold as they are.
-- The rows stay: they say where the water is. An older client keeps walking round them. Ponds, bays and city basins
-- were never low and stay shut. Safe to run again. Put this on the server before the client that swims.

create or replace function aotd.segment_clear(area text, ax float8, az float8, bx float8, bz float8, body boolean)
returns boolean language sql stable strict set search_path = '' as $$
  with k as (
    select bx-ax dx, bz-az dz, (bx-ax)^2+(bz-az)^2 len2,
      case when body and area <> 'town' then 0.4 else 0.0 end as pad,
      aotd.pos_eps(greatest(abs(ax),abs(az),abs(bx),abs(bz))) slack,
      aotd.zone_bounds(area) hb
  )
  select hb is not null
    and greatest(abs(ax),abs(bx)) <= hb[1]-pad and greatest(abs(az),abs(bz)) <= hb[2]-pad
    and not exists(
      select from aotd.terrain b
      cross join lateral (select case when len2>0 then
        greatest(0,least(1,((b.x-ax)*dx+(b.z-az)*dz)/len2)) else 0 end as u) q
      where b.zone=area and not b.low
        and b.x between least(ax,bx)-aotd.circle_max()-pad and greatest(ax,bx)+aotd.circle_max()+pad
        and b.z between least(az,bz)-aotd.circle_max()-pad and greatest(az,bz)+aotd.circle_max()+pad
        and (b.x-ax-q.u*dx)^2 + (b.z-az-q.u*dz)^2
            < (b.r+pad-case when q.u=0 then slack else slack/2 end)^2)
    and not exists(
      select from aotd.terrain_box b
      where b.zone=area and not b.low
        and b.x between least(ax,bx)-aotd.box_max()-pad and greatest(ax,bx)+aotd.box_max()+pad
        and b.z between least(az,bz)-aotd.box_max()-pad and greatest(az,bz)+aotd.box_max()+pad
        and aotd.seg_box_blocked(ax,az,bx,bz,b.x,b.z,b.hw,b.hd,b.rot,pad,slack))
  from k
$$;

revoke all on function aotd.segment_clear(text, float8, float8, float8, float8, boolean) from public, anon, authenticated;
