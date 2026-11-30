ALTER TABLE `auditor_general_message` ADD `tenure_start` varchar(10);--> statement-breakpoint
-- The year the serving Auditor-General took office was hard-coded on
-- /about/past-auditors-general ("2021 - Present"). Only set it when the record
-- still names that holder (however the name is styled) — an admin may already
-- have entered someone else.
UPDATE `auditor_general_message` SET `tenure_start` = '2021' WHERE `tenure_start` IS NULL AND EXISTS (SELECT 1 FROM `auditor_general_message_translations` WHERE `auditor_general_message_translations`.`message_id` = `auditor_general_message`.`id` AND `auditor_general_message_translations`.`locale` = 'en' AND `auditor_general_message_translations`.`name` LIKE '%Akuamoah Asiedu%');--> statement-breakpoint
-- The list that was hard-coded on /about/past-auditors-general, most recent
-- first. past_auditors_general has existed (unused) since the first migration,
-- so both inserts only run against empty tables. The page orders by tenure;
-- display_order keeps the old order for the two entries with identical years.
INSERT INTO `past_auditors_general` (`tenure_start`, `tenure_end`, `photo`, `display_order`) SELECT `seed`.`tenure_start`, `seed`.`tenure_end`, `seed`.`photo`, `seed`.`display_order` FROM (
	SELECT '2016' AS `tenure_start`, '2020' AS `tenure_end`, '/images/ags/daniel_yaw_domelevo.jpg' AS `photo`, 1 AS `display_order`
	UNION ALL SELECT '2009', '2016', '/images/ags/richard_q._quartey.jpg', 2
	UNION ALL SELECT '2001', '2009', '/images/ags/edward_dua_agyeman.jpg', 3
	UNION ALL SELECT '1990', '2001', '/images/ags/osei_tutu_prempeh.jpg', 4
	UNION ALL SELECT '1983', '1989', '/images/ags/richard_tello_nelson.jpg', 5
	UNION ALL SELECT '1982', '1983', '/images/ags/james_benoni_haizel_coleman.jpg', 6
	UNION ALL SELECT '1963', '1981', '/images/ags/ahenkora_osei.jpg', 7
	UNION ALL SELECT '1963', '1981', '/images/ags/neville-warde-sabine.jpeg', 8
	UNION ALL SELECT '1946', '1951', NULL, 9
	UNION ALL SELECT '1938', '1946', NULL, 10
	UNION ALL SELECT '1933', '1938', NULL, 11
	UNION ALL SELECT '1910', '1932', NULL, 12
) AS `seed` WHERE NOT EXISTS (SELECT 1 FROM `past_auditors_general`);--> statement-breakpoint
INSERT INTO `past_ag_translations` (`past_ag_id`, `locale`, `name`) SELECT `past_auditors_general`.`id`, 'en', `seed`.`name` FROM (
	SELECT 1 AS `display_order`, '2016' AS `tenure_start`, 'Daniel Yaw Domelevo' AS `name`
	UNION ALL SELECT 2, '2009', 'Richard Quartei Quartey'
	UNION ALL SELECT 3, '2001', 'Edward Dua Agyeman'
	UNION ALL SELECT 4, '1990', 'Osei Tutu Prempeh'
	UNION ALL SELECT 5, '1983', 'Richard Tello Nelson'
	UNION ALL SELECT 6, '1982', 'James Benoni Haizel Coleman'
	UNION ALL SELECT 7, '1963', 'Ahenkora Osei'
	UNION ALL SELECT 8, '1963', 'Neville Warde Sabine'
	UNION ALL SELECT 9, '1946', 'R. F. Pinder'
	UNION ALL SELECT 10, '1938', 'Henry Vernon Cusack'
	UNION ALL SELECT 11, '1933', 'Arthur Stanley Cramer'
	UNION ALL SELECT 12, '1910', 'Walter Bowerley'
) AS `seed` INNER JOIN `past_auditors_general` ON `past_auditors_general`.`display_order` = `seed`.`display_order` AND `past_auditors_general`.`tenure_start` = `seed`.`tenure_start` WHERE NOT EXISTS (SELECT 1 FROM `past_ag_translations`);
