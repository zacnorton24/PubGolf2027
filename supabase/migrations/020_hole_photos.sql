-- 020: a photo for each hole on the Course tab
-- Why: each stop gets a picture. Taken from each business's own website (their storefront
-- or share image), credited on the card. Christy's site only has its logo, so that's used.
-- No official photos exist for Angus Grill (its website domain is parked/for sale),
-- Dirty Dan's or 5th Street, and the two house stops are private homes; those stay blank
-- until the referee uploads one with Edit hole. Street View images can't be reused under
-- Google's terms, so none are used.
-- backup_photo_url is shown when a hole moves to its backup bar.

alter table public.holes
  add column photo_url text,
  add column photo_credit text,
  add column backup_photo_url text;

update public.holes set photo_url = 'assets/holes/christys.jpg', photo_credit = 'christyseuropub.com' where number = 2;
update public.holes set photo_url = 'assets/holes/hardware.jpg', photo_credit = '5thstreethardware.com' where number = 6;
update public.holes set photo_url = 'assets/holes/pitt-street.jpg', photo_credit = 'pittstreetbrewing.com' where number = 7;
update public.holes set photo_url = 'assets/holes/nash.jpg', photo_credit = 'eatatnash.com' where number = 8;
update public.holes set backup_photo_url = 'assets/holes/hardware.jpg' where number = 9;
