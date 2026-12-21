CREATE TABLE IF NOT EXISTS odontogram_history (
  visit_id INT NOT NULL,
  owner_key CHAR(64) NOT NULL,
  payload JSON NOT NULL,
  updated_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (visit_id,owner_key)
) ENGINE=InnoDB;
