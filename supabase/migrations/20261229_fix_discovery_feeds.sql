-- Replace broken/empty PIB photo/regional URLs with live tested Indian official & education/jobs RSS feeds
DELETE FROM public.research_sources
WHERE feed_url IN (
  'https://pib.gov.in/RssMain.aspx?ModId=8&Lang=1&Regid=3',
  'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=7'
);

INSERT INTO public.research_sources (name, source_kind, category, feed_url, homepage_url, scope, state_name, default_languages, is_permitted, is_active, notes)
VALUES
  ('PIB Press Releases (Govt of India)', 'rss', 'Government Schemes', 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', 'https://pib.gov.in', 'all_india', NULL, ARRAY['en', 'ta', 'hi'], TRUE, TRUE, 'Official Press Information Bureau RSS feed'),
  ('Indian Govt & PSU Recruitment Feed', 'rss', 'Job Recruitment', 'https://www.indgovtjobs.in/feeds/posts/default?alt=rss', 'https://www.indgovtjobs.in', 'all_india', NULL, ARRAY['en', 'ta'], TRUE, TRUE, 'Permitted public RSS aggregating Indian govt/PSU vacancies and last dates'),
  ('The Hindu Education & Scholarships RSS', 'rss', 'Educational Opportunities', 'https://www.thehindu.com/education/feeder/default.rss', 'https://www.thehindu.com/education/', 'all_india', NULL, ARRAY['en', 'ta'], TRUE, TRUE, 'Official permitted RSS feed for admissions, exams, scholarships, and courses'),
  ('The Hindu Tamil Nadu Regional RSS', 'rss', 'Government Schemes', 'https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss', 'https://www.thehindu.com/news/national/tamil-nadu/', 'state', 'Tamil Nadu', ARRAY['ta', 'en'], TRUE, TRUE, 'Official permitted RSS feed covering Tamil Nadu schemes, youth & public notices')
ON CONFLICT (feed_url) DO NOTHING;
