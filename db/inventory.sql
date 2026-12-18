CREATE TABLE IF NOT EXISTS medicines (
 id INT PRIMARY KEY, payload JSON NOT NULL,
 drug_id CHAR(36) GENERATED ALWAYS AS (payload->>'$.id') STORED UNIQUE,
 code VARCHAR(200) GENERATED ALWAYS AS (payload->>'$.code') STORED UNIQUE
);
CREATE TABLE IF NOT EXISTS medicine_batches (
 id INT PRIMARY KEY, payload JSON NOT NULL,
 batch_id CHAR(36) GENERATED ALWAYS AS (payload->>'$.id') STORED UNIQUE,
 drug_id CHAR(36) GENERATED ALWAYS AS (payload->>'$.drug') STORED,
 lot VARCHAR(200) GENERATED ALWAYS AS (payload->>'$.lot') STORED,
 UNIQUE KEY medicine_lot (drug_id, lot)
);
CREATE TABLE IF NOT EXISTS stock_moves (
 id INT PRIMARY KEY, payload JSON NOT NULL,
 batch_id CHAR(36) GENERATED ALWAYS AS (payload->>'$.batch') STORED,
 INDEX(batch_id)
);
