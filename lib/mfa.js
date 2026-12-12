// Two-step sign-in (authenticator app, TOTP) for people who can see a lot: the administrator, Program Managers
// and above, HR and Payroll. After the email / text code, they enter the 6-digit code from their phone app.
// Anyone else can turn it on for themselves too (then it is required for them as well).
import { levelOf, groupOf } from '@/lib/levels';

export const MFA_DEADLINE = '2027-01-15';   // after this day, people who must use it can't use the CRM until it is set up
export const mfaRequired = (p) => !!p && (p.role === 'admin' || levelOf(p) >= 3 || ['hr', 'payroll'].includes(groupOf(p)));
