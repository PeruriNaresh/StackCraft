const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'PgLocal#84River!',
  database: 'stackcraft'
});

async function setupDatabase() {
  console.log('Connecting to PostgreSQL database "stackcraft" on localhost:5432...');
  const client = await pool.connect();

  try {
    console.log('Creating database schema and tables in stackcraft...');

    await client.query(`
      -- USERS TABLE
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        full_name VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'STUDENT',
        avatar VARCHAR(50) DEFAULT '👨‍🎓',
        xp INT NOT NULL DEFAULT 0,
        total_score INT NOT NULL DEFAULT 0,
        completed_assessments INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      -- QUESTION BANK TABLE (12 STANDARD CHALLENGES ACROSS 4 LEVELS)
      CREATE TABLE IF NOT EXISTS question_bank (
        id VARCHAR(64) PRIMARY KEY,
        code VARCHAR(100) UNIQUE NOT NULL,
        level INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        technology VARCHAR(100) NOT NULL,
        difficulty VARCHAR(50) NOT NULL,
        base_points INT NOT NULL DEFAULT 1000,
        description TEXT NOT NULL,
        files JSONB NOT NULL DEFAULT '{}'::jsonb,
        status VARCHAR(50) NOT NULL DEFAULT 'PUBLISHED',
        author VARCHAR(100) NOT NULL DEFAULT 'Elena Rostova',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      -- ACTIVE EXAM SESSIONS TABLE
      CREATE TABLE IF NOT EXISTS active_sessions (
        session_id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        completed_at TIMESTAMP WITH TIME ZONE,
        status VARCHAR(50) NOT NULL DEFAULT 'IN_PROGRESS',
        current_level INT NOT NULL DEFAULT 1,
        total_score INT NOT NULL DEFAULT 0,
        max_score INT NOT NULL DEFAULT 4000,
        time_remaining_seconds INT NOT NULL DEFAULT 2700,
        questions JSONB NOT NULL DEFAULT '{}'::jsonb,
        files JSONB NOT NULL DEFAULT '{}'::jsonb,
        level_status JSONB NOT NULL DEFAULT '{}'::jsonb,
        level_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
        assigned_questions JSONB NOT NULL DEFAULT '{}'::jsonb,
        level_progress JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      -- ASSESSMENT HISTORY TABLE (PERSISTENT CANDIDATE EXAM ATTEMPTS)
      CREATE TABLE IF NOT EXISTS assessment_history (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        track_title VARCHAR(255) NOT NULL,
        date_taken TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        level_reached INT NOT NULL DEFAULT 1,
        final_score INT NOT NULL DEFAULT 0,
        max_score INT NOT NULL DEFAULT 4000,
        status VARCHAR(50) NOT NULL DEFAULT 'IN_PROGRESS',
        hints_used INT NOT NULL DEFAULT 0,
        duration_minutes INT NOT NULL DEFAULT 30,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      -- WORKFLOW AUDIT LOGS TABLE
      CREATE TABLE IF NOT EXISTS workflow_audit_logs (
        id VARCHAR(64) PRIMARY KEY,
        question_id VARCHAR(64),
        reviewer VARCHAR(100) NOT NULL,
        action VARCHAR(50) NOT NULL,
        comments TEXT,
        timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      -- COHORT TRAINEES TABLE (GRADEBOOK ROSTER)
      CREATE TABLE IF NOT EXISTS cohort_trainees (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64),
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        session_id VARCHAR(64),
        level_progress INT NOT NULL DEFAULT 1,
        score INT NOT NULL DEFAULT 0,
        hints_used INT NOT NULL DEFAULT 0,
        status VARCHAR(50) NOT NULL DEFAULT 'IN_PROGRESS'
      );

      -- ENTERPRISE SCHEMA COMPLIANCE TABLES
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
    `);

    console.log('✓ Tables created successfully!');

    // Read existing store.json if available to migrate data
    const storePath = path.join(__dirname, 'data', 'store.json');
    let localData = null;
    if (fs.existsSync(storePath)) {
      try {
        localData = JSON.parse(fs.readFileSync(storePath, 'utf8'));
        console.log('Migrating existing data from local store.json into PostgreSQL...');
      } catch (e) {
        console.warn('Could not read store.json:', e);
      }
    }

    // 1. Seed Users
    const usersToInsert = localData && localData.users ? localData.users : [
      { id: 'usr_student_01', email: 'student@codearena.io', password: 'password123', fullName: 'Alex Mercer', role: 'STUDENT', avatar: '👨‍🎓', xp: 4550, totalScore: 16000, completedAssessments: 13 },
      { id: 'usr_instructor_01', email: 'instructor@codearena.io', password: 'password123', fullName: 'Dr. Aris Thorne', role: 'INSTRUCTOR', avatar: '📊', xp: 5200, totalScore: 0, completedAssessments: 0 },
      { id: 'usr_admin_01', email: 'admin@codearena.io', password: 'password123', fullName: 'Chief Systems Architect', role: 'ADMIN', avatar: '⚙️', xp: 9999, totalScore: 0, completedAssessments: 0 }
    ];

    for (const u of usersToInsert) {
      // Normalize role
      let r = u.role;
      if (r === 'PLATFORM_ADMIN' || r === 'QUESTION_AUTHOR') r = 'ADMIN';
      if (r === 'TECHNICAL_REVIEWER') r = 'INSTRUCTOR';

      await client.query(`
        INSERT INTO users (id, email, password, full_name, role, avatar, xp, total_score, completed_assessments)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO UPDATE SET
          email = EXCLUDED.email,
          password = EXCLUDED.password,
          full_name = EXCLUDED.full_name,
          role = EXCLUDED.role,
          avatar = EXCLUDED.avatar,
          xp = EXCLUDED.xp,
          total_score = EXCLUDED.total_score,
          completed_assessments = EXCLUDED.completed_assessments
      `, [u.id, u.email, u.password, u.fullName, r, u.avatar || '👨‍🎓', u.xp || 0, u.totalScore || 0, u.completedAssessments || 0]);
    }
    console.log(`✓ Seeded ${usersToInsert.length} users into PostgreSQL`);

    // 2. Seed Question Bank (All 12 standard questions from db.js)
    const dbModule = require('./db.js');
    const qBank = dbModule.QUESTION_BANK_3X4;
    const allQuestions = [
      ...qBank.level1,
      ...qBank.level2,
      ...qBank.level3,
      ...qBank.level4
    ];

    for (const q of allQuestions) {
      await client.query(`
        INSERT INTO question_bank (id, code, level, title, category, technology, difficulty, base_points, description, files, status, author)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (id) DO UPDATE SET
          code = EXCLUDED.code,
          level = EXCLUDED.level,
          title = EXCLUDED.title,
          category = EXCLUDED.category,
          technology = EXCLUDED.technology,
          difficulty = EXCLUDED.difficulty,
          base_points = EXCLUDED.base_points,
          description = EXCLUDED.description,
          files = EXCLUDED.files,
          status = EXCLUDED.status,
          author = EXCLUDED.author
      `, [
        q.id,
        q.code,
        q.level,
        q.title,
        q.category || 'CHALLENGE',
        q.technology || 'Spring Boot 3.3 / Angular 18',
        q.difficulty || 'MEDIUM',
        q.basePoints || 1000,
        q.description || '',
        JSON.stringify(q.files || {}),
        'PUBLISHED',
        q.level % 2 === 1 ? 'Elena Rostova' : 'Marcus Vance'
      ]);
    }
    console.log(`✓ Seeded ${allQuestions.length} standard questions (3 per level) into PostgreSQL question_bank`);

    // 3. Seed Assessment History
    if (localData && localData.assessmentHistory && localData.assessmentHistory.length > 0) {
      for (const h of localData.assessmentHistory) {
        await client.query(`
          INSERT INTO assessment_history (id, user_id, track_title, date_taken, level_reached, final_score, max_score, status, hints_used, duration_minutes)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          ON CONFLICT (id) DO NOTHING
        `, [
          h.id,
          h.userId,
          h.trackTitle || 'Enterprise Spring Boot 3.3 & Angular 18 Certification',
          h.dateTaken || new Date().toISOString(),
          h.levelReached || 1,
          h.finalScore || 0,
          h.maxScore || 4000,
          h.status || 'IN_PROGRESS',
          h.hintsUsed || 0,
          h.durationMinutes || 30
        ]);
      }
      console.log(`✓ Seeded ${localData.assessmentHistory.length} assessment history records into PostgreSQL`);
    }

    // 4. Seed Active Sessions (if any)
    if (localData && localData.activeSessions) {
      const sessionIds = Object.keys(localData.activeSessions);
      for (const sId of sessionIds) {
        const s = localData.activeSessions[sId];
        await client.query(`
          INSERT INTO active_sessions (session_id, user_id, started_at, status, current_level, total_score, max_score, time_remaining_seconds, questions, files, level_status, level_scores, assigned_questions, level_progress)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          ON CONFLICT (session_id) DO UPDATE SET
            status = EXCLUDED.status,
            current_level = EXCLUDED.current_level,
            total_score = EXCLUDED.total_score,
            files = EXCLUDED.files,
            level_status = EXCLUDED.level_status,
            level_scores = EXCLUDED.level_scores,
            level_progress = EXCLUDED.level_progress,
            updated_at = CURRENT_TIMESTAMP
        `, [
          s.sessionId,
          s.userId,
          s.startedAt || new Date().toISOString(),
          s.status || 'IN_PROGRESS',
          s.currentLevel || 1,
          s.totalScore || 0,
          s.maxScore || 4000,
          s.timeRemainingSeconds || 2700,
          JSON.stringify(s.questions || {}),
          JSON.stringify(s.files || {}),
          JSON.stringify(s.levelStatus || {}),
          JSON.stringify(s.levelScores || {}),
          JSON.stringify(s.assignedQuestions || {}),
          JSON.stringify(s.levelProgress || {})
        ]);
      }
      console.log(`✓ Seeded ${sessionIds.length} active sessions into PostgreSQL`);
    }

    // 5. Seed Workflow Audit Logs
    const auditLogs = [
      { id: 'WF-901', questionId: 'L1-Q1', reviewer: 'Alex Chen (QA Lead)', action: 'APPROVE', comments: 'Automated Canary passed 100% test coverage. Ready for student bank.', timestamp: new Date(Date.now() - 3600000).toISOString() },
      { id: 'WF-902', questionId: 'L2-Q1', reviewer: 'Sarah Jenkins (Trainer)', action: 'APPROVE', comments: 'Reactive HttpClient Observable validation verified.', timestamp: new Date(Date.now() - 7200000).toISOString() },
      { id: 'WF-903', questionId: 'L3-Q1', reviewer: 'Dr. Aris Thorne', action: 'APPROVE', comments: 'CORS header fault injection passed canary test.', timestamp: new Date(Date.now() - 10800000).toISOString() }
    ];
    for (const a of auditLogs) {
      await client.query(`
        INSERT INTO workflow_audit_logs (id, question_id, reviewer, action, comments, timestamp)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (id) DO NOTHING
      `, [a.id, a.questionId, a.reviewer, a.action, a.comments, a.timestamp]);
    }
    console.log(`✓ Seeded ${auditLogs.length} audit logs into PostgreSQL`);

    // 6. Seed Cohort Trainees
    const trainees = [
      { id: 'TRN-101', user_id: 'usr_student_01', name: 'Alex Mercer', email: 'student@codearena.io', session_id: 'EXAM-84920', level_progress: 4, score: 3850, hints_used: 0, status: 'COMPLETED' },
      { id: 'TRN-102', user_id: 'usr_student_02', name: 'Maya Lin', email: 'maya@codearena.io', session_id: 'EXAM-63211', level_progress: 4, score: 3950, hints_used: 1, status: 'COMPLETED' },
      { id: 'TRN-103', user_id: 'usr_student_03', name: 'Liam O\'Connor', email: 'liam@codearena.io', session_id: 'EXAM-77142', level_progress: 3, score: 2750, hints_used: 2, status: 'IN_PROGRESS' },
      { id: 'TRN-104', user_id: 'usr_student_04', name: 'Zoe Patel', email: 'zoe@codearena.io', session_id: 'EXAM-91823', level_progress: 2, score: 1800, hints_used: 1, status: 'IN_PROGRESS' },
      { id: 'TRN-105', user_id: 'usr_student_05', name: 'Dante Rossi', email: 'dante@codearena.io', session_id: 'EXAM-55310', level_progress: 4, score: 3600, hints_used: 0, status: 'COMPLETED' }
    ];
    for (const t of trainees) {
      await client.query(`
        INSERT INTO cohort_trainees (id, user_id, name, email, session_id, level_progress, score, hints_used, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO NOTHING
      `, [t.id, t.user_id, t.name, t.email, t.session_id, t.level_progress, t.score, t.hints_used, t.status]);
    }
    console.log(`✓ Seeded ${trainees.length} cohort trainees into PostgreSQL`);

    // Summary of tables
    const tableSummary = await client.query(`
      SELECT 
        table_name,
        (xpath('/row/cnt/text()', xml_count))[1]::text::int as row_count
      FROM (
        SELECT 
          table_name, 
          table_schema,
          query_to_xml(format('select count(*) as cnt from %I.%I', table_schema, table_name), false, true, '') as xml_count
        FROM information_schema.tables
        WHERE table_schema = 'public'
      ) t
      ORDER BY table_name;
    `);

    console.log('\n--- POSTGRESQL "stackcraft" DATABASE SUMMARY ---');
    console.table(tableSummary.rows);

  } finally {
    client.release();
  }
}

setupDatabase()
  .then(async () => {
    console.log('\n✅ POSTGRESQL DATABASE "stackcraft" INITIALIZATION COMPLETE!');
    await pool.end();
  })
  .catch(async (err) => {
    console.error('Database setup failed:', err);
    await pool.end();
    process.exit(1);
  });

