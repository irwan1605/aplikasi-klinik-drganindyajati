CREATE TABLE IF NOT EXISTS clinic_doctors (
 id INT PRIMARY KEY, payload JSON NOT NULL,
 master_id CHAR(36) GENERATED ALWAYS AS (payload->>'$.id') STORED UNIQUE,
 code VARCHAR(40) GENERATED ALWAYS AS (payload->>'$.code') STORED UNIQUE,
 name VARCHAR(160) GENERATED ALWAYS AS (payload->>'$.name') STORED,
 poli VARCHAR(12) GENERATED ALWAYS AS (payload->>'$.poli') STORED
);
CREATE TABLE IF NOT EXISTS clinic_procedures (
 id INT PRIMARY KEY, payload JSON NOT NULL,
 master_id CHAR(36) GENERATED ALWAYS AS (payload->>'$.id') STORED UNIQUE,
 code VARCHAR(40) GENERATED ALWAYS AS (payload->>'$.code') STORED UNIQUE,
 name VARCHAR(160) GENERATED ALWAYS AS (payload->>'$.name') STORED,
 poli VARCHAR(12) GENERATED ALWAYS AS (payload->>'$.poli') STORED
);
