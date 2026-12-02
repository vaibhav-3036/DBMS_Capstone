-- Run this once on an existing smart_campus database.
-- It preserves existing data and gives all demo accounts the password Campus@123.
USE smart_campus;

ALTER TABLE campus_user
  ADD COLUMN password_hash VARCHAR(255) NULL AFTER email;

UPDATE campus_user
SET password_hash = '$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq'
WHERE password_hash IS NULL;

ALTER TABLE campus_user
  MODIFY password_hash VARCHAR(255) NOT NULL;

INSERT INTO campus_user (full_name, email, password_hash, role_id, dept_id)
SELECT 'Vaibhav', 'vaibhav.student@example.com',
       '$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',
       role.role_id, (SELECT MIN(dept_id) FROM department)
FROM role
WHERE role.role_name = 'Student'
  AND NOT EXISTS (
    SELECT 1 FROM campus_user WHERE email = 'vaibhav.student@example.com'
  );

INSERT INTO campus_user (full_name, email, password_hash, role_id, dept_id)
SELECT 'Faculty Demo', 'faculty@example.com',
       '$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',
       role.role_id, (SELECT MIN(dept_id) FROM department)
FROM role
WHERE role.role_name = 'Faculty'
  AND NOT EXISTS (
    SELECT 1 FROM campus_user WHERE email = 'faculty@example.com'
  );

INSERT INTO campus_user (full_name, email, password_hash, role_id, dept_id)
SELECT 'Demo Coordinator', 'coordinator@example.com',
       '$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',
       role.role_id, (SELECT MIN(dept_id) FROM department)
FROM role
WHERE role.role_name = 'Coordinator'
  AND NOT EXISTS (
    SELECT 1 FROM campus_user WHERE email = 'coordinator@example.com'
  );

INSERT INTO campus_user (full_name, email, password_hash, role_id, dept_id)
SELECT 'Demo Department Admin', 'admin@example.com',
       '$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',
       role.role_id, (SELECT MIN(dept_id) FROM department)
FROM role
WHERE role.role_name = 'Department Admin'
  AND NOT EXISTS (
    SELECT 1 FROM campus_user WHERE email = 'admin@example.com'
  );

INSERT INTO campus_user (full_name, email, password_hash, role_id, dept_id)
SELECT 'Maintenance Staff', 'maintenance@example.com',
       '$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',
       role.role_id, (SELECT MIN(dept_id) FROM department)
FROM role
WHERE role.role_name = 'Maintenance Staff'
  AND NOT EXISTS (
    SELECT 1 FROM campus_user WHERE email = 'maintenance@example.com'
  );

INSERT INTO campus_user (full_name, email, password_hash, role_id, dept_id)
SELECT 'Management User', 'management@example.com',
       '$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',
       role.role_id, (SELECT MIN(dept_id) FROM department)
FROM role
WHERE role.role_name = 'Management'
  AND NOT EXISTS (
    SELECT 1 FROM campus_user WHERE email = 'management@example.com'
  );
