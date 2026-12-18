-- Tabs saved before query tabs existed have no `kind`: they are all table tabs.
UPDATE settings
SET value = json_set(value, '$.tabs', json((
    SELECT json_group_array(json(json_set(tab.value, '$.kind', 'table')))
    FROM json_each(settings.value, '$.tabs') AS tab
)))
WHERE key = 'tabs';
