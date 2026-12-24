-- 모든 테이블에 RLS를 켠다. 이 앱은 서버(service_role)로만 DB에 접근하므로
-- 정책을 추가하지 않으면 anon/authenticated 키로는 읽기·쓰기가 모두 차단된다.
alter table reviews            enable row level security;
alter table review_reports     enable row level security;
alter table booking_requests   enable row level security;
alter table cert_submissions   enable row level security;
alter table community_posts    enable row level security;
alter table community_joins    enable row level security;
alter table community_comments enable row level security;
alter table accessibility_reports  enable row level security;
