-- 009: map coordinates and street addresses for every hole
-- Why: the Map tab is now a real street map with a dotted route between holes, so each
-- hole needs a latitude/longitude. Addresses that only said "The Grid" / "Downtown" are
-- filled in from public listings. When the referee changes an address with Edit hole,
-- the app looks up new coordinates automatically.

alter table public.holes
  add column lat double precision,
  add column lng double precision;

update public.holes set lat = 35.6111079, lng = -77.3582645 where number = 1;
update public.holes set address = '301 S Jarvis St, Greenville NC 27858', lat = 35.6114690, lng = -77.3657822 where number = 2;
update public.holes set address = '201 S Jarvis St, Greenville NC 27858', lat = 35.6124220, lng = -77.3655470 where number = 3;
update public.holes set lat = 35.6118850, lng = -77.3671030 where number = 4;
update public.holes set lat = 35.6119420, lng = -77.3723568 where number = 5;
update public.holes set address = '120 W 5th St, Downtown Greenville NC 27858', lat = 35.6115491, lng = -77.3738027 where number = 6;
update public.holes set lat = 35.6094398, lng = -77.3772399 where number = 7;
update public.holes set address = '114 E 5th St, Downtown Greenville NC 27858', lat = 35.6107228, lng = -77.3725458 where number = 8;
update public.holes set address = '120 E 5th St, Downtown Greenville NC 27858', lat = 35.6108208, lng = -77.3722339 where number = 9;
