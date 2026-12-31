-- Demo data for an empty workspace. All dates are relative to first launch.
with sample(name, vendor, category, department, owner_name, price, cycle, days, choice, age, state, memo) as (
  values
    ('Slack','Slack Technologies','Communication','Operations','Alex Morgan',420,'Monthly',2,'Review',410,'Active','Business+ plan for the entire team. Confirm the seat count before renewal.'),
    ('Figma','Figma','Design','Design','Olivia Chen',288,'Monthly',4,'Keep',362,'Active','Professional plan for product designers and developers.'),
    ('GitHub','GitHub','Development','Engineering','James Wilson',2520,'Annual',6,'Keep',430,'Active','Enterprise Cloud. Review repository access quarterly.'),
    ('Notion','Notion Labs','Productivity','Operations','Alex Morgan',240,'Monthly',8,'Review',315,'Active','Team wiki and project documentation.'),
    ('HubSpot','HubSpot','Marketing','Marketing','Sophia Ellis',890,'Monthly',11,'Review',460,'Active','Marketing Hub Professional.'),
    ('Zoom','Zoom Communications','Communication','Operations','Mia Jones',149.90,'Monthly',15,'Cancel',290,'Active','Move remaining meeting rooms to Teams.'),
    ('Salesforce','Salesforce','CRM','Sales','Ethan Brooks',12600,'Annual',20,'Keep',540,'Active','Sales Cloud licenses for account executives.'),
    ('Adobe Creative Cloud','Adobe','Design','Design','Olivia Chen',659.88,'Monthly',27,'Review',382,'Active','Creative Cloud for teams.'),
    ('AWS','Amazon Web Services','Infrastructure','Engineering','James Wilson',2475,'Monthly',31,'Keep',492,'Active','Compute, storage and database commitments.'),
    ('Google Workspace','Google','Productivity','Operations','Mia Jones',4536,'Annual',59,'Keep',524,'Active','Business Standard.'),
    ('Linear','Linear','Project management','Engineering','Noah Patel',1680,'Annual',97,'Keep',244,'Active','Issue tracking for product and engineering.'),
    ('Datadog','Datadog','Monitoring','Engineering','Noah Patel',2445,'Quarterly',72,'Review',325,'Active','Application and infrastructure monitoring.'),
    ('Loom','Atlassian','Communication','Design','Olivia Chen',960,'Annual',106,'Keep',90,'Active','Design walkthroughs and async reviews.'),
    ('Asana','Asana','Project management','Marketing','Sophia Ellis',1440,'Annual',189,'Keep',126,'Active','Campaign planning.'),
    ('Mailchimp','Intuit','Marketing','Marketing','Sophia Ellis',1875,'Quarterly',44,'Review',218,'Active','Email campaigns and newsletters.'),
    ('Intercom','Intercom','Support','Sales','Ethan Brooks',4740,'Annual',108,'Keep',180,'Active','Live support for enterprise accounts.'),
    ('Jira','Atlassian','Project management','Engineering','James Wilson',1890,'Annual',120,'Cancel',310,'Active','Finish migration to Linear.'),
    ('Dropbox','Dropbox','Storage','Design','Olivia Chen',1440,'Annual',122,'Review',132,'Active','Shared design assets.'),
    ('Vercel','Vercel','Infrastructure','Engineering','Noah Patel',720,'Quarterly',51,'Keep',140,'Active','Web hosting for customer projects.'),
    ('Cloudflare','Cloudflare','Infrastructure','Engineering','James Wilson',2400,'Annual',211,'Keep',390,'Active','Business plan.'),
    ('Sentry','Sentry','Monitoring','Engineering','Noah Patel',960,'Annual',145,'Keep',52,'Active','Error monitoring.'),
    ('Microsoft Teams','Microsoft','Communication','Operations','Mia Jones',432,'Quarterly',61,'Keep',220,'Active','Meeting rooms.'),
    ('Zendesk','Zendesk','Support','Sales','Ethan Brooks',4380,'Annual',217,'Review',262,'Active','Support ticketing.'),
    ('Miro','Miro','Design','Design','Olivia Chen',576,'Quarterly',56,'Keep',128,'Active','Workshop and planning boards.'),
    ('Airtable','Airtable','Productivity','Marketing','Sophia Ellis',2880,'Annual',198,'Review',160,'Active','Content inventory.'),
    ('Webflow','Webflow','Marketing','Marketing','Sophia Ellis',588,'Annual',305,'Keep',14,'Active','Campaign landing pages.'),
    ('LinkedIn Sales Navigator','LinkedIn','CRM','Sales','Ethan Brooks',7200,'Annual',285,'Keep',73,'Active','Lead generation for the sales team.'),
    ('Docker','Docker','Development','Engineering','James Wilson',1320,'Annual',220,'Keep',206,'Active','Docker Business.'),
    ('Zapier','Zapier','Automation','Operations','Mia Jones',1068,'Annual',178,'Review',68,'Active','Operations integrations.'),
    ('Twilio','Twilio','Communication','Marketing','Sophia Ellis',1125,'Quarterly',70,'Keep',166,'Active','Customer notifications.'),
    ('Google Cloud','Google','Infrastructure','Engineering','Noah Patel',1650,'Quarterly',88,'Review',225,'Active','Data warehouse and analytics.'),
    ('Confluence','Atlassian','Productivity','Operations','Mia Jones',1440,'Annual',138,'Cancel',281,'Cancelled','Migrated to Notion.'),
    ('Google Drive','Google','Storage','Design','Olivia Chen',95,'Monthly',16,'Review',102,'Paused','Archive storage only.')
)
insert into public.subscriptions
  (name, vendor, category, department_id, owner, amount, billing_cycle, renewal_date, decision, status, notes, updated_by, created_at, updated_at)
select s.name, s.vendor, s.category, d.id, s.owner_name, s.price, s.cycle, (now() at time zone 'UTC')::date + s.days,
       s.choice, s.state, s.memo, (select id from public.profiles order by created_at limit 1),
       now() - make_interval(days => s.age), now() - make_interval(days => s.age)
from sample s join public.departments d on d.name = s.department;

-- Historical changes in usage and seats drive the monthly trend.
update public.subscriptions set amount = 3290, updated_at = now() - interval '10 months' where name = 'AWS';
update public.subscriptions set amount = 1945, updated_at = now() - interval '9 months' where name = 'AWS';
update public.subscriptions set amount = 2750, updated_at = now() - interval '8 months' where name = 'AWS';
update public.subscriptions set amount = 3410, updated_at = now() - interval '7 months' where name = 'AWS';
update public.subscriptions set amount = 2115, updated_at = now() - interval '6 months' where name = 'AWS';
update public.subscriptions set amount = 2260, updated_at = now() - interval '5 months' where name = 'AWS';
update public.subscriptions set amount = 3650, updated_at = now() - interval '4 months' where name = 'AWS';
update public.subscriptions set amount = 2180, updated_at = now() - interval '3 months' where name = 'AWS';
update public.subscriptions set amount = 2660, updated_at = now() - interval '2 months' where name = 'AWS';
update public.subscriptions set amount = 2410, updated_at = now() - interval '1 month' where name = 'AWS';
update public.subscriptions set amount = 2480, updated_at = now() - interval '2 days' where name = 'AWS';
update public.subscriptions set decision = 'Keep', updated_at = now() - interval '1 day' where name = 'Dropbox';
update public.subscriptions set amount = 480, updated_at = now() - interval '6 hours' where name = 'Slack';
update public.subscriptions set decision = 'Review', updated_at = now() - interval '3 hours' where name = 'GitHub';
insert into public.subscriptions (name, vendor, category, department_id, owner, amount, billing_cycle, renewal_date, decision, updated_by, created_at, updated_at)
select 'Google Workspace Plus', 'Google', 'Productivity', d.id, 'Alex Morgan', 2700, 'Annual', (now() at time zone 'UTC')::date + 365, 'Keep',
       (select id from public.profiles order by created_at limit 1), now() - interval '24 minutes', now() - interval '24 minutes'
from public.departments d where d.name = 'Operations';
