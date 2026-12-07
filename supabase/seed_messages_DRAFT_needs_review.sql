-- =====================================================================
-- seed_messages_DRAFT_needs_review.sql   (run once, AFTER 016_messages.sql)
--
--  !!  NEEDS HUMAN REVIEW BEFORE PUBLISHING  !!
--
-- Every row goes in as status = 'draft' and verified_by_admin = false, so nothing
-- is shown to anyone until an admin checks it and publishes it in /admin/messages.
--
-- Before publishing, check each one against a trusted printed or official source:
--   * the Bengali wording (plain translations written for this app, not quoted from a published translation);
--   * the Arabic text of the ayat against a mushaf (written in simple spelling, not Uthmani script);
--   * the hadith number: Bengali editions often number hadith differently;
--   * Tirmidhi 1209: scholars differ about its grade (some call it hasan, others weak).
--     Ask a knowledgeable person before publishing it.
--
-- Safe to run again: a row with the same kind and source is not added twice.
-- =====================================================================

insert into public.messages (kind, body_bn, arabic, source, category, status, sort_order, verified_by_admin)
select v.kind, v.body_bn, v.arabic, v.source, v.category, 'draft', v.sort_order, false
  from (values
    ('hadith',
     'নিজ হাতের উপার্জনের চেয়ে উত্তম খাবার কেউ কখনো খায়নি। আর আল্লাহর নবী দাউদ (আ.) নিজ হাতের উপার্জন থেকেই খেতেন।',
     null,
     'সহীহ বুখারী ২০৭২',
     'business', 1),
    ('hadith',
     'এক মুমিন আরেক মুমিনের জন্য ইমারতের মতো, যার এক অংশ অন্য অংশকে মজবুত করে।',
     null,
     'সহীহ বুখারী ৪৮১',
     'friendship', 2),
    ('hadith',
     'সত্যবাদী ও আমানতদার ব্যবসায়ী নবী, সিদ্দিক ও শহীদদের সঙ্গে থাকবেন।',
     null,
     'জামে তিরমিযী ১২০৯',
     'business', 3),
    ('quran',
     'নিশ্চয়ই কষ্টের সঙ্গেই রয়েছে স্বস্তি। নিশ্চয়ই কষ্টের সঙ্গেই রয়েছে স্বস্তি।',
     'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
     'সূরা আলাম নাশরাহ ৯৪:৫-৬',
     'success', 4),
    ('quran',
     'আল্লাহ ব্যবসাকে হালাল করেছেন এবং সুদকে হারাম করেছেন।',
     'وَأَحَلَّ اللَّهُ الْبَيْعَ وَحَرَّمَ الرِّبَا',
     'সূরা আল-বাকারা ২:২৭৫ (অংশ)',
     'business', 5),
    ('quran',
     'সৎকর্ম ও তাকওয়ার কাজে তোমরা একে অন্যকে সাহায্য করো; পাপ ও সীমালঙ্ঘনের কাজে একে অন্যকে সাহায্য করো না।',
     'وَتَعَاوَنُوا عَلَى الْبِرِّ وَالتَّقْوَىٰ ۖ وَلَا تَعَاوَنُوا عَلَى الْإِثْمِ وَالْعُدْوَانِ',
     'সূরা আল-মায়িদা ৫:২ (অংশ)',
     'friendship', 6)
  ) as v(kind, body_bn, arabic, source, category, sort_order)
 where not exists (select 1 from public.messages m where m.kind = v.kind and m.source = v.source);

select kind, source, status, verified_by_admin from public.messages order by sort_order, created_at;
