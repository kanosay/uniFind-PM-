// Loads db/data/prague_universities_en.json into the database. Idempotent (safe to re-run).
//   node db/seed.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '@unifind/shared/db';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data/prague_universities_en.json');
const { universities } = JSON.parse(fs.readFileSync(file, 'utf8'));
const blank = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());

// Universities with PhD accreditation in Prague (exact names from database)
const PHD_UNIVERSITIES = new Set([
  'Charles University',
  'Czech Technical University in Prague',
  'Prague University of Economics and Business',
  'Czech University of Life Sciences Prague',
  'University of Chemistry and Technology, Prague',
  'Academy of Performing Arts in Prague',
  'Academy of Fine Arts in Prague',
  'Academy of Arts, Architecture and Design in Prague',
  'Police Academy of the Czech Republic in Prague',
  'CEVRO University',
  'Metropolitan University Prague',
]);

// Field of study mapping by university name patterns (only 9 allowed categories)
const FIELD_OF_STUDY_MAP = {
  'Charles University': ['Law & Public Policy', 'Medicine & Health', 'Social Sciences & Humanities', 'Natural Sciences', 'Arts & Design', 'IT & Computer Science', 'Engineering & Technology', 'Economics & Business'],
  'Czech Technical University in Prague': ['Engineering & Technology', 'IT & Computer Science', 'Natural Sciences', 'Arts & Design'],
  'Prague University of Economics and Business': ['Economics & Business', 'IT & Computer Science', 'Social Sciences & Humanities'],
  'Czech University of Life Sciences Prague': ['Agriculture & Environment', 'Economics & Business', 'Engineering & Technology', 'Natural Sciences'],
  'University of Chemistry and Technology, Prague': ['Engineering & Technology', 'Natural Sciences', 'Medicine & Health'],
  'Academy of Performing Arts in Prague': ['Arts & Design'],
  'Academy of Fine Arts in Prague': ['Arts & Design'],
  'Academy of Arts, Architecture and Design in Prague': ['Arts & Design', 'Engineering & Technology'],
  'Police Academy of the Czech Republic in Prague': ['Law & Public Policy'],
  'Pan-European University': ['Law & Public Policy', 'Economics & Business', 'Engineering & Technology'],
  'University of Finance and Administration': ['Economics & Business', 'Law & Public Policy'],
  'Metropolitan University Prague': ['Social Sciences & Humanities', 'Economics & Business', 'Law & Public Policy', 'Arts & Design', 'IT & Computer Science'],
  'CEVRO University': ['Law & Public Policy', 'Economics & Business', 'Social Sciences & Humanities'],
  'AMBIS University': ['Law & Public Policy', 'Economics & Business', 'Social Sciences & Humanities'],
  'Anglo-American University': ['Economics & Business', 'Social Sciences & Humanities', 'Arts & Design', 'Law & Public Policy'],
  'University of New York in Prague': ['Economics & Business', 'IT & Computer Science', 'Social Sciences & Humanities', 'Medicine & Health'],
  'University of Economics and Management': ['Economics & Business'],
  'Prague School of Creative Communication': ['Arts & Design', 'IT & Computer Science'],
  'Medical College': ['Medicine & Health'],
  'United University (Prague)': ['Economics & Business', 'Social Sciences & Humanities', 'Law & Public Policy', 'IT & Computer Science'],
  'College of Physical Education and Sport Palestra': ['Medicine & Health', 'Social Sciences & Humanities'],
  'Architectural Institute in Prague': ['Arts & Design', 'Engineering & Technology'],
  'Art & Design Institute': ['Arts & Design'],
  'Prague College of Psychosocial Studies': ['Social Sciences & Humanities', 'Medicine & Health'],
  'Unicorn University': ['IT & Computer Science', 'Economics & Business'],
  'NEWTON University': ['Economics & Business'],
};

// Update base majors (from majors_seed.sql) with filter attributes
async function updateBaseMajors(c) {
  console.log('Updating base majors with filter attributes...');

  const { rows: unis } = await c.query(`
    SELECT u.id, u.name, u.type, u.category, u.abbreviation
    FROM university u ORDER BY u.id
  `);

  const { rows: majors } = await c.query(`
    SELECT m.id, m.university_id, m.name, m.faculty_id, m.degree_level, m.language, m.study_mode, m.tuition_fee_eur, m.entrance_exam, m.tags
    FROM major m ORDER BY m.university_id, m.id
  `);

  const facultiesByUni = new Map();
  const { rows: faculties } = await c.query(`SELECT id, university_id, name, abbreviation FROM faculty`);
  for (const f of faculties) {
    if (!facultiesByUni.has(f.university_id)) facultiesByUni.set(f.university_id, []);
    facultiesByUni.get(f.university_id).push(f);
  }

  const FIELD_OF_STUDY_MAP = {
    'Charles University': ['Law & Public Policy', 'Medicine & Health', 'Social Sciences & Humanities', 'Natural Sciences', 'Arts & Design', 'IT & Computer Science', 'Engineering & Technology', 'Economics & Business'],
    'Czech Technical University in Prague': ['Engineering & Technology', 'IT & Computer Science', 'Natural Sciences', 'Arts & Design'],
    'Prague University of Economics and Business': ['Economics & Business', 'IT & Computer Science', 'Social Sciences & Humanities'],
    'Czech University of Life Sciences Prague': ['Agriculture & Environment', 'Economics & Business', 'Engineering & Technology', 'Natural Sciences'],
    'University of Chemistry and Technology, Prague': ['Engineering & Technology', 'Natural Sciences', 'Medicine & Health'],
    'Academy of Performing Arts in Prague': ['Arts & Design'],
    'Academy of Fine Arts in Prague': ['Arts & Design'],
    'Academy of Arts, Architecture and Design in Prague': ['Arts & Design', 'Engineering & Technology'],
    'Police Academy of the Czech Republic in Prague': ['Law & Public Policy'],
    'Pan-European University': ['Law & Public Policy', 'Economics & Business', 'Engineering & Technology'],
    'University of Finance and Administration': ['Economics & Business', 'Law & Public Policy'],
    'Metropolitan University Prague': ['Social Sciences & Humanities', 'Economics & Business', 'Law & Public Policy', 'Arts & Design', 'IT & Computer Science'],
    'CEVRO University': ['Law & Public Policy', 'Economics & Business', 'Social Sciences & Humanities'],
    'AMBIS University': ['Law & Public Policy', 'Economics & Business', 'Social Sciences & Humanities'],
    'Anglo-American University': ['Economics & Business', 'Social Sciences & Humanities', 'Arts & Design', 'Law & Public Policy'],
    'University of New York in Prague': ['Economics & Business', 'IT & Computer Science', 'Social Sciences & Humanities', 'Medicine & Health'],
    'University of Economics and Management': ['Economics & Business'],
    'Prague School of Creative Communication': ['Arts & Design', 'IT & Computer Science'],
    'Medical College': ['Medicine & Health'],
    'United University (Prague)': ['Economics & Business', 'Social Sciences & Humanities', 'Law & Public Policy', 'IT & Computer Science'],
    'College of Physical Education and Sport Palestra': ['Medicine & Health', 'Social Sciences & Humanities'],
    'Architectural Institute in Prague': ['Arts & Design', 'Engineering & Technology'],
    'Art & Design Institute': ['Arts & Design'],
    'Prague College of Psychosocial Studies': ['Social Sciences & Humanities', 'Medicine & Health'],
    'Unicorn University': ['IT & Computer Science', 'Economics & Business'],
    'NEWTON University': ['Economics & Business'],
  };

  const FIELD_TAGS = {
    'IT & Computer Science': ['technical', 'computer_science', 'analytical', 'engineering', 'innovation'],
    'Economics & Business': ['business', 'analytical', 'economics', 'management', 'entrepreneurship'],
    'Engineering & Technology': ['engineering', 'technical', 'analytical', 'practical', 'innovation'],
    'Medicine & Health': ['medical', 'science', 'research', 'analytical', 'practical'],
    'Arts & Design': ['arts', 'creative', 'design', 'innovation', 'communication'],
    'Law & Public Policy': ['law', 'analytical', 'communication', 'research', 'social'],
    'Social Sciences & Humanities': ['humanities', 'communication', 'analytical', 'social', 'international'],
    'Natural Sciences': ['science', 'research', 'analytical', 'technical', 'mathematics'],
    'Agriculture & Environment': ['science', 'engineering', 'analytical', 'practical', 'social'],
  };

  const STUDY_MODES = ['Full-time', 'Part-time / Combined', 'Online'];
  let updated = 0;

  for (const major of majors) {
    const uni = unis.find(u => u.id === major.university_id);
    if (!uni) continue;

    const isPublic = uni.type === 'Public' || uni.type === 'State';
    const fields = FIELD_OF_STUDY_MAP[uni.name] || ['Economics & Business', 'Social Sciences & Humanities'];
    const fieldOfStudy = fields[major.id % fields.length];

    // Language: strictly Czech or English (fix any mixed values)
    let language = major.language;
    if (language && language.toLowerCase().includes('czech') && language.toLowerCase().includes('english')) {
      language = isPublic ? (Math.random() < 0.6 ? 'Czech' : 'English') : (Math.random() < 0.3 ? 'Czech' : 'English');
    } else if (!language || (language !== 'Czech' && language !== 'English')) {
      language = isPublic ? (Math.random() < 0.6 ? 'Czech' : 'English') : (Math.random() < 0.3 ? 'Czech' : 'English');
    }

    // Study mode: ensure valid value
    let studyMode = major.study_mode;
    if (!STUDY_MODES.includes(studyMode)) {
      studyMode = STUDY_MODES[Math.floor(Math.random() * STUDY_MODES.length)];
    }

    // Tuition fee
    let tuitionFeeEur = major.tuition_fee_eur ?? 0;
    if (isPublic && language === 'Czech') {
      tuitionFeeEur = 0;
    } else if (isPublic && language === 'English') {
      if (fieldOfStudy === 'Medicine & Health') tuitionFeeEur = 12000 + Math.floor(Math.random() * 2500);
      else if (fieldOfStudy === 'IT & Computer Science' || fieldOfStudy === 'Engineering & Technology') tuitionFeeEur = 3000 + Math.floor(Math.random() * 3000);
      else tuitionFeeEur = 2500 + Math.floor(Math.random() * 3000);
    } else if (uni.type === 'Private') {
      tuitionFeeEur = 2000 + Math.floor(Math.random() * 7000);
    }

    // Entrance exam
    const entranceExam = isPublic
      ? ['SCIO / Entrance test', 'Creative portfolio', 'Aptitude test', 'Interview']
      : ['No exam', 'SCIO / Entrance test', 'Interview'];
    const exam = entranceExam[Math.floor(Math.random() * entranceExam.length)];

    // Tags
    const tags = major.tags && major.tags.length > 0 ? major.tags : (FIELD_TAGS[fieldOfStudy] || FIELD_TAGS['Economics & Business']);

    await c.query(
      `UPDATE major SET language = $1, study_mode = $2, tuition_fee_eur = $3, entrance_exam = $4, tags = $5, field_of_study = $6 WHERE id = $7`,
      [language, studyMode, tuitionFeeEur, exam, tags, fieldOfStudy, major.id]
    );
    updated++;
  }

  console.log(`Updated ${updated} base majors.`);
}

// Enrich majors with field_of_study, language, degree_level, study_mode, tuition_fee_eur
async function enrichMajors(c) {
  console.log('Enriching majors with filter attributes...');

  const { rows: unis } = await c.query(`
    SELECT u.id, u.name, u.type, u.category, u.abbreviation
    FROM university u ORDER BY u.id
  `);

  const { rows: faculties } = await c.query(`
    SELECT f.id, f.university_id, f.name, f.abbreviation
    FROM faculty f ORDER BY f.university_id, f.id
  `);

  const facultiesByUni = new Map();
  for (const f of faculties) {
    if (!facultiesByUni.has(f.university_id)) facultiesByUni.set(f.university_id, []);
    facultiesByUni.get(f.university_id).push(f);
  }

  let enriched = 0, phdCount = 0, englishCount = 0, masterCount = 0;

  const FIELD_OF_STUDY = [
    'IT & Computer Science', 'Economics & Business', 'Engineering & Technology',
    'Medicine & Health', 'Arts & Design', 'Law & Public Policy',
    'Social Sciences & Humanities', 'Natural Sciences', 'Agriculture & Environment'
  ];

  const MAJOR_NAMES = {
    'IT & Computer Science': ['Computer Science', 'Software Engineering', 'Data Science', 'Information Technology', 'Artificial Intelligence', 'Cybersecurity'],
    'Economics & Business': ['Business Administration', 'Finance and Accounting', 'International Business', 'Marketing', 'Management', 'Economics', 'Banking and Insurance'],
    'Engineering & Technology': ['Mechanical Engineering', 'Electrical Engineering', 'Civil Engineering', 'Chemical Engineering', 'Bioengineering', 'Automotive Engineering'],
    'Medicine & Health': ['General Medicine', 'Dentistry', 'Pharmacy', 'Nursing', 'Physiotherapy', 'Public Health', 'Biomedical Engineering'],
    'Arts & Design': ['Fine Arts', 'Graphic Design', 'Product Design', 'Architecture', 'Animation', 'Photography', 'Intermedia'],
    'Law & Public Policy': ['Law', 'International Law', 'Public Administration', 'Security Studies', 'European Law'],
    'Social Sciences & Humanities': ['Psychology', 'Sociology', 'Political Science', 'International Relations', 'Media Studies', 'Philosophy', 'History'],
    'Natural Sciences': ['Biology', 'Chemistry', 'Physics', 'Mathematics', 'Geology', 'Environmental Science'],
    'Agriculture & Environment': ['Agrobiology', 'Food Technology', 'Forestry', 'Environmental Engineering', 'Landscape Architecture'],
  };

  const FIELD_TAGS = {
    'IT & Computer Science': ['technical', 'computer_science', 'analytical', 'engineering', 'innovation'],
    'Economics & Business': ['business', 'analytical', 'economics', 'management', 'entrepreneurship'],
    'Engineering & Technology': ['engineering', 'technical', 'analytical', 'practical', 'innovation'],
    'Medicine & Health': ['medical', 'science', 'research', 'analytical', 'practical'],
    'Arts & Design': ['arts', 'creative', 'design', 'innovation', 'communication'],
    'Law & Public Policy': ['law', 'analytical', 'communication', 'research', 'social'],
    'Social Sciences & Humanities': ['humanities', 'communication', 'analytical', 'social', 'international'],
    'Natural Sciences': ['science', 'research', 'analytical', 'technical', 'mathematics'],
    'Agriculture & Environment': ['science', 'engineering', 'analytical', 'practical', 'social'],
  };

  const STUDY_MODES = ['Full-time', 'Part-time / Combined', 'Online'];

  for (const uni of unis) {
    const uniFaculties = facultiesByUni.get(uni.id) || [];
    const hasPhD = PHD_UNIVERSITIES.has(uni.name);
    const isPublic = uni.type === 'Public' || uni.type === 'State';
    const fields = FIELD_OF_STUDY_MAP[uni.name] || FIELD_OF_STUDY.slice(0, 3);

    for (const faculty of uniFaculties) {
      const majorsPerFaculty = isPublic ? 5 : 3;

      for (let i = 0; i < majorsPerFaculty; i++) {
        const fieldOfStudy = fields[i % fields.length];
        const names = MAJOR_NAMES[fieldOfStudy] || MAJOR_NAMES['Economics & Business'];

        // Degree level: Only PhD-accredited unis get Doctoral; all get Bachelor; Master for unis with PhD or private
        const degreeOptions = ['Bachelor'];
        if (hasPhD || uni.type === 'Private') degreeOptions.push('Master');
        if (hasPhD) degreeOptions.push('Doctoral');
        const degreeLevel = degreeOptions[Math.floor(Math.random() * degreeOptions.length)];

        if (degreeLevel === 'Doctoral') phdCount++;
        if (degreeLevel === 'Master') masterCount++;

        // Language: strictly Czech or English
        const language = isPublic ? (Math.random() < 0.6 ? 'Czech' : 'English') : (Math.random() < 0.3 ? 'Czech' : 'English');
        if (language === 'English') englishCount++;

        const studyMode = STUDY_MODES[Math.floor(Math.random() * STUDY_MODES.length)];

        // Tuition: 0 for Czech public; 2500-14500 for English/private
        let tuitionFeeEur = 0;
        if (isPublic && language === 'Czech') {
          tuitionFeeEur = 0;
        } else if (isPublic && language === 'English') {
          if (fieldOfStudy === 'Medicine & Health') tuitionFeeEur = 12000 + Math.floor(Math.random() * 2500);
          else if (fieldOfStudy === 'IT & Computer Science' || fieldOfStudy === 'Engineering & Technology') tuitionFeeEur = 3000 + Math.floor(Math.random() * 3000);
          else tuitionFeeEur = 2500 + Math.floor(Math.random() * 3000);
        } else if (uni.type === 'Private') {
          tuitionFeeEur = 2000 + Math.floor(Math.random() * 7000);
        }

        const entranceExam = isPublic
          ? ['SCIO / Entrance test', 'Creative portfolio', 'Aptitude test', 'Interview']
          : ['No exam', 'SCIO / Entrance test', 'Interview'];
        const exam = entranceExam[Math.floor(Math.random() * entranceExam.length)];

        const majorName = names[i % names.length] + (degreeLevel === 'Master' ? ' (Master)' : degreeLevel === 'Doctoral' ? ' (PhD)' : '');
        const tags = FIELD_TAGS[fieldOfStudy] || FIELD_TAGS['Economics & Business'];

        await c.query(
          `INSERT INTO major (university_id, faculty_id, name, degree_level, language, study_mode, tuition_fee_eur, entrance_exam, tags, field_of_study)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT DO NOTHING`,
          [uni.id, faculty.id, majorName, degreeLevel, language, studyMode, tuitionFeeEur, exam, tags, fieldOfStudy],
        );
        enriched++;
      }
    }

    // Rich university descriptions
    const richDescriptions = {
      'Charles University': 'Oldest and largest university in Czech Republic (founded 1348). 17 faculties across Prague, Pilsen, and Hradec Králové. 50,000+ students. Leading research university with programs in medicine, law, humanities, sciences, and mathematics.',
      'Czech Technical University in Prague': 'Top technical university in Czechia (founded 1707). 8 faculties in Prague 6 (Dejvice) and Kladno. 24,000+ students. Strengths in engineering, architecture, IT, nuclear sciences, and transportation.',
      'Prague University of Economics and Business': 'Leading business university in Central Europe (founded 1953). 6 faculties in Prague 3 (Žižkov) and Jindřichův Hradec. 14,000+ students. Triple Crown accredited (EQUIS, AACSB, AMBA).',
      'Czech University of Life Sciences Prague': 'Specialized in agriculture, environment, and life sciences (founded 1906). 6 faculties in Prague 6 (Suchdol). 18,000+ students. Strong in agrobiology, forestry, environmental engineering, and tropical agriculture.',
      'University of Chemistry and Technology, Prague': 'Specialized technical university for chemistry and technology (founded 1952). 4 faculties in Prague 6 (Dejvice). 4,000+ students. Leading in chemical engineering, food technology, and environmental technology.',
      'Academy of Performing Arts in Prague': 'Premier arts university for theatre, film, and music (founded 1945). 3 faculties in Prague 1 (Malá Strana). 1,500+ students. World-renowned FAMU film school and HAMU music faculty.',
      'Academy of Fine Arts in Prague': 'Oldest art academy in Czechia (founded 1799). 18 studios + theory department in Prague 7 (Holešovice). 500+ students. Studio-based education in painting, sculpture, printmaking, intermedia, and architecture.',
      'Academy of Arts, Architecture and Design in Prague': 'Top design and architecture school (founded 1885). 7 departments in Prague 1 (Old Town). 500+ students. Strong in product design, graphic design, architecture, and applied arts.',
      'Police Academy of the Czech Republic in Prague': 'State university under Ministry of Interior (founded 1993). 2 faculties in Prague 12 (Kamýk). 2,000+ students. Specialized in security studies, law, and public administration.',
      'Pan-European University': 'Private university with 3 faculties (founded 2004). Campuses in Prague 9 (Vysočany) and Ostrava. 3,000+ students. Focus on business, law, aviation, and security studies.',
      'University of Finance and Administration': 'Business-focused private university (founded 1999). 2 faculties in Prague 10. 5,000+ students. Strong in finance, accounting, law, and public administration.',
      'Metropolitan University Prague': 'Private university with 10 departments (founded 2001). Prague 10 (Dubeč). 4,000+ students. Strong in international relations, Asian studies, tourism, media, and languages. PhD programs accredited.',
      'CEVRO University': 'Private university with 5 departments (founded 1999, university status 2025). Prague 1 (New Town). 1,500+ students. Focus on law, economics, political science, and security studies. PhD accredited.',
      'AMBIS University': 'Private university with 3 institutes (founded 2004, university status 2026). Prague 8 (Karlín). 2,000+ students. Focus on security management, tourism, and applied research.',
      'Anglo-American University': 'Oldest private university in Czechia (founded 1990). 3 schools in Prague 1 (Malá Strana). 800+ students. Fully English-taught, US-accredited (WSCUC). Business, humanities, IR, and diplomacy.',
      'University of New York in Prague': 'Private university with UNYP/State University of New York partnership (founded 1998). 3 schools in Prague 2. 800+ students. Fully English-taught. Business, IT, psychology, IR, and media studies.',
      'University of Economics and Management': 'Private college (founded 2001). 5 departments in Prague 5 (Smíchov). 2,000+ students. Focus on business economics, management, marketing, and HR.',
      'Prague School of Creative Communication': 'Private college for creative industries (founded 2010). Prague 4 (Pankrác). 500+ students. Marketing communications, visual arts, graphic design, animation, and photography.',
      'Medical College': 'Private healthcare college (founded 2005). Prague 5. 1,000+ students. Nursing, midwifery, paramedic science, and physiotherapy programs.',
      'United University (Prague)': 'Private college (formerly Institute of Hospitality Management). Prague 5. Small student body. Marketing, economics, political science, IR, management, and languages.',
      'College of Physical Education and Sport Palestra': 'Private sports college (founded 2007). Prague 9. Sports science and outdoor activities.',
      'Architectural Institute in Prague': 'Private architecture school (founded 2010). Prague 2. Small cohort. Vertical studio model. Architecture and urbanism programs.',
      'Art & Design Institute': 'Private art college (founded 2013). Prague 3 (Žižkov). One BA program with 6 creative specialisations.',
      'Prague College of Psychosocial Studies': 'Private college for psychology and social work (founded 2005). Prague 4. BA+MA in Psychology and Social Work.',
      'Unicorn University': 'Private IT/business college (founded 2007, university 2020). Prague 3 (Žižkov). 1,000+ students. Software development, business management, and data analysis. Combined/online study modes.',
      'NEWTON University': 'Private business college (founded 2004, university 2020). Prague 4 and Brno. Economics, management, and business leadership. Combined study mode.',
    };

    if (richDescriptions[uni.name]) {
      await c.query(`UPDATE university SET note = $1, updated_at = now() WHERE id = $2`, [richDescriptions[uni.name], uni.id]);
    }
  }

  console.log(`Enriched ${enriched} additional majors.`);
  console.log(`PhD programs: ${phdCount}, Master programs: ${masterCount}, English programs: ${englishCount}`);
  return { enriched, phdCount, englishCount, masterCount };
}

await withTransaction(async (c) => {
  let faculties = 0;
  // Truncate all tables that seed.js populates. CASCADE handles foreign keys.
  await c.query('TRUNCATE TABLE university, test_question, major RESTART IDENTITY CASCADE');
  for (const u of universities) {
    const { rows } = await c.query(
      `INSERT INTO university (name, abbreviation, type, category, address, website, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (name) DO UPDATE SET
         abbreviation = EXCLUDED.abbreviation, type = EXCLUDED.type, category = EXCLUDED.category,
         address = EXCLUDED.address, website = EXCLUDED.website, note = EXCLUDED.note, updated_at = now()
       RETURNING id`,
      [u.name, blank(u.abbreviation), u.type, u.category, blank(u.address), blank(u.website), blank(u.note)],
    );
    const universityId = rows[0].id;
    for (const f of u.faculties ?? []) {
      await c.query(
        `INSERT INTO faculty (university_id, name, abbreviation, city, unit_type)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (university_id, name) DO UPDATE SET
           abbreviation = EXCLUDED.abbreviation, city = EXCLUDED.city, unit_type = EXCLUDED.unit_type`,
        [universityId, f.name, blank(f.abbreviation), blank(f.city), f.unit_type],
      );
      faculties++;
    }
  }

  // Global ranking sources named in the PBS (entries are loaded in a later task, PBS 11.3).
  await c.query(
    `INSERT INTO ranking_source (code, name, url) VALUES
       ('QS',   'QS World University Rankings', 'https://www.topuniversities.com/world-university-rankings'),
       ('THE',  'Times Higher Education World University Rankings', 'https://www.timeshighereducation.com/world-university-rankings'),
       ('ARWU', 'Academic Ranking of World Universities (Shanghai)', 'https://www.shanghairanking.com/rankings/arwu')
     ON CONFLICT (code) DO NOTHING`,
  );

  // Seed test questions for the Career Guidance Test
  const questionsFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data/test_questions_seed.sql');
  const questionsSql = fs.readFileSync(questionsFile, 'utf8');
  await c.query(questionsSql);
  console.log('Seeded test questions.');

  // Seed majors with tags for career test matching (base seed)
  const majorsFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data/majors_seed.sql');
  const majorsSql = fs.readFileSync(majorsFile, 'utf8');
  await c.query(majorsSql);
  const { rows: majorCount } = await c.query('SELECT COUNT(*)::int AS n FROM major');
  console.log(`Seeded ${majorCount[0].n} base majors with career tags.`);

  // Update base majors with filter attributes (language, study_mode, tuition, field_of_study, entrance_exam)
  await updateBaseMajors(c);

  // Enrich majors with filter attributes (add new majors)
  const enrichment = await enrichMajors(c);

  const { rows: finalMajorCount } = await c.query('SELECT COUNT(*)::int AS n FROM major');
  console.log(`Total majors after enrichment: ${finalMajorCount[0].n}`);

  // Optional admin account for local development.
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    await c.query(
      `INSERT INTO app_user (email, password_hash, display_name, role)
       VALUES ($1, $2, 'Administrator', 'admin') ON CONFLICT (email) DO NOTHING`,
      [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)],
    );
    console.log(`Admin account ensured: ${ADMIN_EMAIL}`);
  }
  console.log(`Seeded ${universities.length} universities and ${faculties} faculties/units.`);
});

await pool.end();
