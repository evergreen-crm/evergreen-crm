-- Policy Library Opening Edition (January 2027). Run AFTER Admin → Upload policies → "Upload all Opening Edition files".
-- Renumbers the library (ECC-CC-NN), adds Version 1.0 (effective 2027-01-01) as the current version of every document,
-- creates the 4 new policies, archives the 10 retired documents still in the portal, and updates duty-register references.
-- Earlier versions stay in each policy's history. Staff are not notified in bulk (practice data only).
begin;
set local session_replication_role = replica;  -- no bulk "please sign" notifications

create temp table oe (code text, previous text, title text, stream text, category text, file text, note text, roles text[]) on commit drop;
insert into oe values
  ('ECC-00-01', 'ECC-LIB-2026-001', 'Policy Library Guide (Opening Edition)', 'Both', 'Quality assurance', 'ECC-00-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-LIB-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-00-02', 'ECC-POL-REG-2026-001', 'Master Policy Register', 'Both', 'Quality assurance', 'ECC-00-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-POL-REG-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-00-03', 'ECC-APR-2026-001', 'Opening Edition Approval Record', 'Both', 'Quality assurance', 'ECC-00-03_v1.0.pdf', 'Opening Edition: renumbered from ECC-APR-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-01-01', 'ECC-GOV-VMV-2026-001', 'Vision, Mission and Values Statement', 'Both', 'Other', 'ECC-01-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-GOV-VMV-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-01-02', 'ECC-PLAN-2026-001', 'Operational Divisions and Strategic Plan', 'Both', 'Other', 'ECC-01-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-PLAN-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-01', 'ECC-RC-POL-2026-003', 'MCFD Residential Care Program Manual', 'MCFD', 'Program / residential care', 'ECC-02-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-RC-POL-2026-003; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-02', 'ECC-BSP-2026-001', 'Behaviour Support Policy and Procedure Manual', 'Both', 'Program / residential care', 'ECC-02-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-BSP-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-03', 'ECC-RS-2026-001', 'Restraint and Seclusion Policy', 'Both', 'Program / residential care', 'ECC-02-03_v1.0.pdf', 'Opening Edition: renumbered from ECC-RS-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-04', 'ECC-CSGA-2026-001', 'Cultural Safety and Gender-Affirming Care Manual', 'Both', 'Program / residential care', 'ECC-02-04_v1.0.pdf', 'Opening Edition: renumbered from ECC-CSGA-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-05', 'ECC-HC-2026-001', 'Health Care Consent Policy Manual', 'Both', 'Program / residential care', 'ECC-02-05_v1.0.pdf', 'Opening Edition: renumbered from ECC-HC-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-06', 'ECC-MED-2026-001', 'Medication Administration Manual', 'Both', 'Program / residential care', 'ECC-02-06_v1.0.pdf', 'Opening Edition: renumbered from ECC-MED-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-07', 'ECC-MED-2026-001-IMP', 'Medication Administration Implementation Checklist', 'Both', 'Program / residential care', 'ECC-02-07_v1.0.pdf', 'Opening Edition: renumbered from ECC-MED-2026-001-IMP; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-08', 'ECC-NIP-2026-001', 'Nutrition, Illness and Infection Prevention Policy Manual', 'Both', 'Program / residential care', 'ECC-02-08_v1.0.pdf', 'Opening Edition: renumbered from ECC-NIP-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-09', 'ECC-IIME-2026-001', 'Illness, Injury and Medical Emergency Policy Manual', 'Both', 'Program / residential care', 'ECC-02-09_v1.0.pdf', 'Opening Edition: renumbered from ECC-IIME-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-02-10', 'ECC-RIGHTS-POL-2026-001', 'Rights, Respect and Dignity Policy', 'CLBC', 'Program / residential care', 'ECC-02-10_v1.0.pdf', 'Opening Edition: renumbered from ECC-RIGHTS-POL-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-03-01', 'ECC-SOS-2026-001', 'Schedule of Services and Daily Program Schedule Policy', 'Both', 'Program / residential care', 'ECC-03-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-SOS-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-03-02', 'ECC-12BED-2026-001', '1-2 Bed Home Opening Compliance Binder', 'Both', 'Program / residential care', 'ECC-03-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-12BED-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-03-03', 'ECC-ACCESS-POL-2026-001', 'Accessibility Plan and Barrier Removal Policy', 'Both', 'Program / residential care', 'ECC-03-03_v1.0.pdf', 'Opening Edition: renumbered from ECC-ACCESS-POL-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-03-04', 'ECC-RC-COMP-2026-001', 'Complaint Resolution Policy', 'CLBC', 'Program / residential care', 'ECC-03-04_v1.0.pdf', 'Opening Edition: renumbered from ECC-RC-COMP-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-03-05', null, 'Resident Absence and Staffing Adjustment Policy', 'Both', 'Program / residential care', 'ECC-03-05_v1.0.pdf', 'Opening Edition: new document; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-01', 'ECC-HR-POL-2026-001', 'Human Resources Policy Binder', 'Both', 'HR', 'ECC-04-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-HR-POL-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-02', 'ECC-WH-2026-001', 'Workers Handbook', 'Both', 'HR', 'ECC-04-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-WH-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-03', 'ECC-HR-COC-2026-001', 'Staff Code of Conduct and Zero Tolerance Standards', 'Both', 'HR', 'ECC-04-03_v1.0.pdf', 'Opening Edition: renumbered from ECC-HR-COC-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-04', 'ECC-HR-BH-2026-001', 'Bullying and Harassment Prevention Policy', 'Both', 'HR', 'ECC-04-04_v1.0.pdf', 'Opening Edition: renumbered from ECC-HR-BH-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-05', 'ECC-HR-DISC-2026-001', 'Investigation, Removal from Duty and Discipline Procedure', 'Both', 'HR', 'ECC-04-05_v1.0.pdf', 'Opening Edition: renumbered from ECC-HR-DISC-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-06', 'ECC-HR-EMP-2026-001', 'Employment Terms, Probation and Termination Policy', 'Both', 'HR', 'ECC-04-06_v1.0.pdf', 'Opening Edition: renumbered from ECC-HR-EMP-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-07', null, 'Recruitment, Selection and Hiring Policy', 'Both', 'HR', 'ECC-04-07_v1.0.pdf', 'Opening Edition: new document; house standard; Version 1.0 effective January 1, 2027.', '{pc,pm,hr,doo,ed,cso,ceo}'),
  ('ECC-04-08', 'ECC-HR-ONB-2026-001', 'Onboarding and Policy Sign-Off Policy', 'Both', 'HR', 'ECC-04-08_v1.0.pdf', 'Opening Edition: renumbered from ECC-HR-ONB-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-09', 'ECC-ORI-2026-001', 'New Care Worker Orientation Manual', 'Both', 'HR', 'ECC-04-09_v1.0.pdf', 'Opening Edition: renumbered from ECC-ORI-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-10', 'ECC-STAFF-BND-2026-001', 'Comprehensive Residential Staff Binder', 'Both', 'HR', 'ECC-04-10_v1.0.pdf', 'Opening Edition: renumbered from ECC-STAFF-BND-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-11', 'ECC-HR-PERF-2026-001', 'Performance and Impact Score Policy', 'Both', 'HR', 'ECC-04-11_v1.0.pdf', 'Opening Edition: renumbered from ECC-HR-PERF-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-12', 'ECC-VOL-2026-001', 'Volunteer and Natural Support Screening Procedure', 'CLBC', 'HR', 'ECC-04-12_v1.0.pdf', 'Opening Edition: renumbered from ECC-VOL-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-04-13', 'ECC-CON-2026-001', 'Employment Contract - Care Worker (Template)', 'Both', 'HR', 'ECC-04-13_v1.0.pdf', 'Opening Edition: renumbered from ECC-CON-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-05-01', 'ECC-FIN-2026-001', 'Finance and Administration Manual', 'Both', 'Finance', 'ECC-05-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-FIN-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-05-02', 'ECC-PAY-2026-001', 'Payroll, Timekeeping and Overtime Policy', 'Both', 'Finance', 'ECC-05-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-PAY-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-05-03', 'ECC-INS-REG-2026-001', 'Insurance Policy Register and Manual', 'Both', 'Finance', 'ECC-05-03_v1.0.pdf', 'Opening Edition: renumbered from ECC-INS-REG-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-05-04', 'ECC-REC-POL-2026-001', 'Records Management and Retention Policy', 'Both', 'Finance', 'ECC-05-04_v1.0.pdf', 'Opening Edition: renumbered from ECC-REC-POL-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-06-01', 'ECC-QA-RC-2026-001', 'Quality Assurance Manual - Residential Care', 'Both', 'Quality assurance', 'ECC-06-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-QA-RC-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-06-02', 'ECC-QA-CY-2026-001', 'Quality Assurance Binder - Residential Care', 'Both', 'Quality assurance', 'ECC-06-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-QA-CY-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-06-03', 'ECC-QA-OM-2026-001', 'Outcome Measurement and Person-Centred Review Procedure', 'CLBC', 'Quality assurance', 'ECC-06-03_v1.0.pdf', 'Opening Edition: renumbered from ECC-QA-OM-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-06-04', 'ECC-REQREG-2026-001', 'MCFD and CLBC Requirements Register by Domain', 'Both', 'Quality assurance', 'ECC-06-04_v1.0.pdf', 'Opening Edition: renumbered from ECC-REQREG-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-07-01', 'ECC-OHS-POL-2026-002', 'Occupational Health and Safety Program', 'Both', 'OHS / safety', 'ECC-07-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-OHS-POL-2026-002; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-07-02', 'ECC-EP-2026-001', 'Emergency Preparedness and Business Continuity Manual', 'Both', 'OHS / safety', 'ECC-07-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-EP-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-07-03', 'ECC-EP-2026-002', 'Emergency Preparedness Policy and Plan (MCFD Accreditation Edition)', 'MCFD', 'OHS / safety', 'ECC-07-03_v1.0.pdf', 'Opening Edition: renumbered from ECC-EP-2026-002; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-08-01', 'ECC-IT-2026-001', 'IT and Cyber Security Policy Manual', 'Both', 'Privacy', 'ECC-08-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-IT-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-08-02', null, 'Privacy and Confidentiality Policy (PIPA)', 'Both', 'Privacy', 'ECC-08-02_v1.0.pdf', 'Opening Edition: new document; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-08-03', 'ECC-PRIV-BR-2026-001', 'Data Breach Response and Notification Procedure', 'Both', 'Privacy', 'ECC-08-03_v1.0.pdf', 'Opening Edition: renumbered from ECC-PRIV-BR-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-08-04', 'ECC-AI-2026-001', 'Responsible Use of Artificial Intelligence Policy', 'Both', 'Privacy', 'ECC-08-04_v1.0.pdf', 'Opening Edition: renumbered from ECC-AI-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-08-05', 'ECC-CRM-2026-001', 'Evergreen CRM Care Management System Overview', 'Both', 'Privacy', 'ECC-08-05_v1.0.pdf', 'Opening Edition: renumbered from ECC-CRM-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-09-01', 'ECC-GOV-2026-001', 'Governance, Corporate Compliance and Code of Conduct', 'Both', 'Code of conduct', 'ECC-09-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-GOV-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-01', 'ECC-PC-MAN-2026-001', 'Program Coordinator Manual', 'Both', 'Job descriptions', 'ECC-10-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-PC-MAN-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-02', 'ECC-PM-MAN-2026-001', 'Program Manager Manual', 'Both', 'Job descriptions', 'ECC-10-02_v1.0.pdf', 'Opening Edition: renumbered from ECC-PM-MAN-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-03', null, 'On-Call, Acting Roles and Duty Coverage Policy', 'Both', 'Job descriptions', 'ECC-10-03_v1.0.pdf', 'Opening Edition: new document; house standard; Version 1.0 effective January 1, 2027.', '{pc,pm,doo,ed,cso,ceo}'),
  ('ECC-10-11', 'ECC-ROLE-2026-001', 'Role Charter - Child and Youth Care Worker', 'MCFD', 'Job descriptions', 'ECC-10-11_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-001; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-12', 'ECC-ROLE-2026-002', 'Role Charter - Community Support Worker', 'CLBC', 'Job descriptions', 'ECC-10-12_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-002; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-13', 'ECC-ROLE-2026-003', 'Role Charter - Team Leader', 'Both', 'Job descriptions', 'ECC-10-13_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-003; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-14', 'ECC-ROLE-2026-004', 'Role Charter - Program Coordinator', 'Both', 'Job descriptions', 'ECC-10-14_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-004; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-15', 'ECC-ROLE-2026-005', 'Role Charter - Program Manager', 'Both', 'Job descriptions', 'ECC-10-15_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-005; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-16', 'ECC-ROLE-2026-006', 'Role Charter - Clinical Lead', 'Both', 'Job descriptions', 'ECC-10-16_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-006; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-17', 'ECC-ROLE-2026-007', 'Role Charter - Human Resources', 'Both', 'Job descriptions', 'ECC-10-17_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-007; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-18', 'ECC-ROLE-2026-008', 'Role Charter - Payroll', 'Both', 'Job descriptions', 'ECC-10-18_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-008; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-19', 'ECC-ROLE-2026-009', 'Role Charter - Director of Operations', 'Both', 'Job descriptions', 'ECC-10-19_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-009; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-20', 'ECC-ROLE-2026-010', 'Role Charter - Executive Director', 'Both', 'Job descriptions', 'ECC-10-20_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-010; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-21', 'ECC-ROLE-2026-011', 'Role Charter - Chief Strategic Officer', 'Both', 'Job descriptions', 'ECC-10-21_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-011; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-22', 'ECC-ROLE-2026-012', 'Role Charter - Chief Executive Officer', 'Both', 'Job descriptions', 'ECC-10-22_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-012; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-10-23', 'ECC-ROLE-2026-013', 'Role Charter - Board of Directors', 'Both', 'Job descriptions', 'ECC-10-23_v1.0.pdf', 'Opening Edition: renumbered from ECC-ROLE-2026-013; house standard; Version 1.0 effective January 1, 2027.', null),
  ('ECC-11-01', 'ECC-MAP-2026-002', 'Policy Interlinkage Map', 'Both', 'Other', 'ECC-11-01_v1.0.pdf', 'Opening Edition: renumbered from ECC-MAP-2026-002; house standard; Version 1.0 effective January 1, 2027.', null);

do $$
declare missing int;
begin
  select count(*) into missing from oe where not exists (select 1 from storage.objects o where o.bucket_id = 'policies' and o.name = 'opening/' || oe.file);
  if missing > 0 then raise exception 'Upload the Opening Edition files first (% missing in storage)', missing; end if;
end $$;

-- 1. Renumber existing policies
update policies p set code = oe.code, title = oe.title, applies_to = oe.stream, category = oe.category, active = true
  from oe where oe.previous is not null and p.code = oe.previous;

-- 2. New policies
insert into policies (code, title, category, applies_to, require_signature, applies_roles, description, created_by)
select oe.code, oe.title, oe.category, oe.stream, oe.code in ('ECC-03-05','ECC-04-07','ECC-08-02','ECC-10-03'), oe.roles, oe.note,
       (select id from profiles where role = 'admin' order by created_at limit 1)
  from oe where not exists (select 1 from policies p where p.code = oe.code);

-- 3. Keep earlier "1.0" versions in history under a different label
update policy_versions v set version_label = v.version_label || ' (2026 draft)'
  from policies p join oe on oe.code = p.code
 where v.policy_id = p.id and v.version_label = '1.0' and coalesce(v.file_path, '') not like 'opening/%';

-- 4. Version 1.0 for every document, made current
insert into policy_versions (policy_id, version_label, file_path, file_name, file_type, change_note, effective_date, published_by)
select p.id, '1.0', 'opening/' || oe.file, oe.file, 'application/pdf', oe.note, date '2027-01-01',
       (select id from profiles where role = 'admin' order by created_at limit 1)
  from oe join policies p on p.code = oe.code
 where not exists (select 1 from policy_versions v where v.policy_id = p.id and v.version_label = '1.0');
update policies p set current_version_id = v.id
  from oe, policy_versions v where p.code = oe.code and v.policy_id = p.id and v.version_label = '1.0';

-- 5. Archive the retired documents
update policies set active = false where code in ('ECC-FIN-POL-2026-001', 'ECC-CSGAC-POL-2026-001', 'ECC-NEWPGM-2026-001', 'ECC-MED-2026-001-IMP-PC', 'ECC-MED-2026-001-IMP-PM', 'ECC-SHSS-DUTY-2026-001', 'ECC-SHSS-DUTY-2026-001-CYW', 'ECC-SHSS-DUTY-2026-001-PC', 'ECC-SHSS-DUTY-2026-001-PM', 'ECC-SHSS-DUTY-2026-001-ED');
delete from ask_chunks where policy_id in (select id from policies where code in ('ECC-FIN-POL-2026-001', 'ECC-CSGAC-POL-2026-001', 'ECC-NEWPGM-2026-001', 'ECC-MED-2026-001-IMP-PC', 'ECC-MED-2026-001-IMP-PM', 'ECC-SHSS-DUTY-2026-001', 'ECC-SHSS-DUTY-2026-001-CYW', 'ECC-SHSS-DUTY-2026-001-PC', 'ECC-SHSS-DUTY-2026-001-PM', 'ECC-SHSS-DUTY-2026-001-ED'));

-- 6. Duty register: references to the new numbers (longest codes first)
create temp table oe_map (n int, old text, new text) on commit drop;
insert into oe_map values
  (0,'ECC-SHSS-DUTY-2026-001-CYW','ECC-10-11'),
  (1,'ECC-SHSS-DUTY-2026-001-PC','ECC-10-14'),
  (2,'ECC-SHSS-DUTY-2026-001-PM','ECC-10-15'),
  (3,'ECC-SHSS-DUTY-2026-001-ED','ECC-10-20'),
  (4,'ECC-RIGHTS-POL-2026-001','ECC-02-10'),
  (5,'ECC-ACCESS-POL-2026-001','ECC-03-03'),
  (6,'ECC-MED-2026-001-IMP-PC','ECC-10-14'),
  (7,'ECC-MED-2026-001-IMP-PM','ECC-10-15'),
  (8,'ECC-STAFF-BND-2026-001','ECC-04-10'),
  (9,'ECC-CSGAC-POL-2026-001','ECC-02-04'),
  (10,'ECC-SHSS-DUTY-2026-001','ECC-10-14 / ECC-10-15'),
  (11,'ECC-POL-REG-2026-001','ECC-00-02'),
  (12,'ECC-GOV-VMV-2026-001','ECC-01-01'),
  (13,'ECC-MED-2026-001-IMP','ECC-02-07'),
  (14,'ECC-RC-COMP-2026-001','ECC-03-04'),
  (15,'ECC-HR-DISC-2026-001','ECC-04-05'),
  (16,'ECC-HR-PERF-2026-001','ECC-04-11'),
  (17,'ECC-INS-REG-2026-001','ECC-05-03'),
  (18,'ECC-REC-POL-2026-001','ECC-05-04'),
  (19,'ECC-OHS-POL-2026-002','ECC-07-01'),
  (20,'ECC-PRIV-BR-2026-001','ECC-08-03'),
  (21,'ECC-FIN-POL-2026-001','ECC-05-01'),
  (22,'ECC-OHS-POL-2026-001','ECC-07-01'),
  (23,'ECC-RC-POL-2026-003','ECC-02-01'),
  (24,'ECC-HR-POL-2026-001','ECC-04-01'),
  (25,'ECC-HR-COC-2026-001','ECC-04-03'),
  (26,'ECC-HR-EMP-2026-001','ECC-04-06'),
  (27,'ECC-HR-ONB-2026-001','ECC-04-08'),
  (28,'ECC-REQREG-2026-001','ECC-06-04'),
  (29,'ECC-PC-MAN-2026-001','ECC-10-01'),
  (30,'ECC-PM-MAN-2026-001','ECC-10-02'),
  (31,'ECC-NEWPGM-2026-001','ECC-03-02'),
  (32,'ECC-RC-POL-2024-001','ECC-02-01'),
  (33,'ECC-RC-POL-2026-002','ECC-02-01'),
  (34,'ECC-RS-POL-2026-001','ECC-02-03'),
  (35,'ECC-HR-POL-2026-009','ECC-04-04'),
  (36,'ECC-RC-SPP-2026-001','ECC-04-10'),
  (37,'ECC-12BED-2026-001','ECC-03-02'),
  (38,'ECC-HR-BH-2026-001','ECC-04-04'),
  (39,'ECC-QA-RC-2026-001','ECC-06-01'),
  (40,'ECC-QA-CY-2026-001','ECC-06-02'),
  (41,'ECC-QA-OM-2026-001','ECC-06-03'),
  (42,'ECC-PLAN-2026-001','ECC-01-02'),
  (43,'ECC-CSGA-2026-001','ECC-02-04'),
  (44,'ECC-IIME-2026-001','ECC-02-09'),
  (45,'ECC-ROLE-2026-001','ECC-10-11'),
  (46,'ECC-ROLE-2026-002','ECC-10-12'),
  (47,'ECC-ROLE-2026-003','ECC-10-13'),
  (48,'ECC-ROLE-2026-004','ECC-10-14'),
  (49,'ECC-ROLE-2026-005','ECC-10-15'),
  (50,'ECC-ROLE-2026-006','ECC-10-16'),
  (51,'ECC-ROLE-2026-007','ECC-10-17'),
  (52,'ECC-ROLE-2026-008','ECC-10-18'),
  (53,'ECC-ROLE-2026-009','ECC-10-19'),
  (54,'ECC-ROLE-2026-010','ECC-10-20'),
  (55,'ECC-ROLE-2026-011','ECC-10-21'),
  (56,'ECC-ROLE-2026-012','ECC-10-22'),
  (57,'ECC-ROLE-2026-013','ECC-10-23'),
  (58,'ECC-LIB-2026-001','ECC-00-01'),
  (59,'ECC-APR-2026-001','ECC-00-03'),
  (60,'ECC-BSP-2026-001','ECC-02-02'),
  (61,'ECC-MED-2026-001','ECC-02-06'),
  (62,'ECC-NIP-2026-001','ECC-02-08'),
  (63,'ECC-SOS-2026-001','ECC-03-01'),
  (64,'ECC-ORI-2026-001','ECC-04-09'),
  (65,'ECC-VOL-2026-001','ECC-04-12'),
  (66,'ECC-CON-2026-001','ECC-04-13'),
  (67,'ECC-FIN-2026-001','ECC-05-01'),
  (68,'ECC-PAY-2026-001','ECC-05-02'),
  (69,'ECC-CRM-2026-001','ECC-08-05'),
  (70,'ECC-GOV-2026-001','ECC-09-01'),
  (71,'ECC-MAP-2026-002','ECC-11-01'),
  (72,'ECC-MAP-2026-001','ECC-00-01'),
  (73,'ECC-MAP-2026-003','ECC-00-01'),
  (74,'ECC-DIV-2026-001','ECC-01-02'),
  (75,'ECC-RS-2026-001','ECC-02-03'),
  (76,'ECC-HC-2026-001','ECC-02-05'),
  (77,'ECC-WH-2026-001','ECC-04-02'),
  (78,'ECC-EP-2026-001','ECC-07-02'),
  (79,'ECC-EP-2026-002','ECC-07-03'),
  (80,'ECC-IT-2026-001','ECC-08-01'),
  (81,'ECC-AI-2026-001','ECC-08-04'),
  (82,'ECC-QA-2026-001','ECC-06-02'),
  (83,'ECC-FA-2026-001','ECC-05-01'),
  (84,'ECC-RC-EMP-2026','ECC-04-13'),
  (85,'ECC-RIGHTS-POL','ECC-02-10'),
  (86,'ECC-STAFF-BND','ECC-04-10'),
  (87,'ECC-SHSS-DUTY','ECC-10-11 to ECC-10-23'),
  (88,'ECC-RC-COMP','ECC-03-04'),
  (89,'ECC-HR-DISC','ECC-04-05'),
  (90,'ECC-PRIV-BR','ECC-08-03'),
  (91,'ECC-MED-IMP','ECC-02-07'),
  (92,'ECC-FIN-POL','ECC-05-01'),
  (93,'ECC-INS-REG','ECC-05-03'),
  (94,'ECC-LH-001','ECC-11-02'),
  (95,'ECC-LH-002','ECC-11-03'),
  (96,'ECC-LH-003','ECC-11-04'),
  (97,'ECC-HR-EMP','ECC-04-06'),
  (98,'ECC-HR-COC','ECC-04-03'),
  (99,'ECC-HR-ONB','ECC-04-08'),
  (100,'ECC-RC-POL','ECC-02-01'),
  (101,'ECC-HR-POL','ECC-04-01'),
  (102,'ECC-12BED','ECC-03-02'),
  (103,'ECC-QA-OM','ECC-06-03'),
  (104,'ECC-QA-CY','ECC-06-02'),
  (105,'ECC-STAFF','ECC-04-10'),
  (106,'ECC-IIME','ECC-02-09'),
  (107,'ECC-CSGA','ECC-02-04'),
  (108,'ECC-MED','ECC-02-06'),
  (109,'ECC-BSP','ECC-02-02'),
  (110,'ECC-NIP','ECC-02-08'),
  (111,'ECC-PAY','ECC-05-02'),
  (112,'ECC-FIN','ECC-05-01'),
  (113,'ECC-HC','ECC-02-05'),
  (114,'ECC-RS','ECC-02-03'),
  (115,'ECC-HR','ECC-04-01'),
  (116,'ECC-RC','ECC-02-01');
do $$ declare r record; begin
  for r in select * from oe_map order by n loop
    update duties set
      source_doc = regexp_replace(source_doc, '(?<![A-Za-z0-9-])' || r.old || '(?![A-Za-z0-9]|-[A-Za-z0-9])', r.new, 'g'),
      source_ref = regexp_replace(source_ref, '(?<![A-Za-z0-9-])' || r.old || '(?![A-Za-z0-9]|-[A-Za-z0-9])', r.new, 'g')
    where source_doc like '%' || r.old || '%' or source_ref like '%' || r.old || '%';
  end loop;
end $$;

commit;

-- Check
select (select count(*) from policies where active and code ~ '^ECC-\d\d-\d\d$') as opening_active,
       (select count(*) from policies p join policy_versions v on v.id = p.current_version_id where p.active and v.file_path like 'opening/%') as current_v1,
       (select count(*) from policies where active and code !~ '^ECC-\d\d-\d\d$') as other_active,
       (select count(*) from duties where source_doc ~ 'ECC-[A-Z]' or source_ref ~ 'ECC-[A-Z]') as duties_old_codes;
