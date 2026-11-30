import { describe, expect, it } from 'vitest';
import { can, type Role } from '@kloyya/core/permissions';

describe('task:manage permission', () => {
  it.each<Role>(['owner', 'administrator', 'executive', 'manager', 'team_lead', 'employee'])(
    '%s can manage tasks',
    (role) => {
      expect(can(role, 'task:manage')).toBe(true);
    },
  );

  it.each<Role>(['contractor', 'guest', 'auditor', 'support', 'ai_service', 'automation_service'])(
    '%s cannot manage tasks',
    (role) => {
      expect(can(role, 'task:manage')).toBe(false);
    },
  );
});
