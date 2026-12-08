ALTER TABLE products ADD COLUMN mongo_id TEXT;

CREATE UNIQUE INDEX idx_products_mongo_id
ON products(mongo_id)
WHERE mongo_id IS NOT NULL;

ALTER TABLE site_settings ADD COLUMN mongo_id TEXT;

ALTER TABLE site_settings ADD COLUMN created_at TEXT;
