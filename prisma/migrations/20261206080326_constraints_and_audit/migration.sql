ALTER TABLE "departments"
  ADD CONSTRAINT "departments_budget_check" CHECK ("budget" >= 0);

ALTER TABLE "job_titles"
  ADD CONSTRAINT "job_titles_salary_min_check" CHECK ("salary_range_min" > 0),
  ADD CONSTRAINT "job_titles_salary_range_check" CHECK ("salary_range_max" >= "salary_range_min");

ALTER TABLE "employees"
  ADD CONSTRAINT "employees_role_check" CHECK ("role" IN ('USER', 'MANAGER', 'HR_MANAGER', 'ADMIN')),
  ADD CONSTRAINT "employees_status_check" CHECK ("status" IN ('ACTIVE', 'INACTIVE', 'TERMINATED')),
  ADD CONSTRAINT "employees_base_salary_check" CHECK ("base_salary" > 0);

ALTER TABLE "leave_requests"
  ADD CONSTRAINT "leave_requests_type_check" CHECK ("type" IN ('SICK', 'CASUAL', 'VACATION')),
  ADD CONSTRAINT "leave_requests_status_check" CHECK ("status" IN ('PENDING', 'APPROVED_BY_MANAGER', 'APPROVED_BY_HR', 'REJECTED')),
  ADD CONSTRAINT "leave_requests_date_check" CHECK ("end_date" >= "start_date");

ALTER TABLE "payrolls"
  ADD CONSTRAINT "payrolls_base_salary_check" CHECK ("base_salary" > 0),
  ADD CONSTRAINT "payrolls_bonuses_check" CHECK ("bonuses" >= 0),
  ADD CONSTRAINT "payrolls_deductions_check" CHECK ("deductions" >= 0),
  ADD CONSTRAINT "payrolls_status_check" CHECK ("status" IN ('PENDING', 'PAID'));

CREATE OR REPLACE FUNCTION log_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  old_data JSONB := NULL;
  new_data JSONB := NULL;
  target_id INT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    old_data := to_jsonb(OLD) - 'password';
    target_id := OLD.id;
  ELSIF TG_OP = 'UPDATE' THEN
    old_data := to_jsonb(OLD) - 'password';
    new_data := to_jsonb(NEW) - 'password';
    target_id := NEW.id;
  ELSE
    new_data := to_jsonb(NEW) - 'password';
    target_id := NEW.id;
  END IF;

  INSERT INTO audit_logs (actor_id, action, table_name, record_id, old_value, new_value, ip_address)
  VALUES (
    NULLIF(current_setting('app.current_user_id', true), '')::INT,
    TG_OP,
    TG_TABLE_NAME,
    target_id,
    old_data,
    new_data,
    NULLIF(current_setting('app.current_ip', true), '')
  );

  RETURN NULL;
END;
$$;

CREATE TRIGGER employees_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON "employees"
FOR EACH ROW EXECUTE FUNCTION log_audit_event();

CREATE TRIGGER payrolls_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON "payrolls"
FOR EACH ROW EXECUTE FUNCTION log_audit_event();