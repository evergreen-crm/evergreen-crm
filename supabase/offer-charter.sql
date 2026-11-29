-- Offer letters carry the role charter for the position as Schedule 3 (Roles plan C4, Nov 29 2026).
-- Set when the offer is made: {code, title, version, policy_id}. Offers made before this have none and do not change.
alter table offer_letters add column if not exists charter jsonb;
select 'offer_letters.charter ready' as result;
