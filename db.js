import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';

const _dirname = typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

const resolveDbPath = () => {
    if (process.env.USER_DATA_PATH) {
        return process.env.NODE_ENV === 'production'
            ? path.join(process.env.USER_DATA_PATH, 'database.sqlite')
            : path.join(_dirname, 'database.sqlite');
    }

    return path.join(_dirname, 'database.sqlite');
};

const dbFile = resolveDbPath();
console.log(`[DB] Usando base de datos en: ${dbFile}`);

let db = new Database(dbFile);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

const runSchema = () => {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            type TEXT NOT NULL,
            status TEXT DEFAULT 'Activo',
            initials TEXT NOT NULL,
            archived TEXT DEFAULT 'No',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_name TEXT NOT NULL,
            role TEXT NOT NULL,
            module TEXT NOT NULL,
            action TEXT NOT NULL,
            details TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS strategy_mvm (
            id INTEGER PRIMARY KEY DEFAULT 1,
            mission TEXT,
            vision TEXT
        );

        CREATE TABLE IF NOT EXISTS strategy_values (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            value_text TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS strategy_swot (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL,
            description TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS strategy_stakeholders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            type TEXT NOT NULL,
            needs TEXT,
            expectations TEXT
        );

        CREATE TABLE IF NOT EXISTS strategy_objectives (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT,
            description TEXT NOT NULL,
            progress INTEGER DEFAULT 0,
            status TEXT DEFAULT 'En curso',
            source TEXT,
            updated_at TEXT,
            updated_by TEXT,
            archived TEXT DEFAULT 'No'
        );

        CREATE TABLE IF NOT EXISTS strategy_quality_indicators (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            objective_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            unit TEXT DEFAULT '%',
            target REAL DEFAULT 100,
            current_value REAL DEFAULT 0,
            direction TEXT DEFAULT 'up',
            frequency TEXT DEFAULT 'Mensual',
            responsible TEXT,
            notes TEXT,
            updated_by TEXT,
            updated_at TEXT,
            archived TEXT DEFAULT 'No',
            FOREIGN KEY (objective_id) REFERENCES strategy_objectives(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS risks (
            id TEXT PRIMARY KEY,
            risk TEXT,
            process_id TEXT,
            process TEXT,
            description TEXT NOT NULL,
            prob INTEGER DEFAULT 1,
            impact INTEGER DEFAULT 1,
            status TEXT DEFAULT 'No Iniciado',
            source TEXT,
            archived TEXT DEFAULT 'No'
        );

        CREATE TABLE IF NOT EXISTS process_categories (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            description TEXT,
            color TEXT
        );

        CREATE TABLE IF NOT EXISTS processes (
            id TEXT PRIMARY KEY,
            category_id TEXT NOT NULL,
            name TEXT NOT NULL,
            iso TEXT,
            caf TEXT,
            description TEXT,
            scope TEXT,
            entries TEXT DEFAULT '[]',
            controls TEXT DEFAULT '[]',
            outputs TEXT DEFAULT '[]',
            responsible TEXT,
            indicators TEXT DEFAULT '[]',
            version TEXT DEFAULT '1.0',
            archived TEXT DEFAULT 'No',
            FOREIGN KEY (category_id) REFERENCES process_categories(id)
        );

        CREATE TABLE IF NOT EXISTS improvements (
            id TEXT PRIMARY KEY,
            type TEXT NOT NULL,
            source TEXT,
            description TEXT NOT NULL,
            priority TEXT DEFAULT 'Media',
            status TEXT DEFAULT 'Pendiente',
            date TEXT NOT NULL,
            owner TEXT NOT NULL,
            problem TEXT,
            risk_id TEXT,
            ishikawa_id TEXT,
            archived TEXT DEFAULT 'No'
        );

        CREATE TABLE IF NOT EXISTS ishikawas (
            id TEXT PRIMARY KEY,
            problem TEXT NOT NULL,
            causes TEXT NOT NULL,
            date TEXT NOT NULL,
            owner TEXT NOT NULL,
            source TEXT,
            archived TEXT DEFAULT 'No',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS doc_folders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            archived TEXT DEFAULT 'No'
        );

        CREATE TABLE IF NOT EXISTS documents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            folder TEXT NOT NULL,
            type TEXT NOT NULL,
            size TEXT,
            date TEXT NOT NULL,
            status TEXT DEFAULT 'Vigente',
            drive_url TEXT,
            updated_by TEXT,
            updated_at TEXT,
            archived TEXT DEFAULT 'No',
            FOREIGN KEY (folder) REFERENCES doc_folders(name)
        );

        CREATE TABLE IF NOT EXISTS settings (
            id INTEGER PRIMARY KEY DEFAULT 1,
            name TEXT,
            address TEXT,
            phone TEXT,
            email TEXT,
            website TEXT,
            type TEXT,
            levels TEXT DEFAULT '[]',
            rnc TEXT,
            director TEXT,
            studentsCount TEXT,
            staffCount TEXT,
            legal_provisions TEXT,
            service_catalog TEXT,
            teachersCount TEXT,
            adminCount TEXT,
            supportCount TEXT,
            qms_scope TEXT,
            process_map_image TEXT,
            organigram_image TEXT,
            regional TEXT,
            district TEXT,
            prevYear TEXT,
            promoted TEXT,
            reproved TEXT,
            dropout TEXT,
            history TEXT,
            maleInitial TEXT,
            femaleInitial TEXT,
            malePrimary TEXT,
            femalePrimary TEXT,
            maleSecondary TEXT,
            femaleSecondary TEXT,
            ngrok_token TEXT
        );

        CREATE TABLE IF NOT EXISTS audit_surveys (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL,
            title TEXT NOT NULL,
            date TEXT NOT NULL,
            responsible TEXT,
            doc_id INTEGER,
            result_url TEXT,
            status TEXT DEFAULT 'Pendiente',
            stakeholder_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (doc_id) REFERENCES documents(id),
            FOREIGN KEY (stakeholder_id) REFERENCES strategy_stakeholders(id)
        );

        CREATE TABLE IF NOT EXISTS trainings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            date TEXT NOT NULL,
            hours INTEGER DEFAULT 0,
            facilitator TEXT,
            location TEXT,
            status TEXT DEFAULT 'Planificada',
            description TEXT,
            archived TEXT DEFAULT 'No',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS training_participants (
            training_id INTEGER,
            user_id INTEGER,
            attendance TEXT DEFAULT 'Pendiente',
            PRIMARY KEY (training_id, user_id),
            FOREIGN KEY (training_id) REFERENCES trainings(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
    `);
};

const ensureCompatibility = () => {
    const safeAlter = (sql) => {
        try {
            db.exec(sql);
        } catch {
            // Column already exists or table is not affected.
        }
    };

    safeAlter("ALTER TABLE users ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE strategy_objectives ADD COLUMN title TEXT");
    safeAlter("ALTER TABLE strategy_objectives ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE strategy_quality_indicators ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE strategy_quality_indicators ADD COLUMN updated_at TEXT");
    safeAlter("ALTER TABLE strategy_quality_indicators ADD COLUMN updated_by TEXT");
    safeAlter("ALTER TABLE risks ADD COLUMN updated_at TEXT");
    safeAlter("ALTER TABLE risks ADD COLUMN risk TEXT");
    safeAlter("ALTER TABLE risks ADD COLUMN process_id TEXT");
    safeAlter("ALTER TABLE risks ADD COLUMN source TEXT");
    safeAlter("ALTER TABLE risks ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE processes ADD COLUMN version TEXT DEFAULT '1.0'");
    safeAlter("ALTER TABLE processes ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE processes ADD COLUMN description TEXT");
    safeAlter("ALTER TABLE processes ADD COLUMN scope TEXT");
    safeAlter("ALTER TABLE improvements ADD COLUMN problem TEXT");
    safeAlter("ALTER TABLE improvements ADD COLUMN risk_id TEXT");
    safeAlter("ALTER TABLE improvements ADD COLUMN ishikawa_id TEXT");
    safeAlter("ALTER TABLE improvements ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE ishikawas ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE doc_folders ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE documents ADD COLUMN drive_url TEXT");
    safeAlter("ALTER TABLE documents ADD COLUMN updated_by TEXT");
    safeAlter("ALTER TABLE documents ADD COLUMN updated_at TEXT");
    safeAlter("ALTER TABLE documents ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE audit_surveys ADD COLUMN stakeholder_id INTEGER REFERENCES strategy_stakeholders(id)");
    safeAlter("ALTER TABLE trainings ADD COLUMN archived TEXT DEFAULT 'No'");
    safeAlter("ALTER TABLE trainings ADD COLUMN updated_at TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN regional TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN district TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN prevYear TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN promoted TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN reproved TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN dropout TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN history TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN maleInitial TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN femaleInitial TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN malePrimary TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN femalePrimary TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN maleSecondary TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN femaleSecondary TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN legal_provisions TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN service_catalog TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN teachersCount TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN adminCount TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN supportCount TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN qms_scope TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN process_map_image TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN organigram_image TEXT");
    safeAlter("ALTER TABLE settings ADD COLUMN ngrok_token TEXT");

    db.prepare(`
        UPDATE strategy_objectives
        SET title = TRIM(description)
        WHERE title IS NULL OR TRIM(title) = ''
    `).run();

    db.prepare(`
        UPDATE risks
        SET risk = TRIM(description)
        WHERE risk IS NULL OR TRIM(risk) = ''
    `).run();

    // Triggers para automatizar la fecha de actualización en tablas de estrategia y gestión
    const tablesToTrack = [
        { table: 'strategy_objectives', col: 'updated_at', id: 'id' },
        { table: 'strategy_quality_indicators', col: 'updated_at', id: 'id' },
        { table: 'risks', col: 'updated_at', id: 'id' },
        { table: 'documents', col: 'updated_at', id: 'id' },
        { table: 'trainings', col: 'updated_at', id: 'id' }
    ];

    tablesToTrack.forEach(t => {
        try {
            db.exec(`
                CREATE TRIGGER IF NOT EXISTS trg_${t.table}_update 
                AFTER UPDATE ON ${t.table}
                FOR EACH ROW
                WHEN NEW.${t.col} IS OLD.${t.col} OR NEW.${t.col} IS NULL
                BEGIN
                    UPDATE ${t.table} SET ${t.col} = strftime('%Y-%m-%d %H:%M', 'now', 'localtime') WHERE ${t.id} = NEW.${t.id};
                END;
            `);
        } catch (e) {
            console.warn(`[DB] No se pudo crear trigger para ${t.table}: ${e.message}`);
        }
    });
};

const tableHasRows = (tableName) => {
    const row = db.prepare(`SELECT 1 as found FROM ${tableName} LIMIT 1`).get();
    return Boolean(row);
};

const insertMany = (sql, rows) => {
    const stmt = db.prepare(sql);
    rows.forEach((row) => stmt.run(...row));
};

const makeSvgDataUri = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

const sampleProcessMapImage = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="760" viewBox="0 0 1400 760">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#eff6ff"/>
      <stop offset="100%" stop-color="#f8fafc"/>
    </linearGradient>
  </defs>
  <rect width="1400" height="760" rx="32" fill="url(#bg)"/>
  <text x="700" y="70" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#0f172a">Mapa General de Procesos</text>
  <text x="700" y="108" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#475569">Ejemplo institucional para visualizacion inicial del modulo</text>
  <rect x="70" y="170" width="1260" height="140" rx="26" fill="#dbeafe" stroke="#60a5fa" stroke-width="3"/>
  <text x="700" y="210" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="#1d4ed8">Procesos Estrategicos</text>
  <rect x="130" y="228" width="250" height="54" rx="18" fill="#ffffff" stroke="#93c5fd"/>
  <rect x="435" y="228" width="250" height="54" rx="18" fill="#ffffff" stroke="#93c5fd"/>
  <rect x="740" y="228" width="250" height="54" rx="18" fill="#ffffff" stroke="#93c5fd"/>
  <rect x="1045" y="228" width="220" height="54" rx="18" fill="#ffffff" stroke="#93c5fd"/>
  <text x="255" y="262" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Gestion Directiva</text>
  <text x="560" y="262" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Planificacion</text>
  <text x="865" y="262" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Seguimiento</text>
  <text x="1155" y="262" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Mejora</text>
  <rect x="70" y="332" width="1260" height="180" rx="26" fill="#dcfce7" stroke="#4ade80" stroke-width="3"/>
  <text x="700" y="376" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="#166534">Procesos Clave</text>
  <rect x="120" y="400" width="360" height="72" rx="22" fill="#ffffff" stroke="#86efac"/>
  <rect x="520" y="400" width="360" height="72" rx="22" fill="#ffffff" stroke="#86efac"/>
  <rect x="920" y="400" width="360" height="72" rx="22" fill="#ffffff" stroke="#86efac"/>
  <text x="300" y="436" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#0f172a">Admisiones y Vinculacion</text>
  <text x="700" y="436" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#0f172a">Ensenanza y Aprendizaje</text>
  <text x="1100" y="436" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#0f172a">Evaluacion Academica</text>
  <rect x="70" y="534" width="1260" height="150" rx="26" fill="#fef3c7" stroke="#f59e0b" stroke-width="3"/>
  <text x="700" y="575" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="#92400e">Procesos de Apoyo</text>
  <rect x="130" y="598" width="250" height="54" rx="18" fill="#ffffff" stroke="#fcd34d"/>
  <rect x="435" y="598" width="250" height="54" rx="18" fill="#ffffff" stroke="#fcd34d"/>
  <rect x="740" y="598" width="250" height="54" rx="18" fill="#ffffff" stroke="#fcd34d"/>
  <rect x="1045" y="598" width="220" height="54" rx="18" fill="#ffffff" stroke="#fcd34d"/>
  <text x="255" y="632" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Talento Humano</text>
  <text x="560" y="632" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Infraestructura</text>
  <text x="865" y="632" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Tecnologia</text>
  <text x="1155" y="632" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Compras</text>
</svg>`);

const sampleOrganigramImage = makeSvgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <rect width="1200" height="900" rx="30" fill="#f8fafc"/>
  <text x="600" y="65" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#0f172a">Organigrama Institucional</text>
  <text x="600" y="100" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#475569">Ejemplo de estructura organizacional para el modulo de estrategia</text>
  <rect x="430" y="140" width="340" height="78" rx="24" fill="#dbeafe" stroke="#60a5fa" stroke-width="3"/>
  <text x="600" y="176" text-anchor="middle" font-family="Arial, sans-serif" font-size="21" font-weight="700" fill="#1e3a8a">Direccion General</text>
  <text x="600" y="203" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" fill="#1e40af">Responsable maximo del centro</text>
  <line x1="600" y1="218" x2="600" y2="278" stroke="#94a3b8" stroke-width="4"/>
  <line x1="250" y1="278" x2="950" y2="278" stroke="#94a3b8" stroke-width="4"/>
  <line x1="250" y1="278" x2="250" y2="320" stroke="#94a3b8" stroke-width="4"/>
  <line x1="600" y1="278" x2="600" y2="320" stroke="#94a3b8" stroke-width="4"/>
  <line x1="950" y1="278" x2="950" y2="320" stroke="#94a3b8" stroke-width="4"/>
  <rect x="110" y="320" width="280" height="88" rx="22" fill="#dcfce7" stroke="#4ade80" stroke-width="3"/>
  <rect x="460" y="320" width="280" height="88" rx="22" fill="#dcfce7" stroke="#4ade80" stroke-width="3"/>
  <rect x="810" y="320" width="280" height="88" rx="22" fill="#dcfce7" stroke="#4ade80" stroke-width="3"/>
  <text x="250" y="362" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="#166534">Coordinacion Academica</text>
  <text x="600" y="362" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="#166534">Comite de Calidad</text>
  <text x="950" y="362" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="#166534">Administracion</text>
  <text x="250" y="390" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#166534">Gestion docente y curricular</text>
  <text x="600" y="390" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#166534">Seguimiento del SGC</text>
  <text x="950" y="390" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#166534">Recursos y soporte</text>
  <line x1="250" y1="408" x2="250" y2="470" stroke="#94a3b8" stroke-width="4"/>
  <line x1="600" y1="408" x2="600" y2="470" stroke="#94a3b8" stroke-width="4"/>
  <line x1="950" y1="408" x2="950" y2="470" stroke="#94a3b8" stroke-width="4"/>
  <rect x="80" y="470" width="170" height="82" rx="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
  <rect x="280" y="470" width="170" height="82" rx="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
  <rect x="480" y="470" width="240" height="82" rx="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
  <rect x="780" y="470" width="170" height="82" rx="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
  <rect x="980" y="470" width="170" height="82" rx="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="3"/>
  <text x="165" y="510" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Docentes</text>
  <text x="365" y="510" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Orientacion</text>
  <text x="600" y="510" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Auditores Internos</text>
  <text x="865" y="510" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">RRHH</text>
  <text x="1065" y="510" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#0f172a">Servicios</text>
  <rect x="160" y="620" width="880" height="180" rx="28" fill="#e0f2fe" stroke="#38bdf8" stroke-width="3"/>
  <text x="600" y="668" text-anchor="middle" font-family="Arial, sans-serif" font-size="25" font-weight="700" fill="#0c4a6e">Partes Relacionadas</text>
  <text x="600" y="708" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="#155e75">Estudiantes, familias, MINERD, aliados comunitarios y suplidores</text>
  <text x="600" y="745" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" fill="#0f766e">Representacion visual de ejemplo para validar el modulo y el reporte</text>
</svg>`);

const seedDatabase = () => {
    const disabledPasswordPlaceholder = '!DISABLED_NO_LOGIN!';
    const envAdminEmail = (process.env.ADMIN_EMAIL || '').trim();
    const envAdminPassword = process.env.ADMIN_PASSWORD || '';
    const envAdminName = (process.env.ADMIN_NAME || 'Administrador del Sistema').trim();
    const adminPasswordHash = envAdminPassword.length >= 8
        ? bcrypt.hashSync(envAdminPassword, 10)
        : null;
    const now = new Date().toISOString().replace('T', ' ').slice(0, 16);

    if (!tableHasRows('users')) {
        const seedRows = [
            ['Lic. Rosa Mendez', 'rosa.mendez@example.com', disabledPasswordPlaceholder, 'user', 'Docente', 'Activo', 'RM'],
            ['Juan Almonte', 'juan.almonte@example.com', disabledPasswordPlaceholder, 'user', 'Equipo Directivo', 'Activo', 'JA'],
            ['Ana Martinez', 'ana.martinez@example.com', disabledPasswordPlaceholder, 'user', 'Comité de Calidad', 'Activo', 'AM'],
            ['Carlos Peña', 'carlos.pena@example.com', disabledPasswordPlaceholder, 'user', 'Personal Apoyo', 'Activo', 'CP'],
            ['Dra. Elena Cruz', 'elena.cruz.consultora@example.com', disabledPasswordPlaceholder, 'user', 'Externo', 'Activo', 'EC']
        ];

        if (envAdminEmail && adminPasswordHash) {
            const initials = envAdminName.split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'AS';
            seedRows.unshift([envAdminName, envAdminEmail, adminPasswordHash, 'admin', 'Equipo Directivo', 'Activo', initials]);
        }

        insertMany(
            'INSERT INTO users (name, email, password, role, type, status, initials) VALUES (?, ?, ?, ?, ?, ?, ?)',
            seedRows
        );
    }

    if (!db.prepare('SELECT id FROM settings WHERE id = 1').get()) {
        db.prepare(`
            INSERT INTO settings (
                id, name, address, phone, email, website, type, levels, rnc, director,
                studentsCount, staffCount, legal_provisions, service_catalog,
                teachersCount, adminCount, supportCount, qms_scope, process_map_image, organigram_image,
                regional, district, prevYear, promoted, reproved, dropout, history,
                maleInitial, femaleInitial, malePrimary, femalePrimary, maleSecondary, femaleSecondary
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            1,
            'Centro Educativo Excelencia Dominicana',
            'Av. Winston Churchill 123, Santo Domingo, R.D.',
            '809-555-0199',
            'contacto@excelencia.edu.do',
            'www.excelencia.edu.do',
            'Público',
            JSON.stringify(['Inicial', 'Primaria', 'Secundaria']),
            '101-01010-1',
            'Dra. María Santos',
            '450',
            '65',
            'Ley General de Educación 66-97, Ordenanza 02-2016',
            'Tutorías, Comedor escolar, Psicología, Deportes',
            '45',
            '10',
            '10',
            'Provisión de servicios de educación inicial, primaria y secundaria según requisitos normativos aplicables.',
            sampleProcessMapImage,
            sampleOrganigramImage,
            'Regional 15',
            'Distrito 03',
            '2023-2024',
            '92',
            '5',
            '3',
            'Fundado en el año 1985 como una iniciativa comunitaria para mejorar el acceso a la educación técnica en la zona norte.',
            '75', '75', '100', '100', '50', '50'
        );
    }

    if (!db.prepare('SELECT id FROM strategy_mvm WHERE id = 1').get()) {
        db.prepare('INSERT INTO strategy_mvm (id, mission, vision) VALUES (?, ?, ?)').run(
            1,
            'Brindar una educacion integral y de calidad con enfoque humano, inclusivo y orientado a resultados.',
            'Ser un centro educativo referente en calidad, innovacion pedagogica y mejora continua en Republica Dominicana.'
        );
    }

    if (!tableHasRows('strategy_values')) {
        insertMany(
            'INSERT INTO strategy_values (value_text) VALUES (?)',
            [['Integridad'], ['Excelencia'], ['Respeto'], ['Colaboracion'], ['Innovacion']]
        );
    }

    if (!tableHasRows('strategy_swot')) {
        insertMany(
            'INSERT INTO strategy_swot (category, description) VALUES (?, ?)',
            [
                ['strengths', 'Docentes calificados y comprometidos.'],
                ['weaknesses', 'Uso desigual de herramientas tecnologicas en el aula.'],
                ['opportunities', 'Alianzas con universidades y programas del MINERD.'],
                ['threats', 'Cambios frecuentes en la normativa educativa.']
            ]
        );
    }

    if (!tableHasRows('strategy_stakeholders')) {
        insertMany(
            'INSERT INTO strategy_stakeholders (name, type, needs, expectations) VALUES (?, ?, ?, ?)',
            [
                ['Estudiantes', 'Interno', 'Aprendizaje significativo y ambiente seguro', 'Buen rendimiento y acompanamiento'],
                ['Padres de familia', 'Externo', 'Comunicacion oportuna y disciplina', 'Progreso academico visible'],
                ['MINERD', 'Externo', 'Cumplimiento normativo y reportes', 'Resultados institucionales medibles']
            ]
        );
    }

    if (!tableHasRows('strategy_objectives')) {
        insertMany(
            'INSERT INTO strategy_objectives (title, description, progress, status, source, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                [
                    'Retencion Escolar',
                    'Incrementar la retencion escolar institucional hasta alcanzar un 95% al cierre del periodo de planificacion.',
                    78,
                    'En curso',
                    'Plan estrategico 2026',
                    now,
                    'Sistema'
                ],
                [
                    'Desempeno Academico Institucional',
                    'Mejorar el desempeno academico institucional en un 15% mediante acciones pedagogicas y de seguimiento al aprendizaje.',
                    52,
                    'En curso',
                    'Resultados bimestrales',
                    now,
                    'Sistema'
                ],
                [
                    'Capacitacion Docente Anual',
                    'Fortalecer la capacitacion docente anual para elevar las competencias pedagogicas y la calidad del servicio educativo.',
                    35,
                    'En curso',
                    'Plan de desarrollo del personal',
                    now,
                    'Sistema'
                ]
            ]
        );
    }

    if (!tableHasRows('strategy_quality_indicators')) {
        const objectives = db.prepare('SELECT id, title, description FROM strategy_objectives ORDER BY id').all();
        const objectiveByKey = new Map(
            objectives.flatMap((item) => ([
                [item.title, item.id],
                [item.description, item.id]
            ])).filter(([key]) => Boolean(key))
        );

        insertMany(
            `INSERT INTO strategy_quality_indicators (
                objective_id, name, unit, target, current_value, direction, frequency, responsible, notes, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                [objectiveByKey.get('Retencion Escolar'), 'Tasa de retencion escolar', '%', 95, 91, 'up', 'Trimestral', 'Direccion Academica', 'Seguimiento por ciclo escolar', now],
                [objectiveByKey.get('Retencion Escolar'), 'Indice de repitencia', '%', 5, 7, 'down', 'Anual', 'Coordinacion Pedagogica', '', now],
                [objectiveByKey.get('Desempeno Academico Institucional'), 'Promedio general de calificaciones', 'pts', 80, 76, 'up', 'Bimestral', 'Coordinacion Academica', 'Escala 0-100', now],
                [objectiveByKey.get('Capacitacion Docente Anual'), 'Horas de capacitacion docente', 'h/anio', 40, 22, 'up', 'Semestral', 'RRHH', 'Meta por docente', now]
            ].filter(([objectiveId]) => Boolean(objectiveId))
        );
    }

    if (!tableHasRows('risks')) {
        insertMany(
            'INSERT INTO risks (id, risk, process_id, process, description, prob, impact, status, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                ['R1', 'Alta rotacion docente', 'K1', 'Ensenanza y Aprendizaje', 'Alta rotacion de personal docente.', 4, 5, 'Mitigado', 'Matriz de riesgos 2026'],
                ['R2', 'Deterioro de aulas', null, 'Infraestructura', 'Deterioro de aulas por mantenimiento insuficiente.', 3, 4, 'En Proceso', 'Revision de infraestructura'],
                ['R3', 'Perdida de informacion', null, 'TI', 'Perdida de informacion por fallas de respaldo.', 2, 5, 'No Iniciado', 'Analisis de continuidad']
            ]
        );
    }

    if (!tableHasRows('process_categories')) {
        insertMany(
            'INSERT INTO process_categories (id, title, description, color) VALUES (?, ?, ?, ?)',
            [
                ['strat', 'Procesos Estrategicos', 'Direccionamiento y planificacion institucional.', 'var(--color-primary)'],
                ['key', 'Procesos Clave', 'Prestacion del servicio educativo.', 'var(--color-accent)'],
                ['support', 'Procesos de Apoyo', 'Soporte administrativo y de recursos.', 'var(--color-text-dim)']
            ]
        );
    }

    if (!tableHasRows('processes')) {
        insertMany(
            `INSERT INTO processes (
                id, category_id, name, iso, caf, description, scope, entries, controls, outputs, responsible, indicators, version
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                [
                    'E1',
                    'strat',
                    'Gestion Directiva',
                    '5.1',
                    '1.2',
                    'Define el direccionamiento institucional, la toma de decisiones y el seguimiento del sistema de gestion.',
                    'Aplica a la planificacion, revision y control de la gestion directiva del centro educativo.',
                    JSON.stringify(['Requerimientos del MINERD', 'Resultados institucionales']),
                    JSON.stringify(['Manual del SGC', 'Reunion de seguimiento']),
                    JSON.stringify(['Plan operativo anual']),
                    'Direccion General',
                    JSON.stringify([
                        { id: 1, name: 'Cumplimiento del plan operativo', target: '95%', current: '92%', updated_at: now, updated_by: 'Sistema' }
                    ]),
                    '1.0'
                ],
                [
                    'K1',
                    'key',
                    'Ensenanza y Aprendizaje',
                    '8.5.1',
                    '5.2',
                    'Gestiona la planificacion pedagogica, la ejecucion docente y la evaluacion del aprendizaje.',
                    'Comprende las actividades academicas desde la planificacion de clases hasta el reporte de resultados.',
                    JSON.stringify(['Planificacion docente', 'Horario escolar']),
                    JSON.stringify(['Acompanamiento pedagogico']),
                    JSON.stringify(['Calificaciones', 'Reportes de avance']),
                    'Coordinacion Academica',
                    JSON.stringify([
                        { id: 2, name: 'Rendimiento academico', target: '80%', current: '78%', updated_at: now, updated_by: 'Sistema' }
                    ]),
                    '1.0'
                ],
                [
                    'S1',
                    'support',
                    'Gestion de Talento Humano',
                    '7.1.2',
                    '3.1',
                    'Administra la vinculacion, desarrollo, evaluacion y bienestar del personal institucional.',
                    'Incluye la gestion del personal docente, administrativo y de apoyo requerido por el centro.',
                    JSON.stringify(['Solicitudes de personal', 'Plan anual']),
                    JSON.stringify(['Perfiles de puesto', 'Evaluacion de desempeno']),
                    JSON.stringify(['Nomina', 'Plan de capacitacion']),
                    'RRHH',
                    JSON.stringify([
                        { id: 3, name: 'Cobertura del plan de capacitacion', target: '90%', current: '75%', updated_at: now, updated_by: 'Sistema' }
                    ]),
                    '1.0'
                ]
            ]
        );
    }

    if (!tableHasRows('ishikawas')) {
        insertMany(
            'INSERT INTO ishikawas (id, problem, causes, date, owner, source) VALUES (?, ?, ?, ?, ?, ?)',
            [
                [
                    'ISH-001',
                    'Bajo rendimiento academico en secundaria',
                    JSON.stringify({
                        personal: ['Baja motivacion estudiantil'],
                        metodos: ['Estrategias pedagogicas poco variadas'],
                        materiales: ['Escasez de recursos didacticos'],
                        medioambiente: ['Distracciones en aula'],
                        personal_docente: ['Necesidad de formacion metodologica']
                    }),
                    '2026-03-10',
                    'Lic. Rosa Mendez',
                    'Analisis academico'
                ]
            ]
        );
    }

    if (!tableHasRows('improvements')) {
        insertMany(
            `INSERT INTO improvements (
                id, type, source, description, priority, status, date, owner, problem, risk_id, ishikawa_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                [
                    'AC-2026-001',
                    'corrective',
                    'Auditoria interna',
                    'Estandarizar el registro de asistencia docente.',
                    'Alta',
                    'En Proceso',
                    '2026-02-15',
                    'Ana Martinez',
                    'Registros incompletos en el nivel inicial',
                    'R1',
                    null
                ],
                [
                    'PM-2026-001',
                    'proactive',
                    'Analisis institucional',
                    'Implementar un plan de acompanamiento academico para secundaria.',
                    'Media',
                    'Pendiente',
                    '2026-03-12',
                    'Juan Almonte',
                    'Bajo rendimiento academico en secundaria',
                    'R3',
                    'ISH-001'
                ]
            ]
        );
    }

    if (!tableHasRows('doc_folders')) {
        insertMany(
            'INSERT INTO doc_folders (name) VALUES (?)',
            [['Manual de Calidad'], ['Procedimientos'], ['Formatos'], ['Registros']]
        );
    }

    if (!tableHasRows('documents')) {
        insertMany(
            `INSERT INTO documents (
                name, folder, type, size, date, status, drive_url, updated_by, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                ['Manual de Calidad v1.0', 'Manual de Calidad', 'PDF', '2.4 MB', '2026-01-15', 'Vigente', null, 'Sistema', now],
                ['Procedimiento de Admisiones', 'Procedimientos', 'DOCX', '1.1 MB', '2026-02-20', 'Vigente', null, 'Sistema', now],
                ['Formato de Observacion de Aula', 'Formatos', 'XLSX', '680 KB', '2026-03-05', 'Borrador', null, 'Sistema', now]
            ]
        );
    }

    if (!tableHasRows('audit_surveys')) {
        const stakeholder = db.prepare('SELECT id FROM strategy_stakeholders ORDER BY id LIMIT 1').get();
        insertMany(
            `INSERT INTO audit_surveys (
                type, title, date, responsible, doc_id, result_url, status, stakeholder_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                ['audit', 'Auditoria interna ISO 9001', '2026-04-15', 'Ana Martinez', 1, null, 'Pendiente', stakeholder?.id || null],
                ['survey', 'Encuesta de satisfaccion de padres 2026', '2026-03-30', 'Claudia Ruiz', null, 'https://docs.google.com/forms/d/ejemplo', 'En Curso', stakeholder?.id || null]
            ]
        );
    }

    if (!tableHasRows('trainings')) {
        insertMany(
            'INSERT INTO trainings (title, date, hours, facilitator, location, status, description) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
                ['Taller de IA aplicada al aula', '2026-04-20', 4, 'Ing. Roberto Gomez', 'Salon de Actos', 'Planificada', 'Uso responsable de herramientas de IA en clase.'],
                ['Seminario de liderazgo educativo', '2026-03-15', 8, 'Dra. Maria Santos', 'Biblioteca', 'Completada', 'Practicas de liderazgo y seguimiento institucional.']
            ]
        );
    }

    if (!tableHasRows('training_participants')) {
        const training = db.prepare('SELECT id FROM trainings ORDER BY id LIMIT 1').get();
        const users = db.prepare('SELECT id FROM users ORDER BY id LIMIT 2').all();

        if (training && users.length > 0) {
            insertMany(
                'INSERT INTO training_participants (training_id, user_id, attendance) VALUES (?, ?, ?)',
                users.map((user) => [training.id, user.id, 'Asistio'])
            );
        }
    }

    if (!tableHasRows('audit_logs')) {
        insertMany(
            'INSERT INTO audit_logs (user_name, role, module, action, details) VALUES (?, ?, ?, ?, ?)',
            [
                ['Administrador del Sistema', 'admin', 'Configuracion', 'Inicializacion', 'Base de datos creada con ejemplos iniciales.']
            ]
        );
    }

    db.prepare(`
        UPDATE settings
        SET process_map_image = COALESCE(process_map_image, ?),
            organigram_image = COALESCE(organigram_image, ?)
        WHERE id = 1
    `).run(sampleProcessMapImage, sampleOrganigramImage);

    const processFallbacks = [
        ['E1', 'Define el direccionamiento institucional, la toma de decisiones y el seguimiento del sistema de gestion.', 'Aplica a la planificacion, revision y control de la gestion directiva del centro educativo.'],
        ['K1', 'Gestiona la planificacion pedagogica, la ejecucion docente y la evaluacion del aprendizaje.', 'Comprende las actividades academicas desde la planificacion de clases hasta el reporte de resultados.'],
        ['S1', 'Administra la vinculacion, desarrollo, evaluacion y bienestar del personal institucional.', 'Incluye la gestion del personal docente, administrativo y de apoyo requerido por el centro.']
    ];

    processFallbacks.forEach(([id, description, scope]) => {
        db.prepare(`
            UPDATE processes
            SET description = COALESCE(NULLIF(description, ''), ?),
                scope = COALESCE(NULLIF(scope, ''), ?)
            WHERE id = ?
        `).run(description, scope, id);
    });

    const ensureUserByEmail = (name, email, role, type, status, initials) => {
        const existing = db.prepare('SELECT id, type, role, status FROM users WHERE email = ?').get(email);
        if (!existing) {
            db.prepare(`
                INSERT INTO users (name, email, password, role, type, status, initials)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(name, email, disabledPasswordPlaceholder, role, type, status, initials);
            return;
        }

        db.prepare(`
            UPDATE users
            SET type = COALESCE(NULLIF(type, ''), ?),
                role = COALESCE(NULLIF(role, ''), ?),
                status = COALESCE(NULLIF(status, ''), ?)
            WHERE email = ?
        `).run(type, role, status, email);
    };

    ensureUserByEmail('Lic. Rosa Mendez', 'rosa.mendez@example.com', 'user', 'Docente', 'Activo', 'RM');
    ensureUserByEmail('Juan Almonte', 'juan.almonte@example.com', 'user', 'Equipo Directivo', 'Activo', 'JA');
    ensureUserByEmail('Ana Martinez', 'ana.martinez@example.com', 'user', 'Comité de Calidad', 'Activo', 'AM');
    ensureUserByEmail('Carlos Peña', 'carlos.pena@example.com', 'user', 'Personal Apoyo', 'Activo', 'CP');
    ensureUserByEmail('Dra. Elena Cruz', 'elena.cruz.consultora@example.com', 'user', 'Externo', 'Activo', 'EC');
};

const initDb = () => {
    try {
        runSchema();
        ensureCompatibility();
        db.transaction(() => {
            seedDatabase();
        })();
        console.log('[DB] Inicializacion completada.');
    } catch (error) {
        console.error('[DB] Error durante la inicializacion:', error);
        throw error;
    }
};

const setDb = (newDb) => {
    db = newDb;
    db.pragma('foreign_keys = ON');
    db.pragma('journal_mode = WAL');
};

const getDbPath = () => dbFile;

initDb();

export { db, getDbPath, initDb, setDb };
export default db;
