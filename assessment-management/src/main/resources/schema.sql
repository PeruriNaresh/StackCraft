-- ============================================================================
-- STACKCRAFT ENTERPRISE ASSESSMENT MANAGEMENT SCHEMA DDL
-- ============================================================================

CREATE TABLE IF NOT EXISTS student (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    target_track VARCHAR(255) DEFAULT 'Full-Stack Enterprise Engineering',
    status VARCHAR(50) DEFAULT 'APPROVED',
    avatar VARCHAR(50) DEFAULT '👨‍🎓',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assessment (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(100) UNIQUE NOT NULL,
    level INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    type VARCHAR(100) NOT NULL,
    template_id VARCHAR(100),
    evaluation_strategy VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assessment_version (
    id VARCHAR(64) PRIMARY KEY,
    assessment_id VARCHAR(64) REFERENCES assessment(id) ON DELETE CASCADE,
    version_num INT NOT NULL DEFAULT 1,
    files_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    test_suite_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assessment_session (
    session_id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    assessment_id VARCHAR(64),
    workspace_path VARCHAR(500),
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(50) NOT NULL DEFAULT 'IN_PROGRESS',
    current_level INT NOT NULL DEFAULT 1,
    total_score INT NOT NULL DEFAULT 0,
    max_score INT NOT NULL DEFAULT 4000,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS submission (
    id VARCHAR(64) PRIMARY KEY,
    session_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    level_num INT NOT NULL,
    submitted_files JSONB NOT NULL DEFAULT '{}'::jsonb,
    score INT NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL,
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS execution_log (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    session_id VARCHAR(64) NOT NULL,
    level_num INT NOT NULL,
    status VARCHAR(50) NOT NULL,
    logs TEXT,
    build_output TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS result (
    id VARCHAR(64) PRIMARY KEY,
    session_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    final_score INT NOT NULL DEFAULT 0,
    max_score INT NOT NULL DEFAULT 4000,
    status VARCHAR(50) NOT NULL,
    passed BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS score (
    id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    session_id VARCHAR(64) NOT NULL,
    level_num INT NOT NULL,
    raw_score INT NOT NULL DEFAULT 0,
    penalty INT NOT NULL DEFAULT 0,
    final_score INT NOT NULL DEFAULT 0,
    awarded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assessment_blueprint (
    blueprint_id VARCHAR(64) PRIMARY KEY,
    session_id VARCHAR(64) UNIQUE NOT NULL,
    session_code VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    deterministic_seed VARCHAR(64) NOT NULL,
    integrity_hash VARCHAR(64) NOT NULL,
    navigation_strategy VARCHAR(64) NOT NULL DEFAULT 'SEQUENTIAL_LEVEL_LOCKING',
    blueprint_json JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS workspace_snapshot (
    snapshot_id VARCHAR(64) PRIMARY KEY,
    session_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    level_num INT NOT NULL,
    reason VARCHAR(50) NOT NULL DEFAULT 'AUTOSAVE',
    files_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
