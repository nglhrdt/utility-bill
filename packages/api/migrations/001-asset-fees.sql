BEGIN;

ALTER TABLE assets ADD COLUMN fee_changes JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE assets a SET fee_changes = history.fees
FROM (
  SELECT owner_subject, asset_id,
    jsonb_agg(jsonb_build_object('year', year, 'month', (fee->>'month')::integer,
      'amountCents', (fee->>'amountCents')::integer) ORDER BY year, (fee->>'month')::integer) AS fees
  FROM utility_bills CROSS JOIN LATERAL jsonb_array_elements(fee_changes) AS fee
  GROUP BY owner_subject, asset_id
) history
WHERE a.owner_subject = history.owner_subject AND a.id = history.asset_id;

ALTER TABLE utility_bills DROP COLUMN fee_changes;

COMMIT;
