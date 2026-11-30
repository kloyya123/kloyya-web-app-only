import { describe, expect, it } from 'vitest';
import { can } from '@kloyya/core/permissions';
import type { Role } from '@kloyya/core/domain';

describe('task:manage permission', () => {
  it.each<Role>(['owner', 'administrator', 'executive', 'manager', 'team_lead'])(
    '%s can manage tasks',
    (role) => {
      expect(can(role, 'task:manage')).toBe(true);
    },
  );

  it.each<Role>(['employee', 'contractor', 'guest', 'auditor', 'support', 'ai_service', 'automation_service'])(
    '%s cannot manage tasks',
    (role) => {
      expect(can(role, 'task:manage')).toBe(false);
    },
  );
});
