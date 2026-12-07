-- Per-product size chart (overrides the category / store chart) and a product video.
ALTER TABLE products ADD COLUMN IF NOT EXISTS size_guide jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT '' CHECK (length(video_url) <= 600);
