-- Student blog: every post has a topic and may be about one university.
-- university_name is deliberately not a foreign key: db:seed runs TRUNCATE university … CASCADE,
-- which would otherwise delete every blog post written by users.
ALTER TABLE blog_post
  ADD COLUMN topic TEXT NOT NULL DEFAULT 'student-life'
    CHECK (topic IN ('admission', 'exams', 'student-life', 'costs')),
  ADD COLUMN university_name TEXT;

CREATE INDEX blog_post_topic_idx ON blog_post (topic);
CREATE INDEX blog_post_university_idx ON blog_post (university_name);
