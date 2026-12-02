-- Integrity guards that Prisma cannot express declaratively

-- 1) Business rule checks on asset values
ALTER TABLE "asset_master"
  ADD CONSTRAINT "asset_cost_nonneg" CHECK ("cost" >= 0),
  ADD CONSTRAINT "asset_salvage_valid" CHECK ("salvageValue" >= 0 AND "salvageValue" <= "cost"),
  ADD CONSTRAINT "asset_life_positive" CHECK ("usefulLifeMonths" > 0);

ALTER TABLE "asset_disposal"
  ADD CONSTRAINT "disposal_sale_nonneg" CHECK ("saleAmount" >= 0);

-- 2) Only ONE open (PENDING) transfer / disposal per asset at any time
CREATE UNIQUE INDEX "asset_transfer_one_pending" ON "asset_transfer" ("assetId") WHERE "status" = 'PENDING';
CREATE UNIQUE INDEX "asset_disposal_one_pending" ON "asset_disposal" ("assetId") WHERE "status" = 'PENDING';

-- 3) Append-only tables: audit_log, approval_history, asset_movement
CREATE OR REPLACE FUNCTION fams_block_modification() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only (% not allowed)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION fams_block_modification();
CREATE TRIGGER approval_history_append_only BEFORE UPDATE OR DELETE ON "approval_history"
  FOR EACH ROW EXECUTE FUNCTION fams_block_modification();
CREATE TRIGGER asset_movement_append_only BEFORE UPDATE OR DELETE ON "asset_movement"
  FOR EACH ROW EXECUTE FUNCTION fams_block_modification();
