-- Serawit Law: Safe cPanel Database Schema Migration
-- Copy and paste this into phpMyAdmin -> SQL tab to safely ensure all required columns exist.

DELIMITER $$
CREATE PROCEDURE IF NOT EXISTS AddColumnIfNotExists(
    IN tableName VARCHAR(64),
    IN colName VARCHAR(64),
    IN colDef VARCHAR(255)
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = tableName
          AND COLUMN_NAME = colName
    ) THEN
        SET @ddl = CONCAT('ALTER TABLE `', tableName, '` ADD COLUMN `', colName, '` ', colDef);
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END $$
DELIMITER ;

-- Profiles table updates (Staff login & permissions)
CALL AddColumnIfNotExists('profiles', 'employee_id', 'CHAR(36) NULL');
CALL AddColumnIfNotExists('profiles', 'permissions', 'JSON NULL');
CALL AddColumnIfNotExists('profiles', 'avatar_url', 'TEXT NULL');
CALL AddColumnIfNotExists('profiles', 'phone', 'VARCHAR(100) NULL');
CALL AddColumnIfNotExists('profiles', 'password_hash', 'VARCHAR(255) NULL');

-- Employees & Matters updates (RBAC & multi-staff assignments)
CALL AddColumnIfNotExists('employees', 'permissions', 'JSON NULL');
CALL AddColumnIfNotExists('matters', 'assigned_staff_ids', 'JSON NULL');
CALL AddColumnIfNotExists('matters', 'filing_number', 'VARCHAR(255) NULL');
CALL AddColumnIfNotExists('matters', 'metadata', 'JSON NULL');
ALTER TABLE `matters` MODIFY COLUMN `stage` VARCHAR(100) DEFAULT 'INTAKE';

-- Tasks & Portal updates
CALL AddColumnIfNotExists('tasks', 'client_visible', 'BOOLEAN DEFAULT FALSE');
CALL AddColumnIfNotExists('tasks', 'status', 'VARCHAR(50) DEFAULT "TODO"');
CALL AddColumnIfNotExists('tasks', 'priority', 'VARCHAR(50) DEFAULT "MEDIUM"');
CALL AddColumnIfNotExists('messages', 'read_at', 'DATETIME NULL');
CALL AddColumnIfNotExists('appointments', 'reminder_sent_at', 'DATETIME NULL');
CALL AddColumnIfNotExists('appointments', 'application_type', 'VARCHAR(100) NULL');
CALL AddColumnIfNotExists('appointments', 'status', 'VARCHAR(100) DEFAULT "SCHEDULED"');
CALL AddColumnIfNotExists('leads', 'case_type', 'VARCHAR(100) NULL');
CALL AddColumnIfNotExists('clients', 'address', 'TEXT NULL');
CALL AddColumnIfNotExists('clients', 'trust_balance', 'DECIMAL(12, 2) DEFAULT 0.00');
CALL AddColumnIfNotExists('clients', 'password_hash', 'VARCHAR(255) NULL');
CALL AddColumnIfNotExists('clients', 'email_notifications', 'BOOLEAN DEFAULT TRUE');

-- USCIS Forms updates (Editable fees, editions & verification tracking)
CALL AddColumnIfNotExists('uscis_forms', 'fee', 'VARCHAR(50) DEFAULT "$0"');
CALL AddColumnIfNotExists('uscis_forms', 'edition_date', 'VARCHAR(100) DEFAULT "Ed. 2025"');
CALL AddColumnIfNotExists('uscis_forms', 'last_checked_at', 'DATETIME NULL');

DROP PROCEDURE IF EXISTS AddColumnIfNotExists;
