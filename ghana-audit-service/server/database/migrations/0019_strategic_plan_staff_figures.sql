-- The Strategic Plan 2026-2030 (Annex D, "Manpower Resource & Capacity
-- Building") gives the staff of the Service as 2,278, of whom 1,729 are
-- operational staff and 550 are qualified accountants. Bring the staff figures
-- the site started with (migration 0018) in line with it: "Staff Members" on
-- the home page and /about, and "Our Workforce" on /about/departmental-profile.
--
-- Each statement applies only while the figure still reads exactly as it was
-- inserted: one an admin has edited at /admin/site-stats is left alone. A
-- staff total coming from the HR application is not affected either — it is
-- kept in `api_value` and takes precedence over `manual_value`. Running the
-- migration again changes nothing.
UPDATE `site_stats` SET `manual_value` = 2278 WHERE `stat_key` = 'home_staff_members' AND `manual_value` = 2295;--> statement-breakpoint
UPDATE `site_stats` SET `manual_value` = 2278 WHERE `stat_key` = 'workforce_total_staff' AND `manual_value` = 2295;--> statement-breakpoint
UPDATE `site_stats` SET `label` = 'Operational Staff', `suffix` = NULL, `manual_value` = 1729 WHERE `stat_key` = 'workforce_audit_staff' AND `label` = 'Audit Staff' AND `suffix` = '+' AND `manual_value` = 1800;--> statement-breakpoint
UPDATE `site_stats` SET `label` = 'Qualified Accountants', `suffix` = NULL, `manual_value` = 550 WHERE `stat_key` = 'workforce_professional_accountants' AND `label` = 'Professional Accountants' AND `suffix` = '+' AND `manual_value` = 400;
