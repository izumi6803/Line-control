CREATE UNIQUE INDEX IF NOT EXISTS transfer_items_one_active_per_employee
  ON transfer_items ("employeeId") WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS transfer_items_employee_status_idx
  ON transfer_items ("employeeId", status);
