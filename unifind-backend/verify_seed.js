import { pool } from '@unifind/shared/db';

async function check() {
  const { rows } = await pool.query('SELECT degree_level, count(*) FROM major GROUP BY degree_level ORDER BY degree_level');
  console.log('Degree levels:', rows);

  const { rows: r2 } = await pool.query('SELECT language, count(*) FROM major GROUP BY language ORDER BY language');
  console.log('Languages:', r2);

  const { rows: r3 } = await pool.query('SELECT study_mode, count(*) FROM major GROUP BY study_mode ORDER BY study_mode');
  console.log('Study modes:', r3);

  const { rows: r4 } = await pool.query('SELECT field_of_study, count(*) FROM major GROUP BY field_of_study ORDER BY field_of_study');
  console.log('Fields of study:', r4);

  const { rows: r5 } = await pool.query(`
    SELECT u.name, COUNT(m.*) as phd_count
    FROM university u
    JOIN major m ON m.university_id = u.id
    WHERE m.degree_level = 'Doctoral'
    GROUP BY u.name
    ORDER BY u.name
  `);
  console.log('PhD by university:', r5);

  const { rows: r6 } = await pool.query('SELECT min(tuition_fee_eur), max(tuition_fee_eur), avg(tuition_fee_eur)::numeric(10,2) FROM major WHERE tuition_fee_eur > 0');
  console.log('Tuition stats (paid):', r6);

  await pool.end();
}

check().catch(e => { console.error(e); process.exit(1); });