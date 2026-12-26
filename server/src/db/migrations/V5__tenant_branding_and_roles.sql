-- PG CRM V5 Migration: Multi-Tenant Roles & Dynamic White-Label Branding

ALTER TABLE owners
    ADD COLUMN tenant_id BIGINT NULL AFTER id,
    ADD COLUMN role VARCHAR(30) NOT NULL DEFAULT 'ADMIN' AFTER active;

UPDATE owners SET tenant_id = id WHERE tenant_id IS NULL;

ALTER TABLE owners
    ADD INDEX idx_owners_tenant_id (tenant_id),
    ADD CONSTRAINT fk_owners_tenant FOREIGN KEY (tenant_id) REFERENCES owners(id);

CREATE TABLE tenant_branding (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tenant_id BIGINT NOT NULL UNIQUE,
    brand_name VARCHAR(120) NOT NULL,
    logo_url VARCHAR(500) NULL,
    logo_storage_path VARCHAR(500) NULL,
    logo_content_type VARCHAR(100) NULL,
    logo_file_name VARCHAR(255) NULL,
    theme_mode VARCHAR(16) NOT NULL DEFAULT 'light',
    theme_preset VARCHAR(32) NOT NULL DEFAULT 'default',
    primary_color VARCHAR(16) NOT NULL DEFAULT '#C24D33',
    secondary_color VARCHAR(16) NOT NULL DEFAULT '#1E8393',
    accent_color VARCHAR(16) NOT NULL DEFAULT '#0F3941',
    background_color VARCHAR(16) NOT NULL DEFAULT '#FAF7F2',
    surface_color VARCHAR(16) NOT NULL DEFAULT '#FFFFFF',
    text_color VARCHAR(16) NOT NULL DEFAULT '#0F172A',
    muted_color VARCHAR(16) NOT NULL DEFAULT '#64748B',
    border_color VARCHAR(16) NOT NULL DEFAULT '#E2E8E9',
    sidebar_background VARCHAR(16) NOT NULL DEFAULT '#F0F8F9',
    sidebar_text VARCHAR(16) NOT NULL DEFAULT '#16444D',
    theme_configuration JSON NULL,
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_tenant_branding_tenant FOREIGN KEY (tenant_id) REFERENCES owners(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_tenant_branding_onboarding ON tenant_branding(tenant_id, onboarding_completed);
