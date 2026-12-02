CREATE DATABASE IF NOT EXISTS smart_campus;
USE smart_campus;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS audit_log, cancellation, usage_log, maintenance, approval,
booking_item, booking, resource, resource_type, location, campus_user, department, role;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE role (
  role_id INT AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE department (
  dept_id INT AUTO_INCREMENT PRIMARY KEY,
  dept_name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE campus_user (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT NOT NULL,
  dept_id INT NOT NULL,
  FOREIGN KEY (role_id) REFERENCES role(role_id),
  FOREIGN KEY (dept_id) REFERENCES department(dept_id)
);

CREATE TABLE location (
  location_id INT AUTO_INCREMENT PRIMARY KEY,
  location_name VARCHAR(100) NOT NULL,
  dept_id INT,
  FOREIGN KEY (dept_id) REFERENCES department(dept_id)
);

CREATE TABLE resource_type (
  type_id INT AUTO_INCREMENT PRIMARY KEY,
  type_name VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE resource (
  resource_id INT AUTO_INCREMENT PRIMARY KEY,
  resource_name VARCHAR(120) NOT NULL,
  type_id INT NOT NULL,
  location_id INT NOT NULL,
  status ENUM('Available','Unavailable','Maintenance') DEFAULT 'Available',
  FOREIGN KEY (type_id) REFERENCES resource_type(type_id),
  FOREIGN KEY (location_id) REFERENCES location(location_id)
);

CREATE TABLE booking (
  booking_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  purpose VARCHAR(255) NOT NULL,
  status ENUM('Pending','Approved','Rejected','Cancelled') DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES campus_user(user_id)
);

CREATE TABLE booking_item (
  booking_item_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  resource_id INT NOT NULL,
  UNIQUE KEY unique_booking_resource (booking_id, resource_id),
  FOREIGN KEY (booking_id) REFERENCES booking(booking_id),
  FOREIGN KEY (resource_id) REFERENCES resource(resource_id)
);

CREATE TABLE approval (
  approval_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL UNIQUE,
  approver_id INT NOT NULL,
  decision ENUM('Approved','Rejected') NOT NULL,
  remarks VARCHAR(255),
  decided_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES booking(booking_id),
  FOREIGN KEY (approver_id) REFERENCES campus_user(user_id)
);

CREATE TABLE maintenance (
  maintenance_id INT AUTO_INCREMENT PRIMARY KEY,
  resource_id INT NOT NULL,
  reported_by INT NOT NULL,
  issue_description VARCHAR(255) NOT NULL,
  status ENUM('Open','In Progress','Resolved') DEFAULT 'Open',
  reported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (resource_id) REFERENCES resource(resource_id),
  FOREIGN KEY (reported_by) REFERENCES campus_user(user_id)
);

CREATE TABLE usage_log (
  usage_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  resource_id INT NOT NULL,
  actual_user_id INT NOT NULL,
  check_in DATETIME,
  check_out DATETIME,
  FOREIGN KEY (booking_id) REFERENCES booking(booking_id),
  FOREIGN KEY (resource_id) REFERENCES resource(resource_id),
  FOREIGN KEY (actual_user_id) REFERENCES campus_user(user_id)
);

CREATE TABLE cancellation (
  cancellation_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL UNIQUE,
  cancelled_by INT NOT NULL,
  reason VARCHAR(255),
  cancelled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (booking_id) REFERENCES booking(booking_id),
  FOREIGN KEY (cancelled_by) REFERENCES campus_user(user_id)
);

CREATE TABLE audit_log (
  audit_id INT AUTO_INCREMENT PRIMARY KEY,
  changed_by INT NOT NULL,
  action_description VARCHAR(255) NOT NULL,
  changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (changed_by) REFERENCES campus_user(user_id)
);

INSERT INTO role (role_name) VALUES
('Student'), ('Faculty'), ('Coordinator'), ('Department Admin'), ('Maintenance Staff'), ('Management');

INSERT INTO department (dept_name) VALUES
('Computer Science'), ('Electronics'), ('Mechanical'), ('Civil'), ('Management'), ('Design');

INSERT INTO campus_user (full_name,email,password_hash,role_id,dept_id) VALUES
('Vaibhav','vaibhav.student@example.com','$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',1,1),
('Faculty Demo','faculty@example.com','$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',2,1),
('Demo Coordinator','coordinator@example.com','$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',3,1),
('Demo Department Admin','admin@example.com','$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',4,1),
('Maintenance Staff','maintenance@example.com','$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',5,1),
('Management User','management@example.com','$2a$10$SryH8YMbhJmmGAGm6tzZ1eaaYE6vXGYUWXL5YG7czesyQClE3Qdzq',6,1);

INSERT INTO location (location_name,dept_id) VALUES
('CSE Computer Lab 1',1), ('CSE Computer Lab 2',1),
('Seminar Hall A',1), ('Smart Classroom 204',1),
('Electronics Lab',2), ('Innovation Workshop',3),
('Design Studio',6), ('Central Library Hall',1);

INSERT INTO resource_type (type_name) VALUES
('Computer Lab'), ('Seminar Hall'), ('Smart Classroom'), ('Electronics Equipment'), ('Workshop Equipment');

INSERT INTO resource (resource_name,type_id,location_id,status) VALUES
('Computer Lab 1',1,1,'Available'),
('Computer Lab 2',1,2,'Available'),
('Seminar Hall A',2,3,'Available'),
('Smart Classroom 204',3,4,'Available'),
('Arduino Kit 01',4,5,'Available'),
('Arduino Kit 02',4,5,'Available'),
('3D Printer 01',5,6,'Maintenance'),
('Projector 01',4,3,'Available'),
('Design Workstation 01',5,7,'Available'),
('Library Discussion Room',2,8,'Available');

INSERT INTO booking (user_id,booking_date,start_time,end_time,purpose,status) VALUES
(1, CURDATE(), '10:00:00', '11:00:00', 'DBMS practical work', 'Pending'),
(1, DATE_ADD(CURDATE(), INTERVAL 1 DAY), '12:00:00', '13:00:00', 'Project discussion', 'Approved');

INSERT INTO booking_item (booking_id,resource_id) VALUES (1,1),(2,3);
INSERT INTO approval (booking_id,approver_id,decision,remarks) VALUES
(2,2,'Approved','Demo approval record');
INSERT INTO audit_log (changed_by,action_description) VALUES
(1,'Sample student account created'),
(2,'Sample coordinator account created');
