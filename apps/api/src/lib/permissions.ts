export type Role = 'owner' | 'admin' | 'treasurer' | 'member'
export const ROLES: Role[] = ['owner', 'admin', 'treasurer', 'member']

export type Permission =
  | 'settings.manage'
  | 'team.manage'
  | 'members.manage'
  | 'payments.record'
  | 'payments.approve'
  | 'expenses.create'
  | 'reports.view'
  | 'activity.view'
  | 'activity.viewMoney'
  | 'ownership.transfer'

const ALL: Permission[] = ['settings.manage', 'team.manage', 'members.manage', 'payments.record', 'payments.approve', 'expenses.create', 'reports.view', 'activity.view', 'activity.viewMoney', 'ownership.transfer']

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: ALL,
  admin: ALL.filter((p) => p !== 'ownership.transfer'),
  treasurer: ['payments.record', 'payments.approve', 'expenses.create', 'reports.view', 'activity.viewMoney'],
  member: [],
}

export const can = (role: Role | undefined, perm: Permission) => !!role && ROLE_PERMISSIONS[role].includes(perm)
