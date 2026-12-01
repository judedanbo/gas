-- The Strategic Plan 2026-2030 (Annex D) gives the staff strength of the
-- Service as 2,278. The "Staff Members" figure on the home page and on /about
-- was seeded as 2,295; bring it in line with the Plan.
--
-- Only while it still holds the seeded value: a figure an admin has entered at
-- /admin/site-stats is left alone, and so is the HR application's figure, which
-- is kept in `api_value` and takes precedence once that integration is set up.
-- Running it again changes nothing.
UPDATE `site_stats` SET `manual_value` = 2278 WHERE `stat_key` = 'home_staff_members' AND `manual_value` = 2295;
